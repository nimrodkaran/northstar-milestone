from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any, Optional
import uuid

from goal_tracker.models import GoalState, format_currency, parse_target_date

VALID_CADENCES = ("daily", "weekdays", "weekends")
VALID_HABIT_TYPES = ("check", "count")
DEFAULT_HABIT_CATEGORY = "General"


@dataclass
class Habit:
    """Represents a recurring binary ('check') or quantitative ('count') habit."""

    id: str
    name: str
    category: str = DEFAULT_HABIT_CATEGORY
    cadence: str = "daily"
    habit_type: str = "check"
    target_count: int = 1
    unit: str = ""
    revenue_linked: bool = False
    completed_dates: list[str] = field(default_factory=list)
    excused_dates: list[str] = field(default_factory=list)
    daily_counts: dict[str, int] = field(default_factory=dict)
    created_at: str = field(default_factory=lambda: datetime.now().isoformat(timespec="seconds"))

    def __post_init__(self) -> None:
        self.name = self.name.strip()
        if not self.name:
            raise ValueError("Habit name cannot be empty.")
        self.category = self.category.strip() or DEFAULT_HABIT_CATEGORY
        if self.cadence not in VALID_CADENCES:
            raise ValueError("Cadence must be 'daily', 'weekdays', or 'weekends'.")
        if self.habit_type not in VALID_HABIT_TYPES:
            raise ValueError("Habit type must be 'check' or 'count'.")
        self.target_count = int(self.target_count)
        if self.target_count < 1:
            raise ValueError("Daily target must be at least 1.")
        if self.habit_type == "check":
            self.target_count = 1
        self.unit = self.unit.strip()
        self.revenue_linked = bool(self.revenue_linked)
        self.completed_dates = sorted({parse_target_date(d).isoformat() for d in self.completed_dates})
        self.excused_dates = sorted({parse_target_date(d).isoformat() for d in self.excused_dates})

        cleaned_counts: dict[str, int] = {}
        for day_key, raw_val in self.daily_counts.items():
            iso_key = parse_target_date(str(day_key)).isoformat()
            val = int(raw_val)
            if val > 0:
                cleaned_counts[iso_key] = val
        self.daily_counts = cleaned_counts

    def is_scheduled_on(self, day: date) -> bool:
        if self.cadence == "weekdays":
            return day.weekday() < 5
        if self.cadence == "weekends":
            return day.weekday() >= 5
        return True

    def count_on(self, day: date) -> int:
        day_iso = day.isoformat()
        if self.habit_type == "count":
            return self.daily_counts.get(day_iso, 0)
        return 1 if day_iso in self.completed_dates else 0

    def is_completed_on(self, day: date) -> bool:
        if self.habit_type == "count":
            return self.count_on(day) >= self.target_count
        return day.isoformat() in self.completed_dates

    def is_excused_on(self, day: date) -> bool:
        return day.isoformat() in self.excused_dates

    def toggle_excused(self, day: date) -> bool:
        day_iso = day.isoformat()
        if day_iso in self.excused_dates:
            self.excused_dates.remove(day_iso)
            return False
        self.excused_dates.append(day_iso)
        self.excused_dates.sort()
        return True

    def progress_ratio_on(self, day: date) -> float:
        if self.habit_type == "count":
            return min(1.0, self.count_on(day) / max(1, self.target_count))
        return 1.0 if self.is_completed_on(day) else 0.0

    def toggle_date(self, day: date) -> bool:
        day_iso = day.isoformat()
        if self.habit_type == "count":
            if self.count_on(day) >= self.target_count:
                self.daily_counts.pop(day_iso, None)
                return False
            self.daily_counts[day_iso] = self.target_count
            return True

        if day_iso in self.completed_dates:
            self.completed_dates.remove(day_iso)
            return False
        self.completed_dates.append(day_iso)
        self.completed_dates.sort()
        return True

    def set_count_on(self, day: date, value: int) -> int:
        if value < 0:
            raise ValueError("Count cannot be negative.")
        day_iso = day.isoformat()
        if self.habit_type == "check":
            if value > 0 and day_iso not in self.completed_dates:
                self.completed_dates.append(day_iso)
                self.completed_dates.sort()
            elif value == 0 and day_iso in self.completed_dates:
                self.completed_dates.remove(day_iso)
            return 1 if value > 0 else 0

        if value == 0:
            self.daily_counts.pop(day_iso, None)
        else:
            self.daily_counts[day_iso] = int(value)
        return int(value)

    def increment_on(self, day: date, delta: int) -> int:
        next_val = max(0, self.count_on(day) + int(delta))
        return self.set_count_on(day, next_val)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "cadence": self.cadence,
            "habit_type": self.habit_type,
            "target_count": self.target_count,
            "unit": self.unit,
            "revenue_linked": self.revenue_linked,
            "completed_dates": list(self.completed_dates),
            "excused_dates": list(self.excused_dates),
            "daily_counts": dict(self.daily_counts),
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Habit:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            name=str(data["name"]),
            category=str(data.get("category") or DEFAULT_HABIT_CATEGORY),
            cadence=str(data.get("cadence") or "daily"),
            habit_type=str(data.get("habit_type") or "check"),
            target_count=int(data.get("target_count", 1)),
            unit=str(data.get("unit") or ""),
            revenue_linked=bool(data.get("revenue_linked", False)),
            completed_dates=[str(d) for d in data.get("completed_dates", [])],
            excused_dates=[str(d) for d in data.get("excused_dates", [])],
            daily_counts={str(k): int(v) for k, v in data.get("daily_counts", {}).items()},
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
        habit_type: str = "check",
        target_count: int = 1,
        unit: str = "",
        revenue_linked: bool = False,
    ) -> Habit:
        habit = Habit(
            id=uuid.uuid4().hex[:12],
            name=name,
            category=category,
            cadence=cadence,
            habit_type=habit_type,
            target_count=target_count,
            unit=unit,
            revenue_linked=revenue_linked,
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
        habit_type: Optional[str] = None,
        target_count: Optional[int] = None,
        unit: Optional[str] = None,
        revenue_linked: Optional[bool] = None,
    ) -> Habit:
        habit = self.get_habit(habit_id)
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Habit name cannot be empty.")
        if cadence not in VALID_CADENCES:
            raise ValueError("Cadence must be 'daily', 'weekdays', or 'weekends'.")

        next_type = habit_type if habit_type is not None else habit.habit_type
        if next_type not in VALID_HABIT_TYPES:
            raise ValueError("Habit type must be 'check' or 'count'.")

        next_target = int(target_count) if target_count is not None else habit.target_count
        if next_target < 1:
            raise ValueError("Daily target must be at least 1.")
        if next_type == "check":
            next_target = 1

        habit.name = clean_name
        habit.category = category.strip() or DEFAULT_HABIT_CATEGORY
        habit.cadence = cadence
        habit.habit_type = next_type
        habit.target_count = next_target
        if unit is not None:
            habit.unit = unit.strip()
        if revenue_linked is not None:
            habit.revenue_linked = bool(revenue_linked)
        return habit

    def delete_habit(self, habit_id: str) -> bool:
        for idx, habit in enumerate(self.habits):
            if habit.id == habit_id:
                del self.habits[idx]
                return True
        return False

    def move_habit(self, habit_id: str, direction: str) -> bool:
        """Move a habit one position 'up' or 'down' in the list."""
        for idx, habit in enumerate(self.habits):
            if habit.id == habit_id:
                target_idx = idx - 1 if direction == "up" else idx + 1 if direction == "down" else -1
                if 0 <= target_idx < len(self.habits):
                    self.habits[idx], self.habits[target_idx] = self.habits[target_idx], self.habits[idx]
                    return True
                return False
        return False

    def _validated_past_or_today(self, day_str: str, today: Optional[date]) -> date:
        parsed = parse_target_date(day_str)
        ref_today = today or date.today()
        if parsed > ref_today:
            raise ValueError("Cannot log habit completion for a future date.")
        return parsed

    def toggle_completion(
        self,
        habit_id: str,
        day_str: str,
        today: Optional[date] = None,
    ) -> bool:
        habit = self.get_habit(habit_id)
        parsed = self._validated_past_or_today(day_str, today)
        return habit.toggle_date(parsed)

    def toggle_excused(
        self,
        habit_id: str,
        day_str: str,
        today: Optional[date] = None,
    ) -> bool:
        habit = self.get_habit(habit_id)
        parsed = self._validated_past_or_today(day_str, today)
        return habit.toggle_excused(parsed)

    def increment_count(
        self,
        habit_id: str,
        day_str: str,
        delta: int,
        today: Optional[date] = None,
    ) -> int:
        habit = self.get_habit(habit_id)
        parsed = self._validated_past_or_today(day_str, today)
        return habit.increment_on(parsed, delta)

    def set_count(
        self,
        habit_id: str,
        day_str: str,
        value: int,
        today: Optional[date] = None,
    ) -> int:
        habit = self.get_habit(habit_id)
        parsed = self._validated_past_or_today(day_str, today)
        return habit.set_count_on(parsed, value)

    def to_dict(self) -> dict[str, Any]:
        return {"habits": [h.to_dict() for h in self.habits]}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> HabitState:
        habits = [Habit.from_dict(item) for item in data.get("habits", [])]
        return cls(habits=habits)


