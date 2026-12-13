import base64
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from goal_tracker.cloud_sync import CloudCrmSync, merge_leads_lists
from goal_tracker.controller import GoalController
from goal_tracker.storage import GoalStorage


class TestCloudCrmSync(unittest.TestCase):
    def test_merge_handles_naive_local_and_utc_z_timestamps(self) -> None:
        now_local = datetime.now().isoformat(timespec="seconds")
        later_utc = datetime.fromtimestamp(datetime.now().timestamp() + 120, tz=timezone.utc).isoformat().replace("+00:00", "Z")
        local_leads = [{"id": "abc", "brand_name": "Agapi", "touch_count": 0, "updated_at": now_local}]
        remote_leads = [{"id": "abc", "brand_name": "Agapi", "touch_count": 3, "updated_at": later_utc}]

        merged, changed_local, _changed_remote = merge_leads_lists(local_leads, remote_leads)
        self.assertTrue(changed_local)
        self.assertEqual(merged[0]["touch_count"], 3)

    def test_sync_now_updates_controller_and_persists_leads(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "Agapi"})
            lead_dict = ctrl.leads_state.leads[0].to_dict()

            cfg_path = root / "cloud_sync.json"
            cfg_path.write_text(json.dumps({"repo": "u/r", "path": "leads.json", "token": "tok"}), encoding="utf-8")

            later_utc = datetime.fromtimestamp(datetime.now().timestamp() + 120, tz=timezone.utc).isoformat().replace("+00:00", "Z")
            remote_lead = {**lead_dict, "touch_count": 2, "status": "Lost", "updated_at": later_utc}
            encoded = base64.b64encode(json.dumps({"leads": [remote_lead]}).encode("utf-8")).decode("ascii")

            updated_callbacks: list[str] = []
            sync = CloudCrmSync(ctrl, config_path=cfg_path, on_local_updated=lambda: updated_callbacks.append("ok"))
            sync._github_request = lambda method, url, token, payload=None: (  # type: ignore[method-assign]
                (200, {"sha": "abc123", "content": encoded}) if method == "GET" else (200, {})
            )

            self.assertTrue(sync.sync_now())
            self.assertEqual(len(updated_callbacks), 1)
            self.assertEqual(ctrl.leads_state.leads[0].touch_count, 2)
            self.assertEqual(ctrl.leads_state.leads[0].status, "Lost")

            reloaded = GoalController(storage=GoalStorage(root / "state.json"))
            self.assertEqual(reloaded.leads_state.leads[0].touch_count, 2)


if __name__ == "__main__":
    unittest.main()
