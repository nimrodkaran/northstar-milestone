from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time
from typing import Any, Callable, Optional

from goal_tracker.autostart import AutostartManager
from goal_tracker.habit_storage import HabitStorage
from goal_tracker.habits import HabitState, compute_habit_revenue_correlation, compute_habits_dashboard
from goal_tracker.recap import ReviewState, ReviewStorage, compute_weekly_recap
from goal_tracker.net_worth import NetWorthState, NetWorthStorage, compute_net_worth_dashboard
from goal_tracker.crm import (
    CRMState,
    CRMStorage,
    DailyTargets,
    build_crm_sunday_nudge,
    compute_crm_dashboard,
    export_prospects_csv,
    preview_csv_import,
)
from goal_tracker.widget import WidgetConfig, WidgetStorage
from goal_tracker.reminders import (
    ReminderConfig,
    ReminderStorage,
    build_nudge_message,
    parse_hhmm,
    send_desktop_notification,
    should_send_nudge,
)
from goal_tracker.models import (
    CountdownSnapshot,
    GoalState,
    IncomeEntry,
    ProgressMetrics,
    compute_countdown,
    compute_gamification,
    compute_progress,
    compute_roadmap,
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

    def __init__(
        self,
        storage: Optional[GoalStorage] = None,
        habit_storage: Optional[HabitStorage] = None,
        autostart: Optional[AutostartManager] = None,
        reminder_storage: Optional[ReminderStorage] = None,
        review_storage: Optional[ReviewStorage] = None,
        widget_storage: Optional[WidgetStorage] = None,
        net_worth_storage: Optional[NetWorthStorage] = None,
        crm_storage: Optional[CRMStorage] = None,
        notify_fn: Optional[Callable[[str, str], bool]] = None,
    ) -> None:
        self.storage = storage or GoalStorage()
        if habit_storage is not None:
            self.habit_storage = habit_storage
        elif storage is not None:
            self.habit_storage = HabitStorage(storage.path.with_name("habits.json"))
        else:
            self.habit_storage = HabitStorage()

        if autostart is not None:
            self.autostart = autostart
        elif storage is not None:
            self.autostart = AutostartManager(desktop_path=storage.path.with_name("autostart.desktop"))
        else:
            self.autostart = AutostartManager()

        if reminder_storage is not None:
            self.reminder_storage = reminder_storage
        elif storage is not None:
            self.reminder_storage = ReminderStorage(storage.path.with_name("reminders.json"))
        else:
            self.reminder_storage = ReminderStorage()

        if review_storage is not None:
            self.review_storage = review_storage
        elif storage is not None:
            self.review_storage = ReviewStorage(storage.path.with_name("reviews.json"))
        else:
            self.review_storage = ReviewStorage()

        if widget_storage is not None:
            self.widget_storage = widget_storage
        elif storage is not None:
            self.widget_storage = WidgetStorage(storage.path.with_name("widget.json"))
        else:
            self.widget_storage = WidgetStorage()

        if net_worth_storage is not None:
            self.net_worth_storage = net_worth_storage
        elif storage is not None:
            self.net_worth_storage = NetWorthStorage(storage.path.with_name("net_worth.json"))
        else:
            self.net_worth_storage = NetWorthStorage()

        if crm_storage is not None:
            self.crm_storage = crm_storage
        elif storage is not None:
            self.crm_storage = CRMStorage(storage.path.with_name("crm.json"))
        else:
            self.crm_storage = CRMStorage()

        self.notify_fn: Callable[[str, str], bool] = notify_fn or send_desktop_notification
        self.state: GoalState = self.storage.load()
        if not self.state.stones_initialized:
            self.state.auto_generate_stepping_stones()
            self.storage.save(self.state)
        self.habit_state: HabitState = self.habit_storage.load()
        self.reminder_config: ReminderConfig = self.reminder_storage.load()
        self.review_state: ReviewState = self.review_storage.load()
        self.widget_config: WidgetConfig = self.widget_storage.load()
        self.net_worth_state: NetWorthState = self.net_worth_storage.load()
        self.crm_state: CRMState = self.crm_storage.load()
        self.crm_date_range: str = "all_time"
        self.crm_custom_start: str = ""
        self.crm_custom_end: str = ""
        self.crm_trend_granularity: str = "weekly"
        self.crm_report_week_offset: int = 0

    def get_view_model(self, now: Optional[datetime] = None) -> DashboardViewModel:
        countdown = compute_countdown(self.state.target_date, now=now)
        metrics = compute_progress(self.state, countdown, now=now)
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
        gam = compute_gamification(self.state, vm.metrics, now=now)
        ref_today = now.date() if now is not None else date.today()
        habits_dash = compute_habits_dashboard(self.habit_state, today=ref_today)
        habit_correlation = compute_habit_revenue_correlation(self.habit_state, self.state, today=ref_today)
        nw_dash = compute_net_worth_dashboard(self.net_worth_state, self.state, now=now)
        crm_dash = compute_crm_dashboard(
            self.crm_state,
            date_range=self.crm_date_range,
            custom_start=self.crm_custom_start,
            custom_end=self.crm_custom_end,
            trend_granularity=self.crm_trend_granularity,
            report_week_offset=self.crm_report_week_offset,
            now=now,
        )
        target_dt = parse_target_date(self.state.target_date)

        if nw_dash["is_goal_reached"]:
            primary_status_label = "Goal Reached!"
            primary_status_kind = "reached"
        elif vm.countdown.is_expired:
            primary_status_label = "Deadline Reached"
            primary_status_kind = "expired"
        else:
            primary_status_label = "Countdown Active"
            primary_status_kind = "active"

        return {
            "title": vm.title,
            "target_subtitle": vm.target_subtitle,
            "target_date_badge": target_dt.strftime("%b %d, %Y"),
            "raw_target_date": self.state.target_date,
            "raw_target_amount": f"{self.state.target_amount:,.0f}"
            if float(self.state.target_amount).is_integer()
            else f"{self.state.target_amount:,.2f}",
            "status_label": primary_status_label,
            "status_kind": primary_status_kind,
            "countdown": {
                "days": vm.countdown.days,
                "hours": vm.countdown.hours,
                "minutes": vm.countdown.minutes,
                "seconds": vm.countdown.seconds,
                "is_expired": vm.countdown.is_expired,
                "summary_text": vm.countdown.summary_text,
                "target_epoch_ms": int(datetime.combine(target_dt, time.min).timestamp() * 1000),
            },
            "metrics": {
                "current_total": vm.metrics.current_total,
                "percentage": vm.metrics.percentage,
                "clamped_fraction": vm.metrics.clamped_fraction,
                "formatted_current": format_currency(vm.metrics.current_total),
                "formatted_target": format_currency(vm.metrics.target_amount),
                "formatted_remaining": format_currency(vm.metrics.remaining_amount),
                "formatted_per_day": format_currency(vm.metrics.needed_per_day),
                "formatted_per_week": format_currency(vm.metrics.needed_per_week),
                "formatted_per_month": format_currency(vm.metrics.needed_per_month),
                "is_goal_reached": vm.metrics.is_goal_reached,
                "formatted_month_earned": format_currency(vm.metrics.month_earned),
                "formatted_month_quota": format_currency(vm.metrics.month_quota),
                "month_pct": vm.metrics.month_pct,
                "projected_date_label": vm.metrics.projected_date_label,
                "projected_subtext": vm.metrics.projected_subtext,
                "projection_status": vm.metrics.projection_status,
            },
            "gamification": {
                "level": gam.level,
                "rank_name": gam.rank_name,
                "rank_color": gam.rank_color,
                "next_rank_name": gam.next_rank_name,
                "formatted_to_next": format_currency(gam.amount_to_next_rank),
                "rank_progress_fraction": gam.rank_progress_fraction,
                "streak_days": gam.streak_days,
                "total_logs": gam.total_logs,
                "time_elapsed_pct": gam.time_elapsed_pct,
                "pace_delta_pct": gam.pace_delta_pct,
                "badges": [
                    {
                        "id": b.id,
                        "name": b.name,
                        "description": b.description,
                        "unlocked": b.unlocked,
                    }
                    for b in gam.badges
                ],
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
            "habits": habits_dash,
            "habit_correlation": habit_correlation,
            "roadmap": compute_roadmap(self.state, now=now),
            "weekly_recap": {
                "this_week": compute_weekly_recap(
                    self.state, self.habit_state, self.review_state, week_offset=0, now=now
                ),
                "last_week": compute_weekly_recap(
                    self.state, self.habit_state, self.review_state, week_offset=-1, now=now
                ),
            },
            "autostart_enabled": self.autostart.is_enabled(),
            "widget": self.widget_config.to_dict(),
            "net_worth": nw_dash,
            "crm": crm_dash,
            "reminder": {
                "enabled": self.reminder_config.enabled,
                "time_hhmm": self.reminder_config.time_hhmm,
            },
        }

    def _snapshot_gamification(self):
        vm = self.get_view_model()
        return compute_gamification(self.state, vm.metrics)

    def _crossed_stone_titles(self, before_total: float, after_total: float) -> list[str]:
        if after_total <= before_total:
            return []
        ordered = sorted(
            self.state.stepping_stones,
            key=lambda stone: (stone.amount, stone.target_date, stone.title.lower()),
        )
        return [
            stone.title
            for stone in ordered
            if before_total < stone.amount <= after_total
        ]

    def handle_bridge_action(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Handle a JSON command sent from the WebKit2 frontend."""
        action = str(payload.get("action") or "")

        if action == "ready":
            return {"ok": True, "render": True, "quiet": True}

        if action == "add_income":
            before = self._snapshot_gamification()
            before_total = self.state.current_total
            try:
                entry = self.add_income_from_text(
                    str(payload.get("amount", "")),
                    str(payload.get("note", "")),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "inline", "message": str(exc), "render": False}
            add_to_cash = bool(payload.get("add_to_cash"))
            cash_asset_name = ""
            if add_to_cash and entry.amount > 0:
                cash_item = self.net_worth_state.deposit_cash(entry.amount)
                entry.added_to_cash = True
                entry.cash_asset_id = cash_item.id
                self.storage.save(self.state)
                self.net_worth_storage.save(self.net_worth_state)
                cash_asset_name = cash_item.name
            after = self._snapshot_gamification()
            unlocked = [
                b.name
                for b_before, b in zip(before.badges, after.badges)
                if b.unlocked and not b_before.unlocked
            ]
            crossed_stones = self._crossed_stone_titles(before_total, self.state.current_total)
            msg = (
                f"+{format_currency(entry.amount)} logged & added to {cash_asset_name}!"
                if cash_asset_name
                else f"+{format_currency(entry.amount)} XP logged!"
            )
            return {
                "ok": True,
                "scope": "inline",
                "clear_inputs": True,
                "message": msg,
                "celebrate": True,
                "delta_formatted": f"+{format_currency(entry.amount)}",
                "leveled_up": after.level > before.level,
                "new_level": after.level,
                "new_rank": after.rank_name,
                "unlocked_badges": unlocked,
                "crossed_stones": crossed_stones,
                "render": True,
            }

        if action == "set_total":
            before = self._snapshot_gamification()
            before_total = self.state.current_total
            try:
                entry = self.set_total_from_text(
                    str(payload.get("amount", "")),
                    str(payload.get("note", "")),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "inline", "message": str(exc), "render": False}
            after = self._snapshot_gamification()
            unlocked = [
                b.name
                for b_before, b in zip(before.badges, after.badges)
                if b.unlocked and not b_before.unlocked
            ]
            crossed_stones = self._crossed_stone_titles(before_total, self.state.current_total)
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
                "celebrate": entry is not None and entry.amount > 0,
                "delta_formatted": f"+{format_currency(entry.amount)}" if entry and entry.amount > 0 else "",
                "leveled_up": after.level > before.level,
                "new_level": after.level,
                "new_rank": after.rank_name,
                "unlocked_badges": unlocked,
                "crossed_stones": crossed_stones,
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

        if action == "undo_last":
            if not self.state.entries:
                return {"ok": False, "scope": "inline", "message": "No entries to undo.", "render": False}
            last_entry = self.state.entries.pop()
            self._revert_linked_cash([last_entry])
            self.storage.save(self.state)
            return {
                "ok": True,
                "scope": "inline",
                "message": f"Undid {format_currency(last_entry.amount)} ({last_entry.note}).",
                "render": True,
            }

        if action == "clear_entries":
            if not self.state.entries:
                return {"ok": False, "scope": "inline", "message": "Log is already empty.", "render": False}
            removed_entries = list(self.state.entries)
            count = len(removed_entries)
            self.state.entries.clear()
            self._revert_linked_cash(removed_entries)
            self.storage.save(self.state)
            return {
                "ok": True,
                "scope": "inline",
                "message": f"Cleared {count} log entr{'y' if count == 1 else 'ies'}.",
                "render": True,
            }

        if action == "habit_add":
            try:
                raw_target = str(payload.get("target_count", "1")).strip() or "1"
                try:
                    target_val = int(raw_target)
                except ValueError as exc:
                    raise ValueError("Daily target must be a whole number.") from exc
                habit = self.habit_state.add_habit(
                    str(payload.get("name", "")),
                    category=str(payload.get("category", "")),
                    cadence=str(payload.get("cadence") or "daily"),
                    habit_type=str(payload.get("habit_type") or "check"),
                    target_count=target_val,
                    unit=str(payload.get("unit", "")),
                    revenue_linked=bool(payload.get("revenue_linked", False)),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "habit_inline", "message": str(exc), "render": False}
            self.habit_storage.save(self.habit_state)
            return {
                "ok": True,
                "scope": "habit_inline",
                "clear_habit_inputs": True,
                "message": f"Added habit '{habit.name}'.",
                "render": True,
            }

        if action == "habit_update":
            try:
                raw_target = str(payload.get("target_count", "1")).strip() or "1"
                try:
                    target_val = int(raw_target)
                except ValueError as exc:
                    raise ValueError("Daily target must be a whole number.") from exc
                habit = self.habit_state.update_habit(
                    str(payload.get("id", "")),
                    str(payload.get("name", "")),
                    category=str(payload.get("category", "")),
                    cadence=str(payload.get("cadence") or "daily"),
                    habit_type=str(payload.get("habit_type") or "check"),
                    target_count=target_val,
                    unit=str(payload.get("unit", "")),
                    revenue_linked=bool(payload.get("revenue_linked", False)),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "habit_modal", "message": str(exc), "render": False}
            self.habit_storage.save(self.habit_state)
            return {
                "ok": True,
                "scope": "habit_modal",
                "message": f"Updated '{habit.name}'.",
                "render": True,
            }

        if action == "habit_delete":
            removed = self.habit_state.delete_habit(str(payload.get("id", "")))
            if removed:
                self.habit_storage.save(self.habit_state)
            return {
                "ok": removed,
                "scope": "habit_inline",
                "message": "Habit removed." if removed else "Habit not found.",
                "render": removed,
            }

        if action == "habit_toggle":
            day_str = str(payload.get("date", ""))
            try:
                completed = self.habit_state.toggle_completion(
                    str(payload.get("id", "")),
                    day_str,
                )
            except ValueError as exc:
                return {"ok": False, "scope": "habit_inline", "message": str(exc), "render": False}
            self.habit_storage.save(self.habit_state)
            dash = compute_habits_dashboard(self.habit_state)
            day_complete = (
                day_str == date.today().isoformat()
                and completed
                and dash["today_scheduled_count"] > 0
                and dash["today_completed_count"] == dash["today_scheduled_count"]
            )
            return {
                "ok": True,
                "scope": "habit_toggle",
                "completed": completed,
                "day_complete": day_complete,
                "render": True,
                "quiet": False,
            }

        if action == "habit_increment":
            habit_id = str(payload.get("id", ""))
            day_str = str(payload.get("date", ""))
            try:
                delta = int(payload.get("delta", 1))
                habit = self.habit_state.get_habit(habit_id)
                was_completed = habit.is_completed_on(date.fromisoformat(day_str))
                new_val = self.habit_state.increment_count(habit_id, day_str, delta)
                now_completed = habit.is_completed_on(date.fromisoformat(day_str))
            except ValueError as exc:
                return {"ok": False, "scope": "habit_inline", "message": str(exc), "render": False}
            self.habit_storage.save(self.habit_state)
            dash = compute_habits_dashboard(self.habit_state)
            day_complete = (
                day_str == date.today().isoformat()
                and now_completed
                and not was_completed
                and dash["today_scheduled_count"] > 0
                and dash["today_completed_count"] == dash["today_scheduled_count"]
            )
            return {
                "ok": True,
                "scope": "habit_toggle",
                "completed": delta > 0 and new_val > 0,
                "day_complete": day_complete,
                "render": True,
                "quiet": False,
            }

        if action == "habit_set_count":
            habit_id = str(payload.get("id", ""))
            day_str = str(payload.get("date", ""))
            try:
                raw_count = str(payload.get("count", "0")).strip()
                try:
                    count_val = int(raw_count)
                except ValueError as exc:
                    raise ValueError("Count must be a whole number.") from exc
                habit = self.habit_state.get_habit(habit_id)
                was_completed = habit.is_completed_on(date.fromisoformat(day_str))
                new_val = self.habit_state.set_count(habit_id, day_str, count_val)
                now_completed = habit.is_completed_on(date.fromisoformat(day_str))
            except ValueError as exc:
                return {"ok": False, "scope": "habit_inline", "message": str(exc), "render": False}
            self.habit_storage.save(self.habit_state)
            dash = compute_habits_dashboard(self.habit_state)
            day_complete = (
                day_str == date.today().isoformat()
                and now_completed
                and not was_completed
                and dash["today_scheduled_count"] > 0
                and dash["today_completed_count"] == dash["today_scheduled_count"]
            )
            return {
                "ok": True,
                "scope": "habit_toggle",
                "completed": now_completed and not was_completed,
                "day_complete": day_complete,
                "render": True,
                "quiet": False,
            }

        if action == "toggle_autostart":
            desired = payload.get("enabled")
            next_state = (not self.autostart.is_enabled()) if desired is None else bool(desired)
            actual = self.autostart.set_enabled(next_state)
            return {
                "ok": True,
                "scope": "autostart",
                "enabled": actual,
                "message": "Launch at Login enabled." if actual else "Launch at Login disabled.",
                "render": True,
                "quiet": False,
            }

        if action == "reminder_update":
            try:
                enabled = bool(payload.get("enabled", self.reminder_config.enabled))
                time_hhmm = str(payload.get("time_hhmm", self.reminder_config.time_hhmm))
                hour, minute = parse_hhmm(time_hhmm)
                self.reminder_config.enabled = enabled
                self.reminder_config.time_hhmm = f"{hour:02d}:{minute:02d}"
            except ValueError as exc:
                return {"ok": False, "scope": "habit_inline", "message": str(exc), "render": False}
            self.reminder_storage.save(self.reminder_config)
            return {
                "ok": True,
                "scope": "reminder",
                "message": f"Daily nudge {'enabled' if enabled else 'paused'} for {self.reminder_config.time_hhmm}.",
                "render": True,
                "quiet": False,
            }

        if action == "reminder_test":
            msg = build_nudge_message(self.habit_state, date.today())
            if msg is None:
                title = "End-of-Day Habit Check-In"
                body = "All scheduled habits are complete today — reminders are working!"
            else:
                title, body = msg
            sent = self.notify_fn(title, body)
            return {
                "ok": sent,
                "scope": "habit_inline",
                "message": "Sent desktop notification!" if sent else "Could not reach desktop notification service.",
                "render": False,
            }

        if action == "stone_add":
            try:
                amount = parse_currency(str(payload.get("amount", "")))
                stone = self.state.add_stepping_stone(
                    str(payload.get("title", "")),
                    amount,
                    str(payload.get("target_date", "")),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "stone_modal", "message": str(exc), "render": False}
            self.storage.save(self.state)
            return {
                "ok": True,
                "scope": "stone_modal",
                "reset_stone_form": True,
                "message": f"Added milestone {stone.title} ({format_currency(stone.amount)}).",
                "render": True,
            }

        if action == "stone_update":
            try:
                amount = parse_currency(str(payload.get("amount", "")))
                stone = self.state.update_stepping_stone(
                    str(payload.get("id", "")),
                    str(payload.get("title", "")),
                    amount,
                    str(payload.get("target_date", "")),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "stone_modal", "message": str(exc), "render": False}
            self.storage.save(self.state)
            return {
                "ok": True,
                "scope": "stone_modal",
                "reset_stone_form": True,
                "message": f"Updated milestone {stone.title}.",
                "render": True,
            }

        if action == "stone_delete":
            removed = self.state.delete_stepping_stone(str(payload.get("id", "")))
            if removed:
                self.storage.save(self.state)
            return {
                "ok": removed,
                "scope": "stone_modal",
                "message": "Removed milestone." if removed else "Milestone not found.",
                "render": removed,
            }

        if action == "stone_auto_plan":
            stones = self.state.auto_generate_stepping_stones()
            self.storage.save(self.state)
            return {
                "ok": True,
                "scope": "stone_modal",
                "reset_stone_form": True,
                "message": f"Generated {len(stones)} proportional milestones.",
                "render": True,
            }

        if action == "recap_save_note":
            try:
                self.review_state.set_note(
                    str(payload.get("week_key", "")),
                    str(payload.get("win_note", "")),
                    str(payload.get("focus_note", "")),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "recap_modal", "message": str(exc), "render": False}
            self.review_storage.save(self.review_state)
            return {
                "ok": True,
                "scope": "recap_modal",
                "message": "Saved weekly founder reflection.",
                "render": True,
            }

        if action == "toggle_widget":
            target_enabled = (
                bool(payload["enabled"])
                if "enabled" in payload
                else not self.widget_config.enabled
            )
            self.widget_config.enabled = target_enabled
            self.widget_storage.save(self.widget_config)
            return {
                "ok": True,
                "scope": "widget",
                "enabled": target_enabled,
                "render": True,
                "quiet": True,
            }

        if action == "nw_add_asset":
            try:
                value = parse_currency(str(payload.get("value", "")))
                item = self.net_worth_state.add_asset(
                    str(payload.get("name", "")),
                    str(payload.get("category", "")),
                    value,
                    description=str(payload.get("description", "")),
                    updated_at=str(payload.get("updated_at") or ""),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "nw_modal", "message": str(exc), "render": False}
            self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": True,
                "scope": "nw_modal",
                "message": f"Added asset '{item.name}' ({format_currency(item.value)}).",
                "render": True,
            }

        if action == "nw_update_asset":
            try:
                value = parse_currency(str(payload.get("value", "")))
                item = self.net_worth_state.update_asset(
                    str(payload.get("id", "")),
                    str(payload.get("name", "")),
                    str(payload.get("category", "")),
                    value,
                    description=str(payload.get("description", "")),
                    updated_at=str(payload.get("updated_at") or ""),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "nw_modal", "message": str(exc), "render": False}
            self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": True,
                "scope": "nw_modal",
                "message": f"Updated asset '{item.name}'.",
                "render": True,
            }

        if action == "nw_delete_asset":
            removed = self.net_worth_state.delete_asset(str(payload.get("id", "")))
            if removed:
                self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": removed,
                "scope": "nw_inline",
                "message": "Asset removed." if removed else "Asset not found.",
                "render": removed,
            }

        if action == "nw_add_liability":
            try:
                amount = parse_currency(str(payload.get("amount", "")))
                item = self.net_worth_state.add_liability(
                    str(payload.get("name", "")),
                    str(payload.get("category", "")),
                    amount,
                    description=str(payload.get("description", "")),
                    updated_at=str(payload.get("updated_at") or ""),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "nw_modal", "message": str(exc), "render": False}
            self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": True,
                "scope": "nw_modal",
                "message": f"Added liability '{item.name}' ({format_currency(item.amount)}).",
                "render": True,
            }

        if action == "nw_update_liability":
            try:
                amount = parse_currency(str(payload.get("amount", "")))
                item = self.net_worth_state.update_liability(
                    str(payload.get("id", "")),
                    str(payload.get("name", "")),
                    str(payload.get("category", "")),
                    amount,
                    description=str(payload.get("description", "")),
                    updated_at=str(payload.get("updated_at") or ""),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "nw_modal", "message": str(exc), "render": False}
            self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": True,
                "scope": "nw_modal",
                "message": f"Updated liability '{item.name}'.",
                "render": True,
            }

        if action == "nw_delete_liability":
            removed = self.net_worth_state.delete_liability(str(payload.get("id", "")))
            if removed:
                self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": removed,
                "scope": "nw_inline",
                "message": "Liability removed." if removed else "Liability not found.",
                "render": removed,
            }

        if action == "nw_create_snapshot":
            try:
                raw_date = str(payload.get("date") or "").strip()
                snap_day = parse_target_date(raw_date) if raw_date else None
                snap = self.net_worth_state.create_snapshot(snapshot_date=snap_day)
            except ValueError as exc:
                return {"ok": False, "scope": "nw_inline", "message": str(exc), "render": False}
            self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": True,
                "scope": "nw_snapshot",
                "message": f"Recorded {snap.month_key} snapshot ({format_currency(snap.net_worth)}).",
                "snap_net_worth": format_currency(snap.net_worth),
                "render": True,
            }

        if action == "nw_delete_snapshot":
            removed = self.net_worth_state.delete_snapshot(str(payload.get("month_key") or ""))
            if removed is None:
                return {"ok": False, "scope": "nw_inline", "message": "Snapshot not found.", "render": False}
            self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": True,
                "scope": "nw_inline",
                "message": f"Undid {removed.month_key} snapshot ({format_currency(removed.net_worth)}).",
                "render": True,
            }

        if action == "crm_set_filters":
            if "date_range" in payload:
                self.crm_date_range = str(payload.get("date_range") or "all_time")
            if "custom_start" in payload:
                self.crm_custom_start = str(payload.get("custom_start") or "").strip()
            if "custom_end" in payload:
                self.crm_custom_end = str(payload.get("custom_end") or "").strip()
            if "trend_granularity" in payload:
                self.crm_trend_granularity = str(payload.get("trend_granularity") or "weekly")
            if "report_week_offset" in payload:
                try:
                    self.crm_report_week_offset = max(-52, min(4, int(payload.get("report_week_offset", 0))))
                except (TypeError, ValueError):
                    pass
            return {"ok": True, "scope": "crm_nav", "message": "", "render": True, "quiet": True}

        if action == "crm_add_prospect":
            data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
            try:
                p = self.crm_state.add_prospect(dict(data), allow_duplicate=bool(payload.get("allow_duplicate")))
            except ValueError as exc:
                return {"ok": False, "scope": str(payload.get("scope") or "crm_modal"), "message": str(exc), "render": False}
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": str(payload.get("scope") or "crm_modal"),
                "message": f"Added prospect '{p.company_name}'.",
                "prospect_id": p.id,
                "render": True,
            }

        if action == "crm_update_prospect":
            pid = str(payload.get("id") or "")
            data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
            try:
                p = self.crm_state.update_prospect(pid, dict(data))
            except ValueError as exc:
                return {"ok": False, "scope": str(payload.get("scope") or "crm_detail"), "message": str(exc), "render": False}
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": str(payload.get("scope") or "crm_detail"),
                "message": f"Updated '{p.company_name}'.",
                "render": True,
            }

        if action == "crm_delete_prospect":
            pid = str(payload.get("id") or "")
            removed = self.crm_state.delete_prospect(pid)
            if removed:
                self.crm_storage.save(self.crm_state)
            return {
                "ok": removed,
                "scope": "crm_inline",
                "message": "Prospect deleted." if removed else "Prospect not found.",
                "deleted_id": pid if removed else "",
                "render": removed,
            }

        if action == "crm_change_stage":
            pid = str(payload.get("id") or "")
            stage = str(payload.get("stage") or "")
            note = str(payload.get("note") or "")
            try:
                p = self.crm_state.change_stage(pid, stage, note=note)
            except ValueError as exc:
                return {"ok": False, "scope": "crm_inline", "message": str(exc), "render": False}
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": "crm_inline",
                "message": f"Moved '{p.company_name}' to {p.pipeline_stage}.",
                "render": True,
            }

        if action == "crm_mark_won":
            pid = str(payload.get("id") or "")
            deal_data = payload.get("deal") if isinstance(payload.get("deal"), dict) else {}
            try:
                p = self.crm_state.mark_won(pid, deal_data)
            except ValueError as exc:
                return {"ok": False, "scope": "crm_won_modal", "message": str(exc), "render": False}
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": "crm_won_modal",
                "message": f"Marked '{p.company_name}' as Won ({p.deal.client_type if p.deal else 'Paying'})!",
                "company_name": p.company_name,
                "render": True,
            }

        if action == "crm_log_activity":
            pid = str(payload.get("prospect_id") or "")
            try:
                act = self.crm_state.log_activity(
                    prospect_id=pid,
                    activity_type=str(payload.get("activity_type") or "Other"),
                    channel=str(payload.get("channel") or ""),
                    notes=str(payload.get("notes") or ""),
                    outcome=str(payload.get("outcome") or "Sent"),
                    next_action=str(payload.get("next_action") or ""),
                    next_followup_date=str(payload.get("next_followup_date") or ""),
                    timestamp=str(payload.get("timestamp") or ""),
                )
                new_stage = str(payload.get("new_stage") or "").strip()
                if new_stage:
                    self.crm_state.change_stage(pid, new_stage, note=f"Via {act.activity_type}")
            except ValueError as exc:
                return {"ok": False, "scope": str(payload.get("scope") or "crm_inline"), "message": str(exc), "render": False}
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": str(payload.get("scope") or "crm_inline"),
                "message": f"Logged {act.activity_type} ({act.outcome}).",
                "render": True,
            }

        if action == "crm_complete_followup":
            pid = str(payload.get("prospect_id") or "")
            try:
                self.crm_state.complete_followup(
                    prospect_id=pid,
                    notes=str(payload.get("notes") or ""),
                    next_followup_date=str(payload.get("next_followup_date") or ""),
                    next_action=str(payload.get("next_action") or ""),
                    new_stage=str(payload.get("new_stage") or ""),
                )
            except ValueError as exc:
                return {"ok": False, "scope": "crm_inline", "message": str(exc), "render": False}
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": "crm_inline",
                "message": "Follow-up completed & logged to timeline.",
                "render": True,
            }

        if action == "crm_reschedule_followup":
            pid = str(payload.get("prospect_id") or "")
            try:
                p = self.crm_state.update_prospect(
                    pid,
                    {
                        "next_followup_date": str(payload.get("next_followup_date") or ""),
                        "next_action": str(payload.get("next_action") or ""),
                    },
                )
            except ValueError as exc:
                return {"ok": False, "scope": "crm_inline", "message": str(exc), "render": False}
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": "crm_inline",
                "message": f"Rescheduled follow-up for '{p.company_name}'.",
                "render": True,
            }

        if action == "crm_bulk_action":
            ids = [str(x) for x in (payload.get("ids") or [])]
            op = str(payload.get("bulk_op") or "")
            val = str(payload.get("value") or "")
            if not ids:
                return {"ok": False, "scope": "crm_inline", "message": "Select at least one prospect.", "render": False}
            changed = 0
            try:
                for pid in ids:
                    if op == "delete":
                        if self.crm_state.delete_prospect(pid):
                            changed += 1
                    elif op == "stage":
                        self.crm_state.change_stage(pid, val, note="Bulk stage update")
                        changed += 1
                    elif op == "status":
                        self.crm_state.update_prospect(pid, {"lead_status": val})
                        changed += 1
            except ValueError as exc:
                return {"ok": False, "scope": "crm_inline", "message": str(exc), "render": False}
            if changed:
                self.crm_storage.save(self.crm_state)
            return {
                "ok": changed > 0,
                "scope": "crm_inline",
                "message": f"Updated {changed} prospect{'s' if changed != 1 else ''}.",
                "render": changed > 0,
            }

        if action == "crm_update_targets":
            try:
                self.crm_state.daily_targets = DailyTargets.from_dict(payload.get("targets") or {})
            except ValueError as exc:
                return {"ok": False, "scope": "crm_targets", "message": str(exc), "render": False}
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": "crm_targets",
                "message": "Saved daily execution targets & reminder settings.",
                "render": True,
            }

        if action == "crm_log_community":
            try:
                delta = int(payload.get("delta", 1))
            except (TypeError, ValueError):
                delta = 1
            val = self.crm_state.log_manual_community(delta)
            self.crm_storage.save(self.crm_state)
            return {
                "ok": True,
                "scope": "crm_inline",
                "message": f"Community contributions today: {val}.",
                "render": True,
            }

        if action == "crm_preview_csv":
            try:
                preview = preview_csv_import(
                    str(payload.get("csv_text") or ""),
                    self.crm_state,
                    mapping=payload.get("mapping") if isinstance(payload.get("mapping"), dict) else None,
                )
            except ValueError as exc:
                return {"ok": False, "scope": "crm_csv", "message": str(exc), "render": False}
            return {
                "ok": True,
                "scope": "crm_csv_preview",
                "preview": preview,
                "message": f"Parsed {len(preview['valid_rows'])} ready, {len(preview['duplicate_rows'])} duplicates, {len(preview['failed_rows'])} failed.",
                "render": False,
                "quiet": True,
            }

        if action == "crm_commit_csv":
            rows = payload.get("rows") or []
            allow_dup = bool(payload.get("allow_duplicate"))
            imported = 0
            failed = 0
            for item in rows:
                data = item.get("data") if isinstance(item, dict) and isinstance(item.get("data"), dict) else item
                if not isinstance(data, dict):
                    failed += 1
                    continue
                try:
                    self.crm_state.add_prospect(data, allow_duplicate=allow_dup)
                    imported += 1
                except ValueError:
                    failed += 1
            if imported > 0:
                self.crm_storage.save(self.crm_state)
            return {
                "ok": imported > 0,
                "scope": "crm_csv",
                "message": f"Imported {imported} prospect{'s' if imported != 1 else ''}" + (f" ({failed} skipped)." if failed else "."),
                "render": imported > 0,
            }

        if action == "crm_export_csv":
            ids = set(str(x) for x in (payload.get("ids") or []))
            target_list = [p for p in self.crm_state.prospects if not ids or p.id in ids]
            csv_text = export_prospects_csv(target_list)
            return {
                "ok": True,
                "scope": "crm_csv_export",
                "csv_text": csv_text,
                "count": len(target_list),
                "message": f"Exported {len(target_list)} prospect{'s' if len(target_list) != 1 else ''} to CSV.",
                "render": False,
                "quiet": True,
            }

        return {"ok": False, "scope": "inline", "message": f"Unknown action: {action}", "render": False}

    def save_widget_position(self, x: int, y: int) -> None:
        """Persist floating HUD screen coordinates without triggering a full UI render."""
        if self.widget_config.x == x and self.widget_config.y == y:
            return
        self.widget_config.x = int(x)
        self.widget_config.y = int(y)
        self.widget_storage.save(self.widget_config)

    def check_and_send_nudge(self, now: Optional[datetime] = None) -> bool:
        """Check habit and CRM follow-up reminder schedules and send desktop notifications."""
        ref_now = now or datetime.now()
        sent = False
        msg = should_send_nudge(self.reminder_config, self.habit_state, now=ref_now)
        if msg is not None:
            title, body = msg
            if self.notify_fn(title, body):
                self.reminder_config.last_notified_date = ref_now.date().isoformat()
                self.reminder_storage.save(self.reminder_config)
                sent = True

        crm_msg = build_crm_sunday_nudge(self.crm_state, now=ref_now)
        if crm_msg is not None:
            title, body = crm_msg
            if self.notify_fn(title, body):
                self.crm_state.last_crm_nudge_date = ref_now.date().isoformat()
                self.crm_storage.save(self.crm_state)
                sent = True

        return sent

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

    def _revert_linked_cash(self, entries: list[IncomeEntry]) -> int:
        reverted = 0
        for entry in entries:
            if entry.added_to_cash and entry.amount > 0:
                if self.net_worth_state.withdraw_cash(entry.amount, asset_id=entry.cash_asset_id):
                    reverted += 1
        if reverted > 0:
            self.net_worth_storage.save(self.net_worth_state)
        return reverted

    def delete_entry(self, entry_id: str) -> bool:
        target = next((e for e in self.state.entries if e.id == entry_id), None)
        removed = self.state.delete_entry(entry_id)
        if removed:
            if target is not None:
                self._revert_linked_cash([target])
            self.storage.save(self.state)
        return removed
