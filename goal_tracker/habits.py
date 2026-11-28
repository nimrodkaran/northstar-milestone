from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any, Optional
import uuid

from goal_tracker.models import parse_target_date

VALID_CADENCES = ("daily", "weekdays")
DEFAULT_HABIT_CATEGORY = "General"


@dataclass
class Habit:
    """Represents a single recurring habit and its completed dates."""

    id: str
    name: str
    category: str = DEFAULT_HABIT_CATEGORY
    cadence: str = "daily"
    completed_dates: list[str] = field(default_factory=list)
    created_at: str = field(default_factory=lambda: datetime.now().isoformat(timespec="seconds"))

    def __post_init__(self) -> None:
        self.name = self.name.strip()
        if not self.name:
            raise ValueError("Habit name cannot be empty.")
        self.category = self.category.strip() or DEFAULT_HABIT_CATEGORY
        if self.cadence not in VALID_CADENCES:
            raise ValueError("Cadence must be 'daily' or 'weekdays'.")
        normalized = sorted({parse_target_date(d).isoformat() for d in self.completed_dates})
        self.completed_dates = normalized

    def is_scheduled_on(self, day: date) -> bool:
        if self.cadence == "weekdays":
            return day.weekday() < 5
        return True

    def is_completed_on(self, day: date) -> bool:
        return day.isoformat() in self.completed_dates

    def toggle_date(self, day: date) -> bool:
        day_iso = day.isoformat()
        if day_iso in self.completed_dates:
            self.completed_dates.remove(day_iso)
            return False
        self.completed_dates.append(day_iso)
        self.completed_dates.sort()
        return True

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "cadence": self.cadence,
            "completed_dates": list(self.completed_dates),
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Habit:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            name=str(data["name"]),
            category=str(data.get("category") or DEFAULT_HABIT_CATEGORY),
            cadence=str(data.get("cadence") or "daily"),
            completed_dates=[str(d) for d in data.get("completed_dates", [])],
            created_at=str(data.get("created_at") or datetime.now().isoformat(timespec="seconds")),
        )


@dataclass
class HabitState:
    """Persistent collection of tracked habits."""

    habits: list[Habit] = field(default_factory=list)

    def add_habit(
        self,
        name: str,
        category: str = DEFAULT_HABIT_CATEGORY,
        cadence: str = "daily",
    ) -> Habit:
        habit = Habit(
            id=uuid.uuid4().hex[:12],
            name=name,
            category=category,
            cadence=cadence,
        )
        self.habits.append(habit)
        return habit

    def get_habit(self, habit_id: str) -> Habit:
        for habit in self.habits:
            if habit.id == habit_id:
                return habit
        raise ValueError("Habit not found.")

    def update_habit(
        self,
        habit_id: str,
        name: str,
        category: str = DEFAULT_HABIT_CATEGORY,
        cadence: str = "daily",
    ) -> Habit:
        habit = self.get_habit(habit_id)
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Habit name cannot be empty.")
        if cadence not in VALID_CADENCES:
            raise ValueError("Cadence must be 'daily' or 'weekdays'.")
        habit.name = clean_name
        habit.category = category.strip() or DEFAULT_HABIT_CATEGORY
        habit.cadence = cadence
        return habit

    def delete_habit(self, habit_id: str) -> bool:
        for idx, habit in enumerate(self.habits):
            if habit.id == habit_id:
                del self.habits[idx]
                return True
        return False

    def toggle_completion(
        self,
        habit_id: str,
        day_str: str,
        today: Optional[date] = None,
    ) -> bool:
        habit = self.get_habit(habit_id)
        parsed = parse_target_date(day_str)
        ref_today = today or date.today()
        if parsed > ref_today:
            raise ValueError("Cannot log habit completion for a future date.")
        return habit.toggle_date(parsed)

    def to_dict(self) -> dict[str, Any]:
        return {"habits": [h.to_dict() for h in self.habits]}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> HabitState:
        habits = [Habit.from_dict(item) for item in data.get("habits", [])]
        return cls(habits=habits)


def compute_habit_streaks(habit: Habit, today: Optional[date] = None) -> tuple[int, int]:
    """Return (current_streak, best_streak) respecting habit cadence."""
    ref_today = today or date.today()
    completed = {parse_target_date(d) for d in habit.completed_dates if parse_target_date(d) <= ref_today}
    if not completed:
        return (0, 0)

    earliest = min(completed)
    best_streak = 0
    running = 0
    cursor = earliest
    while cursor <= ref_today:
        if habit.is_scheduled_on(cursor):
            if cursor in completed:
                running += 1
                if running > best_streak:
                    best_streak = running
            else:
                running = 0
        cursor += timedelta(days=1)

    # Current streak: if today is completed start from today, else keep active streak from previous scheduled day
    current_streak = 0
    probe = ref_today
    if probe in completed:
        while probe >= earliest:
            if habit.is_scheduled_on(probe):
                if probe in completed:
                    current_streak += 1
                else:
                    break
            probe -= timedelta(days=1)
    else:
        probe -= timedelta(days=1)
        while probe >= earliest and not habit.is_scheduled_on(probe):
            probe -= timedelta(days=1)
        while probe >= earliest:
            if habit.is_scheduled_on(probe):
                if probe in completed:
                    current_streak += 1
                else:
                    break
            probe -= timedelta(days=1)

    return (current_streak, best_streak)


