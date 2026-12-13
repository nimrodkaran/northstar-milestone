from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Optional

from goal_tracker.habits import HabitState
from goal_tracker.leads import LeadsState
from goal_tracker.models import (
    GoalState,
    compute_countdown,
    compute_progress,
    compute_roadmap,
    format_currency,
)
from goal_tracker.storage import JsonFileStore, default_data_dir


def default_reviews_path() -> Path:
    """Return default persistence path for weekly founder reflection notes."""
    return default_data_dir() / "reviews.json"


@dataclass
class WeeklyNote:
    """Founder reflection notes saved for a single Monday-anchored week."""

    week_key: str
    win_note: str = ""
    focus_note: str = ""
    updated_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "week_key": self.week_key,
            "win_note": self.win_note,
            "focus_note": self.focus_note,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, week_key: str, data: dict[str, Any]) -> WeeklyNote:
        return cls(
            week_key=week_key,
            win_note=str(data.get("win_note") or ""),
            focus_note=str(data.get("focus_note") or ""),
            updated_at=str(data.get("updated_at") or ""),
        )


@dataclass
class ReviewState:
    """Persisted collection of weekly founder review notes keyed by week Monday ISO."""

    notes: dict[str, WeeklyNote] = field(default_factory=dict)

    def set_note(self, week_key: str, win_note: str, focus_note: str) -> WeeklyNote:
        clean_key = week_key.strip()
        if not clean_key:
            raise ValueError("Week key is required.")
        note = WeeklyNote(
            week_key=clean_key,
            win_note=win_note.strip(),
            focus_note=focus_note.strip(),
            updated_at=datetime.now().isoformat(timespec="seconds"),
        )
        self.notes[clean_key] = note
        return note

    def get_note(self, week_key: str) -> WeeklyNote:
        return self.notes.get(week_key) or WeeklyNote(week_key=week_key)

    def to_dict(self) -> dict[str, Any]:
        return {
            "notes": {k: v.to_dict() for k, v in self.notes.items()},
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ReviewState:
        raw_notes = data.get("notes", {})
        parsed: dict[str, WeeklyNote] = {}
        if isinstance(raw_notes, dict):
            for key, item in raw_notes.items():
                if isinstance(item, dict):
                    parsed[str(key)] = WeeklyNote.from_dict(str(key), item)
        return cls(notes=parsed)


class ReviewStorage(JsonFileStore[ReviewState]):
    """Atomic JSON persistence for ReviewState."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_reviews_path(),
            factory=ReviewState,
            deserializer=ReviewState.from_dict,
            serializer=lambda s: s.to_dict(),
        )


def _index_entries_by_day(goal_state: GoalState) -> dict[date, list[tuple[float, str]]]:
    by_day: dict[date, list[tuple[float, str]]] = {}
    for entry in goal_state.entries:
        try:
            d = datetime.fromisoformat(entry.timestamp).date()
        except ValueError:
            continue
        by_day.setdefault(d, []).append((entry.amount, entry.note))
    return by_day


def _summarize_week_window(
    entries_by_day: dict[date, list[tuple[float, str]]],
    habit_state: HabitState,
    monday: date,
    window_end: date,
) -> dict[str, Any]:
    raw_income = 0.0
    log_count = 0
    best_amount = 0.0
    best_note = ""

    habit_ratio_sum = 0.0
    habit_sched_count = 0
    perfect_days = 0
    active_days = 0

    per_habit_ratios: dict[str, list[float]] = {h.id: [] for h in habit_state.habits}

    cursor = monday
    while cursor <= window_end:
        active_days += 1
        day_entries = entries_by_day.get(cursor, [])
        for amt, note in day_entries:
            raw_income += amt
            if amt > 0:
                log_count += 1
                if amt > best_amount:
                    best_amount = amt
                    best_note = note

        day_sched = 0
        day_done = 0
        for habit in habit_state.habits:
            if habit.is_scheduled_on(cursor):
                day_sched += 1
                habit_sched_count += 1
                ratio = habit.progress_ratio_on(cursor)
                habit_ratio_sum += ratio
                per_habit_ratios[habit.id].append(ratio)
                if habit.is_completed_on(cursor):
                    day_done += 1
        if day_sched > 0 and day_done == day_sched:
            perfect_days += 1

        cursor += timedelta(days=1)

    week_earned = max(0.0, round(raw_income, 2))
    habit_rate = (
        round((habit_ratio_sum / habit_sched_count) * 100.0, 1)
        if habit_sched_count > 0
        else 0.0
    )

    best_habit_label = "No habits yet"
    weakest_habit_label = "All steady"
    if habit_state.habits:
        ranked: list[tuple[float, str]] = []
        for habit in habit_state.habits:
            ratios = per_habit_ratios.get(habit.id, [])
            if not ratios:
                continue
            pct = round((sum(ratios) / len(ratios)) * 100.0, 1)
            ranked.append((pct, habit.name))
        if ranked:
            ranked.sort(key=lambda item: (-item[0], item[1].lower()))
            top_pct, top_name = ranked[0]
            best_habit_label = f"{top_name} ({top_pct:.0f}%)"
            low_pct, low_name = ranked[-1]
            if low_pct < 100.0:
                weakest_habit_label = f"{low_name} ({low_pct:.0f}%)"
            else:
                weakest_habit_label = "100% across all habits"

    return {
        "earned": week_earned,
        "log_count": log_count,
        "best_amount": best_amount,
        "best_note": best_note,
        "habit_rate": habit_rate,
        "has_habits": len(habit_state.habits) > 0,
        "perfect_days": perfect_days,
        "active_days": active_days,
        "best_habit_label": best_habit_label,
        "weakest_habit_label": weakest_habit_label,
    }


def _build_verdict(
    earned: float,
    weekly_target: float,
    habit_rate: float,
    has_habits: bool,
    is_current_week: bool,
) -> tuple[str, str, str]:
    target_pct = (earned / weekly_target) * 100.0 if weekly_target > 0 else (100.0 if earned > 0 else 0.0)
    verb = "so far this week" if is_current_week else "for the week"

    if earned <= 0 and (not has_habits or habit_rate <= 0):
        return (
            "idle",
            "Fresh slate — log actions to build the recap",
            "Check off today's habits or record revenue to populate this weekly executive review.",
        )
    if target_pct >= 100.0 and (not has_habits or habit_rate >= 80.0):
        return (
            "strong",
            f"Compounding week — {format_currency(earned)} cleared",
            f"You're above your {format_currency(weekly_target)}/wk required pace with {habit_rate:.0f}% habit execution {verb}.",
        )
    if target_pct >= 100.0:
        return (
            "mixed",
            f"Revenue ahead ({format_currency(earned)}), reinforce habits",
            f"Revenue beat weekly target ({target_pct:.0f}%), while habit execution sat at {habit_rate:.0f}%.",
        )
    if has_habits and habit_rate >= 80.0:
        return (
            "mixed",
            f"Strong execution ({habit_rate:.0f}%), push deal conversion",
            f"Daily consistency is dialed in; {format_currency(max(0.0, weekly_target - earned))} left to match your {format_currency(weekly_target)}/wk pace.",
        )
    return (
        "needs_lift",
        f"Momentum builder — {target_pct:.0f}% of weekly target",
        f"Logged {format_currency(earned)} against a {format_currency(weekly_target)}/wk pace with {habit_rate:.0f}% habit execution.",
    )


def _summarize_crm_window(
    leads_state: Optional[LeadsState],
    monday: date,
    window_end: date,
) -> dict[str, Any]:
    if leads_state is None or not leads_state.leads:
        return {
            "leads_added": 0,
            "touches_logged": 0,
            "replies": 0,
            "booked": 0,
            "won": 0,
            "won_value": 0.0,
            "summary_label": "No CRM activity",
        }
    start_str = monday.isoformat()
    end_str = window_end.isoformat()
    added = 0
    touches = 0
    replied_ids: set[str] = set()
    booked_ids: set[str] = set()
    won_ids: set[str] = set()
    won_val = 0.0

    for lead in leads_state.leads:
        created_day = str(lead.created_at or "")[:10]
        if start_str <= created_day <= end_str:
            added += 1
        updated_day = str(lead.updated_at or "")[:10]
        in_window_update = start_str <= updated_day <= end_str
        for entry in lead.activity_log:
            eday = str(entry.get("at") or "")[:10]
            if not (start_str <= eday <= end_str):
                continue
            if entry.get("type") != "created":
                touches += 1
            st = str(entry.get("status") or "")
            if st in ("Replied", "Booked", "Won"):
                replied_ids.add(lead.id)
            if st in ("Booked", "Won"):
                booked_ids.add(lead.id)
            if st == "Won":
                won_ids.add(lead.id)
        if in_window_update:
            if lead.status in ("Replied", "Booked", "Won"):
                replied_ids.add(lead.id)
            if lead.status in ("Booked", "Won"):
                booked_ids.add(lead.id)
            if lead.status == "Won":
                won_ids.add(lead.id)
        if lead.id in won_ids and lead.status == "Won":
            won_val += float(lead.deal_value or 0.0)

    if added == 0 and touches == 0 and not replied_ids and not booked_ids and not won_ids:
        label = "No CRM activity this week"
    else:
        label = (
            f"{added} added · {touches} touches · "
            f"{len(replied_ids)} replied · {len(booked_ids)} booked · {len(won_ids)} won"
        )
    return {
        "leads_added": added,
        "touches_logged": touches,
        "replies": len(replied_ids),
        "booked": len(booked_ids),
        "won": len(won_ids),
        "won_value": won_val,
        "summary_label": label,
    }


def compute_weekly_recap(
    goal_state: GoalState,
    habit_state: HabitState,
    review_state: ReviewState,
    week_offset: int = 0,
    now: Optional[datetime] = None,
    leads_state: Optional[LeadsState] = None,
) -> dict[str, Any]:
    """Compute a Monday-to-Sunday Founder Review Recap for week_offset (0=current, -1=last)."""
    ref_now = (now or datetime.now()).replace(tzinfo=None)
    today = ref_now.date()
    current_monday = today - timedelta(days=today.weekday())

    target_monday = current_monday + timedelta(weeks=week_offset)
    target_sunday = target_monday + timedelta(days=6)
    target_end = min(target_sunday, today) if week_offset == 0 else target_sunday

    prev_monday = target_monday - timedelta(weeks=1)
    prev_end = prev_monday + timedelta(days=6)

    entries_by_day = _index_entries_by_day(goal_state)
    stats = _summarize_week_window(entries_by_day, habit_state, target_monday, target_end)
    prev_stats = _summarize_week_window(entries_by_day, habit_state, prev_monday, prev_end)
    crm_stats = _summarize_crm_window(leads_state, target_monday, target_end)

    countdown = compute_countdown(goal_state.target_date, now=ref_now)
    metrics = compute_progress(goal_state, countdown, now=ref_now)
    roadmap = compute_roadmap(goal_state, now=ref_now)

    weekly_target = round(metrics.needed_per_week, 2)
    weekly_target_pct = (
        round((stats["earned"] / weekly_target) * 100.0, 1)
        if weekly_target > 0
        else (100.0 if metrics.is_goal_reached else 0.0)
    )

    wow_rev_delta = round(stats["earned"] - prev_stats["earned"], 2)
    if prev_stats["earned"] <= 0 and stats["earned"] <= 0:
        wow_rev_label = "No prior logs"
    elif wow_rev_delta >= 0:
        wow_rev_label = f"+{format_currency(wow_rev_delta)} vs prev wk"
    else:
        wow_rev_label = f"{format_currency(wow_rev_delta)} vs prev wk"

    habit_delta_pp = round(stats["habit_rate"] - prev_stats["habit_rate"], 1)
    if not stats["has_habits"]:
        habit_delta_label = "Add habits to score"
    elif habit_delta_pp >= 0:
        habit_delta_label = f"+{habit_delta_pp:.1f} pts vs prev wk"
    else:
        habit_delta_label = f"{habit_delta_pp:.1f} pts vs prev wk"

    if stats["best_amount"] > 0:
        top_log_label = f"{format_currency(stats['best_amount'])} · {stats['best_note']}"
    else:
        top_log_label = "No income entries logged"

    next_stone = roadmap.get("next_stone")
    if next_stone:
        next_stone_label = f"{next_stone['title']} ({next_stone['formatted_remaining']} to go · {next_stone['days_label']})"
    elif roadmap.get("all_reached"):
        next_stone_label = "All stepping stones complete"
    else:
        next_stone_label = f"{format_currency(metrics.remaining_amount)} remaining to goal"

    verdict_kind, verdict_headline, verdict_detail = _build_verdict(
        stats["earned"],
        weekly_target,
        stats["habit_rate"],
        stats["has_habits"],
        is_current_week=(week_offset == 0),
    )

    week_key = target_monday.isoformat()
    if target_monday.month == target_end.month and target_monday.year == target_end.year:
        week_label = f"{target_monday.strftime('%b %d')}–{target_end.strftime('%d, %Y')}"
    else:
        week_label = f"{target_monday.strftime('%b %d')} – {target_end.strftime('%b %d, %Y')}"

    saved_note = review_state.get_note(week_key)

    md_lines = [
        f"# Weekly Founder Review — {week_label}",
        f"**Goal:** {goal_state.title} ({format_currency(metrics.current_total)} / {format_currency(metrics.target_amount)}, {metrics.percentage:.1f}%)",
        f"- **Week Revenue:** {format_currency(stats['earned'])} ({weekly_target_pct:.0f}% of {format_currency(weekly_target)}/wk pace · {wow_rev_label})",
        f"- **Top Revenue Log:** {top_log_label}",
        f"- **Habit Execution:** {stats['habit_rate']:.1f}% ({stats['perfect_days']}/{stats['active_days']} perfect days · {habit_delta_label})",
        f"- **Strongest / Needs Focus:** {stats['best_habit_label']} / {stats['weakest_habit_label']}",
        f"- **Projected Finish (30d Pace):** {metrics.projected_date_label}",
        f"- **Next Stepping Stone:** {next_stone_label}",
        f"- **CRM Outreach:** {crm_stats['summary_label']}",
    ]
    if saved_note.win_note:
        md_lines.append(f"- **Biggest Win:** {saved_note.win_note}")
    if saved_note.focus_note:
        md_lines.append(f"- **Next Week Priority:** {saved_note.focus_note}")

    return {
        "week_key": week_key,
        "week_label": week_label,
        "is_current_week": week_offset == 0,
        "verdict_kind": verdict_kind,
        "verdict_headline": verdict_headline,
        "verdict_detail": verdict_detail,
        "formatted_earned": format_currency(stats["earned"]),
        "formatted_weekly_target": format_currency(weekly_target),
        "weekly_target_pct": weekly_target_pct,
        "wow_rev_label": wow_rev_label,
        "log_count": stats["log_count"],
        "top_log_label": top_log_label,
        "habit_rate": stats["habit_rate"],
        "habit_delta_label": habit_delta_label,
        "perfect_days": stats["perfect_days"],
        "active_days": stats["active_days"],
        "best_habit_label": stats["best_habit_label"],
        "weakest_habit_label": stats["weakest_habit_label"],
        "projected_date_label": metrics.projected_date_label,
        "projection_status": metrics.projection_status,
        "next_stone_label": next_stone_label,
        "crm_summary": crm_stats["summary_label"],
        "crm_stats": crm_stats,
        "win_note": saved_note.win_note,
        "focus_note": saved_note.focus_note,
        "markdown_text": "\n".join(md_lines),
    }
