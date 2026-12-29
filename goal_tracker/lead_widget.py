from __future__ import annotations

import re
import subprocess
import time
from datetime import date, timedelta
from typing import Any, Callable, Optional
from urllib.parse import urlparse

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
from gi.repository import Gdk, GLib, Gtk  # noqa: E402

from goal_tracker.leads import LEAD_CHANNELS, LEAD_STATUSES

PROBLEM_PRESETS = (
    "No signup popup",
    "No incentive",
    "No welcome flow",
    "No SMS",
    "Weak abandoned cart",
    "No footer form",
    "Double opt-in",
)
PRIMARY_PROBLEMS = (
    ("No popup", "No signup popup"),
    ("No incentive", "No incentive"),
    ("No footer", "No footer form"),
    ("No welcome", "No welcome flow"),
)
EXTRA_PROBLEMS = (
    "Landed in spam",
    "Double opt-in",
    "Weak abandoned cart",
    "No SMS",
)


def _problem_order_rank(text: str) -> int:
    import re
    s = str(text or "").lower()
    if re.search(r"pop[\s-]?up", s):
        return 0
    if "incentive" in s:
        return 1
    if "footer" in s:
        return 2
    if "spam" in s:
        return 3
    if re.search(r"double[\s-]?opt", s):
        return 4
    if "welcome" in s:
        return 5
    return 100

NICHE_PRESETS = ("Skincare", "Apparel", "Face & Body Care", "Beauty", "Supplements", "Beverages", "Food", "Clothing Accessories", "Candy & Sweets", "Perfumes & Fragrances")


CHANNEL_SVG_MAP: dict[str, str] = {
    "Cold Call": '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="#f5f4f0"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.58.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.58 1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>',
    "Instagram DM": '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24"><defs><radialGradient id="ig-g" cx="30%" cy="107%" r="150%"><stop offset="0%" stop-color="#fdf497"/><stop offset="5%" stop-color="#fdf497"/><stop offset="45%" stop-color="#fd5949"/><stop offset="60%" stop-color="#d6249f"/><stop offset="90%" stop-color="#285aeb"/></radialGradient></defs><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#ig-g)"/><rect x="5.5" y="5.5" width="13" height="13" rx="3.8" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="16.1" cy="7.9" r="1.05" fill="#fff"/></svg>',
    "Cold Email": '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24"><path fill="#4285f4" d="M2 7.5V19a1.5 1.5 0 0 0 1.5 1.5H7V11L2 7.5z"/><path fill="#34a853" d="M22 7.5V19a1.5 1.5 0 0 1-1.5 1.5H17V11l5-3.5z"/><path fill="#fbbc04" d="M17 11V5.5l2.2-1.65A1.75 1.75 0 0 1 22 5.25V7.5L17 11z"/><path fill="#ea4335" d="M7 11V5.5L12 9.25 17 5.5V11l-5 3.75L7 11z"/><path fill="#c5221f" d="M2 5.25a1.75 1.75 0 0 1 2.8-1.4L7 5.5V11L2 7.5V5.25z"/></svg>',
    "LinkedIn": '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24"><rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#0A66C2"/><circle cx="7.4" cy="7.6" r="1.45" fill="#fff"/><rect x="6.15" y="10.1" width="2.5" height="7.7" rx="0.4" fill="#fff"/><path fill="#fff" d="M10.4 10.1h2.4v1.1h.04c.33-.63 1.15-1.3 2.38-1.3 2.54 0 3.01 1.67 3.01 3.85v4.05h-2.51v-3.59c0-.86-.02-1.96-1.2-1.96-1.2 0-1.38.94-1.38 1.9v3.65H10.4v-7.7z"/></svg>',
    "WhatsApp": '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#25D366"/><path fill="#fff" d="M12 5.2a6.6 6.6 0 0 0-5.7 9.9l-.8 3 3.1-.8A6.6 6.6 0 1 0 12 5.2zm3.7 9.3c-.2.5-.9.9-1.3 1-.3.1-.8.1-1.3-.1a10.4 10.4 0 0 1-1.2-.4c-2.1-.9-3.4-3-3.5-3.1-.1-.1-.9-1.1-.9-2.2s.6-1.6.8-1.8c.2-.2.4-.3.6-.3h.4c.1 0 .3 0 .4.3l.6 1.4c.1.1.1.2 0 .4-.1.1-.1.2-.2.3l-.3.3c-.1.1-.2.2-.1.4.1.2.6 1 1.3 1.6.9.8 1.6 1.1 1.9 1.2.2.1.3.1.4-.1l.6-.7c.1-.2.3-.2.5-.1l1.4.7c.2.1.3.2.3.3.1.1.1.6-.1 1z"/></svg>',
    "TikTok": '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#010101"/><path fill="#25F4EE" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z" transform="translate(-0.55 -0.4)"/><path fill="#FE2C55" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z" transform="translate(0.55 0.45)"/><path fill="#fff" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z"/></svg>',
    "Facebook": '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#1877F2"/><path fill="#fff" d="M15.4 12.8l.4-2.7h-2.6V8.4c0-.7.4-1.4 1.5-1.4h1.2V4.7s-1.1-.2-2.1-.2c-2.1 0-3.5 1.3-3.5 3.6v2H8v2.7h2.3v6.5h2.9v-6.5h2.2z"/></svg>',
    "Other": '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#9a978f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
}


class _WidgetCheckRow:
    """Adapter exposing CheckMenuItem-like API with mobile-matched right-side checkmark."""

    def __init__(self, btn: Gtk.Button, check_label: Gtk.Label, active: bool = False) -> None:
        self.menu_item = btn
        self.check_label = check_label
        self._active = bool(active)
        self._on_toggle: Optional[Callable[[Any], None]] = None
        self.check_label.set_text("✓" if self._active else "")
        self.menu_item.connect("clicked", self._handle_activate)

    def _handle_activate(self, *_args) -> None:
        self.set_active(not self._active)
        if self._on_toggle is not None:
            self._on_toggle(self)

    def get_active(self) -> bool:
        return self._active

    def set_active(self, active: bool) -> None:
        self._active = bool(active)
        self.check_label.set_text("✓" if self._active else "")
        ctx = self.menu_item.get_style_context()
        if self._active:
            ctx.add_class("active")
        else:
            ctx.remove_class("active")


