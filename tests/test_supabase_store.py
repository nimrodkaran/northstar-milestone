import json
import tempfile
import unittest
from pathlib import Path

from goal_tracker.controller import GoalController
from goal_tracker.storage import GoalStorage
from goal_tracker.supabase_store import SupabaseLeadsSync


class TestSupabaseLeadsSync(unittest.TestCase):
    def test_pull_upsert_and_delete(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            cfg_path = root / "supabase.json"
            cfg_path.write_text(json.dumps({"url": "https://example.supabase.co", "key": "sb_test"}), encoding="utf-8")

            calls: list[tuple[str, str, object]] = []
            callbacks: list[str] = []
            sb = SupabaseLeadsSync(ctrl, config_path=cfg_path, on_local_updated=lambda: callbacks.append("ok"))

            sample_row = {
                "id": "lead001",
                "brand_name": "Remote Brand",
                "website_url": "remotebrand.com",
                "status": "Booked",
                "touch_count": 3,
                "sort_order": 1.0,
            }

            def fake_req(method, path_query, payload=None, extra_headers=None):
                calls.append((method, path_query, payload))
                if method == "GET":
                    return (200, [sample_row])
                return (204, None)

            sb._request = fake_req  # type: ignore[method-assign]
            self.assertTrue(sb.pull_all())
            self.assertEqual(len(callbacks), 1)
            self.assertEqual(len(ctrl.leads_state.leads), 1)
            self.assertEqual(ctrl.leads_state.leads[0].brand_name, "Remote Brand")
            self.assertEqual(ctrl.leads_state.leads[0].sort_order, 1.0)

            res = ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "Bottom Brand"})
            self.assertTrue(res["ok"])
            self.assertGreater(res["lead"]["sort_order"], 1.0)
            self.assertTrue(sb.upsert_lead(res["lead"]))
            self.assertTrue(sb.delete_lead(res["lead"]["id"]))
            self.assertEqual([c[0] for c in calls], ["GET", "POST", "DELETE"])

    def test_sync_status_and_error_tracking(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            cfg_path = root / "supabase.json"
            cfg_path.write_text(json.dumps({"url": "https://example.supabase.co", "key": "sb_test"}), encoding="utf-8")

            seen_states: list[str] = []
            sb = SupabaseLeadsSync(
                ctrl,
                config_path=cfg_path,
                on_status_changed=lambda: seen_states.append(sb.get_status()["state"]),
            )
            self.assertEqual(sb.get_status()["state"], "idle")

            sb._request = lambda method, path, payload=None, extra_headers=None: (200, [])  # type: ignore[method-assign]
            self.assertTrue(sb.pull_all())
            st = sb.get_status()
            self.assertEqual(st["state"], "synced")
            self.assertGreater(st["last_synced_ms"], 0)
            self.assertEqual(seen_states, ["syncing", "synced"])

            sb._request = lambda method, path, payload=None, extra_headers=None: (503, "down")  # type: ignore[method-assign]
            self.assertFalse(sb.pull_all())
            err_st = sb.get_status()
            self.assertEqual(err_st["state"], "error")
            self.assertIn("503", err_st["error"])


if __name__ == "__main__":
    unittest.main()
