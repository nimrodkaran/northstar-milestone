from __future__ import annotations

import json
import re
import threading
from pathlib import Path
from typing import Optional

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gdk, Gio, GLib, Gtk, WebKit2  # noqa: E402

from goal_tracker.cloud_sync import CloudCrmSync  # noqa: E402
from goal_tracker.controller import GoalController  # noqa: E402
from goal_tracker.lead_widget import FloatingLeadWindow  # noqa: E402
from goal_tracker.mobile_server import MobileCrmServer  # noqa: E402
from goal_tracker.reminders import send_desktop_notification  # noqa: E402
from goal_tracker.supabase_store import SupabaseLeadsSync  # noqa: E402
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
        super().__init__(application=app, title="Northstar Milestone")
        self.app_ref = app
        self.controller = controller
        self.set_default_size(1440, 900)
        self.set_size_request(960, 640)
        icon_path = Path(__file__).resolve().parent / "web" / "icon.png"
        if icon_path.exists():
            self.set_icon_from_file(str(icon_path))
        self.set_decorated(False)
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
        settings.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.NEVER)

        self.add(self.webview)
        self.webview.load_uri(web_entry_path().as_uri())

        self.hud = FloatingHudWindow(
            get_state=lambda: self.controller.state,
            get_coords=lambda: (self.controller.widget_config.x, self.controller.widget_config.y),
            on_move=self.controller.save_widget_position,
            on_hide=self._on_hud_hidden,
            on_open_dashboard=lambda: self.open_page("countdown"),
            get_primary_amount=lambda: self.controller.net_worth_state.net_worth,
            on_open_page=self.open_page,
            get_habits_summary=self.controller.habits_today_summary,
            get_prefs=lambda: (self.controller.widget_config.compact, self.controller.widget_config.opacity),
            on_save_prefs=self.controller.save_widget_prefs,
        )

        self.lead_hud = FloatingLeadWindow(
            on_save_lead=self._on_quick_lead_saved,
            check_duplicate=self._is_duplicate_lead,
            find_duplicate=self._find_duplicate_lead,
            on_open_crm=lambda: self.open_page("leads"),
            on_visibility_changed=self._on_lead_visibility_changed,
            get_today_count=self._get_today_leads_count,
            get_coords=lambda: (self.controller.widget_config.lead_x, self.controller.widget_config.lead_y),
            on_move=self.controller.save_lead_widget_position,
            get_leads=lambda: [lead.to_dict() for lead in self.controller.leads_state.leads],
        )

        self.tray = TrayController(
            on_open_page=self.open_page,
            on_toggle_autostart=self._on_tray_toggle_autostart,
            on_quit=self._on_tray_quit,
            on_toggle_widget=self._on_tray_toggle_widget,
            on_toggle_lead_widget=lambda active: self.lead_hud.set_visible_state(active),
        )
        self.tray.update(self.controller.to_web_payload())
        self._tray_timer_id = GLib.timeout_add_seconds(60, self._on_tray_tick)
        self.sync_widget_visibility()

        self.mobile_server = MobileCrmServer(
            controller=self.controller,
            web_dir=web_entry_path().parent,
            port=8765,
            on_change=lambda: GLib.idle_add(self._on_mobile_leads_changed),
        )
        self.mobile_server.start()

        self.supabase_sync = SupabaseLeadsSync(
            controller=self.controller,
            on_local_updated=lambda: GLib.idle_add(self._on_mobile_leads_changed),
            on_status_changed=lambda: GLib.idle_add(self._on_sync_status_changed),
        )
        self.cloud_sync = CloudCrmSync(
            controller=self.controller,
            on_local_updated=lambda: GLib.idle_add(self._on_mobile_leads_changed),
        )
        self._supabase_timer_id: Optional[int] = None
        if self.supabase_sync.is_configured():
            self.supabase_sync.pull_async()
            self.supabase_sync.sync_modules_async()
            self._supabase_timer_id = GLib.timeout_add_seconds(60, self._on_supabase_poll)
        else:
            self.cloud_sync.sync_async()

        self.connect("realize", lambda *_: _apply_screen_fill_size(self))
        self.connect("window-state-event", self._on_window_state_event)
        self.connect("delete-event", self._on_delete_event)
        self.connect("destroy", self._on_destroy)

    def _on_delete_event(self, *_args) -> bool:
        if self.tray.available:
            self.hide()
            return True
        return False

    def _on_window_state_event(self, _w: Gtk.Widget, event: Gdk.EventWindowState) -> bool:
        if self._page_ready:
            is_max = bool(event.new_window_state & Gdk.WindowState.MAXIMIZED)
            self.webview.evaluate_javascript(
                f"window.setMaximizedState && window.setMaximizedState({'true' if is_max else 'false'});",
                -1, None, None, None, None, None,
            )
        return False

    def _minimize_window(self) -> bool:
        gdk_win = self.get_window()
        if gdk_win is not None:
            gdk_win.iconify()
        self.iconify()
        return False

    def _toggle_maximize_window(self) -> bool:
        if self.is_maximized():
            self.unmaximize()
            display = Gdk.Display.get_default()
            if display is not None:
                monitor = display.get_primary_monitor() or display.get_monitor(0)
                if monitor is not None:
                    wa = monitor.get_workarea()
                    w = min(1180, max(960, int(wa.width * 0.8)))
                    h = min(760, max(640, int(wa.height * 0.82)))
                    self.resize(w, h)
                    self.move(wa.x + (wa.width - w) // 2, wa.y + (wa.height - h) // 2)
        else:
            _apply_screen_fill_size(self)
        return False

    def _on_destroy(self, *_args) -> None:
        if getattr(self, "mobile_server", None) is not None:
            self.mobile_server.stop()
        if getattr(self, "_supabase_timer_id", None) is not None:
            GLib.source_remove(self._supabase_timer_id)
            self._supabase_timer_id = None
        if self._tray_timer_id is not None:
            GLib.source_remove(self._tray_timer_id)
            self._tray_timer_id = None
        if self.hud is not None:
            self.hud.destroy()
            self.hud = None

    def sync_widget_visibility(self) -> None:
        if self.hud is not None:
            if self.controller.widget_config.enabled:
                self.hud.show_hud()
            else:
                self.hud.hide_hud()
        if getattr(self, "lead_hud", None) is not None:
            lead_enabled = getattr(self.controller.widget_config, "lead_enabled", True)
            if lead_enabled and not self.lead_hud.get_visible():
                self.lead_hud.set_visible_state(True)
            elif not lead_enabled and self.lead_hud.get_visible():
                self.lead_hud.set_visible_state(False)
            if getattr(self, "tray", None) is not None:
                self.tray.sync_lead_widget_state(lead_enabled)

    def _on_lead_visibility_changed(self, visible: bool) -> None:
        if getattr(self, "tray", None) is not None:
            self.tray.sync_lead_widget_state(visible)
        if getattr(self.controller.widget_config, "lead_enabled", True) != bool(visible):
            self.controller.widget_config.lead_enabled = bool(visible)
            self.controller.widget_storage.save(self.controller.widget_config)

    def _on_hud_hidden(self) -> None:
        result = self.controller.handle_bridge_action({"action": "toggle_widget", "enabled": False})
        if result.get("render"):
            self._push_state()

    def _on_tray_toggle_widget(self, enabled: bool) -> None:
        result = self.controller.handle_bridge_action({"action": "toggle_widget", "enabled": enabled})
        self.sync_widget_visibility()
        if result.get("render"):
            self._push_state()

    def _on_supabase_poll(self) -> bool:
        if getattr(self, "supabase_sync", None) is not None and self.supabase_sync.is_configured():
            self.supabase_sync.pull_async()
            self.supabase_sync.sync_modules_async()
        return True

    def _sync_lead_action(self, result: dict) -> None:
        if not result.get("ok"):
            return
        sb = getattr(self, "supabase_sync", None)
        if sb is not None and sb.is_configured():
            if result.get("deleted_id"):
                sb.push_delete_async(str(result["deleted_id"]))
            elif isinstance(result.get("lead"), dict):
                sb.push_upsert_async(result["lead"])
            return
        if getattr(self, "cloud_sync", None) is not None:
            self.cloud_sync.sync_async()

    def _on_tray_tick(self) -> bool:
        self.tray.update(self.controller.to_web_payload())
        self.controller.check_and_send_nudge()
        sb = getattr(self, "supabase_sync", None)
        if sb is None or not sb.is_configured():
            if getattr(self, "cloud_sync", None) is not None:
                self.cloud_sync.sync_async()
        return True

    def _on_tray_toggle_autostart(self, enabled: bool) -> None:
        result = self.controller.handle_bridge_action({"action": "toggle_autostart", "enabled": enabled})
        if result.get("render"):
            self._push_state()

    def _on_tray_quit(self) -> None:
        if getattr(self, "mobile_server", None) is not None:
            self.mobile_server.stop()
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
            is_max = self.is_maximized()
            self.webview.evaluate_javascript(
                f"window.setMaximizedState && window.setMaximizedState({'true' if is_max else 'false'});",
                -1, None, None, None, None, None,
            )

    def _get_sync_status(self) -> dict:
        sb = getattr(self, "supabase_sync", None)
        if sb is not None and sb.is_configured():
            return sb.get_status()
        return {
            "configured": False,
            "provider": "local",
            "state": "unconfigured",
            "last_synced_ms": 0,
            "last_synced_at": "",
            "error": "",
            "pending_count": 0,
        }

    def _on_sync_status_changed(self) -> bool:
        if self._page_ready:
            sync_json = json.dumps(self._get_sync_status())
            self.webview.evaluate_javascript(
                f"window.updateLeadsSyncStatus && window.updateLeadsSyncStatus({sync_json});",
                -1,
                None,
                None,
                None,
                None,
                None,
            )
        return False

    def _push_state(self) -> None:
        payload = self.controller.to_web_payload()
        payload["leads_sync"] = self._get_sync_status()
        self.tray.update(payload)
        if self.hud is not None and self.hud.get_visible():
            self.hud.refresh()
        if getattr(self, "lead_hud", None) is not None:
            self.lead_hud.refresh_today_count()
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

    def _find_duplicate_lead(self, brand: str, url: str) -> Optional[dict]:
        b = brand.strip().lower()
        u = url.strip().lower().replace("https://", "").replace("http://", "").replace("www.", "").rstrip("/")
        for lead in self.controller.leads_state.leads:
            if b and lead.brand_name.strip().lower() == b:
                return lead.to_dict()
            if u:
                lu = lead.website_url.strip().lower().replace("https://", "").replace("http://", "").replace("www.", "").rstrip("/")
                if lu and (lu == u or lu.split("/")[0] == u.split("/")[0]):
                    return lead.to_dict()
        return None

    def _is_duplicate_lead(self, brand: str, url: str) -> bool:
        return self._find_duplicate_lead(brand, url) is not None

    def _get_today_leads_count(self) -> int:
        from datetime import date
        from goal_tracker.leads import is_lead_added_today
        today_str = date.today().isoformat()
        return sum(1 for lead in self.controller.leads_state.leads if is_lead_added_today(lead, today_str))

    def _on_quick_lead_saved(self, payload: dict) -> None:
        action = "lead_update" if payload.get("id") else "lead_add"
        result = self.controller.handle_bridge_action({"action": action, **payload})
        if result.get("render") and self._page_ready:
            self._push_state()
        self._sync_lead_action(result)

    def _on_mobile_leads_changed(self) -> bool:
        try:
            self.controller.state = self.controller.storage.load()
            self.controller.habit_state = self.controller.habit_storage.load()
            self.controller.net_worth_state = self.controller.net_worth_storage.load()
            self.controller.focus_state = self.controller.focus_storage.load()
        except Exception:
            pass
        if getattr(self, "lead_hud", None) is not None:
            self.lead_hud.refresh_today_count()
        if self._page_ready:
            self._push_state()
        return False

    def _emit_action_result(self, payload: dict) -> bool:
        res_json = json.dumps(payload)
        self.webview.evaluate_javascript(
            f"window.handleActionResult && window.handleActionResult({res_json});",
            -1,
            None,
            None,
            None,
            None,
            None,
        )
        return False

    def _on_js_message(self, _manager: WebKit2.UserContentManager, js_result: WebKit2.JavascriptResult) -> None:
        raw = js_result.get_js_value().to_string()
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            return

        action = payload.get("action")
        if action == "window_minimize":
            GLib.idle_add(self._minimize_window)
            return
        if action == "window_toggle_maximize":
            GLib.idle_add(self._toggle_maximize_window)
            return
        if action == "window_close":
            if self.tray.available:
                self.hide()
            else:
                self.close()
            return
        if action == "window_begin_drag":
            display = Gdk.Display.get_default()
            if display is not None:
                seat = display.get_default_seat()
                if seat is not None and seat.get_pointer() is not None:
                    _scr, rx, ry = seat.get_pointer().get_position()
                    self.begin_move_drag(1, int(rx), int(ry), Gdk.CURRENT_TIME)
            return
        if action == "clipboard_read":
            cb = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)
            text = cb.wait_for_text() or ""
            res_json = json.dumps({
                "ok": True,
                "scope": "clipboard_read",
                "target": str(payload.get("target") or ""),
                "text": text,
            })
            self.webview.evaluate_javascript(
                f"window.handleActionResult && window.handleActionResult({res_json});",
                -1,
                None,
                None,
                None,
                None,
                None,
            )
            return
        if action == "leads_sync_now":
            sb = getattr(self, "supabase_sync", None)
            if sb is not None and sb.is_configured():
                sb.pull_async()
                sb.sync_modules_async()
            elif getattr(self, "cloud_sync", None) is not None:
                self.cloud_sync.sync_async()
            else:
                self._on_sync_status_changed()
            return
        if action == "lead_send_phone":
            lead_id = str(payload.get("id") or "")
            lead = next((x for x in self.controller.leads_state.leads if x.id == lead_id), None)
            sb = getattr(self, "supabase_sync", None)
            if lead is None:
                self._emit_action_result({"ok": False, "scope": "lead_send_phone", "lead_id": lead_id, "message": "Lead not found."})
                return
            if sb is None or not sb.is_configured():
                self._emit_action_result({"ok": False, "scope": "lead_send_phone", "lead_id": lead_id, "message": "Supabase sync not configured."})
                return
            contact = str(lead.contact_info or "").strip()
            brand = str(lead.brand_name or "Lead").strip()
            name = str(lead.contact_name or "").strip()
            m_phone = re.search(r"\+?\d[\d\s\-().]{6,}\d", contact)
            phone = m_phone.group(0).strip() if m_phone else ""
            title = f"Call {brand}" + (f" · {name}" if name else "")
            body = phone if phone else (contact if contact else "Tap to open Northstar CRM.")

            def _send_worker() -> None:
                ok, msg = sb.send_phone_push(
                    title=title,
                    body=body,
                    url="./",
                    lead_id=lead_id,
                    brand=brand,
                    name=name,
                    phone=phone,
                )
                GLib.idle_add(self._emit_action_result, {"ok": ok, "scope": "lead_send_phone", "lead_id": lead_id, "message": msg})

            threading.Thread(target=_send_worker, daemon=True, name="sb-send-phone").start()
            return

        result = self.controller.handle_bridge_action(payload)
        if result.get("toggle_lead_widget"):
            self.lead_hud.toggle_visible()
        if result.get("render"):
            self._page_ready = True
            self._push_state()
        if str(action or "").startswith("lead_"):
            self._sync_lead_action(result)
        elif result.get("ok") and getattr(self, "supabase_sync", None) is not None and self.supabase_sync.is_configured():
            self.supabase_sync.sync_modules_async()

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
            flags=Gio.ApplicationFlags.HANDLES_COMMAND_LINE,
        )
        self.start_minimized = start_minimized
        self.force_widget = force_widget
        self.window: Optional[GoalCountdownWindow] = None

    def _ensure_window(self) -> None:
        if self.window is not None:
            return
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

    def do_command_line(self, command_line: Gio.ApplicationCommandLine) -> int:
        args = command_line.get_arguments()[1:]
        if "--toggle-lead-widget" in args:
            created = self.window is None
            self._ensure_window()
            if created:
                self.hold()
                self.window.sync_widget_visibility()
                if not self.window.lead_hud.get_visible():
                    self.window.lead_hud.set_visible_state(True)
            else:
                self.window.lead_hud.toggle_visible()
            return 0
        self.activate()
        return 0

    def do_activate(self) -> None:
        created = self.window is None
        self._ensure_window()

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
    import sys
    app = GoalApplication(start_minimized=start_minimized, force_widget=force_widget)
    return app.run(sys.argv)
