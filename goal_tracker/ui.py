from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Optional

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
from gi.repository import Gdk, Gio, GLib, Gtk  # noqa: E402

from goal_tracker.controller import DashboardViewModel, GoalController  # noqa: E402
from goal_tracker.models import format_currency, parse_target_date  # noqa: E402


def load_stylesheet() -> Gtk.CssProvider:
    """Load the dark-mode CSS theme into a Gtk.CssProvider."""
    css_path = Path(__file__).with_name("style.css")
    provider = Gtk.CssProvider()
    provider.load_from_path(str(css_path))
    return provider


def _format_entry_timestamp(raw_ts: str) -> str:
    try:
        dt = datetime.fromisoformat(raw_ts)
        return dt.strftime("%b %d, %Y · %I:%M %p")
    except ValueError:
        return raw_ts


class EditGoalDialog(Gtk.Dialog):
    """Modal dialog for editing the goal title, target amount, and target date."""

    def __init__(self, parent: Gtk.Window, title: str, target_amount: float, target_date: str) -> None:
        super().__init__(title="Edit Target Goal", transient_for=parent, flags=0)
        self.add_buttons(
            Gtk.STOCK_CANCEL,
            Gtk.ResponseType.CANCEL,
            "Save Goal",
            Gtk.ResponseType.OK,
        )
        self.set_default_size(400, -1)
        self.set_modal(True)

        ok_btn = self.get_widget_for_response(Gtk.ResponseType.OK)
        if ok_btn is not None:
            ok_btn.get_style_context().add_class("primary-btn")

        box = self.get_content_area()
        box.set_spacing(12)
        box.set_margin_top(16)
        box.set_margin_bottom(12)
        box.set_margin_start(18)
        box.set_margin_end(18)

        self.title_entry = Gtk.Entry()
        self.title_entry.set_text(title)
        self.title_entry.set_placeholder_text("e.g. Road to $1M")

        self.amount_entry = Gtk.Entry()
        self.amount_entry.set_text(format_currency(target_amount))
        self.amount_entry.set_placeholder_text("e.g. 1000000")

        self.date_entry = Gtk.Entry()
        self.date_entry.set_text(target_date)
        self.date_entry.set_placeholder_text("YYYY-MM-DD")

        self.calendar = Gtk.Calendar()
        parsed = parse_target_date(target_date)
        self.calendar.select_month(parsed.month - 1, parsed.year)
        self.calendar.select_day(parsed.day)
        self.calendar.connect("day-selected", self._on_calendar_selected)

        expander = Gtk.Expander(label="Pick date from calendar")
        expander.add(self.calendar)

        self._add_labeled_field(box, "Goal Name", self.title_entry)
        self._add_labeled_field(box, "Target Amount ($)", self.amount_entry)
        self._add_labeled_field(box, "Target Date (YYYY-MM-DD)", self.date_entry)
        box.pack_start(expander, False, False, 0)
        box.show_all()

    @staticmethod
    def _add_labeled_field(container: Gtk.Box, label_text: str, widget: Gtk.Widget) -> None:
        wrapper = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
        lbl = Gtk.Label(label=label_text, xalign=0)
        lbl.get_style_context().add_class("stat-label")
        wrapper.pack_start(lbl, False, False, 0)
        wrapper.pack_start(widget, False, False, 0)
        container.pack_start(wrapper, False, False, 0)

    def _on_calendar_selected(self, calendar: Gtk.Calendar) -> None:
        year, month_zero, day = calendar.get_date()
        self.date_entry.set_text(f"{year:04d}-{month_zero + 1:02d}-{day:02d}")

    def get_values(self) -> tuple[str, str, str]:
        return (
            self.title_entry.get_text(),
            self.amount_entry.get_text(),
            self.date_entry.get_text(),
        )


