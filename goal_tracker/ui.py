from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gdk, Gio, GLib, Gtk, WebKit2  # noqa: E402

from goal_tracker.controller import GoalController  # noqa: E402
from goal_tracker.reminders import send_desktop_notification  # noqa: E402
from goal_tracker.tray import TrayController  # noqa: E402
from goal_tracker.widget import FloatingHudWindow  # noqa: E402


def web_entry_path() -> Path:
    """Return the path to the local WebKit2 UI HTML entry point."""
    return Path(__file__).resolve().parent / "web" / "index.html"


def load_stylesheet() -> Gtk.CssProvider:
    """Load fallback dark-mode GTK stylesheet for the outer window."""
    css_path = Path(__file__).with_name("style.css")
    provider = Gtk.CssProvider()
    provider.load_from_path(str(css_path))
    return provider


def _apply_screen_fill_size(window: Gtk.Window) -> None:
    """Resize window to monitor workarea and request WM maximization."""
    display = Gdk.Display.get_default()
    if display is not None:
        monitor = display.get_primary_monitor() or display.get_monitor(0)
        if monitor is not None:
            workarea = monitor.get_workarea()
            if workarea.width > 0 and workarea.height > 0:
                window.set_default_size(workarea.width, workarea.height)
                window.resize(workarea.width, workarea.height)
                window.move(workarea.x, workarea.y)
    window.maximize()


class GoalCountdownWindow(Gtk.ApplicationWindow):
    """Maximized native GTK 3 window hosting the WebKit2 UI and system tray integration."""

    def __init__(self, app: Gtk.Application, controller: GoalController) -> None:
        super().__init__(application=app, title="Goal Countdown")
        self.app_ref = app
        self.controller = controller
        self.set_default_size(1440, 900)
        self.set_size_request(960, 640)
        self.get_style_context().add_class("main-window")

        self._page_ready = False
        self._tray_timer_id: Optional[int] = None

        manager = WebKit2.UserContentManager()
        manager.register_script_message_handler("app")
        manager.connect("script-message-received::app", self._on_js_message)

        self.webview = WebKit2.WebView.new_with_user_content_manager(manager)
        self.webview.set_background_color(Gdk.RGBA(0.067, 0.067, 0.063, 1.0))
        self.webview.connect("context-menu", lambda *_args: True)
        self.webview.connect("load-changed", self._on_load_changed)

        settings = self.webview.get_settings()
        settings.set_enable_javascript(True)

        self.add(self.webview)
        self.webview.load_uri(web_entry_path().as_uri())

        self.hud = FloatingHudWindow(
            get_state=lambda: self.controller.state,
            get_coords=lambda: (self.controller.widget_config.x, self.controller.widget_config.y),
            on_move=self.controller.save_widget_position,
            on_hide=self._on_hud_hidden,
            on_open_dashboard=lambda: self.open_page("countdown"),
            get_primary_amount=lambda: self.controller.net_worth_state.net_worth,
        )

        self.tray = TrayController(
            on_open_page=self.open_page,
            on_toggle_autostart=self._on_tray_toggle_autostart,
            on_quit=self._on_tray_quit,
            on_toggle_widget=self._on_tray_toggle_widget,
        )
        self.tray.update(self.controller.to_web_payload())
        self._tray_timer_id = GLib.timeout_add_seconds(60, self._on_tray_tick)
        self.sync_widget_visibility()

        self.connect("realize", lambda *_: _apply_screen_fill_size(self))
        self.connect("delete-event", self._on_delete_event)
        self.connect("destroy", self._on_destroy)

    def _on_delete_event(self, *_args) -> bool:
        if self.tray.available:
            self.hide()
            return True
        return False

    def _on_destroy(self, *_args) -> None:
        if self._tray_timer_id is not None:
            GLib.source_remove(self._tray_timer_id)
            self._tray_timer_id = None
        if self.hud is not None:
            self.hud.destroy()
            self.hud = None

    def sync_widget_visibility(self) -> None:
        if self.hud is None:
            return
        if self.controller.widget_config.enabled:
            self.hud.show_hud()
        else:
            self.hud.hide_hud()

    def _on_hud_hidden(self) -> None:
        result = self.controller.handle_bridge_action({"action": "toggle_widget", "enabled": False})
        if result.get("render"):
            self._push_state()

    def _on_tray_toggle_widget(self, enabled: bool) -> None:
        result = self.controller.handle_bridge_action({"action": "toggle_widget", "enabled": enabled})
        self.sync_widget_visibility()
        if result.get("render"):
            self._push_state()

    def _on_tray_tick(self) -> bool:
        self.tray.update(self.controller.to_web_payload())
        self.controller.check_and_send_nudge()
        return True

    def _on_tray_toggle_autostart(self, enabled: bool) -> None:
        result = self.controller.handle_bridge_action({"action": "toggle_autostart", "enabled": enabled})
        if result.get("render"):
            self._push_state()

    def _on_tray_quit(self) -> None:
        self.app_ref.quit()

    def open_page(self, page: str) -> None:
        self.show_all()
        _apply_screen_fill_size(self)
        GLib.idle_add(_apply_screen_fill_size, self)
        self.present()
        if self._page_ready:
            page_json = json.dumps(page)
            self.webview.evaluate_javascript(
                f"window.switchAppPage && window.switchAppPage({page_json});",
                -1,
                None,
                None,
                None,
                None,
                None,
            )

    def _on_load_changed(self, _webview: WebKit2.WebView, event: WebKit2.LoadEvent) -> None:
        if event == WebKit2.LoadEvent.FINISHED:
            self._page_ready = True
            self._push_state()

    def _push_state(self) -> None:
        payload = self.controller.to_web_payload()
        self.tray.update(payload)
        if self.hud is not None and self.hud.get_visible():
            self.hud.refresh()
        payload_json = json.dumps(payload)
        self.webview.evaluate_javascript(
            f"window.renderAppState && window.renderAppState({payload_json});",
            -1,
            None,
            None,
            None,
            None,
            None,
        )

    def _on_js_message(self, _manager: WebKit2.UserContentManager, js_result: WebKit2.JavascriptResult) -> None:
        raw = js_result.get_js_value().to_string()
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            return

        result = self.controller.handle_bridge_action(payload)
        if result.get("render"):
            self._page_ready = True
            self._push_state()

        if not result.get("quiet"):
            res_json = json.dumps(result)
            self.webview.evaluate_javascript(
                f"window.handleActionResult && window.handleActionResult({res_json});",
                -1,
                None,
                None,
                None,
                None,
                None,
            )


