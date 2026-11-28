from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Optional

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
from gi.repository import Gdk, GLib, Gtk  # noqa: E402

from goal_tracker.models import GoalState, compute_countdown, format_currency
from goal_tracker.storage import JsonFileStore, default_data_dir


def default_widget_path() -> Path:
    """Return default persistence path for the floating HUD widget preferences."""
    return default_data_dir() / "widget.json"


@dataclass
class WidgetConfig:
    """Persisted visibility and screen coordinates for the floating HUD widget."""

    enabled: bool = True
    x: Optional[int] = None
    y: Optional[int] = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "x": self.x,
            "y": self.y,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> WidgetConfig:
        raw_x = data.get("x")
        raw_y = data.get("y")
        x_val = int(raw_x) if isinstance(raw_x, (int, float)) else None
        y_val = int(raw_y) if isinstance(raw_y, (int, float)) else None
        return cls(
            enabled=bool(data.get("enabled", True)),
            x=x_val,
            y=y_val,
        )


class WidgetStorage(JsonFileStore[WidgetConfig]):
    """Atomic JSON persistence for WidgetConfig."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_widget_path(),
            factory=WidgetConfig,
            deserializer=WidgetConfig.from_dict,
            serializer=lambda cfg: cfg.to_dict(),
        )


def format_hud_text(state: GoalState, now: Optional[datetime] = None) -> dict[str, Any]:
    """Compute compact countdown and currency readout for the floating HUD widget."""
    cd = compute_countdown(state.target_date, now=now)
    current = max(0.0, state.current_total)
    target = state.target_amount
    fraction = min(1.0, max(0.0, current / target)) if target > 0 else 0.0
    pct = min(999.9, (current / target) * 100.0) if target > 0 else 0.0
    current_str = format_currency(current)
    target_str = format_currency(target)

    return {
        "days": f"{cd.days:02d}",
        "hours": f"{cd.hours:02d}",
        "minutes": f"{cd.minutes:02d}",
        "seconds": f"{cd.seconds:02d}",
        "money_line": f"{current_str}/{target_str}",
        "pct_line": f"{pct:.1f}%",
        "fraction": fraction,
        "is_expired": cd.is_expired,
    }


class FloatingHudWindow(Gtk.Window):
    """Always-on-top compact floating HUD displaying DD HH MM SS and $current/$target."""

    def __init__(
        self,
        get_state: Callable[[], GoalState],
        get_coords: Callable[[], tuple[Optional[int], Optional[int]]],
        on_move: Callable[[int, int], None],
        on_hide: Callable[[], None],
        on_open_dashboard: Callable[[], None],
    ) -> None:
        super().__init__(type=Gtk.WindowType.TOPLEVEL)
        self._get_state = get_state
        self._get_coords = get_coords
        self._on_move = on_move
        self._on_hide = on_hide
        self._on_open_dashboard = on_open_dashboard
        self._tick_id: Optional[int] = None
        self._save_move_id: Optional[int] = None
        self._positioned = False
        self._user_hidden = False
        self._window_group = Gtk.WindowGroup()
        self._window_group.add_window(self)

        self.set_title("Goal Countdown HUD")
        self.set_decorated(False)
        self.set_resizable(False)
        self.set_keep_above(True)
        self.stick()
        self.set_skip_taskbar_hint(True)
        self.set_skip_pager_hint(True)
        self.set_accept_focus(False)
        self.set_type_hint(Gdk.WindowTypeHint.NORMAL)
        self.set_transient_for(None)
        self.get_style_context().add_class("hud-window")

        screen = self.get_screen()
        if screen is not None:
            visual = screen.get_rgba_visual()
            if visual is not None:
                self.set_visual(visual)
            if screen.is_composited():
                self.get_style_context().add_class("hud-composited")
            screen.connect("composited-changed", self._on_composited_changed)

        frame = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
        frame.get_style_context().add_class("hud-frame")

        top_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=6)
        self._money_label = Gtk.Label(label="$0/$1,000,000")
        self._money_label.set_halign(Gtk.Align.START)
        self._money_label.get_style_context().add_class("hud-money")

        close_btn = Gtk.Button(label="×")
        close_btn.set_can_focus(False)
        close_btn.set_relief(Gtk.ReliefStyle.NONE)
        close_btn.set_valign(Gtk.Align.CENTER)
        close_btn.set_tooltip_text("Hide floating widget (re-enable from tray)")
        close_btn.get_style_context().add_class("hud-close-btn")
        close_btn.connect("clicked", self._handle_close_clicked)

        top_row.pack_start(self._money_label, False, False, 0)
        top_row.pack_end(close_btn, False, False, 0)

        bottom_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=10)
        time_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        self._unit_labels: dict[str, Gtk.Label] = {}
        for key, caption in (("days", "DD"), ("hours", "HH"), ("minutes", "MM"), ("seconds", "SS")):
            col = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=0)
            num_lbl = Gtk.Label(label="00")
            num_lbl.get_style_context().add_class("hud-num")
            unit_lbl = Gtk.Label(label=caption)
            unit_lbl.get_style_context().add_class("hud-unit")
            col.pack_start(num_lbl, False, False, 0)
            col.pack_start(unit_lbl, False, False, 0)
            time_row.pack_start(col, False, False, 0)
            self._unit_labels[key] = num_lbl

        self._pct_label = Gtk.Label(label="0.0%")
        self._pct_label.set_valign(Gtk.Align.CENTER)
        self._pct_label.get_style_context().add_class("hud-pct")

        bottom_row.pack_start(time_row, False, False, 0)
        bottom_row.pack_end(self._pct_label, False, False, 0)

        self._progress = Gtk.ProgressBar()
        self._progress.get_style_context().add_class("hud-progress")

        frame.pack_start(top_row, False, False, 0)
        frame.pack_start(bottom_row, False, False, 0)
        frame.pack_start(self._progress, False, False, 0)

        drag_box = Gtk.EventBox()
        drag_box.add(frame)
        drag_box.set_tooltip_text("Drag to move · Double-click to open Goal Countdown")
        drag_box.add_events(Gdk.EventMask.BUTTON_PRESS_MASK)
        drag_box.connect("button-press-event", self._on_button_press)

        self.add(drag_box)
        self.connect("realize", self._on_realized)
        self.connect("map-event", self._on_mapped)
        self.connect("window-state-event", self._on_window_state)
        self.connect("configure-event", self._on_configured)
        self.connect("delete-event", self._on_delete_event)
        self.connect("destroy", self._on_destroy)

        self.refresh()

    def show_hud(self) -> None:
        self._user_hidden = False
        self.refresh()
        self.show_all()
        self.deiconify()
        self.set_keep_above(True)
        self.stick()
        self._ensure_position()
        self._start_timer()

    def hide_hud(self) -> None:
        self._user_hidden = True
        self._stop_timer()
        self.hide()

    def refresh(self) -> None:
        snap = format_hud_text(self._get_state())
        for key in ("days", "hours", "minutes", "seconds"):
            self._unit_labels[key].set_text(snap[key])
        self._money_label.set_text(snap["money_line"])
        self._pct_label.set_text(snap["pct_line"])
        self._progress.set_fraction(snap["fraction"])

    def _start_timer(self) -> None:
        if self._tick_id is None:
            self._tick_id = GLib.timeout_add_seconds(1, self._on_tick)

    def _stop_timer(self) -> None:
        if self._tick_id is not None:
            GLib.source_remove(self._tick_id)
            self._tick_id = None

    def _on_tick(self) -> bool:
        if not self.get_visible():
            self._tick_id = None
            return False
        self.refresh()
        return True

    def _ensure_position(self) -> None:
        saved_x, saved_y = self._get_coords()
        if saved_x is not None and saved_y is not None:
            self.move(saved_x, saved_y)
            self._positioned = True
            return
        if self._positioned:
            return

        display = Gdk.Display.get_default()
        if display is not None:
            monitor = display.get_primary_monitor() or display.get_monitor(0)
            if monitor is not None:
                workarea = monitor.get_workarea()
                alloc_w = max(self.get_allocated_width(), 220)
                pos_x = max(workarea.x, workarea.x + workarea.width - alloc_w - 22)
                pos_y = workarea.y + 20
                self.move(pos_x, pos_y)
                self._positioned = True

    def _on_realized(self, *_args) -> None:
        gdk_win = self.get_window()
        if gdk_win is not None:
            gdk_win.set_group(gdk_win)

    def _on_composited_changed(self, screen: Gdk.Screen) -> None:
        ctx = self.get_style_context()
        if screen.is_composited():
            ctx.add_class("hud-composited")
        else:
            ctx.remove_class("hud-composited")
        self.queue_draw()

    def _restore_if_enabled(self) -> bool:
        if not self._user_hidden and self.get_visible():
            self.deiconify()
            self.set_keep_above(True)
            self.stick()
        return False

    def _on_window_state(self, _widget: Gtk.Widget, event: Gdk.EventWindowState) -> bool:
        if (
            not self._user_hidden
            and (event.changed_mask & Gdk.WindowState.ICONIFIED)
            and (event.new_window_state & Gdk.WindowState.ICONIFIED)
        ):
            GLib.idle_add(self._restore_if_enabled)
        return False

    def _on_mapped(self, *_args) -> bool:
        gdk_win = self.get_window()
        if gdk_win is not None:
            gdk_win.set_group(gdk_win)
        self.set_keep_above(True)
        self.stick()
        self._ensure_position()
        return False

    def _on_button_press(self, _widget: Gtk.Widget, event: Gdk.EventButton) -> bool:
        if event.button != 1:
            return False
        if event.type == Gdk.EventType._2BUTTON_PRESS:
            self._on_open_dashboard()
            return True
        if event.type == Gdk.EventType.BUTTON_PRESS:
            self.begin_move_drag(event.button, int(event.x_root), int(event.y_root), event.time)
            return True
        return False

    def _on_configured(self, _widget: Gtk.Widget, event: Gdk.EventConfigure) -> bool:
        if not self.get_visible() or not self._positioned:
            return False
        if self._save_move_id is not None:
            GLib.source_remove(self._save_move_id)
        x_val, y_val = int(event.x), int(event.y)
        self._save_move_id = GLib.timeout_add(350, self._flush_move, x_val, y_val)
        return False

    def _flush_move(self, x_val: int, y_val: int) -> bool:
        self._save_move_id = None
        self._on_move(x_val, y_val)
        return False

    def _handle_close_clicked(self, *_args) -> None:
        self.hide_hud()
        self._on_hide()

    def _on_delete_event(self, *_args) -> bool:
        self.hide_hud()
        self._on_hide()
        return True

    def _on_destroy(self, *_args) -> None:
        self._stop_timer()
        if self._save_move_id is not None:
            GLib.source_remove(self._save_move_id)
            self._save_move_id = None
