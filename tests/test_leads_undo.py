import tempfile
import unittest
from pathlib import Path

from goal_tracker.controller import GoalController
from goal_tracker.leads import LeadsState
from goal_tracker.storage import GoalStorage


class TestLeadsUndo(unittest.TestCase):
    def test_undo_add_update_delete_sequence(self) -> None:
        state = LeadsState()
        lead = state.add_lead({"brand_name": "Acme Glow", "status": "To Call"})
        self.assertEqual(len(state.leads), 1)

        state.update_lead(lead.id, {"status": "Booked", "notes": "Call at 3pm"})
        self.assertEqual(state.leads[0].status, "Booked")

        self.assertTrue(state.delete_lead(lead.id))
        self.assertEqual(len(state.leads), 0)

        # Undo delete -> restored as Booked
        undone_del = state.undo_last_action()
        self.assertIsNotNone(undone_del)
        self.assertEqual(undone_del[0], "delete")
        self.assertEqual(len(state.leads), 1)
        self.assertEqual(state.leads[0].status, "Booked")

        # Undo update -> reverted to To Call
        undone_upd = state.undo_last_action()
        self.assertIsNotNone(undone_upd)
        self.assertEqual(undone_upd[0], "update")
        self.assertEqual(state.leads[0].status, "To Call")
        self.assertEqual(state.leads[0].notes, "")

        # Undo add -> removed
        undone_add = state.undo_last_action()
        self.assertIsNotNone(undone_add)
        self.assertEqual(undone_add[0], "add")
        self.assertEqual(len(state.leads), 0)

        self.assertIsNone(state.undo_last_action())

    def test_controller_lead_undo_action(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            add_res = ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "Nova Skin"})
            self.assertTrue(add_res["ok"])
            lead_id = ctrl.leads_state.leads[0].id

            upd_res = ctrl.handle_bridge_action({"action": "lead_update", "id": lead_id, "status": "Replied"})
            self.assertTrue(upd_res["ok"])
            self.assertEqual(ctrl.leads_state.leads[0].status, "Replied")

            undo_res = ctrl.handle_bridge_action({"action": "lead_undo"})
            self.assertTrue(undo_res["ok"])
            self.assertIn("Reverted Nova Skin", undo_res["message"])
            self.assertEqual(ctrl.leads_state.leads[0].status, "To Call")

    def test_touch_count_and_activity_history(self) -> None:
        state = LeadsState()
        lead = state.add_lead({"brand_name": "Glow Labs", "status": "To Call"})
        self.assertEqual(lead.touch_count, 0)
        self.assertEqual(len(lead.activity_log), 1)
        self.assertEqual(lead.activity_log[0]["type"], "created")

        state.update_lead(lead.id, {"status": "Didn't Connect"})
        self.assertEqual(state.leads[0].touch_count, 1)
        self.assertEqual(len(state.leads[0].activity_log), 2)
        self.assertIn("Didn't Connect", state.leads[0].activity_log[-1]["summary"])

        state.update_lead(lead.id, {"log_touch": True, "touch_summary": "Left voicemail"})
        self.assertEqual(state.leads[0].touch_count, 2)
        self.assertEqual(state.leads[0].activity_log[-1]["summary"], "Left voicemail")

        # Undo restores previous touch_count and activity_log
        state.undo_last_action()
        self.assertEqual(state.leads[0].touch_count, 1)
        self.assertEqual(len(state.leads[0].activity_log), 2)

    def test_touch_count_capped_at_4(self) -> None:
        state = LeadsState()
        lead = state.add_lead({"brand_name": "Cap Brand", "status": "To Call", "touch_count": 7})
        self.assertEqual(lead.touch_count, 4)

        state.update_lead(lead.id, {"log_touch": True, "touch_summary": "5th attempt"})
        self.assertEqual(state.leads[0].touch_count, 4)

        state.update_lead(lead.id, {"touch_count": 10})
        self.assertEqual(state.leads[0].touch_count, 4)

    def test_auto_infer_country_from_phone_and_domain(self) -> None:
        state = LeadsState()
        in_lead = state.add_lead({"brand_name": "Kaya", "contact_info": "+91 98765 43210"})
        self.assertEqual(in_lead.country, "India")

        uk_lead = state.add_lead({"brand_name": "Glow UK", "website_url": "https://glow.co.uk/shop"})
        self.assertEqual(uk_lead.country, "UK")

        explicit = state.add_lead({"brand_name": "Custom", "contact_info": "+91 98765 00000", "country": "Singapore"})
        self.assertEqual(explicit.country, "Singapore")

    def test_added_today_count_handles_all_sources_and_fallback(self) -> None:
        from datetime import date, datetime, timedelta, timezone
        from goal_tracker.leads import Lead, compute_leads_dashboard, is_lead_added_today

        today = date.today()
        today_str = today.isoformat()
        yesterday_str = (today - timedelta(days=1)).isoformat()

        # Local-time naive timestamp today
        l_local = Lead(id="1", brand_name="Local", created_at=f"{today_str}T10:00:00")
        # Timezone-aware UTC timestamp corresponding to local noon today
        local_noon = datetime(today.year, today.month, today.day, 12, 0, 0).astimezone()
        utc_iso = local_noon.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        l_utc = Lead(id="2", brand_name="Mobile", created_at=utc_iso)
        # Missing created_at -> falls back to date_contacted
        l_fallback = Lead(id="3", brand_name="Fallback", created_at="", date_contacted=today_str)
        # Yesterday
        l_old = Lead(id="4", brand_name="Old", created_at=f"{yesterday_str}T10:00:00", date_contacted=yesterday_str)

        self.assertTrue(is_lead_added_today(l_local, today_str))
        self.assertTrue(is_lead_added_today(l_utc, today_str))
        self.assertTrue(is_lead_added_today(l_fallback, today_str))
        self.assertFalse(is_lead_added_today(l_old, today_str))

        dash = compute_leads_dashboard(LeadsState(leads=[l_local, l_utc, l_fallback, l_old]), today=today)
        self.assertEqual(dash["added_today_count"], 3)


if __name__ == "__main__":
    unittest.main()
