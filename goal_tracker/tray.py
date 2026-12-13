from __future__ import annotations

from pathlib import Path
from typing import Any, Callable, Optional

import gi

gi.require_version("Gtk", "3.0")
from gi.repository import Gtk  # noqa: E402

try:
    gi.require_version("AyatanaAppIndicator3", "0.1")
    from gi.repository import AyatanaAppIndicator3
except (ImportError, ValueError):
    AyatanaAppIndicator3 = None


def format_tray_status(payload: dict[str, Any]) -> tuple[str, str]:
    """Return (panel_label, menu_summary) derived from a web payload dict."""
    days = int(payload.get("countdown", {}).get("days", 0))
    habits = payload.get("habits", {})
    completed = int(habits.get("today_completed_count", 0))
    scheduled = int(habits.get("today_scheduled_count", 0))
    panel_label = f"{days:,}d · {completed}/{scheduled}" if scheduled > 0 else f"{days:,}d"

    title = str(payload.get("title") or "Northstar Milestone")
    nw = payload.get("net_worth")
    if isinstance(nw, dict) and "formatted_net_worth" in nw:
        made = str(nw.get("formatted_net_worth") or "$0")
        pct = float(nw.get("percentage", 0.0))
        summary = f"{title} · NW {made} ({pct:.1f}%)"
    else:
        made = str(payload.get("metrics", {}).get("formatted_current") or "$0")
        pct = float(payload.get("metrics", {}).get("percentage", 0.0))
        summary = f"{title} · {made} ({pct:.1f}%)"
    return panel_label, summary


class TrayController:
    """Manages the XFCE/AppIndicator system tray icon and menu."""

    def __init__(
        self,
        on_open_page: Callable[[str], None],
        on_toggle_autostart: Callable[[bool], None],
        on_quit: Callable[[], None],
        on_toggle_widget: Optional[Callable[[bool], None]] = None,
        on_toggle_lead_widget: Optional[Callable[[bool], None]] = None,
    ) -> None:
        self._on_open_page = on_open_page
        self._on_toggle_autostart = on_toggle_autostart
        self._on_toggle_widget = on_toggle_widget
        self._on_toggle_lead_widget = on_toggle_lead_widget
        self._on_quit = on_quit
        self._syncing_check = False
        self.available = False
        self.indicator: Optional[Any] = None
        self.widget_item: Optional[Gtk.CheckMenuItem] = None
        self.lead_widget_item: Optional[Gtk.CheckMenuItem] = None

        if AyatanaAppIndicator3 is None:
            return

        try:
            icon_path = Path(__file__).resolve().parent / "web" / "icon.png"
            icon_name = str(icon_path) if icon_path.exists() else "accessories-clock"
            self.indicator = AyatanaAppIndicator3.Indicator.new(
                "goal-countdown-app",
                icon_name,
                AyatanaAppIndicator3.IndicatorCategory.APPLICATION_STATUS,
            )
            self.indicator.set_status(AyatanaAppIndicator3.IndicatorStatus.ACTIVE)

            menu = Gtk.Menu()

            self.summary_item = Gtk.MenuItem(label="Northstar Milestone")
            self.summary_item.set_sensitive(False)
            menu.append(self.summary_item)

            menu.append(Gtk.SeparatorMenuItem())

            open_cd = Gtk.MenuItem(label="Open Countdown")
            open_cd.connect("activate", lambda *_: self._on_open_page("countdown"))
            menu.append(open_cd)

            open_nw = Gtk.MenuItem(label="Open Net Worth")
            open_nw.connect("activate", lambda *_: self._on_open_page("networth"))
            menu.append(open_nw)

            open_leads = Gtk.MenuItem(label="Open Leads CRM")
            open_leads.connect("activate", lambda *_: self._on_open_page("leads"))
            menu.append(open_leads)

            open_hab = Gtk.MenuItem(label="Open Habit Tracker")
            open_hab.connect("activate", lambda *_: self._on_open_page("habits"))
            menu.append(open_hab)

            menu.append(Gtk.SeparatorMenuItem())

            if self._on_toggle_lead_widget is not None:
                self.lead_widget_item = Gtk.CheckMenuItem(label="Add Lead Widget")
                self.lead_widget_item.connect("toggled", self._handle_lead_widget_toggled)
                menu.append(self.lead_widget_item)

            self.widget_item = Gtk.CheckMenuItem(label="Floating Widget")
            self.widget_item.connect("toggled", self._handle_widget_toggled)
            menu.append(self.widget_item)

            self.autostart_item = Gtk.CheckMenuItem(label="Launch at Login")
            self.autostart_item.connect("toggled", self._handle_autostart_toggled)
            menu.append(self.autostart_item)

            menu.append(Gtk.SeparatorMenuItem())

            quit_item = Gtk.MenuItem(label="Quit")
            quit_item.connect("activate", lambda *_: self._on_quit())
            menu.append(quit_item)

            menu.show_all()
            self.indicator.set_menu(menu)
            self.available = True
        except Exception:
            self.indicator = None
            self.available = False

    def _handle_widget_toggled(self, item: Gtk.CheckMenuItem) -> None:
        if self._syncing_check or self._on_toggle_widget is None:
            return
        self._on_toggle_widget(item.get_active())

    def _handle_lead_widget_toggled(self, item: Gtk.CheckMenuItem) -> None:
        if self._syncing_check or self._on_toggle_lead_widget is None:
            return
        self._on_toggle_lead_widget(item.get_active())

    def sync_lead_widget_state(self, visible: bool) -> None:
        if self.lead_widget_item is None:
            return
        self._syncing_check = True
        try:
            if self.lead_widget_item.get_active() != bool(visible):
                self.lead_widget_item.set_active(bool(visible))
        finally:
            self._syncing_check = False

    def _handle_autostart_toggled(self, item: Gtk.CheckMenuItem) -> None:
        if self._syncing_check:
            return
        self._on_toggle_autostart(item.get_active())

    def update(self, payload: dict[str, Any]) -> None:
        if not self.available or self.indicator is None:
            return
        label, summary = format_tray_status(payload)
        self.indicator.set_label(label, "9,999d · 99/99")
        self.summary_item.set_label(summary)

        self._syncing_check = True
        try:
            if self.widget_item is not None:
                widget_enabled = bool(payload.get("widget", {}).get("enabled", True))
                if self.widget_item.get_active() != widget_enabled:
                    self.widget_item.set_active(widget_enabled)

            enabled = bool(payload.get("autostart_enabled", False))
            if self.autostart_item.get_active() != enabled:
                self.autostart_item.set_active(enabled)
        finally:
            self._syncing_check = False
