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
    """Maximized native GTK 3 window hosting the gamified WebKit2 HUD."""

    def __init__(self, app: Gtk.Application, controller: GoalController) -> None:
        super().__init__(application=app, title="Goal Quest — $1M Countdown")
        self.controller = controller
        self.set_default_size(1440, 900)
        self.set_size_request(960, 640)
        self.get_style_context().add_class("main-window")

        self._timer_id: Optional[int] = None
        self._page_ready = False

        manager = WebKit2.UserContentManager()
        manager.register_script_message_handler("app")
        manager.connect("script-message-received::app", self._on_js_message)

        self.webview = WebKit2.WebView.new_with_user_content_manager(manager)
        self.webview.set_background_color(Gdk.RGBA(0.02, 0.031, 0.063, 1.0))
        self.webview.connect("context-menu", lambda *_args: True)
        self.webview.connect("load-changed", self._on_load_changed)

        settings = self.webview.get_settings()
        settings.set_enable_javascript(True)

        self.add(self.webview)
        self.webview.load_uri(web_entry_path().as_uri())

        self._timer_id = GLib.timeout_add_seconds(1, self._on_tick)
        self.connect("realize", lambda *_: _apply_screen_fill_size(self))
        self.connect("destroy", self._on_destroy)

    def _on_load_changed(self, _webview: WebKit2.WebView, event: WebKit2.LoadEvent) -> None:
        if event == WebKit2.LoadEvent.FINISHED:
            self._page_ready = True
            self._push_state()

    def _on_tick(self) -> bool:
        if self._page_ready:
            self._push_state()
        return True

    def _on_destroy(self, *_args) -> None:
        if self._timer_id is not None:
            GLib.source_remove(self._timer_id)
            self._timer_id = None

    def _push_state(self) -> None:
        payload_json = json.dumps(self.controller.to_web_payload())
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
    """GTK Application managing stylesheet loading and maximized window lifecycle."""

    def __init__(self) -> None:
        super().__init__(
            application_id="local.nimrod.GoalCountdownApp",
            flags=Gio.ApplicationFlags.FLAGS_NONE,
        )
        self.window: Optional[GoalCountdownWindow] = None

    def do_activate(self) -> None:
        if self.window is None:
            screen = Gdk.Screen.get_default()
            if screen is not None:
                provider = load_stylesheet()
                Gtk.StyleContext.add_provider_for_screen(
                    screen,
                    provider,
                    Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION,
                )
            controller = GoalController()
            self.window = GoalCountdownWindow(self, controller)
        self.window.show_all()
        _apply_screen_fill_size(self.window)
        GLib.idle_add(_apply_screen_fill_size, self.window)
        self.window.present()


def run_app() -> int:
    app = GoalApplication()
    return app.run(None)