class FloatingLeadWindow(Gtk.Window):
    """Always-on-top compact floating window for adding leads while prospecting in a browser."""

    def __init__(
        self,
        on_save_lead: Callable[[dict[str, Any]], None],
        check_duplicate: Optional[Callable[[str, str], bool]] = None,
        on_open_crm: Optional[Callable[[], None]] = None,
        on_visibility_changed: Optional[Callable[[bool], None]] = None,
        get_today_count: Optional[Callable[[], int]] = None,
        get_coords: Optional[Callable[[], tuple[Optional[int], Optional[int]]]] = None,
        on_move: Optional[Callable[[int, int], None]] = None,
        get_leads: Optional[Callable[[], list[dict[str, Any]]]] = None,
        find_duplicate: Optional[Callable[[str, str], Optional[dict[str, Any]]]] = None,
    ) -> None:
        super().__init__(type=Gtk.WindowType.TOPLEVEL)
        self._on_save_lead = on_save_lead
        self._check_duplicate = check_duplicate
        self._find_duplicate = find_duplicate
        self._on_open_crm = on_open_crm
        self._on_visibility_changed = on_visibility_changed
        self._get_today_count = get_today_count
        self._get_coords = get_coords
        self._on_move = on_move
        self._get_leads = get_leads
        self._editing_lead_id: Optional[str] = None
        self._dup_lead: Optional[dict[str, Any]] = None
        self._leads_by_id: dict[str, dict[str, Any]] = {}
        self._loading_lead = False
        self._positioned = False
        self._save_move_id: Optional[int] = None
        self._auto_filled_date = False
        self._updating_date_programmatically = False
        self._restoring_undo = False
        self._undo_stack: list[dict[str, str]] = []
        self._last_snapshot: dict[str, str] = {}
        self._last_edit_time = 0.0
        self._last_edit_field = ""

        self.set_title("Add Lead")
        self.set_decorated(False)
        self.set_resizable(False)
        self.set_keep_above(True)
        self.stick()
        self.set_skip_taskbar_hint(True)
        self.set_accept_focus(True)
        self.set_default_size(1, -1)
        self.get_style_context().add_class("hud-window")
        self.get_style_context().add_class("lead-hud")
        screen = self.get_screen()
        if screen is not None:
            visual = screen.get_rgba_visual()
            if visual is not None:
                self.set_visual(visual)
            if screen.is_composited():
                self.get_style_context().add_class("hud-composited")
        self.add_events(Gdk.EventMask.BUTTON_PRESS_MASK)
        self.connect("button-press-event", self._on_window_click)
        self.connect("key-press-event", self._on_key_press)
        self.connect("configure-event", self._on_configured)

        outer = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=3)
        outer.get_style_context().add_class("hud-frame")

        # Draggable header bar
        header_event = Gtk.EventBox()
        header_box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=4)
        self._title_lbl = Gtk.Label(label="ADD LEAD")
        self._title_lbl.get_style_context().add_class("hud-money")
        self._title_lbl.set_halign(Gtk.Align.START)
        self._today_lbl = Gtk.Label(label="Today: 0")
        self._today_lbl.get_style_context().add_class("hud-pct")
        self._today_lbl.set_halign(Gtk.Align.START)
        self._today_lbl.set_valign(Gtk.Align.CENTER)
        self._today_lbl.set_margin_start(6)
        self._today_lbl.set_tooltip_text("Leads added today")
        self._today_lbl.set_no_show_all(True)
        self._today_lbl.hide()
        self._tocall_lbl = Gtk.Label(label="To Call: 0 / 0")
        self._tocall_lbl.get_style_context().add_class("hud-tocall")
        self._tocall_lbl.set_halign(Gtk.Align.START)
        self._tocall_lbl.set_valign(Gtk.Align.CENTER)
        self._tocall_lbl.set_margin_start(4)
        self._tocall_lbl.set_tooltip_text("To Call leads (Today / Total)")
        self._tocall_lbl.set_no_show_all(True)
        self._tocall_lbl.hide()
        self._min_btn = Gtk.Button(label="+")
        self._min_btn.set_relief(Gtk.ReliefStyle.NONE)
        self._min_btn.set_tooltip_text("Roll up / Expand")
        self._min_btn.connect("clicked", lambda *_: self._toggle_rollup(self._min_btn))
        close_btn = Gtk.Button(label="×")
        close_btn.set_relief(Gtk.ReliefStyle.NONE)
        close_btn.connect("clicked", lambda *_: self.hide())
        header_box.pack_start(self._title_lbl, False, False, 0)
        header_box.pack_start(self._today_lbl, False, False, 0)
        header_box.pack_start(self._tocall_lbl, True, True, 0)
        header_box.pack_end(close_btn, False, False, 0)
        header_box.pack_end(self._min_btn, False, False, 0)
        if self._on_open_crm is not None:
            crm_btn = Gtk.Button(label="CRM")
            crm_btn.set_relief(Gtk.ReliefStyle.NONE)
            crm_btn.set_tooltip_text("Open Leads CRM")
            crm_btn.connect("clicked", lambda *_: self._on_open_crm())
            header_box.pack_end(crm_btn, False, False, 0)
        header_event.add(header_box)
        header_event.add_events(Gdk.EventMask.BUTTON_PRESS_MASK)
        header_event.connect("button-press-event", self._on_drag)
        outer.pack_start(header_event, False, False, 0)

        self._body_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=3)
        outer.pack_start(self._body_box, True, True, 0)

        # Search existing lead to edit
        self._search_entry = Gtk.Entry()
        self._search_entry.set_width_chars(9)
        self._search_entry.set_icon_from_icon_name(Gtk.EntryIconPosition.PRIMARY, "system-search-symbolic")
        self._search_entry.connect("focus-in-event", lambda *_: (self._refresh_search_store(), False)[1])
        self._search_entry.connect("changed", lambda *_: self._on_search_changed())
        self._search_entry.connect("activate", lambda *_: self._select_first_search_result())
        self._body_box.pack_start(self._wrap_entry_placeholder(self._search_entry, "Search existing lead to edit...", margin_start=30), False, False, 0)

        self._search_results = Gtk.ListBox()
        self._search_results.get_style_context().add_class("lead-search-list")
        self._search_results.set_selection_mode(Gtk.SelectionMode.SINGLE)
        self._search_results.set_activate_on_single_click(True)
        self._search_results.connect("row-activated", self._on_search_row_activated)
        self._search_scroll = Gtk.ScrolledWindow()
        self._search_scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        self._search_scroll.set_max_content_height(130)
        self._search_scroll.set_propagate_natural_height(True)
        self._search_scroll.add(self._search_results)
        self._search_scroll.set_no_show_all(True)
        self._search_scroll.hide()
        self._body_box.pack_start(self._search_scroll, False, False, 0)

        # Row 1: Brand + URL + Paste
        self._brand = self._make_entry("Brand Name *")
        self._url = self._make_entry("Website URL *")
        self._brand.connect("changed", lambda *_: self._update_dup_warning())
        self._url.connect("changed", lambda *_: (self._update_dup_warning(), self._sync_open_url_btn(), self._schedule_niche_detect()))
        self._open_url_btn = Gtk.Button(label="↗")
        self._open_url_btn.get_style_context().add_class("lead-prob-chip")
        self._open_url_btn.set_tooltip_text("Open website in Firefox")
        self._open_url_btn.connect("clicked", lambda *_: self._open_url_in_browser())
        self._open_url_btn.set_no_show_all(True)
        self._open_url_btn.hide()
        paste_btn = Gtk.Button(label="Paste")
        paste_btn.set_tooltip_text("Paste URL from clipboard & auto-fill Brand (Ctrl+Shift+V)")
        paste_btn.connect("clicked", lambda *_: self._paste_url())
        self._contact_name_box, self._contact_name_tv, self._contact_name_buf = self._make_multiline_entry("Contact Name")
        self._niche = self._make_entry("Niche")

        row1 = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=4)
        row1.pack_start(self._wrap_entry_placeholder(self._brand, "Brand Name *"), True, True, 0)
        row1.pack_start(self._wrap_entry_placeholder(self._url, "Website URL *"), True, True, 0)
        row1.pack_start(self._open_url_btn, False, False, 0)
        row1.pack_start(paste_btn, False, False, 0)
        self._body_box.pack_start(row1, False, False, 0)

        # Row 2: Contact Name + Phone / Email * + Niche + Niche presets dropdown
        self._info_box, self._info_tv, self._info_buf = self._make_multiline_entry("Contact Info *")
        self._info_buf.connect("changed", lambda *_: self._auto_detect_channels())
        niche_btn = Gtk.MenuButton(label="▾")
        niche_btn.set_tooltip_text("Pick a common niche")
        niche_pop = Gtk.Popover.new(niche_btn)
        niche_pop.set_position(Gtk.PositionType.BOTTOM)
        niche_pop.set_constrain_to(Gtk.PopoverConstraint.NONE)
        niche_pop.get_style_context().add_class("lead-dark-pop")
        niche_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=1)
        self._niche_box = niche_box
        self._niche_pop = niche_pop
        self._niche_checks: dict[str, Gtk.Label] = {}
        niche_scroll = Gtk.ScrolledWindow()
        niche_scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        niche_scroll.set_propagate_natural_height(True)
        niche_scroll.set_propagate_natural_width(True)
        niche_scroll.set_max_content_height(260)
        niche_scroll.add(niche_box)
        niche_scroll.show_all()
        niche_pop.add(niche_scroll)
        niche_pop.connect("show", lambda *_: self._rebuild_niche_menu())
        niche_btn.set_popover(niche_pop)

        niche_wrap = self._wrap_entry_placeholder(self._niche, "Niche")
        row2_sg = Gtk.SizeGroup(mode=Gtk.SizeGroupMode.HORIZONTAL)
        row2_sg.add_widget(self._contact_name_box)
        row2_sg.add_widget(self._info_box)
        row2_sg.add_widget(niche_wrap)

        row2 = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=4)
        row2.pack_start(self._contact_name_box, True, True, 0)
        row2.pack_start(self._info_box, True, True, 0)
        row2.pack_start(niche_wrap, True, True, 0)
        row2.pack_start(niche_btn, False, False, 0)
        self._body_box.pack_start(row2, False, False, 0)

        # Row 3: Channels dropdown (compact popover with SVG icons + right-side checkmarks) + Contacted Date + Today/Tomorrow
        self._channel_btn = Gtk.MenuButton(label="Cold Call ▾")
        self._channel_btn.set_tooltip_text("Select one or more outreach channels")
        ch_pop = Gtk.Popover.new(self._channel_btn)
        ch_pop.set_position(Gtk.PositionType.BOTTOM)
        ch_pop.set_constrain_to(Gtk.PopoverConstraint.NONE)
        ch_pop.get_style_context().add_class("lead-dark-pop")
        ch_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=1)
        self._channel_items: dict[str, _WidgetCheckRow] = {}
        for ch in LEAD_CHANNELS:
            mi, chk = self._make_menu_row(ch, checked=(ch == "Cold Call"), svg=CHANNEL_SVG_MAP.get(ch))
            row = _WidgetCheckRow(mi, chk, active=(ch == "Cold Call"))
            row._on_toggle = lambda _r: self._update_channel_btn_label()
            ch_box.pack_start(mi, False, False, 0)
            self._channel_items[ch] = row
        ch_box.show_all()
        ch_pop.add(ch_box)
        self._channel_btn.set_popover(ch_pop)

        date_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=4)
        self._date_contacted = self._make_entry("Contacted Date")
        self._date_contacted.set_tooltip_text("Click to pick a date from calendar")
        self._date_contacted.connect("changed", self._on_date_contacted_changed)
        self._date_contacted.connect("button-press-event", self._on_date_entry_clicked)
        today_btn = Gtk.Button(label="Today")
        today_btn.connect("clicked", lambda *_: self._set_contacted_date(date.today().strftime("%d-%m-%Y"), auto=False))
        tmrw_btn = Gtk.Button(label="Tomorrow")
        tmrw_btn.connect("clicked", lambda *_: self._set_contacted_date((date.today() + timedelta(days=1)).strftime("%d-%m-%Y"), auto=False))
        date_row.pack_start(self._channel_btn, False, False, 0)
        date_row.pack_start(self._wrap_entry_placeholder(self._date_contacted, "Date Contacted *"), True, True, 0)
        date_row.pack_start(today_btn, False, False, 0)
        date_row.pack_start(tmrw_btn, False, False, 0)
        self._body_box.pack_start(date_row, False, False, 0)

        # Row 4: Status (dark color-coded dropdown menu with right-side checkmarks) + Quick notes
        self._status_value = LEAD_STATUSES[0]
        self._status = Gtk.MenuButton(label=f"{self._status_value} ▾")
        self._status.get_style_context().add_class("lead-status-btn")
        self._status.set_tooltip_text("Select lead status")
        st_cls_map = {
            "Won": "st-won",
            "Booked": "st-booked",
            "Replied": "st-replied",
            "Follow-up": "st-followup",
            "Called": "st-called",
            "Didn't Connect": "st-didnt-connect",
            "Lost": "st-lost",
        }
        status_pop = Gtk.Popover.new(self._status)
        status_pop.set_position(Gtk.PositionType.BOTTOM)
        status_pop.set_constrain_to(Gtk.PopoverConstraint.NONE)
        status_pop.get_style_context().add_class("lead-dark-pop")
        status_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=1)
        self._status_checks: dict[str, Gtk.Label] = {}
        for st in LEAD_STATUSES:
            mi, chk = self._make_menu_row(st, checked=(st == self._status_value))
            if st in st_cls_map:
                mi.get_style_context().add_class(st_cls_map[st])
            mi.connect("clicked", lambda _w, val=st, p=status_pop: (self._set_status_value(val), p.popdown()))
            status_box.pack_start(mi, False, False, 0)
            self._status_checks[st] = chk
        status_box.show_all()
        status_pop.add(status_box)
        self._status.set_popover(status_pop)
        self._apply_status_style()

        self._notes = self._make_entry("Quick notes...")
        status_notes_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=4)
        status_notes_row.pack_start(self._status, False, False, 0)
        status_notes_row.pack_start(self._wrap_entry_placeholder(self._notes, "Quick notes..."), True, True, 0)
        self._body_box.pack_start(status_notes_row, False, False, 0)

        # Problem Found *
        self._body_box.pack_start(self._section_label("PROBLEM FOUND *"), False, False, 0)
        self._problem_buf = Gtk.TextBuffer()
        self._prob_tv = Gtk.TextView(buffer=self._problem_buf)
        self._prob_tv.set_wrap_mode(Gtk.WrapMode.WORD_CHAR)
        self._prob_tv.set_can_focus(True)
        self._prob_tv.set_left_margin(8)
        self._prob_tv.set_right_margin(28)
        self._prob_tv.set_top_margin(6)
        self._prob_tv.set_bottom_margin(6)
        self._prob_tv.connect("key-press-event", self._on_key_press)
        prob_scroll = Gtk.ScrolledWindow()
        prob_scroll.get_style_context().add_class("lead-prob-scroll")
        prob_scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        prob_scroll.set_min_content_height(30)
        prob_scroll.set_max_content_height(42)
        prob_scroll.add(self._prob_tv)
        prob_scroll.connect("button-press-event", lambda *_: (self._prob_tv.grab_focus(), False)[1])
        prob_overlay = Gtk.Overlay()
        prob_overlay.add(prob_scroll)
        copy_prob_btn = Gtk.Button()
        copy_img = Gtk.Image.new_from_icon_name("edit-copy-symbolic", Gtk.IconSize.MENU)
        copy_img.set_pixel_size(11)
        copy_prob_btn.set_image(copy_img)
        copy_prob_btn.get_style_context().add_class("lead-copy-btn")
        copy_prob_btn.set_relief(Gtk.ReliefStyle.NONE)
        copy_prob_btn.set_tooltip_text("Copy problem text")
        copy_prob_btn.set_halign(Gtk.Align.END)
        copy_prob_btn.set_valign(Gtk.Align.START)
        copy_prob_btn.set_margin_end(3)
        copy_prob_btn.set_margin_top(3)
        copy_prob_btn.connect("clicked", lambda *_: self._copy_problem_text())
        prob_overlay.add_overlay(copy_prob_btn)
        self._body_box.pack_start(prob_overlay, False, False, 0)

        self._prob_chips_box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=3)
        self._prob_buttons: list[Gtk.ToggleButton] = []
        for short_lbl, full_text in PRIMARY_PROBLEMS:
            tb = Gtk.ToggleButton(label=short_lbl)
            tb.get_style_context().add_class("lead-prob-chip")
            tb.set_tooltip_text(full_text)
            tb.connect("toggled", self._on_problem_toggled, short_lbl, full_text)
            self._prob_chips_box.pack_start(tb, True, True, 0)
            self._prob_buttons.append(tb)

        self._more_prob_btn = Gtk.MenuButton(label=f"+{len(EXTRA_PROBLEMS)} ▾")
        self._more_prob_btn.get_style_context().add_class("lead-prob-chip")
        self._more_prob_btn.set_tooltip_text("More problem presets")
        more_pop = Gtk.Popover.new(self._more_prob_btn)
        more_pop.set_position(Gtk.PositionType.BOTTOM)
        more_pop.set_constrain_to(Gtk.PopoverConstraint.NONE)
        more_pop.get_style_context().add_class("lead-dark-pop")
        more_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=1)
        self._extra_prob_items: list[_WidgetCheckRow] = []
        for full_text in EXTRA_PROBLEMS:
            mi, chk = self._make_menu_row(full_text)
            row = _WidgetCheckRow(mi, chk, active=False)
            row._on_toggle = lambda r, txt=full_text: self._on_extra_problem_toggled(r, txt)
            more_box.pack_start(mi, False, False, 0)
            self._extra_prob_items.append(row)
        more_box.show_all()
        more_pop.add(more_box)
        self._more_prob_btn.set_popover(more_pop)
        self._prob_chips_box.pack_start(self._more_prob_btn, False, False, 0)
        self._body_box.pack_start(self._prob_chips_box, False, False, 0)

        # Edit-mode Quick Bar: Touch counter (+1 Touch) + Quick Status Chips
        self._edit_quick_bar = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=4)
        self._touch_lbl = Gtk.Label(label="0 touches")
        self._touch_lbl.get_style_context().add_class("hud-habits")
        self._plus_touch_btn = Gtk.Button(label="+1 Touch")
        self._plus_touch_btn.get_style_context().add_class("lead-prob-chip")
        self._plus_touch_btn.set_tooltip_text("Log +1 outreach touch immediately")
        self._plus_touch_btn.connect("clicked", lambda *_: self._log_quick_touch())
        self._edit_quick_bar.pack_start(self._touch_lbl, False, False, 0)
        self._edit_quick_bar.pack_start(self._plus_touch_btn, False, False, 0)

        self._quick_status_btns: list[tuple[str, Gtk.Button]] = []
        for st_val, st_lbl in (
            ("Called", "Called"),
            ("Didn't Connect", "No Ans"),
            ("Replied", "Replied"),
            ("Booked", "Booked"),
            ("Lost", "Lost"),
        ):
            sb = Gtk.Button(label=st_lbl)
            sb.get_style_context().add_class("lead-prob-chip")
            sb.set_tooltip_text(f"Set status to {st_val}")
            sb.connect("clicked", lambda _w, s=st_val: self._set_quick_status(s))
            self._edit_quick_bar.pack_start(sb, False, False, 0)
            self._quick_status_btns.append((st_val, sb))
        self._edit_quick_bar.set_no_show_all(True)
        self._edit_quick_bar.hide()
        self._body_box.pack_start(self._edit_quick_bar, False, False, 0)

        # Status feedback + Clear + Save & Next
        foot = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=6)
        self._feedback = Gtk.Label(label="")
        self._feedback.set_halign(Gtk.Align.START)
        self._feedback.get_style_context().add_class("hud-pct")
        self._dup_edit_btn = Gtk.Button(label="Edit")
        self._dup_edit_btn.get_style_context().add_class("lead-prob-chip")
        self._dup_edit_btn.set_tooltip_text("Load this existing lead into the widget to edit")
        self._dup_edit_btn.connect("clicked", lambda *_: self._dup_lead and self._load_lead_for_edit(self._dup_lead))
        self._dup_edit_btn.set_no_show_all(True)
        self._dup_edit_btn.hide()
        clear_btn = Gtk.Button(label="Clear")
        clear_btn.connect("clicked", lambda *_: self._clear())
        self._save_btn = Gtk.Button(label="Save & Next")
        self._save_btn.get_style_context().add_class("lead-save-btn")
        self._save_btn.set_tooltip_text("Save lead and clear form (Ctrl+Enter)")
        self._save_btn.connect("clicked", lambda *_: self._submit())
        foot.pack_start(self._feedback, False, False, 0)
        foot.pack_start(self._dup_edit_btn, False, False, 0)
        foot.pack_end(self._save_btn, False, False, 0)
        foot.pack_end(clear_btn, False, False, 0)
        self._body_box.pack_start(foot, False, False, 0)

        self.add(outer)
        self._body_box.set_no_show_all(True)
        self._body_box.hide()
        self.resize(1, 1)
        self.connect("delete-event", lambda *_a: (self.set_visible_state(False), True)[1])
        self.connect("hide", lambda *_a: self._on_visibility_changed and self._on_visibility_changed(False))
        self.connect("show", lambda *_a: self._on_visibility_changed and self._on_visibility_changed(True))
        self._init_undo_tracking()
        self.refresh_today_count()

    @staticmethod
    def _section_label(text: str) -> Gtk.Label:
        lbl = Gtk.Label(label=text)
        lbl.set_halign(Gtk.Align.START)
        lbl.get_style_context().add_class("lead-sec-lbl")
        return lbl

    def _make_entry(self, _placeholder: str) -> Gtk.Entry:
        entry = Gtk.Entry()
        entry.set_width_chars(9)
        return entry

    def _wrap_entry_placeholder(self, entry: Gtk.Entry, placeholder: str, margin_start: int = 7) -> Gtk.Overlay:
        overlay = Gtk.Overlay()
        overlay.add(entry)
        ph = Gtk.Label(label=placeholder)
        ph.get_style_context().add_class("lead-inline-ph")
        ph.set_halign(Gtk.Align.START)
        ph.set_valign(Gtk.Align.CENTER)
        ph.set_margin_start(margin_start)
        ph.set_ellipsize(3)
        ph.set_sensitive(False)
        ph.set_no_show_all(True)
        ph.show()
        overlay.add_overlay(ph)
        overlay.set_overlay_pass_through(ph, True)
        if margin_start > 10:
            def _sync_ph_margin(_w, _alloc):
                if entry.get_realized():
                    rect = entry.get_text_area()
                    if rect.x > 0:
                        ph.set_margin_start(rect.x + 1)
            entry.connect("size-allocate", _sync_ph_margin)
        entry.connect("changed", lambda e: ph.set_visible(len(e.get_text()) == 0))
        return overlay

    def _make_multiline_entry(self, placeholder: str) -> tuple[Gtk.Overlay, Gtk.TextView, Gtk.TextBuffer]:
        buf = Gtk.TextBuffer()
        tv = Gtk.TextView(buffer=buf)
        tv.get_style_context().add_class("lead-inline-tv")
        tv.set_wrap_mode(Gtk.WrapMode.WORD_CHAR)
        tv.set_can_focus(True)
        tv.set_accepts_tab(False)
        tv.set_left_margin(6)
        tv.set_right_margin(6)
        tv.set_top_margin(5)
        tv.set_bottom_margin(3)
        tv.connect("key-press-event", self._on_key_press)
        scroll = Gtk.ScrolledWindow()
        scroll.get_style_context().add_class("lead-inline-scroll")
        scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.EXTERNAL)
        scroll.set_propagate_natural_height(True)
        scroll.set_min_content_height(24)
        scroll.set_max_content_height(26)
        scroll.add(tv)
        scroll.connect("button-press-event", lambda *_: (tv.grab_focus(), False)[1])
        overlay = Gtk.Overlay()
        overlay.add(scroll)
        ph = Gtk.Label(label=placeholder)
        ph.get_style_context().add_class("lead-inline-ph")
        ph.set_halign(Gtk.Align.START)
        ph.set_valign(Gtk.Align.CENTER)
        ph.set_margin_start(7)
        ph.set_ellipsize(3)
        ph.set_sensitive(False)
        ph.set_no_show_all(True)
        ph.show()
        overlay.add_overlay(ph)
        overlay.set_overlay_pass_through(ph, True)
        buf.connect("changed", lambda b: ph.set_visible(b.get_char_count() == 0))
        return overlay, tv, buf

    @staticmethod
    def _buf_text(buf: Gtk.TextBuffer) -> str:
        start, end = buf.get_bounds()
        return buf.get_text(start, end, True)

    def _auto_detect_channels(self) -> None:
        if self._restoring_undo or self._loading_lead:
            return
        text = self._buf_text(self._info_buf)
        if not text.strip():
            return
        detected: list[str] = []
        stripped = re.sub(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", " ", text)
        stripped = re.sub(r"(?:https?://|www\.|(?:instagram|instagr|facebook|fb|tiktok|linkedin|wa)\.(?:com|am|me)/?)[^\s,;]+", " ", stripped, flags=re.IGNORECASE)
        if len(re.sub(r"\D+", "", stripped)) >= 7:
            detected.append("Cold Call")
        if re.search(r"(?:instagram\.com|instagr\.am)", text, re.IGNORECASE):
            detected.append("Instagram DM")
        if re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text):
            detected.append("Cold Email")
        if re.search(r"linkedin\.com", text, re.IGNORECASE):
            detected.append("LinkedIn")
        if re.search(r"(?:wa\.me|whatsapp)", text, re.IGNORECASE):
            detected.append("WhatsApp")
        if re.search(r"tiktok\.com", text, re.IGNORECASE):
            detected.append("TikTok")
        if detected:
            for ch, item in self._channel_items.items():
                item.set_active(ch in detected)
            self._update_channel_btn_label()

    def _update_channel_btn_label(self) -> None:
        selected = [ch for ch, item in self._channel_items.items() if item.get_active()]
        if not selected:
            self._channel_btn.set_label("Channel ▾")
            self._channel_btn.set_tooltip_text("Select one or more outreach channels")
        elif len(selected) == 1:
            self._channel_btn.set_label(f"{selected[0]} ▾")
            self._channel_btn.set_tooltip_text(f"Channel: {selected[0]}")
        else:
            self._channel_btn.set_label(f"{len(selected)} Channels ▾")
            self._channel_btn.set_tooltip_text("Channels: " + ", ".join(selected))

    def _toggle_rollup(self, btn: Gtk.Button) -> None:
        visible = not self._body_box.get_visible()
        if visible:
            self._today_lbl.show()
            self._tocall_lbl.show()
            self._body_box.set_no_show_all(False)
            self._body_box.show_all()
            self._body_box.set_no_show_all(True)
            btn.set_label("—")
            self.refresh_today_count()
            self._brand.grab_focus()
        else:
            self._today_lbl.hide()
            self._tocall_lbl.hide()
            self._body_box.hide()
            btn.set_label("+")
            self.resize(1, 1)

    def _copy_problem_text(self) -> None:
        text = self._buf_text(self._problem_buf).strip()
        if not text:
            return
        clip = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)
        clip.set_text(text, -1)
        self._feedback.get_style_context().remove_class("hud-negative")
        self._feedback.set_text("Copied problem")
        GLib.timeout_add(1500, lambda: (self._feedback.set_text("") if self._feedback.get_text() == "Copied problem" else None, False)[1])

    def _paste_url(self) -> None:
        clip = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)
        raw = (clip.wait_for_text() or "").strip()
        if not raw:
            return
        parse_target = raw if raw.startswith(("http://", "https://")) else f"https://{raw}"
        host = urlparse(parse_target).netloc.lower()
        host = re.sub(r"^www\.", "", host)
        clean_url = host or raw
        self._url.set_text(clean_url)
        if not self._brand.get_text().strip():
            brand_part = host.split(".")[0] if host else ""
            if brand_part:
                guess = brand_part.replace("-", " ").title()
                self._auto_brand_guess = guess
                self._brand.set_text(guess)

    def _sync_open_url_btn(self) -> None:
        has_url = bool(self._url.get_text().strip())
        if has_url:
            self._open_url_btn.show()
        else:
            self._open_url_btn.hide()

    def _open_url_in_browser(self) -> None:
        raw = self._url.get_text().strip()
        if not raw:
            return
        if not raw.startswith(("http://", "https://")):
            raw = f"https://{raw}"
        try:
            subprocess.Popen(["firefox", raw], start_new_session=True)
        except Exception:
            pass

    def _on_key_press(self, _w: Gtk.Widget, event: Gdk.EventKey) -> bool:
        if event.keyval == Gdk.KEY_Escape:
            self.hide()
            return True
        if (event.state & Gdk.ModifierType.CONTROL_MASK) and event.keyval in (Gdk.KEY_Return, Gdk.KEY_KP_Enter):
            self._submit()
            return True
        if event.keyval == Gdk.KEY_slash:
            focused = self.get_focus()
            if (event.state & Gdk.ModifierType.CONTROL_MASK) or not isinstance(focused, (Gtk.Entry, Gtk.TextView)):
                self._search_entry.grab_focus()
                self._search_entry.select_region(0, -1)
                return True
        if (
            (event.state & Gdk.ModifierType.CONTROL_MASK)
            and (event.state & Gdk.ModifierType.SHIFT_MASK)
            and event.keyval in (Gdk.KEY_v, Gdk.KEY_V)
        ):
            self._paste_url()
            if not self._brand.get_text().strip():
                self._brand.grab_focus()
            else:
                self._contact_name_tv.grab_focus()
            return True
        if (
            (event.state & Gdk.ModifierType.CONTROL_MASK)
            and (event.state & Gdk.ModifierType.SHIFT_MASK)
            and event.keyval in (Gdk.KEY_l, Gdk.KEY_L)
        ):
            self.toggle_visible()
            return True
        if (
            (event.state & Gdk.ModifierType.CONTROL_MASK)
            and not (event.state & Gdk.ModifierType.SHIFT_MASK)
            and event.keyval in (Gdk.KEY_z, Gdk.KEY_Z)
        ):
            self._undo()
            return True
        return False

    def _undo_fields(self) -> dict[str, Any]:
        return {
            "brand": self._brand,
            "url": self._url,
            "niche": self._niche,
            "date_contacted": self._date_contacted,
            "notes": self._notes,
        }

    def _undo_buffers(self) -> dict[str, Gtk.TextBuffer]:
        return {
            "contact_name": self._contact_name_buf,
            "info": self._info_buf,
            "problem": self._problem_buf,
        }

    def _snapshot_fields(self) -> dict[str, str]:
        snap = {k: w.get_text() for k, w in self._undo_fields().items()}
        for k, buf in self._undo_buffers().items():
            snap[k] = self._buf_text(buf)
        return snap

    def _init_undo_tracking(self) -> None:
        self._last_snapshot = self._snapshot_fields()
        for name, widget in self._undo_fields().items():
            widget.connect("changed", lambda *_a, n=name: self._record_field_change(n))
        for name, buf in self._undo_buffers().items():
            buf.connect("changed", lambda *_a, n=name: self._record_field_change(n))

    def _record_field_change(self, field_name: str, force_new_step: bool = False) -> None:
        if self._restoring_undo or self._updating_date_programmatically:
            return
        cur = self._snapshot_fields()
        if cur == self._last_snapshot:
            return
        now = time.monotonic()
        prev_val = self._last_snapshot.get(field_name, "")
        cur_val = cur.get(field_name, "")
        is_single_char_typing = (
            not force_new_step
            and field_name == self._last_edit_field
            and (now - self._last_edit_time) < 0.8
            and abs(len(cur_val) - len(prev_val)) == 1
        )
        if not is_single_char_typing:
            self._undo_stack.append(dict(self._last_snapshot))
            if len(self._undo_stack) > 50:
                self._undo_stack.pop(0)
        self._last_snapshot = cur
        self._last_edit_time = now
        self._last_edit_field = field_name

    def _undo(self) -> None:
        if not self._undo_stack:
            return
        snap = self._undo_stack.pop()
        cur = self._snapshot_fields()
        self._restoring_undo = True
        focused = None
        try:
            for name, widget in self._undo_fields().items():
                val = snap.get(name, "")
                if widget.get_text() != val:
                    widget.set_text(val)
                    if focused is None:
                        focused = widget
            for name, buf in self._undo_buffers().items():
                val = snap.get(name, "")
                if cur.get(name, "") != val:
                    buf.set_text(val)
            self._last_snapshot = dict(snap)
            self._last_edit_field = ""
        finally:
            self._restoring_undo = False
        if focused is not None:
            focused.grab_focus()
            focused.set_position(-1)
        self._feedback.get_style_context().remove_class("hud-negative")
        self._feedback.set_text("Undone")
        GLib.timeout_add(1500, lambda: (self._feedback.set_text("") if self._feedback.get_text() == "Undone" else None, False)[1])

    def _compute_to_call_counts(self) -> tuple[int, int]:
        if self._get_leads is None:
            return (0, 0)
        try:
            leads = self._get_leads() or []
        except Exception:
            return (0, 0)
        today_str = date.today().isoformat()
        today_cnt = 0
        total_cnt = 0
        for lead in leads:
            if str(lead.get("status") or "") != "To Call":
                continue
            total_cnt += 1
            dc = str(lead.get("date_contacted") or "")
            ca = str(lead.get("created_at") or "")
            if dc == today_str or (not dc and ca.startswith(today_str)):
                today_cnt += 1
        return (today_cnt, total_cnt)

    def refresh_today_count(self) -> None:
        if self._get_today_count is not None:
            try:
                count = int(self._get_today_count())
            except Exception:
                count = 0
            self._today_lbl.set_text(f"Today: {count}")
        to_call_today, to_call_total = self._compute_to_call_counts()
        self._tocall_lbl.set_text(f"To Call: {to_call_today} / {to_call_total}")

    def _set_contacted_date(self, value: str, auto: bool) -> None:
        self._updating_date_programmatically = True
        try:
            self._date_contacted.set_text(value)
            self._auto_filled_date = auto
        finally:
            self._updating_date_programmatically = False

    def _on_date_contacted_changed(self, *_args) -> None:
        if not self._updating_date_programmatically:
            self._auto_filled_date = False

    def _close_cal_popup(self) -> None:
        win = getattr(self, "_cal_win", None)
        if win is not None:
            try:
                win.destroy()
            except Exception:
                pass
            self._cal_win = None

    def _on_date_entry_clicked(self, _w: Gtk.Widget, event: Gdk.EventButton) -> bool:
        if event.button != 1:
            return False
        if getattr(self, "_cal_win", None) is not None:
            self._close_cal_popup()
            return True
        win = Gtk.Window(type=Gtk.WindowType.TOPLEVEL)
        win.set_decorated(False)
        win.set_resizable(False)
        win.set_skip_taskbar_hint(True)
        win.set_skip_pager_hint(True)
        win.set_keep_above(True)
        win.set_transient_for(self)
        win.set_type_hint(Gdk.WindowTypeHint.POPUP_MENU)
        win.get_style_context().add_class("lead-cal-pop")
        self._cal_win = win

        screen = self.get_screen()
        visual = screen.get_rgba_visual() if screen else None
        if visual is not None:
            win.set_visual(visual)
        win.set_app_paintable(True)

        box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=6)
        box.set_margin_top(4)
        box.set_margin_bottom(4)
        box.set_margin_start(4)
        box.set_margin_end(4)
        chips = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=4)
        for lbl, delta in (("Today", 0), ("Tomorrow", 1)):
            cb = Gtk.Button(label=lbl)
            cb.connect(
                "clicked",
                lambda _b, d=delta: (
                    self._set_contacted_date((date.today() + timedelta(days=d)).strftime("%d-%m-%Y"), auto=False),
                    self._close_cal_popup(),
                ),
            )
            chips.pack_start(cb, True, True, 0)
        clr = Gtk.Button(label="Clear")
        clr.connect("clicked", lambda _b: (self._set_contacted_date("", auto=False), self._close_cal_popup()))
        chips.pack_start(clr, False, False, 0)
        cal = Gtk.Calendar()
        cur = self._date_contacted.get_text().strip()
        m = re.match(r"^(\d{2})-(\d{2})-(\d{4})$", cur)
        init_date = date.today()
        if m:
            try:
                init_date = date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
            except ValueError:
                pass
        cal.select_month(init_date.month - 1, init_date.year)
        cal.select_day(init_date.day)
        ready = {"ok": False}

        def _on_day_selected(c: Gtk.Calendar) -> None:
            if not ready["ok"]:
                return
            y, mo, d = c.get_date()
            self._set_contacted_date(f"{d:02d}-{mo + 1:02d}-{y:04d}", auto=False)
            self._close_cal_popup()

        cal.connect("day-selected", _on_day_selected)
        box.pack_start(chips, False, False, 0)
        box.pack_start(cal, False, False, 0)
        win.add(box)
        win.connect("key-press-event", lambda _w, ev: (self._close_cal_popup() or True) if ev.keyval == Gdk.KEY_Escape else False)
        win.connect("focus-out-event", lambda _w, _ev: (self._close_cal_popup() or False))

        # Position right below the date input using screen coordinates (never clipped by widget bounds)
        win.show_all()
        alloc = self._date_contacted.get_allocation()
        wx, wy = self.get_position()
        coords = self._date_contacted.translate_coordinates(self, 0, alloc.height)
        tx = wx + (coords[0] if coords else 16)
        ty = wy + (coords[1] if coords else 120) + 4
        pw, ph = win.get_size()
        display = self.get_display()
        mon = display.get_monitor_at_point(tx, ty) if display else None
        if mon is not None:
            wa = mon.get_workarea()
            tx = max(wa.x + 8, min(tx, wa.x + wa.width - pw - 8))
            if ty + ph > wa.y + wa.height - 8:
                above_y = wy + (coords[1] if coords else 120) - alloc.height - ph - 4
                ty = max(wa.y + 8, above_y)
        win.move(int(tx), int(ty))
        win.present()
        ready["ok"] = True
        return True

    @staticmethod
    def _make_menu_row(label_text: str, checked: bool = False, svg: Optional[str] = None) -> tuple[Gtk.Button, Gtk.Label]:
        """Build a snug mobile-matched dropdown row: optional icon + label left, checkmark right."""
        btn = Gtk.Button()
        btn.set_relief(Gtk.ReliefStyle.NONE)
        btn.get_style_context().add_class("lead-pop-row")
        row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=7)
        if svg:
            try:
                from gi.repository import GdkPixbuf
                loader = GdkPixbuf.PixbufLoader.new_with_type("svg")
                loader.write(svg.encode("utf-8"))
                loader.close()
                pb = loader.get_pixbuf()
                if pb is not None:
                    img = Gtk.Image.new_from_pixbuf(pb)
                    row.pack_start(img, False, False, 0)
            except Exception:
                pass
        lbl = Gtk.Label(label=label_text)
        lbl.set_halign(Gtk.Align.START)
        chk = Gtk.Label(label="✓" if checked else "")
        chk.set_halign(Gtk.Align.END)
        chk.get_style_context().add_class("lead-menu-check")
        row.pack_start(lbl, True, True, 0)
        row.pack_end(chk, False, False, 0)
        btn.add(row)
        return btn, chk

    def _schedule_niche_detect(self) -> None:
        if self._loading_lead or self._editing_lead_id:
            return
        cur_brand = self._brand.get_text().strip()
        auto_guess = str(getattr(self, "_auto_brand_guess", "") or "").strip()
        need_niche = not self._niche.get_text().strip()
        need_brand = (not cur_brand) or (auto_guess and cur_brand == auto_guess)
        if not need_niche and not need_brand:
            return
        raw_url = self._url.get_text().strip()
        if not raw_url or "." not in raw_url:
            return
        prev_tid = getattr(self, "_niche_detect_tid", None)
        if prev_tid:
            try:
                GLib.source_remove(prev_tid)
            except Exception:
                pass
            self._niche_detect_tid = None

        def _kickoff() -> bool:
            self._niche_detect_tid = None
            target_url = self._url.get_text().strip()
            if not target_url or "." not in target_url:
                return False
            allowed = self._get_learned_niches()
            leads = self._get_leads() if callable(self._get_leads) else []
            import threading
            from goal_tracker.niche_detect import detect_site_info

            def _worker() -> None:
                info = detect_site_info(target_url, allowed, leads=leads, fetch_metadata=True)
                found_niche = info.get("niche", "")
                found_brand = info.get("brand", "")
                has_footer = info.get("has_footer_form", None)
                if not found_niche and not found_brand and has_footer is None:
                    return
                def _apply() -> bool:
                    if (
                        not self._loading_lead
                        and not self._editing_lead_id
                        and self._url.get_text().strip() == target_url
                    ):
                        if found_niche and not self._niche.get_text().strip():
                            self._niche.set_text(found_niche)
                        cb = self._brand.get_text().strip()
                        ag = str(getattr(self, "_auto_brand_guess", "") or "").strip()
                        if found_brand and ((not cb) or (ag and cb == ag)):
                            self._auto_brand_guess = found_brand
                            self._brand.set_text(found_brand)
                        if has_footer is False:
                            start, end = self._problem_buf.get_bounds()
                            cur_p = self._problem_buf.get_text(start, end, True)
                            if "footer" not in cur_p.lower():
                                self._apply_problem_toggle(True, "No footer form")
                                for tb in self._prob_buttons:
                                    if (tb.get_tooltip_text() or "").lower() == "no footer form":
                                        tb.set_active(True)
                    return False
                GLib.idle_add(_apply)

            threading.Thread(target=_worker, daemon=True).start()
            return False

        self._niche_detect_tid = GLib.timeout_add(450, _kickoff)

    def _get_learned_niches(self) -> list[str]:
        counts: dict[str, int] = {}
        casings: dict[str, dict[str, int]] = {}
        leads = self._get_leads() if callable(self._get_leads) else []
        for lead in leads or []:
            raw = str((lead or {}).get("niche") or "").strip()
            if not raw:
                continue
            key = raw.lower()
            counts[key] = counts.get(key, 0) + 1
            cm = casings.setdefault(key, {})
            cm[raw] = cm.get(raw, 0) + 1
        ordered_keys = sorted(counts.keys(), key=lambda k: (-counts[k], k))
        result = [max(casings[k].items(), key=lambda kv: kv[1])[0] for k in ordered_keys]
        seen = {n.lower() for n in result}
        for preset in NICHE_PRESETS:
            if preset.lower() not in seen:
                seen.add(preset.lower())
                result.append(preset)
        return result

    def _rebuild_niche_menu(self) -> None:
        box = getattr(self, "_niche_box", None)
        pop = getattr(self, "_niche_pop", None)
        if box is None or pop is None:
            return
        for child in list(box.get_children()):
            box.remove(child)
        self._niche_checks = {}
        for n in self._get_learned_niches():
            item, chk = self._make_menu_row(n)
            item.connect("clicked", lambda _w, val=n, p=pop: (self._niche.set_text(val), p.popdown()))
            box.pack_start(item, False, False, 0)
            self._niche_checks[n] = chk
        box.show_all()
        self._sync_niche_checks()

    def _sync_niche_checks(self) -> None:
        cur = self._niche.get_text().strip().lower()
        for name, chk in getattr(self, "_niche_checks", {}).items():
            chk.set_text("✓" if name.lower() == cur else "")

    def _get_status_value(self) -> str:
        return getattr(self, "_status_value", LEAD_STATUSES[0]) or "To Call"

    def _set_status_value(self, status: str) -> None:
        val = status if status in LEAD_STATUSES else LEAD_STATUSES[0]
        self._status_value = val
        self._status.set_label(f"{val} ▾")
        for st, chk in getattr(self, "_status_checks", {}).items():
            chk.set_text("✓" if st == val else "")
        self._apply_status_style()
        self._on_status_changed()
        if hasattr(self, "_quick_status_btns"):
            self._sync_quick_status_chips()

    def _apply_status_style(self) -> None:
        ctx = self._status.get_style_context()
        for cls in ("st-won", "st-booked", "st-replied", "st-followup", "st-called", "st-didnt-connect", "st-lost"):
            ctx.remove_class(cls)
        status = self._get_status_value()
        cls_map = {
            "Won": "st-won",
            "Booked": "st-booked",
            "Replied": "st-replied",
            "Follow-up": "st-followup",
            "Called": "st-called",
            "Didn't Connect": "st-didnt-connect",
            "Lost": "st-lost",
        }
        if status in cls_map:
            ctx.add_class(cls_map[status])

    def _on_status_changed(self, *_args) -> None:
        self._apply_status_style()
        status = self._get_status_value()
        cur_date = self._date_contacted.get_text().strip()
        if status != "To Call":
            if not cur_date:
                self._set_contacted_date(date.today().strftime("%d-%m-%Y"), auto=True)
        elif self._auto_filled_date:
            self._set_contacted_date("", auto=False)

    def _on_window_click(self, _w: Gtk.Widget, event: Gdk.EventButton) -> bool:
        target = Gtk.get_event_widget(event)
        if not isinstance(target, (Gtk.Entry, Gtk.TextView)):
            self.set_focus(None)
        return False

    def _on_drag(self, _w: Gtk.Widget, event: Gdk.EventButton) -> bool:
        if event.button == 1 and event.type == Gdk.EventType.BUTTON_PRESS:
            self.begin_move_drag(event.button, int(event.x_root), int(event.y_root), event.time)
            return True
        return False

    def _sync_chip_style(self, btn: Gtk.ToggleButton, base_label: str) -> None:
        ctx = btn.get_style_context()
        if btn.get_active():
            ctx.add_class("chip-active")
        else:
            ctx.remove_class("chip-active")
        btn.set_label(base_label)

    def _apply_problem_toggle(self, active: bool, text: str) -> None:
        start, end = self._problem_buf.get_bounds()
        cur = self._problem_buf.get_text(start, end, True)
        parts = [p.strip() for p in cur.split(",") if p.strip()]
        lower = [p.lower() for p in parts]
        if active:
            if text.lower() not in lower:
                parts.append(text)
        else:
            parts = [p for p in parts if p.lower() != text.lower()]
        parts.sort(key=_problem_order_rank)
        self._problem_buf.set_text(", ".join(parts))

    def _refresh_search_store(self) -> None:
        self._leads_by_id.clear()
        if self._get_leads is None:
            return
        for lead in self._get_leads():
            lid = str(lead.get("id") or "")
            if lid:
                self._leads_by_id[lid] = lead

    def _on_search_changed(self) -> None:
        q = self._search_entry.get_text().strip().lower()
        for child in self._search_results.get_children():
            self._search_results.remove(child)
        if not q:
            self._search_scroll.hide()
            self.resize(1, 1)
            return
        if not self._leads_by_id:
            self._refresh_search_store()
        matches: list[dict[str, Any]] = []
        for lead in self._leads_by_id.values():
            hay = " ".join(
                str(lead.get(k) or "")
                for k in ("brand_name", "website_url", "contact_name", "contact_info", "niche")
            ).lower()
            if q in hay:
                matches.append(lead)
                if len(matches) >= 6:
                    break
        if not matches:
            self._search_scroll.hide()
            self.resize(1, 1)
            return
        for lead in matches:
            row = Gtk.ListBoxRow()
            row.lead_id = str(lead.get("id") or "")
            box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=6)
            box.set_margin_start(6)
            box.set_margin_end(6)
            box.set_margin_top(4)
            box.set_margin_bottom(4)
            brand_lbl = Gtk.Label(label=str(lead.get("brand_name") or ""))
            brand_lbl.set_halign(Gtk.Align.START)
            brand_lbl.set_ellipsize(3)  # PANGO_ELLIPSIZE_END
            brand_lbl.get_style_context().add_class("lead-search-brand")
            url_txt = str(lead.get("website_url") or "").replace("https://", "").replace("http://", "").rstrip("/")
            url_lbl = Gtk.Label(label=url_txt)
            url_lbl.set_halign(Gtk.Align.START)
            url_lbl.set_ellipsize(3)
            url_lbl.get_style_context().add_class("lead-search-meta")
            status_lbl = Gtk.Label(label=str(lead.get("status") or "To Call"))
            status_lbl.set_halign(Gtk.Align.END)
            status_lbl.get_style_context().add_class("lead-search-status")
            left = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=6)
            left.pack_start(brand_lbl, False, False, 0)
            if url_txt:
                left.pack_start(url_lbl, True, True, 0)
            box.pack_start(left, True, True, 0)
            box.pack_end(status_lbl, False, False, 0)
            row.add(box)
            self._search_results.add(row)
        self._search_results.show_all()
        self._search_scroll.show()

    def _on_search_row_activated(self, _listbox: Gtk.ListBox, row: Gtk.ListBoxRow) -> None:
        lid = getattr(row, "lead_id", "")
        lead = self._leads_by_id.get(lid)
        if lead is not None:
            self._search_scroll.hide()
            self._load_lead_for_edit(lead)
            self.resize(1, 1)

    def _select_first_search_result(self) -> None:
        rows = self._search_results.get_children()
        if rows:
            self._on_search_row_activated(self._search_results, rows[0])

    @staticmethod
    def _to_dmy_date(raw: str) -> str:
        s = raw.strip()
        m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s)
        if m:
            return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
        return s

    def _load_lead_for_edit(self, lead: dict[str, Any]) -> None:
        self._loading_lead = True
        self._restoring_undo = True
        try:
            self._editing_lead_id = str(lead.get("id") or "") or None
            self._editing_touch_count = int(lead.get("touch_count") or 0)
            self._brand.set_text(str(lead.get("brand_name") or ""))
            self._url.set_text(str(lead.get("website_url") or ""))
            self._contact_name_buf.set_text(str(lead.get("contact_name") or ""))
            self._info_buf.set_text(str(lead.get("contact_info") or ""))
            self._niche.set_text(str(lead.get("niche") or ""))
            self._notes.set_text(str(lead.get("notes") or ""))

            raw_channels = lead.get("channels")
            if isinstance(raw_channels, list) and raw_channels:
                ch_set = {str(c).strip() for c in raw_channels if str(c).strip()}
            else:
                ch_set = {c.strip() for c in str(lead.get("channel") or "Cold Call").split(",") if c.strip()}
            for ch, item in self._channel_items.items():
                item.set_active(ch in ch_set)
            self._update_channel_btn_label()

            status = str(lead.get("status") or "To Call")
            if status in LEAD_STATUSES:
                self._set_status_value(status)
            else:
                self._set_status_value(LEAD_STATUSES[0])

            self._set_contacted_date(self._to_dmy_date(str(lead.get("date_contacted") or "")), auto=False)

            problem_text = str(lead.get("problem_found") or "")
            self._problem_buf.set_text(problem_text)
            prob_parts = {p.strip().lower() for p in problem_text.split(",") if p.strip()}
            for tb, (short_lbl, full_text) in zip(self._prob_buttons, PRIMARY_PROBLEMS):
                tb.set_active(full_text.lower() in prob_parts)
                self._sync_chip_style(tb, short_lbl)
            extra_count = 0
            for item, full_text in zip(self._extra_prob_items, EXTRA_PROBLEMS):
                active = full_text.lower() in prob_parts
                item.set_active(active)
                if active:
                    extra_count += 1
            self._more_prob_btn.set_label(f"{extra_count}/{len(EXTRA_PROBLEMS)}" if extra_count else f"+{len(EXTRA_PROBLEMS)} ▾")

            self._search_entry.set_text("")
            self._dup_lead = None
            self._dup_edit_btn.hide()
            self._save_btn.set_label("Update Lead")
            self._save_btn.set_tooltip_text("Save changes to CRM (Ctrl+Enter)")
            self._update_touch_label()
            self._sync_quick_status_chips()
            self._edit_quick_bar.set_no_show_all(False)
            self._edit_quick_bar.show_all()
            self._edit_quick_bar.set_no_show_all(True)
            self._feedback.get_style_context().remove_class("hud-negative")
            self._feedback.set_text(f"Editing: {lead.get('brand_name', '')}")
            self._last_snapshot = self._snapshot_fields()
            self._undo_stack.clear()
        finally:
            self._restoring_undo = False
            self._loading_lead = False
        self._brand.grab_focus()

    def _on_problem_toggled(self, btn: Gtk.ToggleButton, short_lbl: str, full_text: str) -> None:
        self._sync_chip_style(btn, short_lbl)
        if not self._loading_lead:
            self._apply_problem_toggle(btn.get_active(), full_text)

    def _on_extra_problem_toggled(self, item: Gtk.CheckMenuItem, full_text: str) -> None:
        if not self._loading_lead:
            self._apply_problem_toggle(item.get_active(), full_text)
        count = sum(1 for it in self._extra_prob_items if it.get_active())
        total = len(EXTRA_PROBLEMS)
        self._more_prob_btn.set_label(f"{count}/{total}" if count else f"+{total} ▾")

    def _update_dup_warning(self) -> None:
        if self._editing_lead_id is not None:
            self._dup_lead = None
            self._dup_edit_btn.hide()
            return
        brand = self._brand.get_text().strip()
        url = self._url.get_text().strip()
        dup = self._find_duplicate(brand, url) if (self._find_duplicate and (brand or url)) else None
        is_dup = dup is not None or (self._check_duplicate is not None and (brand or url) and self._check_duplicate(brand, url))
        if is_dup:
            self._dup_lead = dup
            self._feedback.get_style_context().add_class("hud-negative")
            self._feedback.set_text("Already in CRM")
            if dup is not None:
                self._dup_edit_btn.show()
            else:
                self._dup_edit_btn.hide()
        else:
            self._dup_lead = None
            self._dup_edit_btn.hide()
            if self._feedback.get_text() == "Already in CRM":
                self._feedback.get_style_context().remove_class("hud-negative")
                self._feedback.set_text("")

    @staticmethod
    def _to_iso_date(raw: str) -> str:
        s = raw.strip()
        m = re.match(r"^(\d{2})-(\d{2})-(\d{4})$", s)
        if m:
            return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
        return s

    def _submit(self) -> None:
        brand = self._brand.get_text().strip()
        if not brand:
            self._feedback.get_style_context().add_class("hud-negative")
            self._feedback.set_text("Brand name required")
            self._brand.grab_focus()
            return
        url = self._url.get_text().strip()
        if not url:
            self._feedback.get_style_context().add_class("hud-negative")
            self._feedback.set_text("Website URL required")
            self._url.grab_focus()
            return
        contact_info = self._buf_text(self._info_buf).strip()
        if not contact_info:
            self._feedback.get_style_context().add_class("hud-negative")
            self._feedback.set_text("Contact info required")
            self._info_tv.grab_focus()
            return
        date_contacted = self._to_iso_date(self._date_contacted.get_text())
        if not date_contacted:
            self._feedback.get_style_context().add_class("hud-negative")
            self._feedback.set_text("Date contacted required")
            self._date_contacted.grab_focus()
            return
        start, end = self._problem_buf.get_bounds()
        problem_text = self._problem_buf.get_text(start, end, True).strip()
        if not problem_text:
            self._feedback.get_style_context().add_class("hud-negative")
            self._feedback.set_text("Problem found required")
            self._prob_tv.grab_focus()
            return
        selected_channels = [ch for ch, item in self._channel_items.items() if item.get_active()] or ["Cold Call"]
        payload = {
            "brand_name": brand,
            "website_url": url,
            "contact_name": self._buf_text(self._contact_name_buf).strip(),
            "niche": self._niche.get_text().strip(),
            "channel": ", ".join(selected_channels),
            "channels": selected_channels,
            "status": self._get_status_value(),
            "contact_info": contact_info,
            "date_contacted": date_contacted,
            "problem_found": problem_text,
            "notes": self._notes.get_text().strip(),
        }
        was_editing = self._editing_lead_id is not None
        if was_editing:
            payload["id"] = self._editing_lead_id
        self._on_save_lead(payload)
        self._clear()
        self.refresh_today_count()
        self._refresh_search_store()
        self._feedback.get_style_context().remove_class("hud-negative")
        self._feedback.set_text(f"Updated {brand}!" if was_editing else f"Saved {brand}!")
        GLib.timeout_add(2500, lambda: (self._feedback.set_text(""), False)[1])
        if self._body_box.get_visible():
            self._toggle_rollup(self._min_btn)

    def _update_touch_label(self) -> None:
        tc = getattr(self, "_editing_touch_count", 0)
        self._touch_lbl.set_text(f"{tc} {'touch' if tc == 1 else 'touches'}")

    def _sync_quick_status_chips(self) -> None:
        cur = self._get_status_value()
        for st_val, sb in self._quick_status_btns:
            ctx = sb.get_style_context()
            if cur == st_val:
                ctx.add_class("lead-chip-active")
            else:
                ctx.remove_class("lead-chip-active")

    def _set_quick_status(self, status_val: str) -> None:
        if status_val in LEAD_STATUSES:
            self._set_status_value(status_val)

    def _log_quick_touch(self) -> None:
        if not self._editing_lead_id:
            return
        cur = getattr(self, "_editing_touch_count", 0)
        self._editing_touch_count = min(4, cur + 1)
        self._update_touch_label()
        today_iso = date.today().isoformat()
        self._on_save_lead(
            {
                "id": self._editing_lead_id,
                "date_contacted": today_iso,
                "log_touch": True,
                "touch_summary": "Logged touch from widget",
            }
        )
        self.refresh_today_count()
        self._refresh_search_store()
        self._feedback.get_style_context().remove_class("hud-negative")
        msg = "Max 4 touches reached" if cur >= 4 else "Logged +1 touch!"
        self._feedback.set_text(msg)
        GLib.timeout_add(1800, lambda: (self._feedback.set_text("") if self._feedback.get_text() == msg else None, False)[1])

    def _clear(self) -> None:
        self._editing_lead_id = None
        self._editing_touch_count = 0
        self._edit_quick_bar.hide()
        self._dup_lead = None
        self._dup_edit_btn.hide()
        self._save_btn.set_label("Save & Next")
        self._save_btn.set_tooltip_text("Save lead and clear form (Ctrl+Enter)")
        self._search_entry.set_text("")
        self._brand.set_text("")
        self._url.set_text("")
        self._contact_name_buf.set_text("")
        self._niche.set_text("")
        self._info_buf.set_text("")
        self._set_contacted_date("", auto=False)
        self._set_status_value(LEAD_STATUSES[0])
        self._problem_buf.set_text("")
        self._notes.set_text("")
        for tb in self._prob_buttons:
            tb.set_active(False)
        for item in self._extra_prob_items:
            item.set_active(False)
        self._more_prob_btn.set_label(f"+{len(EXTRA_PROBLEMS)} ▾")
        for ch, item in self._channel_items.items():
            item.set_active(ch == "Cold Call")
        self._update_channel_btn_label()
        self._feedback.get_style_context().remove_class("hud-negative")
        self._feedback.set_text("")

    def _clamp_to_workarea(self, x_val: int, y_val: int) -> tuple[int, int]:
        display = Gdk.Display.get_default()
        if display is None:
            return x_val, y_val
        monitor = display.get_primary_monitor() or display.get_monitor(0)
        if monitor is None:
            return x_val, y_val
        workarea = monitor.get_workarea()
        alloc_w = max(self.get_allocated_width(), 220)
        alloc_h = max(self.get_allocated_height(), 48)
        min_x = workarea.x
        min_y = workarea.y
        max_x = max(min_x, workarea.x + workarea.width - min(alloc_w, workarea.width))
        max_y = max(min_y, workarea.y + workarea.height - min(alloc_h, workarea.height))
        return max(min_x, min(max_x, int(x_val))), max(min_y, min(max_y, int(y_val)))

    def _ensure_position(self) -> None:
        if self._get_coords is not None:
            saved_x, saved_y = self._get_coords()
            if saved_x is not None and saved_y is not None:
                cx, cy = self._clamp_to_workarea(saved_x, saved_y)
                self.move(cx, cy)
                self._positioned = True
                if (cx, cy) != (saved_x, saved_y) and self._on_move is not None:
                    self._on_move(cx, cy)
                return
        if self._positioned:
            return
        display = Gdk.Display.get_default()
        if display is not None:
            monitor = display.get_primary_monitor() or display.get_monitor(0)
            if monitor is not None:
                workarea = monitor.get_workarea()
                alloc_w = max(self.get_allocated_width(), 320)
                pos_x = max(workarea.x, workarea.x + workarea.width - alloc_w - 22)
                pos_y = workarea.y + 120
                self.move(pos_x, pos_y)
                self._positioned = True

    def _on_configured(self, _widget: Gtk.Widget, event: Gdk.EventConfigure) -> bool:
        if not self.get_visible() or not self._positioned or self._on_move is None:
            return False
        if self._save_move_id is not None:
            GLib.source_remove(self._save_move_id)
        x_val, y_val = self._clamp_to_workarea(int(event.x), int(event.y))
        self._save_move_id = GLib.timeout_add(350, self._flush_move, x_val, y_val)
        return False

    def _flush_move(self, x_val: int, y_val: int) -> bool:
        self._save_move_id = None
        if self._on_move is not None:
            self._on_move(x_val, y_val)
        return False

    def set_visible_state(self, visible: bool) -> None:
        if visible:
            self.refresh_today_count()
            self._ensure_position()
            self.show_all()
            self._ensure_position()
            self.present()
            self.set_keep_above(True)
            self.stick()
            if self._body_box.get_visible():
                self._brand.grab_focus()
            else:
                self.resize(1, 1)
        else:
            self.hide()

    def toggle_visible(self) -> None:
        self.set_visible_state(not self.get_visible())
