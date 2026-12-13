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

    def test_mutual_deletions_between_desktop_and_remote(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "Keep Brand"})
            ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "Delete Desktop"})
            ctrl.handle_bridge_action({"action": "lead_add", "brand_name": "Delete Mobile"})
            keep_id = ctrl.leads_state.leads[0].id
            del_desk_id = ctrl.leads_state.leads[1].id
            del_mob_id = ctrl.leads_state.leads[2].id

            cfg_path = root / "cloud_sync.json"
            cfg_path.write_text(json.dumps({"repo": "u/r", "path": "leads.json", "token": "tok"}), encoding="utf-8")

            remote_state: dict = {"leads": [l.to_dict() for l in ctrl.leads_state.leads], "deleted": {}}
            sync = CloudCrmSync(ctrl, config_path=cfg_path)

            def fake_gh(method, url, token, payload=None):
                if method == "GET":
                    enc = base64.b64encode(json.dumps(remote_state).encode("utf-8")).decode("ascii")
                    return (200, {"sha": "s1", "content": enc})
                decoded = json.loads(base64.b64decode(payload["content"]).decode("utf-8"))
                remote_state["leads"] = decoded["leads"]
                remote_state["deleted"] = decoded.get("deleted", {})
                return (200, {})

            sync._github_request = fake_gh  # type: ignore[method-assign]
            self.assertTrue(sync.sync_now())
            self.assertEqual(len(ctrl.leads_state.leads), 3)

            # 1) Delete on desktop -> must stay deleted (not resurrected from remote)
            ctrl.handle_bridge_action({"action": "lead_delete", "id": del_desk_id})
            self.assertTrue(sync.sync_now())
            self.assertEqual({l.id for l in ctrl.leads_state.leads}, {keep_id, del_mob_id})
            self.assertEqual({l["id"] for l in remote_state["leads"]}, {keep_id, del_mob_id})

            # 2) Delete on mobile -> desktop must remove it too
            remote_state["leads"] = [l for l in remote_state["leads"] if l["id"] != del_mob_id]
            remote_state["deleted"][del_mob_id] = datetime.now(timezone.utc).isoformat()
            self.assertTrue(sync.sync_now())
            self.assertEqual([l.id for l in ctrl.leads_state.leads], [keep_id])


if __name__ == "__main__":
    unittest.main()
