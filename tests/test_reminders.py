from datetime import date, datetime
from pathlib import Path
import tempfile
import unittest

from goal_tracker.habits import HabitState
from goal_tracker.reminders import (
    ReminderConfig,
    ReminderStorage,
    build_nudge_message,
    parse_hhmm,
    should_send_nudge,
)


class TestHabitReminders(unittest.TestCase):
    def test_parse_hhmm_valid_and_invalid(self):
        self.assertEqual(parse_hhmm("20:00"), (20, 0))
        self.assertEqual(parse_hhmm("07:45"), (7, 45))
        for bad in ["", "25:00", "20:65", "8pm", "20-00"]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    parse_hhmm(bad)

    def test_should_send_nudge_respects_time_completion_and_dedup(self):
        state = HabitState()
        h1 = state.add_habit("Workout", cadence="daily")
        h2 = state.add_habit("Outreach", cadence="daily", habit_type="count", target_count=10, unit="Leads")
        state.toggle_completion(h1.id, "2026-11-27", today=date(2026, 11, 28))
        state.increment_count(h2.id, "2026-11-28", 4, today=date(2026, 11, 28))

        cfg = ReminderConfig(enabled=True, time_hhmm="20:00")

        # Before 20:00 -> no nudge
        self.assertIsNone(should_send_nudge(cfg, state, now=datetime(2026, 11, 28, 19, 59)))

        # At 20:00 -> nudge fires with pending habits and streak warning
        msg = should_send_nudge(cfg, state, now=datetime(2026, 11, 28, 20, 0))
        self.assertIsNotNone(msg)
        title, body = msg
        self.assertIn("Check-In", title)
        self.assertIn("2 habits left today", body)
        self.assertIn("Outreach (4/10 Leads)", body)
        self.assertIn("1 active streak", body)

        # Already notified today -> no duplicate nudge
        cfg.last_notified_date = "2026-11-28"
        self.assertIsNone(should_send_nudge(cfg, state, now=datetime(2026, 11, 28, 21, 0)))

        # If all habits completed -> no nudge even on new day
        cfg.last_notified_date = ""
        state.toggle_completion(h1.id, "2026-11-28", today=date(2026, 11, 28))
        state.set_count(h2.id, "2026-11-28", 10, today=date(2026, 11, 28))
        self.assertIsNone(build_nudge_message(state, date(2026, 11, 28)))
        self.assertIsNone(should_send_nudge(cfg, state, now=datetime(2026, 11, 28, 20, 30)))

    def test_reminder_storage_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "reminders.json"
            storage = ReminderStorage(path)
            cfg = storage.load()
            self.assertTrue(cfg.enabled)
            self.assertEqual(cfg.time_hhmm, "20:00")

            cfg.enabled = False
            cfg.time_hhmm = "21:15"
            cfg.last_notified_date = "2026-11-28"
            storage.save(cfg)

            reloaded = storage.load()
            self.assertFalse(reloaded.enabled)
            self.assertEqual(reloaded.time_hhmm, "21:15")
            self.assertEqual(reloaded.last_notified_date, "2026-11-28")


if __name__ == "__main__":
    unittest.main()
