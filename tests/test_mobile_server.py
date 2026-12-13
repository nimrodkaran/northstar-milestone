import json
import tempfile
import unittest
import urllib.request
from pathlib import Path

from goal_tracker.controller import GoalController
from goal_tracker.mobile_server import MobileCrmServer
from goal_tracker.storage import GoalStorage


class TestMobileCrmServer(unittest.TestCase):
    def test_mobile_routes_and_lead_crud(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ctrl = GoalController(storage=GoalStorage(root / "state.json"))
            web_dir = Path(__file__).resolve().parents[1] / "goal_tracker" / "web"
            changes: list[str] = []

            server = MobileCrmServer(
                controller=ctrl,
                web_dir=web_dir,
                port=0,
                on_change=lambda: changes.append("changed"),
            )
            self.assertTrue(server.start())
            try:
                assert server._httpd is not None
                port = server._httpd.server_address[1]
                base = f"http://127.0.0.1:{port}"

                opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

                # GET / serves mobile.html
                with opener.open(f"{base}/") as resp:
                    self.assertEqual(resp.status, 200)
                    html = resp.read().decode("utf-8")
                    self.assertIn("Northstar CRM", html)

                # GET /api/leads initially empty
                with opener.open(f"{base}/api/leads") as resp:
                    self.assertEqual(resp.status, 200)
                    dash = json.loads(resp.read().decode("utf-8"))
                    self.assertEqual(dash["leads"], [])

                # POST /api/leads adds a lead and triggers on_change
                add_req = urllib.request.Request(
                    f"{base}/api/leads",
                    data=json.dumps({
                        "brand_name": "Phone Brand",
                        "website_url": "https://phonebrand.com",
                        "contact_info": "founder@phonebrand.com",
                        "problem_found": "No popup",
                        "status": "To Call",
                    }).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with opener.open(add_req) as resp:
                    self.assertEqual(resp.status, 200)
                    add_res = json.loads(resp.read().decode("utf-8"))
                    self.assertTrue(add_res["ok"])

                self.assertEqual(len(ctrl.leads_state.leads), 1)
                self.assertEqual(ctrl.leads_state.leads[0].brand_name, "Phone Brand")
                self.assertEqual(len(changes), 1)
                lead_id = ctrl.leads_state.leads[0].id

                # POST /api/leads/update updates status
                upd_req = urllib.request.Request(
                    f"{base}/api/leads/update",
                    data=json.dumps({"id": lead_id, "status": "Booked"}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with opener.open(upd_req) as resp:
                    self.assertEqual(resp.status, 200)
                    upd_res = json.loads(resp.read().decode("utf-8"))
                    self.assertTrue(upd_res["ok"])

                self.assertEqual(ctrl.leads_state.leads[0].status, "Booked")
                self.assertEqual(len(changes), 2)

                # GET /api/leads reflects updated lead
                with opener.open(f"{base}/api/leads") as resp:
                    dash = json.loads(resp.read().decode("utf-8"))
                    self.assertEqual(len(dash["leads"]), 1)
                    self.assertEqual(dash["leads"][0]["status"], "Booked")
            finally:
                server.stop()


if __name__ == "__main__":
    unittest.main()
