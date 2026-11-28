from datetime import datetime
import unittest

from goal_tracker.models import (
    DEFAULT_TARGET_AMOUNT,
    DEFAULT_TARGET_DATE,
    GoalState,
    compute_countdown,
    compute_progress,
    format_currency,
    parse_currency,
    parse_target_date,
)


class TestParsingAndFormatting(unittest.TestCase):
    def test_parse_currency_handles_symbols_commas_and_decimals(self):
        self.assertEqual(parse_currency("1000000"), 1_000_000.0)
        self.assertEqual(parse_currency("$1,000,000"), 1_000_000.0)
        self.assertEqual(parse_currency("  $25,430.75 "), 25_430.75)

    def test_parse_currency_rejects_invalid_values(self):
        for bad in ["", "   ", "abc", "$", "nan", "inf", "-inf"]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    parse_currency(bad)

    def test_parse_target_date_valid_and_invalid(self):
        parsed = parse_target_date("2027-09-01")
        self.assertEqual((parsed.year, parsed.month, parsed.day), (2027, 9, 1))
        for bad in ["", "2027/09/01", "2027-02-30", "not-a-date"]:
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    parse_target_date(bad)

    def test_format_currency(self):
        self.assertEqual(format_currency(1_000_000), "$1,000,000")
        self.assertEqual(format_currency(1250.5), "$1,250.50")
        self.assertEqual(format_currency(-500), "-$500")


class TestCountdownAndProgress(unittest.TestCase):
    def test_compute_countdown_future_date(self):
        now = datetime(2026, 11, 28, 16, 0, 0)
        snap = compute_countdown("2026-11-30", now=now)
        self.assertFalse(snap.is_expired)
        self.assertEqual(snap.days, 1)
        self.assertEqual(snap.hours, 8)
        self.assertEqual(snap.minutes, 0)
        self.assertEqual(snap.seconds, 0)
        self.assertEqual(snap.total_seconds, 1 * 86400 + 8 * 3600)

    def test_compute_countdown_past_date_clamps_to_zero(self):
        now = datetime(2027, 9, 2, 12, 0, 0)
        snap = compute_countdown("2027-09-01", now=now)
        self.assertTrue(snap.is_expired)
        self.assertEqual((snap.days, snap.hours, snap.minutes, snap.seconds), (0, 0, 0, 0))
        self.assertEqual(snap.total_seconds, 0)

    def test_compute_progress_and_pace(self):
        state = GoalState(target_amount=1_000_000.0, target_date="2027-09-01")
        state.add_income(250_000.0, note="Initial savings")
        now = datetime(2027, 5, 24, 0, 0, 0)  # exactly 100 days before 2027-09-01
        snap = compute_countdown(state.target_date, now=now)
        metrics = compute_progress(state, snap)

        self.assertEqual(metrics.current_total, 250_000.0)
        self.assertEqual(metrics.remaining_amount, 750_000.0)
        self.assertAlmostEqual(metrics.percentage, 25.0)
        self.assertAlmostEqual(metrics.clamped_fraction, 0.25)
        self.assertAlmostEqual(metrics.needed_per_day, 7_500.0)
        self.assertAlmostEqual(metrics.needed_per_week, 52_500.0)
        self.assertAlmostEqual(metrics.needed_per_month, 7_500.0 * 30.4375)
        self.assertFalse(metrics.is_goal_reached)

    def test_compute_progress_over_target(self):
        state = GoalState(target_amount=100_000.0, target_date="2027-09-01")
        state.add_income(125_000.0, note="Big exit")
        snap = compute_countdown(state.target_date, now=datetime(2026, 11, 28, 0, 0, 0))
        metrics = compute_progress(state, snap)

        self.assertTrue(metrics.is_goal_reached)
        self.assertEqual(metrics.remaining_amount, 0.0)
        self.assertEqual(metrics.clamped_fraction, 1.0)
        self.assertAlmostEqual(metrics.percentage, 125.0)
        self.assertEqual(metrics.needed_per_day, 0.0)


class TestGoalStateMutations(unittest.TestCase):
    def test_defaults(self):
        state = GoalState()
        self.assertEqual(state.target_amount, DEFAULT_TARGET_AMOUNT)
        self.assertEqual(state.target_date, DEFAULT_TARGET_DATE)
        self.assertEqual(state.current_total, 0.0)

    def test_add_income_set_total_and_delete(self):
        state = GoalState()
        e1 = state.add_income(10_000.0, note="Client A")
        self.assertEqual(state.current_total, 10_000.0)

        e2 = state.set_total(15_000.0, note="Corrected")
        self.assertIsNotNone(e2)
        self.assertEqual(e2.amount, 5_000.0)
        self.assertEqual(state.current_total, 15_000.0)

        self.assertIsNone(state.set_total(15_000.0))

        self.assertTrue(state.delete_entry(e1.id))
        self.assertEqual(state.current_total, 5_000.0)
        self.assertFalse(state.delete_entry("nonexistent"))

    def test_validation_errors(self):
        state = GoalState()
        with self.assertRaises(ValueError):
            state.add_income(0)
        with self.assertRaises(ValueError):
            state.add_income(-100)
        with self.assertRaises(ValueError):
            state.set_total(-1)
        with self.assertRaises(ValueError):
            state.update_goal("Goal", 0, "2027-09-01")
        with self.assertRaises(ValueError):
            state.update_goal("Goal", 1000, "bad-date")


if __name__ == "__main__":
    unittest.main()
