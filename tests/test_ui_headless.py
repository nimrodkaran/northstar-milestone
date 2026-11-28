from datetime import datetime
from pathlib import Path
import tempfile
import unittest

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gtk, WebKit2  # noqa: F401

from goal_tracker.controller import GoalController
from goal_tracker.models import GoalState
from goal_tracker.storage import GoalStorage
from goal_tracker.ui import load_stylesheet, web_entry_path
from goal_tracker.widget import WidgetStorage, format_hud_text


class TestControllerAndUISetup(unittest.TestCase):
    def test_controller_end_to_end_flow(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            storage = GoalStorage(Path(tmpdir) / "data.json")
            ctrl = GoalController(storage=storage)

            ctrl.update_goal_from_text("Make $1M", "$1,000,000", "2027-09-01")
            ctrl.add_income_from_text("$50,000", "First milestone")
            ctrl.add_income_from_text("25000", "Second milestone")

            vm = ctrl.get_view_model(now=datetime(2026, 11, 28, 12, 0, 0))
            self.assertEqual(vm.title, "Make $1M")
            self.assertEqual(vm.status_kind, "active")
            self.assertEqual(vm.metrics.current_total, 75_000.0)
            self.assertEqual(vm.metrics.remaining_amount, 925_000.0)
            self.assertEqual(len(vm.entries_newest_first), 2)
            self.assertEqual(vm.entries_newest_first[0].note, "Second milestone")

            ctrl.set_total_from_text("100,000", "Audit adjustment")
            vm2 = ctrl.get_view_model(now=datetime(2026, 11, 28, 12, 0, 0))
            self.assertEqual(vm2.metrics.current_total, 100_000.0)
            self.assertEqual(len(vm2.entries_newest_first), 3)

            reloaded = GoalController(storage=GoalStorage(Path(tmpdir) / "data.json"))
            self.assertEqual(reloaded.state.current_total, 100_000.0)

    def test_web_payload_and_bridge_actions(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            ctrl = GoalController(storage=GoalStorage(Path(tmpdir) / "data.json"))

            res_ready = ctrl.handle_bridge_action({"action": "ready"})
            self.assertTrue(res_ready["ok"])
            self.assertTrue(res_ready["render"])

            res_add = ctrl.handle_bridge_action({"action": "add_income", "amount": "$12,500", "note": "Stripe"})
            self.assertTrue(res_add["ok"])
            self.assertTrue(res_add["clear_inputs"])
            self.assertTrue(res_add["celebrate"])
            self.assertIn("First Blood", res_add["unlocked_badges"])

            res_bad = ctrl.handle_bridge_action({"action": "update_goal", "title": "X", "target_amount": "0", "target_date": "2027-09-01"})
            self.assertFalse(res_bad["ok"])
            self.assertEqual(res_bad["scope"], "modal")

            payload = ctrl.to_web_payload(now=datetime(2026, 11, 28, 12, 0, 0))
            self.assertEqual(payload["metrics"]["formatted_current"], "$12,500")
            self.assertEqual(payload["gamification"]["level"], 1)
            self.assertEqual(payload["gamification"]["rank_name"], "Rookie")
            self.assertEqual(len(payload["gamification"]["badges"]), 8)
            self.assertEqual(len(payload["entries"]), 1)
            self.assertEqual(payload["entries"][0]["formatted_amount"], "+$12,500")

            entry_id = payload["entries"][0]["id"]
            res_del = ctrl.handle_bridge_action({"action": "delete_entry", "id": entry_id})
            self.assertTrue(res_del["ok"])
            self.assertEqual(ctrl.state.current_total, 0.0)

            ctrl.handle_bridge_action({"action": "add_income", "amount": "1000", "note": "A"})
            ctrl.handle_bridge_action({"action": "add_income", "amount": "2000", "note": "B"})
            res_undo = ctrl.handle_bridge_action({"action": "undo_last"})
            self.assertTrue(res_undo["ok"])
            self.assertEqual(ctrl.state.current_total, 1000.0)

            res_clear = ctrl.handle_bridge_action({"action": "clear_entries"})
            self.assertTrue(res_clear["ok"])
            self.assertEqual(ctrl.state.current_total, 0.0)
            self.assertEqual(ctrl.state.entries, [])

            # Habit bridge actions
            res_hab = ctrl.handle_bridge_action(
                {"action": "habit_add", "name": "Deep work", "category": "Build", "cadence": "daily"}
            )
            self.assertTrue(res_hab["ok"])
            hid = ctrl.habit_state.habits[0].id

            today_iso = ctrl.to_web_payload()["habits"]["today_str"]
            res_tog = ctrl.handle_bridge_action({"action": "habit_toggle", "id": hid, "date": today_iso})
            self.assertTrue(res_tog["ok"])
            self.assertTrue(res_tog["completed"])
            self.assertTrue(res_tog["day_complete"])

            res_upd = ctrl.handle_bridge_action(
                {"action": "habit_update", "id": hid, "name": "Deep work 2h", "category": "Focus", "cadence": "daily"}
            )
            self.assertTrue(res_upd["ok"])
            self.assertEqual(ctrl.habit_state.habits[0].name, "Deep work 2h")

            res_hdel = ctrl.handle_bridge_action({"action": "habit_delete", "id": hid})
            self.assertTrue(res_hdel["ok"])
            self.assertEqual(ctrl.habit_state.habits, [])

            # Count habit bridge actions
            res_cnt_add = ctrl.handle_bridge_action(
                {
                    "action": "habit_add",
                    "name": "Cold DMs",
                    "category": "Sales",
                    "cadence": "daily",
                    "habit_type": "count",
                    "target_count": "20",
                    "unit": "DMs",
                    "revenue_linked": True,
                }
            )
            self.assertTrue(res_cnt_add["ok"])
            self.assertEqual(ctrl.to_web_payload()["habit_correlation"]["scope_label"], "1 revenue-linked habit")
            cid = ctrl.habit_state.habits[0].id
            res_inc = ctrl.handle_bridge_action({"action": "habit_increment", "id": cid, "date": today_iso, "delta": 5})
            self.assertTrue(res_inc["ok"])
            self.assertEqual(ctrl.to_web_payload()["habits"]["habits"][0]["count_today"], 5)
            res_setc = ctrl.handle_bridge_action({"action": "habit_set_count", "id": cid, "date": today_iso, "count": "20"})
            self.assertTrue(res_setc["ok"])
            self.assertTrue(res_setc["day_complete"])
            res_past_c = ctrl.handle_bridge_action({"action": "habit_set_count", "id": cid, "date": "2026-10-15", "count": "12"})
            self.assertTrue(res_past_c["ok"])
            self.assertFalse(res_past_c["day_complete"])
            self.assertEqual(ctrl.to_web_payload()["habits"]["habits"][0]["daily_counts"].get("2026-10-15"), 12)

            # Autostart toggle action
            self.assertFalse(ctrl.to_web_payload()["autostart_enabled"])
            res_auto = ctrl.handle_bridge_action({"action": "toggle_autostart"})
            self.assertTrue(res_auto["ok"])
            self.assertTrue(res_auto["enabled"])
            self.assertTrue(ctrl.to_web_payload()["autostart_enabled"])
            res_auto_off = ctrl.handle_bridge_action({"action": "toggle_autostart", "enabled": False})
            self.assertFalse(res_auto_off["enabled"])

            # Reminder actions and nudge dispatch
            sent_notifications = []
            ctrl.notify_fn = lambda t, b: sent_notifications.append((t, b)) or True
            ctrl.handle_bridge_action({"action": "habit_add", "name": "Read 20m"})
            res_rem = ctrl.handle_bridge_action({"action": "reminder_update", "enabled": True, "time_hhmm": "20:00"})
            self.assertTrue(res_rem["ok"])
            self.assertTrue(ctrl.check_and_send_nudge(now=datetime(2026, 11, 28, 20, 5)))
            self.assertFalse(ctrl.check_and_send_nudge(now=datetime(2026, 11, 28, 20, 10)))
            self.assertEqual(len(sent_notifications), 1)
            res_test = ctrl.handle_bridge_action({"action": "reminder_test"})
            self.assertTrue(res_test["ok"])
            self.assertEqual(len(sent_notifications), 2)

            # Stepping-stone milestones auto-seeding, CRUD, and cross celebration
            initial_roadmap = ctrl.to_web_payload()["roadmap"]
            self.assertEqual(initial_roadmap["total_count"], 3)
            self.assertEqual([s["compact_amount"] for s in initial_roadmap["stones"]], ["$100K", "$250K", "$500K"])

            res_s_add = ctrl.handle_bridge_action(
                {
                    "action": "stone_add",
                    "title": "First 5K",
                    "amount": "$5,000",
                    "target_date": "2027-01-01",
                }
            )
            self.assertTrue(res_s_add["ok"])
            self.assertEqual(ctrl.to_web_payload()["roadmap"]["total_count"], 4)
            sid = ctrl.to_web_payload()["roadmap"]["stones"][0]["id"]

            res_s_upd = ctrl.handle_bridge_action(
                {
                    "action": "stone_update",
                    "id": sid,
                    "title": "First 15K",
                    "amount": "15,000",
                    "target_date": "2027-01-15",
                }
            )
            self.assertTrue(res_s_upd["ok"])
            res_cross = ctrl.handle_bridge_action({"action": "add_income", "amount": "20,000", "note": "Client retainer"})
            self.assertTrue(res_cross["ok"])
            self.assertEqual(res_cross["crossed_stones"], ["First 15K"])

            res_s_del = ctrl.handle_bridge_action({"action": "stone_delete", "id": sid})
            self.assertTrue(res_s_del["ok"])
            res_s_auto = ctrl.handle_bridge_action({"action": "stone_auto_plan"})
            self.assertTrue(res_s_auto["ok"])
            self.assertEqual(ctrl.to_web_payload()["roadmap"]["total_count"], 3)

            # Weekly Founder Review Recap payload and note persistence
            recap_payload = ctrl.to_web_payload()["weekly_recap"]
            self.assertIn("this_week", recap_payload)
            self.assertIn("last_week", recap_payload)
            wk_key = recap_payload["this_week"]["week_key"]
            res_recap = ctrl.handle_bridge_action(
                {
                    "action": "recap_save_note",
                    "week_key": wk_key,
                    "win_note": "Launched weekly review",
                    "focus_note": "Close 3 deals",
                }
            )
            self.assertTrue(res_recap["ok"])
            saved_recap = ctrl.to_web_payload()["weekly_recap"]["this_week"]
            self.assertEqual(saved_recap["win_note"], "Launched weekly review")
            self.assertEqual(saved_recap["focus_note"], "Close 3 deals")

            # Floating widget toggle and position persistence
            self.assertTrue(ctrl.to_web_payload()["widget"]["enabled"])
            res_w_off = ctrl.handle_bridge_action({"action": "toggle_widget", "enabled": False})
            self.assertTrue(res_w_off["ok"])
            self.assertFalse(res_w_off["enabled"])
            self.assertFalse(ctrl.to_web_payload()["widget"]["enabled"])
            ctrl.save_widget_position(1420, 48)
            reloaded_w = GoalController(storage=GoalStorage(Path(tmpdir) / "data.json"))
            self.assertFalse(reloaded_w.widget_config.enabled)
            self.assertEqual((reloaded_w.widget_config.x, reloaded_w.widget_config.y), (1420, 48))

            # Net Worth actions & separation from Income tracker
            income_before = ctrl.state.current_total
            res_asset = ctrl.handle_bridge_action(
                {
                    "action": "nw_add_asset",
                    "name": "Brokerage",
                    "category": "Stocks",
                    "value": "$100,000",
                    "description": "ETF portfolio",
                    "updated_at": "2026-11-28",
                }
            )
            self.assertTrue(res_asset["ok"])
            res_liab = ctrl.handle_bridge_action(
                {
                    "action": "nw_add_liability",
                    "name": "Personal Loan",
                    "category": "Personal Loans",
                    "amount": "$20,000",
                    "updated_at": "2026-11-28",
                }
            )
            self.assertTrue(res_liab["ok"])
            self.assertEqual(ctrl.state.current_total, income_before)  # Income untouched by Net Worth
            nw_payload = ctrl.to_web_payload()["net_worth"]
            self.assertAlmostEqual(nw_payload["total_assets"], 100_000.0)
            self.assertAlmostEqual(nw_payload["total_liabilities"], 20_000.0)
            self.assertAlmostEqual(nw_payload["net_worth"], 80_000.0)
            self.assertEqual(nw_payload["formatted_net_worth"], "$80,000")

            aid = nw_payload["assets"][0]["id"]
            lid = nw_payload["liabilities"][0]["id"]
            res_snap = ctrl.handle_bridge_action({"action": "nw_create_snapshot", "date": "2026-11-28"})
            self.assertTrue(res_snap["ok"])
            res_dup_snap = ctrl.handle_bridge_action({"action": "nw_create_snapshot", "date": "2026-11-28"})
            self.assertFalse(res_dup_snap["ok"])

            ctrl.handle_bridge_action(
                {
                    "action": "nw_update_asset",
                    "id": aid,
                    "name": "Brokerage",
                    "category": "Stocks",
                    "value": "120,000",
                    "updated_at": "2026-11-28",
                }
            )
            ctrl.handle_bridge_action({"action": "nw_delete_liability", "id": lid})
            after_edit = ctrl.to_web_payload()["net_worth"]
            self.assertAlmostEqual(after_edit["net_worth"], 120_000.0)
            # Recorded Nov snapshot stayed immutable at $80,000
            self.assertAlmostEqual(after_edit["snapshots"][0]["net_worth"], 80_000.0)

            # Undo Nov snapshot via bridge action and verify re-recording works
            res_undo_snap = ctrl.handle_bridge_action({"action": "nw_delete_snapshot", "month_key": "2026-11"})
            self.assertTrue(res_undo_snap["ok"])
            self.assertEqual(len(ctrl.to_web_payload()["net_worth"]["snapshots"]), 0)
            res_re_snap = ctrl.handle_bridge_action({"action": "nw_create_snapshot", "date": "2026-11-28"})
            self.assertTrue(res_re_snap["ok"])
            self.assertAlmostEqual(ctrl.to_web_payload()["net_worth"]["snapshots"][0]["net_worth"], 120_000.0)

            # Optional shortcut: add_income with add_to_cash=True updates both Income and Cash asset
            nw_before_cash = ctrl.net_worth_state.net_worth
            inc_before_cash = ctrl.state.current_total
            res_cash_inc = ctrl.handle_bridge_action(
                {"action": "add_income", "amount": "5,000", "note": "Cash deal", "add_to_cash": True}
            )
            self.assertTrue(res_cash_inc["ok"])
            self.assertAlmostEqual(ctrl.state.current_total, inc_before_cash + 5_000.0)
            self.assertAlmostEqual(ctrl.net_worth_state.net_worth, nw_before_cash + 5_000.0)

            # Deleting that linked log also removes the $5,000 from Cash asset
            linked_entry_id = ctrl.state.entries[-1].id
            res_del_cash_inc = ctrl.handle_bridge_action({"action": "delete_entry", "id": linked_entry_id})
            self.assertTrue(res_del_cash_inc["ok"])
            self.assertAlmostEqual(ctrl.state.current_total, inc_before_cash)
            self.assertAlmostEqual(ctrl.net_worth_state.net_worth, nw_before_cash)

            # Client Acquisition CRM integration (kept strictly separate from personal income & net worth)
            res_crm_add = ctrl.handle_bridge_action(
                {
                    "action": "crm_add_prospect",
                    "data": {
                        "company_name": "KlaviyoGlow",
                        "website_url": "https://klaviyoglow.com",
                        "country": "USA",
                        "industry": "Skincare",
                        "prospect_source": "Instagram",
                        "assigned_channel": "Instagram",
                        "estimated_deal_value": 4500,
                        "next_followup_date": "2026-11-29",
                    },
                }
            )
            self.assertTrue(res_crm_add["ok"])
            pid = res_crm_add["prospect_id"]

            res_crm_act = ctrl.handle_bridge_action(
                {
                    "action": "crm_log_activity",
                    "prospect_id": pid,
                    "activity_type": "Instagram DM",
                    "outcome": "Positive reply",
                    "notes": "Interested in welcome flow",
                    "new_stage": "Interested",
                }
            )
            self.assertTrue(res_crm_act["ok"])

            res_crm_won = ctrl.handle_bridge_action(
                {
                    "action": "crm_mark_won",
                    "id": pid,
                    "deal": {
                        "client_type": "Paying",
                        "service_purchased": "Klaviyo Flows",
                        "actual_deal_value": 4500,
                        "monthly_retainer": 2000,
                    },
                }
            )
            self.assertTrue(res_crm_won["ok"])
            # Personal income and net worth remain untouched by CRM Won deal
            self.assertAlmostEqual(ctrl.state.current_total, inc_before_cash)
            self.assertAlmostEqual(ctrl.net_worth_state.net_worth, nw_before_cash)

            crm_dash = ctrl.to_web_payload()["crm"]
            self.assertEqual(crm_dash["kpis"]["clients_won"], 1)
            self.assertAlmostEqual(crm_dash["kpis"]["closed_deal_value"], 4500.0)
            self.assertEqual(len(crm_dash["won_clients"]), 1)

            res_csv_exp = ctrl.handle_bridge_action({"action": "crm_export_csv", "ids": [pid]})
            self.assertTrue(res_csv_exp["ok"])
            self.assertIn("KlaviyoGlow", res_csv_exp["csv_text"])

            res_targets = ctrl.handle_bridge_action(
                {"action": "crm_update_targets", "targets": {"prospects_researched": 25, "first_outreach": 15}}
            )
            self.assertTrue(res_targets["ok"])
            self.assertEqual(ctrl.to_web_payload()["crm"]["daily_targets"]["prospects_researched"], 25)

    def test_format_hud_text_and_widget_storage(self):
        state = GoalState(target_amount=1_000_000.0, target_date="2027-09-01")
        state.add_income(125_000.0, note="Deal")
        snap = format_hud_text(state, now=datetime(2026, 11, 28, 20, 15, 0))
        self.assertEqual(snap["money_line"], "$125,000/$1,000,000")
        self.assertEqual(snap["pct_line"], "12.5%")
        self.assertEqual(snap["hours"], "03")
        self.assertEqual(snap["minutes"], "45")
        self.assertEqual(snap["seconds"], "00")

        neg_snap = format_hud_text(state, now=datetime(2026, 11, 28, 20, 15, 0), current_override=-20_000.0)
        self.assertEqual(neg_snap["money_line"], "-$20,000/$1,000,000")
        self.assertEqual(neg_snap["pct_line"], "-2.0%")
        self.assertEqual(neg_snap["fraction"], 0.0)
        self.assertTrue(neg_snap["is_negative"])

        with tempfile.TemporaryDirectory() as tmpdir:
            wstore = WidgetStorage(Path(tmpdir) / "widget.json")
            cfg = wstore.load()
            self.assertTrue(cfg.enabled)
            cfg.x, cfg.y = 300, 40
            wstore.save(cfg)
            reloaded = WidgetStorage(Path(tmpdir) / "widget.json").load()
            self.assertEqual((reloaded.x, reloaded.y), (300, 40))

    def test_web_assets_exist(self):
        html_path = web_entry_path()
        self.assertTrue(html_path.exists())
        self.assertTrue((html_path.parent / "app.css").exists())
        self.assertTrue((html_path.parent / "app.js").exists())

    def test_css_stylesheet_parses_cleanly(self):
        errors = []
        provider = Gtk.CssProvider()
        provider.connect("parsing-error", lambda _p, _sec, err: errors.append(err.message))
        css_path = Path(__file__).resolve().parent.parent / "goal_tracker" / "style.css"
        provider.load_from_path(str(css_path))
        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
