import json
from pathlib import Path
import tempfile
import unittest

from goal_tracker.models import GoalState
from goal_tracker.storage import GoalStorage


class TestGoalStorage(unittest.TestCase):
    def test_load_returns_defaults_when_file_missing(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "nested" / "data.json"
            storage = GoalStorage(path)
            state = storage.load()
            self.assertEqual(state.target_amount, 1_000_000.0)
            self.assertEqual(state.target_date, "2027-09-01")
            self.assertEqual(state.entries, [])

    def test_save_and_load_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "data.json"
            storage = GoalStorage(path)

            state = GoalState(title="Million Dollar Sprint", target_amount=1_000_000.0, target_date="2027-09-30")
            state.add_income(42_500.25, note="SaaS MRR")
            storage.save(state)

            reloaded = storage.load()
            self.assertEqual(reloaded.title, "Million Dollar Sprint")
            self.assertEqual(reloaded.target_amount, 1_000_000.0)
            self.assertEqual(reloaded.target_date, "2027-09-30")
            self.assertEqual(len(reloaded.entries), 1)
            self.assertEqual(reloaded.entries[0].note, "SaaS MRR")
            self.assertEqual(reloaded.current_total, 42_500.25)

            leftovers = [p for p in Path(tmpdir).iterdir() if p.name != "data.json"]
            self.assertEqual(leftovers, [])

    def test_corrupt_json_is_backed_up_and_returns_defaults(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "data.json"
            path.write_text("{corrupt json", encoding="utf-8")

            storage = GoalStorage(path)
            state = storage.load()
            self.assertEqual(state.target_amount, 1_000_000.0)
            backups = list(Path(tmpdir).glob("data.json.corrupt.*"))
            self.assertEqual(len(backups), 1)
            self.assertEqual(json.loads(json.dumps(state.to_dict()))["target_date"], "2027-09-01")


if __name__ == "__main__":
    unittest.main()
