from datetime import datetime
from pathlib import Path
import tempfile
import unittest

import gi

gi.require_version("Gtk", "3.0")
from gi.repository import Gtk

from goal_tracker.controller import GoalController
from goal_tracker.storage import GoalStorage
from goal_tracker.ui import load_stylesheet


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

    def test_controller_rejects_invalid_inputs_without_mutating_state(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            ctrl = GoalController(storage=GoalStorage(Path(tmpdir) / "data.json"))
            with self.assertRaises(ValueError):
                ctrl.add_income_from_text("not-money", "bad")
            with self.assertRaises(ValueError):
                ctrl.update_goal_from_text("Goal", "1000", "2027-99-99")
            self.assertEqual(ctrl.state.current_total, 0.0)
            self.assertEqual(ctrl.state.target_date, "2027-09-01")

    def test_css_stylesheet_parses_cleanly(self):
        errors = []
        provider = Gtk.CssProvider()
        provider.connect("parsing-error", lambda _p, _sec, err: errors.append(err.message))
        css_path = Path(__file__).resolve().parent.parent / "goal_tracker" / "style.css"
        provider.load_from_path(str(css_path))
        self.assertEqual(errors, [])
        css_text = provider.to_string()
        self.assertIn("countdown-number", css_text)


if __name__ == "__main__":
    unittest.main()
