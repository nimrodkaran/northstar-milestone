from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Optional
import uuid

from goal_tracker.storage import JsonFileStore, default_data_dir


def default_focus_path() -> Path:
    """Return default persistence path for focus timer sessions."""
    return default_data_dir() / "focus.json"


@dataclass
class FocusSession:
    """A single logged focus/work session."""

    id: str
    task_name: str
    category: str
    mode: str
    duration_seconds: int
    date: str
    created_at: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "task_name": self.task_name,
            "category": self.category,
            "mode": self.mode,
            "duration_seconds": self.duration_seconds,
            "date": self.date,
            "created_at": self.created_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> FocusSession:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            task_name=str(data.get("task_name") or "Focused Work").strip() or "Focused Work",
            category=str(data.get("category") or "Work").strip() or "Work",
            mode=str(data.get("mode") or "stopwatch"),
            duration_seconds=max(1, int(data.get("duration_seconds") or 0)),
            date=str(data.get("date") or date.today().isoformat()),
            created_at=str(data.get("created_at") or datetime.now().isoformat(timespec="seconds")),
        )


DEFAULT_QUICK_STARTS: list[dict[str, Any]] = [
    {"label": "Outreach", "cat": "Outreach", "min": 30},
    {"label": "Deep Work", "cat": "Work", "min": 45},
    {"label": "Design", "cat": "Design", "min": 60},
]


def _normalize_quick_starts(raw: Any) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        return [dict(item) for item in DEFAULT_QUICK_STARTS]
    out: list[dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        label = str(item.get("label") or "").strip()
        if not label:
            continue
        cat = str(item.get("cat") or item.get("category") or "Work").strip() or "Work"
        try:
            mins = max(1, min(360, int(item.get("min") or item.get("minutes") or 25)))
        except (TypeError, ValueError):
            mins = 25
        out.append({"label": label, "cat": cat, "min": mins})
    return out if out else [dict(item) for item in DEFAULT_QUICK_STARTS]


@dataclass
class FocusState:
    """Persisted focus sessions and daily goal configuration."""

    sessions: list[FocusSession] = field(default_factory=list)
    daily_goal_minutes: int = 120
    quick_starts: list[dict[str, Any]] = field(default_factory=lambda: [dict(x) for x in DEFAULT_QUICK_STARTS])

    def add_session(
        self,
        task_name: str,
        category: str,
        mode: str,
        duration_seconds: int,
        today: Optional[date] = None,
    ) -> FocusSession:
        dur = max(1, int(duration_seconds))
        ref_day = (today or date.today()).isoformat()
        session = FocusSession(
            id=uuid.uuid4().hex[:12],
            task_name=task_name.strip() or "Focused Work",
            category=category.strip() or "Work",
            mode=mode if mode in ("stopwatch", "timer") else "stopwatch",
            duration_seconds=dur,
            date=ref_day,
            created_at=datetime.now().isoformat(timespec="seconds"),
        )
        self.sessions.append(session)
        return session

    def delete_session(self, session_id: str) -> bool:
        for idx, s in enumerate(self.sessions):
            if s.id == session_id:
                del self.sessions[idx]
                return True
        return False

    def to_dict(self) -> dict[str, Any]:
        return {
            "daily_goal_minutes": self.daily_goal_minutes,
            "sessions": [s.to_dict() for s in self.sessions],
            "quick_starts": _normalize_quick_starts(self.quick_starts),
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> FocusState:
        raw_goal = data.get("daily_goal_minutes", 120)
        try:
            goal = max(5, min(1440, int(raw_goal)))
        except (TypeError, ValueError):
            goal = 120
        sessions = [FocusSession.from_dict(item) for item in data.get("sessions", []) if isinstance(item, dict)]
        quick_starts = _normalize_quick_starts(data.get("quick_starts"))
        return cls(sessions=sessions, daily_goal_minutes=goal, quick_starts=quick_starts)


class FocusStorage(JsonFileStore[FocusState]):
    """Atomic JSON persistence for FocusState."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_focus_path(),
            factory=FocusState,
            deserializer=FocusState.from_dict,
            serializer=lambda state: state.to_dict(),
        )


def format_duration_short(seconds: int) -> str:
    """Format seconds into compact human-readable string like '1h 25m' or '12m'."""
    secs = max(0, int(seconds))
    hours = secs // 3600
    mins = (secs % 3600) // 60
    if hours > 0:
        return f"{hours}h {mins}m"
    if mins > 0:
        return f"{mins}m"
    return f"{secs}s"


def compute_focus_dashboard(state: FocusState, today: Optional[date] = None) -> dict[str, Any]:
    """Compute focus timer KPIs, category breakdown, and recent sessions."""
    ref = today or date.today()
    today_str = ref.isoformat()
    week_start = (ref - timedelta(days=6)).isoformat()

    today_seconds = 0
    week_seconds = 0
    total_seconds = 0
    sessions_today = 0
    cat_totals: dict[str, int] = {}

    for s in state.sessions:
        total_seconds += s.duration_seconds
        if s.date == today_str:
            today_seconds += s.duration_seconds
            sessions_today += 1
        if s.date >= week_start:
            week_seconds += s.duration_seconds
            cat_totals[s.category] = cat_totals.get(s.category, 0) + s.duration_seconds

    goal_secs = max(60, state.daily_goal_minutes * 60)
    today_pct = min(100.0, (today_seconds / goal_secs) * 100.0)

    categories = [
        {
            "category": cat,
            "seconds": secs,
            "display": format_duration_short(secs),
            "pct": (secs / week_seconds * 100.0) if week_seconds > 0 else 0.0,
        }
        for cat, secs in sorted(cat_totals.items(), key=lambda x: x[1], reverse=True)
    ]

    recent = [
        {
            **s.to_dict(),
            "duration_display": format_duration_short(s.duration_seconds),
        }
        for s in reversed(state.sessions[-30:])
    ]

    return {
        "today_str": today_str,
        "today_seconds": today_seconds,
        "today_display": format_duration_short(today_seconds),
        "week_seconds": week_seconds,
        "week_display": format_duration_short(week_seconds),
        "total_seconds": total_seconds,
        "total_display": format_duration_short(total_seconds),
        "sessions_today": sessions_today,
        "daily_goal_minutes": state.daily_goal_minutes,
        "today_pct": today_pct,
        "categories": categories,
        "recent_sessions": recent,
        "quick_starts": _normalize_quick_starts(state.quick_starts),
    }
