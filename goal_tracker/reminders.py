from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
import os
from pathlib import Path
import re
import shutil
import subprocess
from typing import Any, Optional

from goal_tracker.habits import HabitState, compute_habit_streaks
from goal_tracker.storage import JsonFileStore, default_data_dir

DEFAULT_REMINDER_TIME = "20:00"


def default_reminders_path() -> Path:
    """Return the default JSON path for persisted reminder preferences."""
    override = os.environ.get("GOAL_APP_REMINDERS_PATH")
    if override:
        return Path(override).expanduser()
    return default_data_dir() / "reminders.json"


def parse_hhmm(raw: str) -> tuple[int, int]:
    """Validate and parse a 24-hour HH:MM time string."""
    cleaned = raw.strip()
    if not re.fullmatch(r"\d{2}:\d{2}", cleaned):
        raise ValueError("Reminder time must use HH:MM format (e.g. 20:00).")
    hour, minute = int(cleaned[:2]), int(cleaned[3:])
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        raise ValueError("Reminder time must be a valid 24-hour time.")
    return hour, minute


@dataclass
class ReminderConfig:
    """User configuration and daily dedup state for end-of-day habit nudges."""

    enabled: bool = True
    time_hhmm: str = DEFAULT_REMINDER_TIME
    last_notified_date: str = ""

    def __post_init__(self) -> None:
        hour, minute = parse_hhmm(self.time_hhmm)
        self.time_hhmm = f"{hour:02d}:{minute:02d}"
        self.enabled = bool(self.enabled)
        self.last_notified_date = str(self.last_notified_date or "").strip()

    def to_dict(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "time_hhmm": self.time_hhmm,
            "last_notified_date": self.last_notified_date,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ReminderConfig:
        return cls(
            enabled=bool(data.get("enabled", True)),
            time_hhmm=str(data.get("time_hhmm") or DEFAULT_REMINDER_TIME),
            last_notified_date=str(data.get("last_notified_date") or ""),
        )


class ReminderStorage(JsonFileStore[ReminderConfig]):
    """Handles atomic JSON persistence for ReminderConfig."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_reminders_path(),
            factory=ReminderConfig,
            deserializer=ReminderConfig.from_dict,
            serializer=lambda s: s.to_dict(),
        )


def build_nudge_message(habit_state: HabitState, today: date) -> Optional[tuple[str, str]]:
    """Build notification (title, body) if scheduled habits remain incomplete today."""
    pending = [
        h for h in habit_state.habits
        if h.is_scheduled_on(today) and not h.is_completed_on(today)
    ]
    if not pending:
        return None

    parts: list[str] = []
    at_risk_streaks = 0
    for h in pending[:3]:
        cur_streak, _ = compute_habit_streaks(h, today=today)
        if cur_streak > 0:
            at_risk_streaks += 1
        if h.habit_type == "count":
            unit_txt = f" {h.unit}" if h.unit else ""
            parts.append(f"{h.name} ({h.count_on(today)}/{h.target_count}{unit_txt})")
        else:
            parts.append(h.name)

    extra = f" (+{len(pending) - 3} more)" if len(pending) > 3 else ""
    count_lbl = f"{len(pending)} habit{'s' if len(pending) != 1 else ''} left today"
    streak_note = f" · {at_risk_streaks} active streak{'s' if at_risk_streaks != 1 else ''} on the line!" if at_risk_streaks else ""

    title = "End-of-Day Habit Check-In"
    body = f"{count_lbl}{streak_note}\n" + ", ".join(parts) + extra
    return title, body


def should_send_nudge(
    config: ReminderConfig,
    habit_state: HabitState,
    now: Optional[datetime] = None,
) -> Optional[tuple[str, str]]:
    """Return (title, body) if an end-of-day reminder should fire at `now`, else None."""
    if not config.enabled:
        return None

    ref_now = now or datetime.now()
    today_iso = ref_now.date().isoformat()
    if config.last_notified_date == today_iso:
        return None

    target_hour, target_minute = parse_hhmm(config.time_hhmm)
    if (ref_now.hour, ref_now.minute) < (target_hour, target_minute):
        return None

    return build_nudge_message(habit_state, ref_now.date())


def send_desktop_notification(title: str, body: str, gio_app: Optional[Any] = None) -> bool:
    """Send a native Linux desktop notification via notify-send or Gio.Notification."""
    notify_bin = shutil.which("notify-send")
    if notify_bin:
        try:
            proc = subprocess.run(
                [notify_bin, "-a", "Northstar Milestone", "-i", "accessories-clock", title, body],
                check=False,
                capture_output=True,
                timeout=3,
            )
            if proc.returncode == 0:
                return True
        except (OSError, subprocess.SubprocessError):
            pass

    if gio_app is not None:
        try:
            from gi.repository import Gio

            notif = Gio.Notification.new(title)
            notif.set_body(body)
            gio_app.send_notification("habit-nudge", notif)
            return True
        except Exception:
            pass
    return False
