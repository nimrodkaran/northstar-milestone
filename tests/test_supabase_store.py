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

    def test_failed_upsert_is_preserved_and_retried_on_pull(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            cfg_path = root / "supabase.json"
            cfg_path.write_text(json.dumps({"url": "https://example.supabase.co", "key": "sb_test"}), encoding="utf-8")

            sb = SupabaseLeadsSync(ctrl, config_path=cfg_path)
            remote_rows: list[dict] = []
            post_should_fail = True

            def fake_req(method, path_query, payload=None, extra_headers=None):
                if method == "POST":
                    if post_should_fail:
                        return (503, "temporarily unavailable")
                    remote_rows.append(dict(payload))
                    return (201, None)
                if method == "GET":
                    return (200, list(remote_rows))
                return (204, None)

            sb._request = fake_req  # type: ignore[method-assign]

            res = ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "Sticky Lead"})
            self.assertTrue(res["ok"])
            self.assertFalse(sb.upsert_lead(res["lead"]))
            self.assertEqual(sb.get_status()["pending_count"], 1)

            # Pull while remote still lacks the lead and POST still fails: lead must NOT disappear.
            self.assertFalse(sb.pull_all())
            self.assertEqual([l.brand_name for l in ctrl.leads_state.leads], ["Sticky Lead"])
            self.assertEqual(sb.get_status()["state"], "error")
            self.assertEqual(sb.get_status()["pending_count"], 1)

            # Remote recovers: next pull flushes pending upsert, clears queue, and syncs cleanly.
            post_should_fail = False
            self.assertTrue(sb.pull_all())
            self.assertEqual(sb.get_status()["state"], "synced")
            self.assertEqual(sb.get_status()["pending_count"], 0)
            self.assertEqual([r["brand_name"] for r in remote_rows], ["Sticky Lead"])
            self.assertEqual([l.brand_name for l in ctrl.leads_state.leads], ["Sticky Lead"])

    def test_failed_delete_does_not_resurrect_on_pull(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            cfg_path = root / "supabase.json"
            cfg_path.write_text(json.dumps({"url": "https://example.supabase.co", "key": "sb_test"}), encoding="utf-8")

            sb = SupabaseLeadsSync(ctrl, config_path=cfg_path)
            res = ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "To Delete"})
            lead_row = dict(res["lead"])
            remote_rows = [lead_row]
            delete_should_fail = True

            def fake_req(method, path_query, payload=None, extra_headers=None):
                if method == "DELETE":
                    if delete_should_fail:
                        return (503, "down")
                    remote_rows.clear()
                    return (204, None)
                if method == "GET":
                    return (200, list(remote_rows))
                return (204, None)

            sb._request = fake_req  # type: ignore[method-assign]
            ctrl.handle_bridge_action({"action": "lead_delete", "id": lead_row["id"]})
            self.assertFalse(sb.delete_lead(lead_row["id"]))
            self.assertEqual(sb.get_status()["pending_count"], 1)

            self.assertFalse(sb.pull_all())
            self.assertEqual(ctrl.leads_state.leads, [])

            delete_should_fail = False
            self.assertTrue(sb.pull_all())
            self.assertEqual(sb.get_status()["pending_count"], 0)
            self.assertEqual(remote_rows, [])
            self.assertEqual(ctrl.leads_state.leads, [])

    def test_pending_queue_persists_across_restart(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            cfg_path = root / "supabase.json"
            cfg_path.write_text(json.dumps({"url": "https://example.supabase.co", "key": "sb_test"}), encoding="utf-8")

            # Instance 1 fails an upsert while offline.
            sb1 = SupabaseLeadsSync(ctrl, config_path=cfg_path)
            sb1._request = lambda method, path, payload=None, extra_headers=None: (0, None)  # type: ignore[method-assign]
            res = ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "Survives Restart"})
            self.assertFalse(sb1.upsert_lead(res["lead"]))
            self.assertTrue(sb1.pending_path.exists())

            # Simulate app restart with a brand new SupabaseLeadsSync instance.
            sb2 = SupabaseLeadsSync(ctrl, config_path=cfg_path)
            self.assertEqual(sb2.get_status()["pending_count"], 1)

            remote_rows: list[dict] = []

            def fake_online(method, path_query, payload=None, extra_headers=None):
                if method == "POST":
                    remote_rows.append(dict(payload))
                    return (201, None)
                if method == "GET":
                    return (200, list(remote_rows))
                return (204, None)

            sb2._request = fake_online  # type: ignore[method-assign]
            self.assertTrue(sb2.pull_all())
            self.assertEqual(sb2.get_status()["pending_count"], 0)
            self.assertFalse(sb2.pending_path.exists())
            self.assertEqual([r["brand_name"] for r in remote_rows], ["Survives Restart"])
            self.assertEqual([l.brand_name for l in ctrl.leads_state.leads], ["Survives Restart"])


if __name__ == "__main__":
    unittest.main()
