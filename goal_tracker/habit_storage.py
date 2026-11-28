from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

from goal_tracker.habits import HabitState
from goal_tracker.storage import JsonFileStore, default_data_dir


def default_habits_path() -> Path:
    """Return the default JSON path for persisted habit tracking data."""
    override = os.environ.get("GOAL_APP_HABITS_PATH")
    if override:
        return Path(override).expanduser()
    return default_data_dir() / "habits.json"


class HabitStorage(JsonFileStore[HabitState]):
    """Handles atomic JSON persistence for HabitState."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_habits_path(),
            factory=HabitState,
            deserializer=HabitState.from_dict,
            serializer=lambda s: s.to_dict(),
        )