def _heatmap_intensity(completed: int, scheduled: int) -> int:
    if scheduled <= 0 or completed <= 0:
        return 0
    ratio = completed / scheduled
    if ratio >= 1.0:
        return 4
    if ratio >= 0.75:
        return 3
    if ratio >= 0.4:
        return 2
    return 1


def compute_habits_dashboard(
    state: HabitState,
    today: Optional[date] = None,
    heatmap_weeks: int = 16,
) -> dict[str, Any]:
    """Compute view-ready Today, 7-day matrix, consistency KPIs, and heatmap data."""
    ref_today = today or date.today()
    last_7_dates = [ref_today - timedelta(days=offset) for offset in range(6, -1, -1)]

    scheduled_today_count = 0
    completed_today_count = 0
    best_active_streak = 0
    habit_rows: list[dict[str, Any]] = []

    for habit in state.habits:
        cur_streak, best_streak = compute_habit_streaks(habit, today=ref_today)
        if cur_streak > best_active_streak:
            best_active_streak = cur_streak

        sched_today = habit.is_scheduled_on(ref_today)
        comp_today = habit.is_completed_on(ref_today)
        if sched_today:
            scheduled_today_count += 1
            if comp_today:
                completed_today_count += 1

        habit_rows.append(
            {
                "id": habit.id,
                "name": habit.name,
                "category": habit.category,
                "cadence": habit.cadence,
                "scheduled_today": sched_today,
                "completed_today": comp_today,
                "current_streak": cur_streak,
                "best_streak": best_streak,
                "week_cells": [
                    {
                        "date": d.isoformat(),
                        "scheduled": habit.is_scheduled_on(d),
                        "completed": habit.is_completed_on(d),
                        "is_today": d == ref_today,
                    }
                    for d in last_7_dates
                ],
            }
        )

    today_pct = round((completed_today_count / scheduled_today_count) * 100.0, 1) if scheduled_today_count > 0 else 0.0

    # 7-day completion rate & 30-day total check-ins
    sched_7 = 0
    comp_7 = 0
    for d in last_7_dates:
        for h in state.habits:
            if h.is_scheduled_on(d):
                sched_7 += 1
                if h.is_completed_on(d):
                    comp_7 += 1
    rate_7_days = round((comp_7 / sched_7) * 100.0, 1) if sched_7 > 0 else 0.0

    total_30_days = 0
    for offset in range(30):
        d = ref_today - timedelta(days=offset)
        total_30_days += sum(1 for h in state.habits if h.is_completed_on(d))

    # Align heatmap to Monday-start columns ending on the week containing ref_today
    current_week_monday = ref_today - timedelta(days=ref_today.weekday())
    grid_start = current_week_monday - timedelta(weeks=heatmap_weeks - 1)
    heatmap: list[dict[str, Any]] = []
    for idx in range(heatmap_weeks * 7):
        d = grid_start + timedelta(days=idx)
        is_future = d > ref_today
        if is_future:
            sched = 0
            comp = 0
            level = 0
            pct = 0.0
        else:
            sched = sum(1 for h in state.habits if h.is_scheduled_on(d))
            comp = sum(1 for h in state.habits if h.is_completed_on(d))
            level = _heatmap_intensity(comp, sched)
            pct = round((comp / sched) * 100.0, 1) if sched > 0 else 0.0

        heatmap.append(
            {
                "date": d.isoformat(),
                "label": d.strftime("%b %d, %Y"),
                "completed": comp,
                "scheduled": sched,
                "pct": pct,
                "level": level,
                "is_today": d == ref_today,
                "is_future": is_future,
            }
        )

    return {
        "today_str": ref_today.isoformat(),
        "today_display": ref_today.strftime("%A, %b %d, %Y"),
        "today_completed_count": completed_today_count,
        "today_scheduled_count": scheduled_today_count,
        "today_pct": today_pct,
        "best_active_streak": best_active_streak,
        "rate_7_days": rate_7_days,
        "total_30_days": total_30_days,
        "last_7_days": [
            {
                "date": d.isoformat(),
                "weekday": d.strftime("%a"),
                "day_num": d.strftime("%d"),
                "is_today": d == ref_today,
            }
            for d in last_7_dates
        ],
        "habits": habit_rows,
        "heatmap": heatmap,
        "heatmap_weeks": heatmap_weeks,
    }