def compute_habit_streaks(habit: Habit, today: Optional[date] = None) -> tuple[int, int]:
    """Return (current_streak, best_streak) respecting habit cadence and target count."""
    ref_today = today or date.today()
    raw_dates = (
        set(habit.daily_counts.keys()) if habit.habit_type == "count" else set(habit.completed_dates)
    )
    completed = {
        parse_target_date(d)
        for d in raw_dates
        if parse_target_date(d) <= ref_today and habit.is_completed_on(parse_target_date(d))
    }
    excused = {parse_target_date(d) for d in habit.excused_dates if parse_target_date(d) <= ref_today}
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
            elif cursor not in excused:
                running = 0
        cursor += timedelta(days=1)

    current_streak = 0
    probe = ref_today
    if probe in completed or probe in excused:
        while probe >= earliest:
            if habit.is_scheduled_on(probe):
                if probe in completed:
                    current_streak += 1
                elif probe not in excused:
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
                elif probe not in excused:
                    break
            probe -= timedelta(days=1)

    return (current_streak, best_streak)


def _heatmap_intensity(ratio_sum: float, scheduled: int) -> int:
    if scheduled <= 0 or ratio_sum <= 0:
        return 0
    ratio = ratio_sum / scheduled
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
    today_progress_sum = 0.0
    best_active_streak = 0
    habit_rows: list[dict[str, Any]] = []

    for habit in state.habits:
        cur_streak, best_streak = compute_habit_streaks(habit, today=ref_today)
        if best_streak > best_active_streak:
            best_active_streak = best_streak

        sched_today = habit.is_scheduled_on(ref_today)
        comp_today = habit.is_completed_on(ref_today)
        exc_today = habit.is_excused_on(ref_today)
        count_today = habit.count_on(ref_today)
        progress_pct_today = round(habit.progress_ratio_on(ref_today) * 100.0, 1)

        if sched_today and not exc_today:
            scheduled_today_count += 1
            today_progress_sum += habit.progress_ratio_on(ref_today)
            if comp_today:
                completed_today_count += 1
        elif sched_today and exc_today and comp_today:
            scheduled_today_count += 1
            today_progress_sum += 1.0
            completed_today_count += 1

        habit_rows.append(
            {
                "id": habit.id,
                "name": habit.name,
                "category": habit.category,
                "cadence": habit.cadence,
                "habit_type": habit.habit_type,
                "target_count": habit.target_count,
                "unit": habit.unit,
                "revenue_linked": habit.revenue_linked,
                "count_today": count_today,
                "progress_pct_today": progress_pct_today,
                "scheduled_today": sched_today,
                "completed_today": comp_today,
                "excused_today": exc_today,
                "current_streak": cur_streak,
                "best_streak": best_streak,
                "completed_dates": list(habit.completed_dates),
                "excused_dates": list(habit.excused_dates),
                "daily_counts": dict(habit.daily_counts),
                "week_cells": [
                    {
                        "date": d.isoformat(),
                        "scheduled": habit.is_scheduled_on(d),
                        "completed": habit.is_completed_on(d),
                        "excused": habit.is_excused_on(d),
                        "count": habit.count_on(d),
                        "target_count": habit.target_count,
                        "is_today": d == ref_today,
                    }
                    for d in last_7_dates
                ],
            }
        )

    today_pct = round((today_progress_sum / scheduled_today_count) * 100.0, 1) if scheduled_today_count > 0 else 0.0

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

    current_week_monday = ref_today - timedelta(days=ref_today.weekday())
    grid_start = current_week_monday - timedelta(weeks=heatmap_weeks - 1)
    heatmap: list[dict[str, Any]] = []
    for idx in range(heatmap_weeks * 7):
        d = grid_start + timedelta(days=idx)
        is_future = d > ref_today
        if is_future:
            sched = 0
            comp = 0
            exc = 0
            level = 0
            pct = 0.0
        else:
            sched = sum(1 for h in state.habits if h.is_scheduled_on(d))
            comp = sum(1 for h in state.habits if h.is_completed_on(d))
            exc = sum(1 for h in state.habits if h.is_scheduled_on(d) and h.is_excused_on(d) and not h.is_completed_on(d))
            ratio_sum = sum(h.progress_ratio_on(d) for h in state.habits if h.is_scheduled_on(d))
            level = _heatmap_intensity(ratio_sum, sched)
            pct = round((ratio_sum / sched) * 100.0, 1) if sched > 0 else 0.0

        heatmap.append(
            {
                "date": d.isoformat(),
                "label": d.strftime("%b %d, %Y"),
                "completed": comp,
                "scheduled": sched,
                "excused": exc,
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


def compute_habit_revenue_correlation(
    habit_state: HabitState,
    goal_state: GoalState,
    today: Optional[date] = None,
    max_weeks: int = 12,
) -> dict[str, Any]:
    """Compare weekly income on high-execution (80%+) weeks vs. lower-execution weeks."""
    ref_today = today or date.today()
    linked_habits = [h for h in habit_state.habits if h.revenue_linked]
    scoped_habits = linked_habits if linked_habits else list(habit_state.habits)
    scope_label = (
        f"{len(linked_habits)} revenue-linked habit{'s' if len(linked_habits) != 1 else ''}"
        if linked_habits
        else "All active habits"
    )

    if not scoped_habits:
        return {
            "scope_label": "No habits yet",
            "headline": "Add habits to track execution vs. income",
            "detail": "Mark revenue-driving habits (like Outreach) or track any habit to compare weekly output.",
            "has_comparison": False,
            "high_week_count": 0,
            "low_week_count": 0,
            "formatted_high_avg": "$0",
            "formatted_low_avg": "$0",
            "recent_weeks": [],
        }

    # Index positive/net income by local date
    income_by_day: dict[date, float] = {}
    for entry in goal_state.entries:
        try:
            d = datetime.fromisoformat(entry.timestamp).date()
        except ValueError:
            continue
        income_by_day[d] = income_by_day.get(d, 0.0) + entry.amount

    current_monday = ref_today - timedelta(days=ref_today.weekday())
    raw_weeks: list[dict[str, Any]] = []
    for w_offset in range(max_weeks - 1, -1, -1):
        monday = current_monday - timedelta(weeks=w_offset)
        sunday = monday + timedelta(days=6)
        week_end = min(sunday, ref_today)

        sched = 0
        ratio_sum = 0.0
        any_habit_activity = False
        week_income = 0.0

        cursor = monday
        while cursor <= week_end:
            week_income += income_by_day.get(cursor, 0.0)
            for h in scoped_habits:
                if h.is_scheduled_on(cursor):
                    sched += 1
                    r = h.progress_ratio_on(cursor)
                    ratio_sum += r
                    if r > 0:
                        any_habit_activity = True
            cursor += timedelta(days=1)

        week_income = max(0.0, round(week_income, 2))
        habit_pct = round((ratio_sum / sched) * 100.0, 1) if sched > 0 else 0.0
        raw_weeks.append(
            {
                "label": monday.strftime("%b %d"),
                "habit_pct": habit_pct,
                "income": week_income,
                "formatted_income": format_currency(week_income),
                "is_high": habit_pct >= 80.0,
                "has_activity": any_habit_activity or week_income > 0,
            }
        )

    # Keep weeks starting from the first active week (avoid skewing with empty pre-install weeks)
    first_active_idx = next((idx for idx, w in enumerate(raw_weeks) if w["has_activity"]), None)
    active_weeks = raw_weeks[first_active_idx:] if first_active_idx is not None else []

    if not active_weeks:
        return {
            "scope_label": scope_label,
            "headline": "Waiting for your first week of logs",
            "detail": "Check off habits and log income to see how 80%+ consistency weeks compare.",
            "has_comparison": False,
            "high_week_count": 0,
            "low_week_count": 0,
            "formatted_high_avg": "$0",
            "formatted_low_avg": "$0",
            "recent_weeks": [],
        }

    high_weeks = [w for w in active_weeks if w["is_high"]]
    low_weeks = [w for w in active_weeks if not w["is_high"]]
    high_avg = round(sum(w["income"] for w in high_weeks) / len(high_weeks), 2) if high_weeks else 0.0
    low_avg = round(sum(w["income"] for w in low_weeks) / len(low_weeks), 2) if low_weeks else 0.0

    has_comparison = len(high_weeks) >= 1 and len(low_weeks) >= 1
    if has_comparison:
        delta = round(high_avg - low_avg, 2)
        if low_avg > 0 and high_avg > low_avg:
            mult = high_avg / low_avg
            headline = f"{mult:.1f}x higher weekly income on 80%+ weeks"
            detail = f"+{format_currency(delta)}/wk lift across {len(high_weeks)} high vs. {len(low_weeks)} lower week{'s' if len(low_weeks) != 1 else ''}."
        elif delta > 0:
            headline = f"+{format_currency(delta)}/wk more on 80%+ weeks"
            detail = f"{len(high_weeks)} high-consistency week{'s' if len(high_weeks) != 1 else ''} vs. {len(low_weeks)} under 80%."
        elif delta == 0:
            headline = "Equal weekly average so far"
            detail = f"Both buckets average {format_currency(high_avg)}/wk across {len(active_weeks)} active weeks."
        else:
            headline = f"{format_currency(high_avg)}/wk avg on 80%+ weeks"
            detail = f"Compared against {format_currency(low_avg)}/wk on {len(low_weeks)} sub-80% week{'s' if len(low_weeks) != 1 else ''}."
    elif high_weeks:
        headline = f"Averaging {format_currency(high_avg)}/wk at 80%+ consistency"
        detail = f"Across {len(high_weeks)} active week{'s' if len(high_weeks) != 1 else ''} — keep momentum rolling."
    else:
        headline = f"Averaging {format_currency(low_avg)}/wk under 80% consistency"
        detail = "Hit 80%+ on your habits this week to unlock your high-consistency benchmark."

    return {
        "scope_label": scope_label,
        "headline": headline,
        "detail": detail,
        "has_comparison": has_comparison,
        "high_week_count": len(high_weeks),
        "low_week_count": len(low_weeks),
        "formatted_high_avg": format_currency(high_avg),
        "formatted_low_avg": format_currency(low_avg),
        "recent_weeks": active_weeks[-6:],
    }
