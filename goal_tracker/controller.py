from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Optional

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


def _format_entry_timestamp(raw_ts: str) -> str:
    try:
        dt = datetime.fromisoformat(raw_ts)
        return dt.strftime("%b %d, %Y · %I:%M %p")
    except ValueError:
        return raw_ts


@dataclass(frozen=True)
class DashboardViewModel:
    """Display-ready snapshot consumed by the UI."""

    title: str
    target_subtitle: str
    status_label: str
    status_kind: str  # "active", "reached", "expired"
    countdown: CountdownSnapshot
    metrics: ProgressMetrics
    entries_newest_first: list[IncomeEntry]


class GoalController:
    """Coordinates user actions, validation, and persistence independently of UI toolkit."""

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

    def to_web_payload(self, now: Optional[datetime] = None) -> dict[str, Any]:
        """Serialize the full dashboard view model for the WebKit2 frontend."""
        vm = self.get_view_model(now=now)
        target_dt = parse_target_date(self.state.target_date)
        return {
            "title": vm.title,
            "target_subtitle": vm.target_subtitle,
            "target_date_badge": f"{target_dt.strftime('%b %d, %Y')} · 00:00",
            "raw_target_date": self.state.target_date,
            "raw_target_amount": f"{self.state.target_amount:,.0f}"
            if float(self.state.target_amount).is_integer()
            else f"{self.state.target_amount:,.2f}",
            "status_label": vm.status_label,
            "status_kind": vm.status_kind,
            "countdown": {
                "days": vm.countdown.days,
                "hours": vm.countdown.hours,
                "minutes": vm.countdown.minutes,
                "seconds": vm.countdown.seconds,
                "is_expired": vm.countdown.is_expired,
                "summary_text": vm.countdown.summary_text,
            },
            "metrics": {
                "percentage": vm.metrics.percentage,
                "clamped_fraction": vm.metrics.clamped_fraction,
                "formatted_current": format_currency(vm.metrics.current_total),
                "formatted_target": format_currency(vm.metrics.target_amount),
                "formatted_remaining": format_currency(vm.metrics.remaining_amount),
                "formatted_per_day": format_currency(vm.metrics.needed_per_day),
                "formatted_per_week": format_currency(vm.metrics.needed_per_week),
                "formatted_per_month": format_currency(vm.metrics.needed_per_month),
                "is_goal_reached": vm.metrics.is_goal_reached,
            },
            "entries": [
                {
                    "id": entry.id,
                    "note": entry.note,
                    "formatted_time": _format_entry_timestamp(entry.timestamp),
                    "formatted_amount": f"{'+' if entry.amount >= 0 else ''}{format_currency(entry.amount)}",
                    "is_positive": entry.amount >= 0,
                }
                for entry in vm.entries_newest_first
            ],
        }

    def handle_bridge_action(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Handle a JSON command sent from the WebKit2 frontend."""
        action = str(payload.get("action") or "")

        if action == "ready":
            return {"ok": True, "render": True, "quiet": True}

        if action == "add_income":
            try:
                entry = self.add_income_from_text(
                    str(payload.get("amount", "")),
                    str(payload.get("note", "")),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "inline", "message": str(exc), "render": False}
            return {
                "ok": True,
                "scope": "inline",
                "clear_inputs": True,
                "message": f"Added {format_currency(entry.amount)} to your progress!",
                "render": True,
            }

        if action == "set_total":
            try:
                entry = self.set_total_from_text(
                    str(payload.get("amount", "")),
                    str(payload.get("note", "")),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "inline", "message": str(exc), "render": False}
            msg = (
                "Total is already at that amount."
                if entry is None
                else f"Updated total to {format_currency(self.state.current_total)}."
            )
            return {
                "ok": True,
                "scope": "inline",
                "clear_inputs": True,
                "message": msg,
                "render": True,
            }

        if action == "update_goal":
            try:
                self.update_goal_from_text(
                    str(payload.get("title", "")),
                    str(payload.get("target_amount", "")),
                    str(payload.get("target_date", "")),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "modal", "message": str(exc), "render": False}
            return {
                "ok": True,
                "scope": "modal",
                "message": "Target goal updated.",
                "render": True,
            }

        if action == "delete_entry":
            removed = self.delete_entry(str(payload.get("id", "")))
            return {
                "ok": removed,
                "scope": "inline",
                "message": "Removed entry from log." if removed else "Entry not found.",
                "render": removed,
            }

        return {"ok": False, "scope": "inline", "message": f"Unknown action: {action}", "render": False}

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
