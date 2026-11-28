from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Optional

from goal_tracker.models import (
    CountdownSnapshot,
    GoalState,
    IncomeEntry,
    ProgressMetrics,
    compute_countdown,
    compute_progress,
    format_currency,
    parse_currency,
    parse_target_date,
)
from goal_tracker.storage import GoalStorage


@dataclass(frozen=True)
class DashboardViewModel:
    """Display-ready snapshot consumed by the GTK UI."""

    title: str
    target_subtitle: str
    status_label: str
    status_kind: str  # "active", "reached", "expired"
    countdown: CountdownSnapshot
    metrics: ProgressMetrics
    entries_newest_first: list[IncomeEntry]


class GoalController:
    """Coordinates user actions, validation, and persistence independently of GTK."""

    def __init__(self, storage: Optional[GoalStorage] = None) -> None:
        self.storage = storage or GoalStorage()
        self.state: GoalState = self.storage.load()

    def get_view_model(self, now: Optional[datetime] = None) -> DashboardViewModel:
        countdown = compute_countdown(self.state.target_date, now=now)
        metrics = compute_progress(self.state, countdown)
        target_dt = parse_target_date(self.state.target_date)
        subtitle = f"Target: {format_currency(self.state.target_amount)} by {target_dt.strftime('%b %d, %Y')}"

        if metrics.is_goal_reached:
            status_label = "Goal Reached!"
            status_kind = "reached"
        elif countdown.is_expired:
            status_label = "Deadline Reached"
            status_kind = "expired"
        else:
            status_label = "Countdown Active"
            status_kind = "active"

        return DashboardViewModel(
            title=self.state.title,
            target_subtitle=subtitle,
            status_label=status_label,
            status_kind=status_kind,
            countdown=countdown,
            metrics=metrics,
            entries_newest_first=list(reversed(self.state.entries)),
        )

    def add_income_from_text(self, amount_text: str, note_text: str = "") -> IncomeEntry:
        amount = parse_currency(amount_text)
        entry = self.state.add_income(amount, note=note_text)
        self.storage.save(self.state)
        return entry

    def set_total_from_text(self, total_text: str, note_text: str = "") -> Optional[IncomeEntry]:
        new_total = parse_currency(total_text)
        entry = self.state.set_total(new_total, note=note_text or "Manual total adjustment")
        if entry is not None:
            self.storage.save(self.state)
        return entry

    def update_goal_from_text(self, title_text: str, target_amount_text: str, target_date_text: str) -> None:
        amount = parse_currency(target_amount_text)
        parse_target_date(target_date_text)
        self.state.update_goal(title_text, amount, target_date_text.strip())
        self.storage.save(self.state)

    def delete_entry(self, entry_id: str) -> bool:
        removed = self.state.delete_entry(entry_id)
        if removed:
            self.storage.save(self.state)
        return removed
