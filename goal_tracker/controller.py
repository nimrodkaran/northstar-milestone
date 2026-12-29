from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time
import json
from pathlib import Path
from typing import Any, Callable, Optional

from goal_tracker.autostart import AutostartManager
from goal_tracker.focus import FocusState, FocusStorage, compute_focus_dashboard
from goal_tracker.habit_storage import HabitStorage
from goal_tracker.leads import LeadsState, LeadsStorage, compute_leads_dashboard, export_leads_csv
from goal_tracker.habits import HabitState, compute_habit_revenue_correlation, compute_habits_dashboard
from goal_tracker.recap import ReviewState, ReviewStorage, compute_weekly_recap
from goal_tracker.net_worth import NetWorthState, NetWorthStorage, compute_net_worth_dashboard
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
        focus_storage: Optional[FocusStorage] = None,
        leads_storage: Optional[LeadsStorage] = None,
        autostart: Optional[AutostartManager] = None,
        reminder_storage: Optional[ReminderStorage] = None,
        review_storage: Optional[ReviewStorage] = None,
        widget_storage: Optional[WidgetStorage] = None,
        net_worth_storage: Optional[NetWorthStorage] = None,
        notify_fn: Optional[Callable[[str, str], bool]] = None,
    ) -> None:
        self.storage = storage or GoalStorage()
        if habit_storage is not None:
            self.habit_storage = habit_storage
        elif storage is not None:
            self.habit_storage = HabitStorage(storage.path.with_name("habits.json"))
        else:
            self.habit_storage = HabitStorage()

        if focus_storage is not None:
            self.focus_storage = focus_storage
        elif storage is not None:
            self.focus_storage = FocusStorage(storage.path.with_name("focus.json"))
        else:
            self.focus_storage = FocusStorage()

        if leads_storage is not None:
            self.leads_storage = leads_storage
        elif storage is not None:
            self.leads_storage = LeadsStorage(storage.path.with_name("leads.json"))
        else:
            self.leads_storage = LeadsStorage()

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

        self.notify_fn: Callable[[str, str], bool] = notify_fn or send_desktop_notification
        self.state: GoalState = self.storage.load()
        if not self.state.stones_initialized:
            self.state.auto_generate_stepping_stones()
            self.storage.save(self.state)
        self.habit_state: HabitState = self.habit_storage.load()
        self.focus_state: FocusState = self.focus_storage.load()
        self.leads_state: LeadsState = self.leads_storage.load()
        self.reminder_config: ReminderConfig = self.reminder_storage.load()
        self.review_state: ReviewState = self.review_storage.load()
        self.widget_config: WidgetConfig = self.widget_storage.load()
        self.net_worth_state: NetWorthState = self.net_worth_storage.load()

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
                    "added_to_cash": bool(entry.added_to_cash),
                }
                for entry in vm.entries_newest_first
            ],
            "habits": habits_dash,
            "focus": compute_focus_dashboard(self.focus_state),
            "scripts": self._load_scripts(),
            "leads": compute_leads_dashboard(self.leads_state),
            "habit_correlation": habit_correlation,
            "roadmap": compute_roadmap(self.state, now=now),
            "weekly_recap": {
                "this_week": compute_weekly_recap(
                    self.state, self.habit_state, self.review_state, week_offset=0, now=now, leads_state=self.leads_state
                ),
                "last_week": compute_weekly_recap(
                    self.state, self.habit_state, self.review_state, week_offset=-1, now=now, leads_state=self.leads_state
                ),
            },
            "autostart_enabled": self.autostart.is_enabled(),
            "widget": self.widget_config.to_dict(),
            "net_worth": nw_dash,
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

    def _scripts_path(self) -> Path:
        return Path.home() / ".local" / "share" / "goal-countdown-app" / "scripts.json"

    def _load_scripts(self) -> dict[str, Any]:
        default_scripts = {
            "gatekeeper": [
                {"id": "gk0", "title": "Opener", "body": "Hi, quick question — I was looking at {brand}'s store ({niche}) and noticed {problem}. Who handles email marketing or retention there?"},
                {"id": "gk2", "title": '"What is this regarding?"', "body": "Just calling about a quick email capture gap I spotted on {brand} — {problem}. Is the founder or marketing lead around?"},
                {"id": "gk3", "title": '"Send an email"', "body": "Happy to! What's the best email to reach them directly so it doesn't sit in the general inbox?"},
            ],
            "decision": [
                {"id": "dm0", "title": "Opener", "body": "Hey {contact}, calling about {brand}. I was checking your {niche} store and noticed {problem} — mind if I take 20 seconds?"},
                {"id": "dm1", "title": '"Not interested"', "body": "Totally fair — before I let you go, are you already happy with what % of {brand}'s revenue comes from email right now?"},
                {"id": "dm2", "title": '"Send me an email"', "body": "I'll keep it to 3 lines. Should I focus on {problem}, welcome flow, or abandoned cart?"},
                {"id": "dm3", "title": '"We do it in-house"', "body": "Nice, most brands we help do too. I just noticed {problem} on {brand} — mind if I send a 60-sec walkthrough?"},
                {"id": "dm4", "title": '"Too busy right now"', "body": "Got it, I'll be out of your hair in 10 seconds. Better to try you Thursday afternoon or Friday morning?"},
            ],
        }
        p = self._scripts_path()
        if p.exists():
            try:
                data = json.loads(p.read_text(encoding="utf-8"))
                if isinstance(data, dict) and isinstance(data.get("gatekeeper"), list) and isinstance(data.get("decision"), list):
                    return data
            except Exception:
                pass
        return default_scripts

    def handle_bridge_action(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Handle a JSON command sent from the WebKit2 frontend."""
        action = str(payload.get("action") or "")

        if action == "ready":
            return {"ok": True, "render": True, "quiet": True}

        if action == "save_scripts":
            scripts = payload.get("scripts")
            if isinstance(scripts, dict) and isinstance(scripts.get("gatekeeper"), list) and isinstance(scripts.get("decision"), list):
                p = self._scripts_path()
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(json.dumps(scripts, indent=2), encoding="utf-8")
                return {"ok": True, "render": True, "quiet": True}
            return {"ok": False, "render": False, "quiet": True}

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

        if action == "habit_move":
            moved = self.habit_state.move_habit(
                str(payload.get("id", "")),
                str(payload.get("direction", "")),
            )
            if moved:
                self.habit_storage.save(self.habit_state)
            return {
                "ok": moved,
                "scope": "habit_inline",
                "message": "",
                "render": moved,
            }

        if action == "focus_log_session":
            try:
                dur = int(payload.get("duration_seconds", 0))
            except (TypeError, ValueError):
                dur = 0
            if dur < 1:
                return {"ok": False, "scope": "focus_inline", "message": "Duration must be at least 1 second.", "render": False}
            self.focus_state.add_session(
                task_name=str(payload.get("task_name", "")),
                category=str(payload.get("category", "Work")),
                mode=str(payload.get("mode", "stopwatch")),
                duration_seconds=dur,
            )
            self.focus_storage.save(self.focus_state)
            return {"ok": True, "scope": "focus_inline", "message": "Focus session logged.", "render": True}

        if action == "focus_delete_session":
            removed = self.focus_state.delete_session(str(payload.get("id", "")))
            if removed:
                self.focus_storage.save(self.focus_state)
            return {"ok": removed, "scope": "focus_inline", "message": "Session removed." if removed else "Session not found.", "render": removed}

        if action == "focus_set_goal":
            try:
                mins = int(payload.get("daily_goal_minutes", 120))
            except (TypeError, ValueError):
                return {"ok": False, "scope": "focus_inline", "message": "Invalid goal minutes.", "render": False}
            self.focus_state.daily_goal_minutes = max(5, min(1440, mins))
            self.focus_storage.save(self.focus_state)
            return {"ok": True, "scope": "focus_inline", "message": "Daily focus goal updated.", "render": True}

        if action == "focus_set_quick_starts":
            from .focus import _normalize_quick_starts
            raw_qs = payload.get("quick_starts")
            if not isinstance(raw_qs, list):
                return {"ok": False, "scope": "focus_inline", "message": "Invalid quick starts.", "render": False}
            self.focus_state.quick_starts = _normalize_quick_starts(raw_qs)
            self.focus_storage.save(self.focus_state)
            return {"ok": True, "scope": "focus_inline", "message": "Quick starts updated.", "render": True}

        if action == "lead_add":
            brand = str(payload.get("brand_name", "")).strip()
            if not brand:
                return {"ok": False, "scope": "lead_inline", "message": "Brand name is required.", "render": False}
            added = self.leads_state.add_lead(payload)
            self.leads_storage.save(self.leads_state)
            return {"ok": True, "scope": "lead_inline", "message": f"Added {brand}.", "render": True, "lead": added.to_dict()}

        if action == "lead_update":
            lead_id = str(payload.get("id", ""))
            updated = self.leads_state.update_lead(lead_id, payload)
            if updated is None:
                return {"ok": False, "scope": "lead_inline", "message": "Lead not found.", "render": False}
            self.leads_storage.save(self.leads_state)
            return {"ok": True, "scope": "lead_inline", "message": f"Updated {updated.brand_name}.", "render": True, "lead": updated.to_dict()}

        if action == "lead_delete":
            del_id = str(payload.get("id", ""))
            removed = self.leads_state.delete_lead(del_id)
            if removed:
                self.leads_storage.save(self.leads_state)
            return {"ok": removed, "scope": "lead_inline", "message": "Lead removed." if removed else "Lead not found.", "render": removed, **({"deleted_id": del_id} if removed else {})}

        if action in ("lead_undo_delete", "lead_undo"):
            undone = self.leads_state.undo_last_action()
            if undone is None:
                return {"ok": False, "scope": "lead_inline", "message": "Nothing to undo.", "render": False}
            kind, lead = undone
            self.leads_storage.save(self.leads_state)
            verb = "Restored" if kind == "delete" else ("Removed" if kind == "add" else "Reverted")
            extra = {"deleted_id": lead.id} if kind == "add" else {"lead": lead.to_dict()}
            return {"ok": True, "scope": "lead_inline", "message": f"{verb} {lead.brand_name}.", "render": True, **extra}

        if action == "lead_export_csv":
            raw_ids = payload.get("lead_ids")
            lead_ids = [str(x) for x in raw_ids] if isinstance(raw_ids, list) else None
            csv_text = export_leads_csv(self.leads_state, lead_ids=lead_ids)
            return {"ok": True, "scope": "lead_export", "csv": csv_text, "message": "CSV ready.", "render": False}

        if action == "open_url":
            raw_url = str(payload.get("url", "")).strip()
            if not raw_url:
                return {"ok": False, "scope": "lead_inline", "message": "No URL.", "render": False}
            if not raw_url.startswith(("http://", "https://")):
                raw_url = f"https://{raw_url}"
            import subprocess
            import webbrowser
            try:
                subprocess.Popen(["firefox", raw_url], start_new_session=True)
            except Exception:
                webbrowser.open(raw_url)
            return {"ok": True, "scope": "lead_inline", "message": "", "render": False}

        if action == "toggle_lead_widget":
            return {"ok": True, "scope": "lead_widget", "toggle_lead_widget": True, "render": False}

        if action == "detect_niche":
            from goal_tracker.niche_detect import detect_site_info
            raw_url = str(payload.get("url") or "").strip()
            allowed = payload.get("allowed_niches")
            if not isinstance(allowed, list):
                allowed = []
            leads_list = [l.to_dict() for l in (self.leads_state.leads or [])]
            info = detect_site_info(raw_url, allowed, leads=leads_list, fetch_metadata=True) if raw_url else {"niche": "", "brand": "", "has_footer_form": None, "esp": ""}
            return {
                "ok": True,
                "scope": "lead_inline",
                "niche": info.get("niche", ""),
                "brand": info.get("brand", ""),
                "has_footer_form": info.get("has_footer_form", None),
                "esp": info.get("esp", ""),
                "render": False,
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

        if action == "habit_toggle_excuse":
            day_str = str(payload.get("date", ""))
            try:
                excused = self.habit_state.toggle_excused(
                    str(payload.get("id", "")),
                    day_str,
                )
            except ValueError as exc:
                return {"ok": False, "scope": "habit_inline", "message": str(exc), "render": False}
            self.habit_storage.save(self.habit_state)
            return {
                "ok": True,
                "scope": "habit_toggle",
                "excused": excused,
                "render": True,
                "quiet": True,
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
            overwrite = bool(payload.get("overwrite"))
            try:
                raw_date = str(payload.get("date") or "").strip()
                snap_day = parse_target_date(raw_date) if raw_date else None
                snap = self.net_worth_state.create_snapshot(snapshot_date=snap_day, overwrite=overwrite)
            except ValueError as exc:
                return {"ok": False, "scope": "nw_inline", "message": str(exc), "render": False}
            self.net_worth_storage.save(self.net_worth_state)
            verb = "Updated" if overwrite else "Recorded"
            return {
                "ok": True,
                "scope": "nw_snapshot",
                "message": f"{verb} {snap.month_key} snapshot ({format_currency(snap.net_worth)}).",
                "snap_net_worth": format_currency(snap.net_worth),
                "render": True,
            }

        if action == "nw_set_goal":
            raw_goal = str(payload.get("goal_target") or "").strip()
            try:
                val = parse_currency(raw_goal) if raw_goal else 0.0
            except ValueError:
                val = 0.0
            self.net_worth_state.goal_target = max(0.0, float(val))
            self.net_worth_storage.save(self.net_worth_state)
            return {
                "ok": True,
                "scope": "nw_inline",
                "message": f"Net worth target updated." if val > 0 else "Reset to primary goal target.",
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

        return {"ok": False, "scope": "inline", "message": f"Unknown action: {action}", "render": False}

    def save_widget_position(self, x: int, y: int) -> None:
        """Persist floating HUD screen coordinates without triggering a full UI render."""
        if self.widget_config.x == x and self.widget_config.y == y:
            return
        self.widget_config.x = int(x)
        self.widget_config.y = int(y)
        self.widget_storage.save(self.widget_config)

    def save_lead_widget_position(self, x: int, y: int) -> None:
        """Persist Quick Add Lead widget screen coordinates without triggering a full UI render."""
        if self.widget_config.lead_x == x and self.widget_config.lead_y == y:
            return
        self.widget_config.lead_x = int(x)
        self.widget_config.lead_y = int(y)
        self.widget_storage.save(self.widget_config)

    def save_widget_prefs(self, compact: bool, opacity: float) -> None:
        """Persist floating HUD compact mode and opacity."""
        self.widget_config.compact = bool(compact)
        self.widget_config.opacity = min(1.0, max(0.35, float(opacity)))
        self.widget_storage.save(self.widget_config)

    def habits_today_summary(self) -> tuple[int, int]:
        """Return (completed_today, scheduled_today) for the floating HUD."""
        dash = compute_habits_dashboard(self.habit_state)
        return int(dash.get("today_completed_count", 0)), int(dash.get("today_scheduled_count", 0))

    def check_and_send_nudge(self, now: Optional[datetime] = None) -> bool:
        """Check reminder schedule and send a once-daily desktop notification if needed."""
        ref_now = now or datetime.now()
        msg = should_send_nudge(self.reminder_config, self.habit_state, now=ref_now)
        if msg is None:
            return False
        title, body = msg
        if self.notify_fn(title, body):
            self.reminder_config.last_notified_date = ref_now.date().isoformat()
            self.reminder_storage.save(self.reminder_config)
            return True
        return False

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