class GoalCountdownWindow(Gtk.ApplicationWindow):
    """Main dark-mode GTK 3 window for the goal countdown dashboard."""

    def __init__(self, app: Gtk.Application, controller: GoalController) -> None:
        super().__init__(application=app, title="Goal Countdown")
        self.controller = controller
        self.set_default_size(800, 740)
        self.set_size_request(620, 620)
        self.get_style_context().add_class("main-window")

        self._timer_id: Optional[int] = None
        self._last_entry_signature: Optional[tuple[str, ...]] = None

        self._build_ui()
        self.refresh_ui()
        self._timer_id = GLib.timeout_add_seconds(1, self._on_tick)
        self.connect("destroy", self._on_destroy)

    def _build_ui(self) -> None:
        root = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=16)
        root.set_margin_top(20)
        root.set_margin_bottom(20)
        root.set_margin_start(22)
        root.set_margin_end(22)
        self.add(root)

        # Header
        header = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=12)
        title_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=2)
        self.title_label = Gtk.Label(xalign=0)
        self.title_label.get_style_context().add_class("app-title")
        self.subtitle_label = Gtk.Label(xalign=0)
        self.subtitle_label.get_style_context().add_class("app-subtitle")
        title_box.pack_start(self.title_label, False, False, 0)
        title_box.pack_start(self.subtitle_label, False, False, 0)

        self.edit_goal_btn = Gtk.Button(label="Edit Target & Date")
        self.edit_goal_btn.get_style_context().add_class("secondary-btn")
        self.edit_goal_btn.set_valign(Gtk.Align.CENTER)
        self.edit_goal_btn.connect("clicked", self._on_edit_goal_clicked)

        header.pack_start(title_box, True, True, 0)
        header.pack_end(self.edit_goal_btn, False, False, 0)
        root.pack_start(header, False, False, 0)

        # Hero Countdown Card
        hero_card = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12)
        hero_card.get_style_context().add_class("hero-card")

        hero_top = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        hero_heading = Gtk.Label(label="TIME REMAINING", xalign=0)
        hero_heading.get_style_context().add_class("section-label")
        self.status_pill = Gtk.Label()
        self.status_pill.get_style_context().add_class("status-pill")
        hero_top.pack_start(hero_heading, True, True, 0)
        hero_top.pack_end(self.status_pill, False, False, 0)
        hero_card.pack_start(hero_top, False, False, 0)

        tiles_grid = Gtk.Grid(column_spacing=12, column_homogeneous=True)
        self.days_val = self._create_countdown_tile(tiles_grid, 0, "DAYS")
        self.hours_val = self._create_countdown_tile(tiles_grid, 1, "HOURS")
        self.minutes_val = self._create_countdown_tile(tiles_grid, 2, "MINUTES")
        self.seconds_val = self._create_countdown_tile(tiles_grid, 3, "SECONDS")
        hero_card.pack_start(tiles_grid, False, False, 0)

        self.countdown_summary_label = Gtk.Label(xalign=0)
        self.countdown_summary_label.get_style_context().add_class("app-subtitle")
        hero_card.pack_start(self.countdown_summary_label, False, False, 0)
        root.pack_start(hero_card, False, False, 0)

        # Progress & Pace Card
        progress_card = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12)
        progress_card.get_style_context().add_class("card")

        progress_lbl = Gtk.Label(label="PROGRESS & REQUIRED PACE", xalign=0)
        progress_lbl.get_style_context().add_class("section-label")
        progress_card.pack_start(progress_lbl, False, False, 0)

        amounts_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=10)
        amounts_left = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        self.made_label = Gtk.Label(xalign=0)
        self.made_label.get_style_context().add_class("amount-made")
        self.target_inline_label = Gtk.Label(xalign=0)
        self.target_inline_label.get_style_context().add_class("amount-target")
        self.target_inline_label.set_valign(Gtk.Align.BASELINE)
        amounts_left.pack_start(self.made_label, False, False, 0)
        amounts_left.pack_start(self.target_inline_label, False, False, 0)

        self.percent_label = Gtk.Label(xalign=1)
        self.percent_label.get_style_context().add_class("percent-badge")
        amounts_row.pack_start(amounts_left, True, True, 0)
        amounts_row.pack_end(self.percent_label, False, False, 0)
        progress_card.pack_start(amounts_row, False, False, 0)

        self.progress_bar = Gtk.ProgressBar()
        progress_card.pack_start(self.progress_bar, False, False, 0)

        pace_grid = Gtk.Grid(column_spacing=10, column_homogeneous=True)
        self.remaining_stat = self._create_stat_tile(pace_grid, 0, "REMAINING")
        self.per_day_stat = self._create_stat_tile(pace_grid, 1, "NEEDED / DAY")
        self.per_week_stat = self._create_stat_tile(pace_grid, 2, "NEEDED / WEEK")
        self.per_month_stat = self._create_stat_tile(pace_grid, 3, "NEEDED / MONTH")
        progress_card.pack_start(pace_grid, False, False, 0)
        root.pack_start(progress_card, False, False, 0)

        # Quick Update Card
        update_card = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=10)
        update_card.get_style_context().add_class("card")

        update_lbl = Gtk.Label(label="UPDATE AMOUNT MADE SO FAR", xalign=0)
        update_lbl.get_style_context().add_class("section-label")
        update_card.pack_start(update_lbl, False, False, 0)

        input_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        self.amount_input = Gtk.Entry()
        self.amount_input.set_placeholder_text("Amount (e.g. 5000 or $5,000)")
        self.amount_input.set_width_chars(18)
        self.amount_input.connect("activate", lambda *_: self._on_add_income_clicked())

        self.note_input = Gtk.Entry()
        self.note_input.set_placeholder_text("Note (optional, e.g. Client retainer)")
        self.note_input.connect("activate", lambda *_: self._on_add_income_clicked())

        add_btn = Gtk.Button(label="+ Add Income")
        add_btn.get_style_context().add_class("primary-btn")
        add_btn.connect("clicked", lambda *_: self._on_add_income_clicked())

        set_total_btn = Gtk.Button(label="Set Total")
        set_total_btn.get_style_context().add_class("secondary-btn")
        set_total_btn.set_tooltip_text("Directly set your total made so far to the entered amount")
        set_total_btn.connect("clicked", lambda *_: self._on_set_total_clicked())

        input_row.pack_start(self.amount_input, False, True, 0)
        input_row.pack_start(self.note_input, True, True, 0)
        input_row.pack_start(add_btn, False, False, 0)
        input_row.pack_start(set_total_btn, False, False, 0)
        update_card.pack_start(input_row, False, False, 0)

        self.feedback_label = Gtk.Label(xalign=0)
        self.feedback_label.set_no_show_all(True)
        update_card.pack_start(self.feedback_label, False, False, 0)
        root.pack_start(update_card, False, False, 0)

        # History Log Card
        log_card = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=10)
        log_card.get_style_context().add_class("card")

        log_header = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
        log_title = Gtk.Label(label="PROGRESS LOG", xalign=0)
        log_title.get_style_context().add_class("section-label")
        self.log_count_label = Gtk.Label(xalign=1)
        self.log_count_label.get_style_context().add_class("app-subtitle")
        log_header.pack_start(log_title, True, True, 0)
        log_header.pack_end(self.log_count_label, False, False, 0)
        log_card.pack_start(log_header, False, False, 0)

        scrolled = Gtk.ScrolledWindow()
        scrolled.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        scrolled.set_min_content_height(150)
        scrolled.set_vexpand(True)

        self.log_listbox = Gtk.ListBox()
        self.log_listbox.set_selection_mode(Gtk.SelectionMode.NONE)
        self.log_listbox.get_style_context().add_class("log-list")
        scrolled.add(self.log_listbox)

        log_card.pack_start(scrolled, True, True, 0)
        root.pack_start(log_card, True, True, 0)

    def _create_countdown_tile(self, grid: Gtk.Grid, col: int, unit: str) -> Gtk.Label:
        tile = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
        tile.get_style_context().add_class("countdown-tile")
        val_lbl = Gtk.Label(label="00")
        val_lbl.get_style_context().add_class("countdown-number")
        unit_lbl = Gtk.Label(label=unit)
        unit_lbl.get_style_context().add_class("countdown-unit")
        tile.pack_start(val_lbl, False, False, 0)
        tile.pack_start(unit_lbl, False, False, 0)
        grid.attach(tile, col, 0, 1, 1)
        return val_lbl

    def _create_stat_tile(self, grid: Gtk.Grid, col: int, title: str) -> Gtk.Label:
        tile = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
        tile.get_style_context().add_class("stat-tile")
        lbl = Gtk.Label(label=title, xalign=0)
        lbl.get_style_context().add_class("stat-label")
        val = Gtk.Label(label="$0", xalign=0)
        val.get_style_context().add_class("stat-value")
        tile.pack_start(lbl, False, False, 0)
        tile.pack_start(val, False, False, 0)
        grid.attach(tile, col, 0, 1, 1)
        return val

    def _on_tick(self) -> bool:
        self.refresh_ui()
        return True

    def _on_destroy(self, *_args) -> None:
        if self._timer_id is not None:
            GLib.source_remove(self._timer_id)
            self._timer_id = None

    def _show_feedback(self, message: str, is_error: bool) -> None:
        ctx = self.feedback_label.get_style_context()
        ctx.remove_class("feedback-error")
        ctx.remove_class("feedback-ok")
        ctx.add_class("feedback-error" if is_error else "feedback-ok")
        self.feedback_label.set_text(message)
        self.feedback_label.show()

    def _on_edit_goal_clicked(self, *_args) -> None:
        state = self.controller.state
        dialog = EditGoalDialog(self, state.title, state.target_amount, state.target_date)
        while True:
            response = dialog.run()
            if response != Gtk.ResponseType.OK:
                break
            title_txt, amount_txt, date_txt = dialog.get_values()
            try:
                self.controller.update_goal_from_text(title_txt, amount_txt, date_txt)
                self._show_feedback("Target goal updated.", is_error=False)
                self.refresh_ui()
                break
            except ValueError as exc:
                err_dialog = Gtk.MessageDialog(
                    transient_for=dialog,
                    flags=0,
                    message_type=Gtk.MessageType.ERROR,
                    buttons=Gtk.ButtonsType.OK,
                    text="Invalid Goal Settings",
                )
                err_dialog.format_secondary_text(str(exc))
                err_dialog.run()
                err_dialog.destroy()
        dialog.destroy()

    def _on_add_income_clicked(self) -> None:
        try:
            entry = self.controller.add_income_from_text(
                self.amount_input.get_text(),
                self.note_input.get_text(),
            )
        except ValueError as exc:
            self._show_feedback(str(exc), is_error=True)
            return

        self.amount_input.set_text("")
        self.note_input.set_text("")
        self._show_feedback(f"Added {format_currency(entry.amount)} to your progress!", is_error=False)
        self.refresh_ui()

    def _on_set_total_clicked(self) -> None:
        try:
            entry = self.controller.set_total_from_text(
                self.amount_input.get_text(),
                self.note_input.get_text(),
            )
        except ValueError as exc:
            self._show_feedback(str(exc), is_error=True)
            return

        self.amount_input.set_text("")
        self.note_input.set_text("")
        if entry is None:
            self._show_feedback("Total is already at that amount.", is_error=False)
        else:
            self._show_feedback(
                f"Updated total to {format_currency(self.controller.state.current_total)}.",
                is_error=False,
            )
        self.refresh_ui()

    def _on_delete_entry_clicked(self, entry_id: str) -> None:
        if self.controller.delete_entry(entry_id):
            self._show_feedback("Removed entry from log.", is_error=False)
            self.refresh_ui()

    def refresh_ui(self) -> None:
        vm: DashboardViewModel = self.controller.get_view_model()
        self.title_label.set_text(vm.title)
        self.subtitle_label.set_text(vm.target_subtitle)

        self.status_pill.set_text(vm.status_label)
        pill_ctx = self.status_pill.get_style_context()
        for cls in ("status-active", "status-reached", "status-expired"):
            pill_ctx.remove_class(cls)
        pill_ctx.add_class(f"status-{vm.status_kind}")

        self.days_val.set_text(f"{vm.countdown.days:,}")
        self.hours_val.set_text(f"{vm.countdown.hours:02d}")
        self.minutes_val.set_text(f"{vm.countdown.minutes:02d}")
        self.seconds_val.set_text(f"{vm.countdown.seconds:02d}")
        self.countdown_summary_label.set_text(vm.countdown.summary_text)

        self.made_label.set_text(format_currency(vm.metrics.current_total))
        self.target_inline_label.set_text(f"of {format_currency(vm.metrics.target_amount)}")
        self.percent_label.set_text(f"{vm.metrics.percentage:.1f}%")
        self.progress_bar.set_fraction(vm.metrics.clamped_fraction)

        self.remaining_stat.set_text(format_currency(vm.metrics.remaining_amount))
        self.per_day_stat.set_text(format_currency(vm.metrics.needed_per_day))
        self.per_week_stat.set_text(format_currency(vm.metrics.needed_per_week))
        self.per_month_stat.set_text(format_currency(vm.metrics.needed_per_month))

        self.log_count_label.set_text(
            f"{len(vm.entries_newest_first)} update{'s' if len(vm.entries_newest_first) != 1 else ''}"
        )

        signature = tuple(e.id for e in vm.entries_newest_first)
        if signature != self._last_entry_signature:
            self._rebuild_log_rows(vm.entries_newest_first)
            self._last_entry_signature = signature

    def _rebuild_log_rows(self, entries) -> None:
        for child in self.log_listbox.get_children():
            self.log_listbox.remove(child)

        if not entries:
            empty_row = Gtk.ListBoxRow()
            empty_lbl = Gtk.Label(
                label="No updates logged yet. Enter an amount above and click '+ Add Income' to start tracking.",
            )
            empty_lbl.get_style_context().add_class("app-subtitle")
            empty_lbl.set_margin_top(16)
            empty_lbl.set_margin_bottom(16)
            empty_row.add(empty_lbl)
            self.log_listbox.add(empty_row)
            self.log_listbox.show_all()
            return

        for entry in entries:
            row = Gtk.ListBoxRow()
            card = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=10)
            card.get_style_context().add_class("log-row")

            left = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=2)
            note_lbl = Gtk.Label(label=entry.note, xalign=0)
            note_lbl.get_style_context().add_class("log-note")
            time_lbl = Gtk.Label(label=_format_entry_timestamp(entry.timestamp), xalign=0)
            time_lbl.get_style_context().add_class("log-time")
            left.pack_start(note_lbl, False, False, 0)
            left.pack_start(time_lbl, False, False, 0)

            sign = "+" if entry.amount >= 0 else ""
            amt_lbl = Gtk.Label(label=f"{sign}{format_currency(entry.amount)}", xalign=1)
            amt_lbl.get_style_context().add_class("log-pos" if entry.amount >= 0 else "log-neg")
            amt_lbl.set_valign(Gtk.Align.CENTER)

            del_btn = Gtk.Button(label="×")
            del_btn.get_style_context().add_class("delete-btn")
            del_btn.set_tooltip_text("Remove this entry")
            del_btn.set_valign(Gtk.Align.CENTER)
            del_btn.connect("clicked", lambda _btn, eid=entry.id: self._on_delete_entry_clicked(eid))

            card.pack_start(left, True, True, 0)
            card.pack_end(del_btn, False, False, 0)
            card.pack_end(amt_lbl, False, False, 0)

            row.add(card)
            self.log_listbox.add(row)

        self.log_listbox.show_all()


class GoalApplication(Gtk.Application):
    """GTK Application wrapper managing stylesheet loading and window lifecycle."""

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
        self.window.present()


def run_app() -> int:
    app = GoalApplication()
    return app.run(None)
