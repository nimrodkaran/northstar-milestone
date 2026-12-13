from __future__ import annotations

import os
from pathlib import Path
from typing import Optional


def default_autostart_path() -> Path:
    """Return the XDG autostart .desktop path for launching at login."""
    xdg_config = os.environ.get("XDG_CONFIG_HOME")
    base = Path(xdg_config).expanduser() if xdg_config else Path.home() / ".config"
    return base / "autostart" / "goal-countdown-app.desktop"


def default_main_script() -> Path:
    """Return the absolute path to main.py."""
    return Path(__file__).resolve().parent.parent / "main.py"


class AutostartManager:
    """Manages the XDG autostart desktop entry for Launch at Login."""

    def __init__(
        self,
        desktop_path: Optional[Path] = None,
        main_script: Optional[Path] = None,
    ) -> None:
        self.desktop_path = Path(desktop_path) if desktop_path is not None else default_autostart_path()
        self.main_script = Path(main_script) if main_script is not None else default_main_script()

    def is_enabled(self) -> bool:
        return self.desktop_path.exists()

    def set_enabled(self, enabled: bool) -> bool:
        if not enabled:
            if self.desktop_path.exists():
                self.desktop_path.unlink()
            return False

        self.desktop_path.parent.mkdir(parents=True, exist_ok=True)
        app_dir = self.main_script.parent
        icon_path = app_dir / "goal_tracker" / "web" / "icon.png"
        content = (
            "[Desktop Entry]\n"
            "Type=Application\n"
            "Name=Northstar Milestone\n"
            "Comment=Track countdown, $1M target progress, and daily habits\n"
            f"Exec=/usr/bin/python3 {self.main_script} --tray --widget\n"
            f"Path={app_dir}\n"
            f"Icon={icon_path}\n"
            "Terminal=false\n"
            "Categories=Utility;\n"
            "X-GNOME-Autostart-enabled=true\n"
        )
        self.desktop_path.write_text(content, encoding="utf-8")
        return True