class GoalApplication(Gtk.Application):
    """GTK Application managing stylesheet loading, tray presence, and maximized window."""

    def __init__(self, start_minimized: bool = False, force_widget: bool = False) -> None:
        super().__init__(
            application_id="local.nimrod.GoalCountdownApp",
            flags=Gio.ApplicationFlags.FLAGS_NONE,
        )
        self.start_minimized = start_minimized
        self.force_widget = force_widget
        self.window: Optional[GoalCountdownWindow] = None

    def do_activate(self) -> None:
        created = self.window is None
        if created:
            screen = Gdk.Screen.get_default()
            if screen is not None:
                provider = load_stylesheet()
                Gtk.StyleContext.add_provider_for_screen(
                    screen,
                    provider,
                    Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION,
                )
            controller = GoalController(
                notify_fn=lambda title, body: send_desktop_notification(title, body, self),
            )
            if self.force_widget and not controller.widget_config.enabled:
                controller.handle_bridge_action({"action": "toggle_widget", "enabled": True})
            self.window = GoalCountdownWindow(self, controller)

        if created and self.start_minimized and (self.window.tray.available or self.window.controller.widget_config.enabled):
            self.hold()
            self.window.sync_widget_visibility()
            GLib.timeout_add_seconds(2, self.window.hud._restore_if_enabled)
            return

        self.window.sync_widget_visibility()
        self.window.show_all()
        _apply_screen_fill_size(self.window)
        GLib.idle_add(_apply_screen_fill_size, self.window)
        self.window.present()


def run_app(start_minimized: bool = False, force_widget: bool = False) -> int:
    app = GoalApplication(start_minimized=start_minimized, force_widget=force_widget)
    return app.run(None)
