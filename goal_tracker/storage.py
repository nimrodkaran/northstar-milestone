from __future__ import annotations

from datetime import datetime
import json
import os
from pathlib import Path
import shutil
import tempfile
from typing import Callable, Generic, Optional, TypeVar

from goal_tracker.models import GoalState

T = TypeVar("T")


def default_data_dir() -> Path:
    """Return the XDG-compliant data directory for this application."""
    xdg_data = os.environ.get("XDG_DATA_HOME")
    base = Path(xdg_data).expanduser() if xdg_data else Path.home() / ".local" / "share"
    return base / "goal-countdown-app"


def default_data_path() -> Path:
    """Return the default JSON path for persisted goal data."""
    override = os.environ.get("GOAL_APP_DATA_PATH")
    if override:
        return Path(override).expanduser()
    return default_data_dir() / "data.json"


class JsonFileStore(Generic[T]):
    """Reusable atomic JSON persistence with corrupt-file backup recovery."""

    def __init__(
        self,
        path: Path,
        factory: Callable[[], T],
        deserializer: Callable[[dict], T],
        serializer: Callable[[T], dict],
    ) -> None:
        self.path = Path(path)
        self._factory = factory
        self._deserializer = deserializer
        self._serializer = serializer

    def load(self) -> T:
        if not self.path.exists():
            return self._factory()
        try:
            raw = self.path.read_text(encoding="utf-8")
            payload = json.loads(raw)
            if not isinstance(payload, dict):
                raise ValueError("Root JSON payload must be an object.")
            return self._deserializer(payload)
        except (OSError, ValueError, TypeError, KeyError):
            self._backup_corrupt_file()
            return self._factory()

    def save(self, state: T) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        serialized = json.dumps(self._serializer(state), indent=2) + "\n"

        fd, tmp_name = tempfile.mkstemp(
            prefix=f".{self.path.name}.",
            suffix=".tmp",
            dir=str(self.path.parent),
        )
        tmp_path = Path(tmp_name)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(serialized)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_path, self.path)
        except Exception:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)
            raise

    def _backup_corrupt_file(self) -> None:
        if not self.path.exists():
            return
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        backup_path = self.path.with_name(f"{self.path.name}.corrupt.{stamp}")
        try:
            shutil.copy2(self.path, backup_path)
        except OSError:
            pass


class GoalStorage(JsonFileStore[GoalState]):
    """Handles atomic JSON persistence for GoalState."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_data_path(),
            factory=GoalState,
            deserializer=GoalState.from_dict,
            serializer=lambda s: s.to_dict(),
        )
