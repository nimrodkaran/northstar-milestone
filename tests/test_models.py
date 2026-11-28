from datetime import date, datetime
import unittest

from goal_tracker.models import (
    DEFAULT_TARGET_AMOUNT,
    DEFAULT_TARGET_DATE,
    GoalState,
    SteppingStone,
    compute_countdown,
    compute_gamification,
    compute_progress,
    compute_roadmap,
    format_compact_currency,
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
        now = datetime(2027, 5, 24, 0, 0, 0)  # exactly 100 days before 2027-09-01
        state.add_income(250_000.0, note="Initial savings", timestamp="2027-05-10T12:00:00")
        snap = compute_countdown(state.target_date, now=now)
        metrics = compute_progress(state, snap, now=now)

        self.assertEqual(metrics.current_total, 250_000.0)
        self.assertEqual(metrics.remaining_amount, 750_000.0)
        self.assertAlmostEqual(metrics.percentage, 25.0)
        self.assertAlmostEqual(metrics.clamped_fraction, 0.25)
        self.assertAlmostEqual(metrics.needed_per_day, 7_500.0)
        self.assertAlmostEqual(metrics.needed_per_week, 52_500.0)
        self.assertAlmostEqual(metrics.needed_per_month, 7_500.0 * 30.4375)
        self.assertEqual(metrics.month_earned, 250_000.0)
        self.assertEqual(metrics.earned_last_30d, 250_000.0)
        self.assertEqual(metrics.projection_status, "ahead")
        self.assertEqual(metrics.projected_date_label, "Aug 22, 2027")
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


class TestGamification(unittest.TestCase):
    def test_ranks_badges_and_streak(self):
        state = GoalState(
            target_amount=1_000_000.0,
            target_date="2027-09-01",
            created_at="2026-11-01T00:00:00",
        )
        state.add_income(50_000.0, note="Day 1", timestamp="2026-11-26T10:00:00")
        state.add_income(100_000.0, note="Day 2", timestamp="2026-11-27T10:00:00")
        state.add_income(100_000.0, note="Day 3", timestamp="2026-11-28T10:00:00")

        now = datetime(2026, 11, 28, 16, 0, 0)
        snap = compute_countdown(state.target_date, now=now)
        metrics = compute_progress(state, snap)
        gam = compute_gamification(state, metrics, now=now)

        self.assertEqual(gam.level, 4)  # 25% -> Operator (20-35%)
        self.assertEqual(gam.rank_name, "Operator")
        self.assertEqual(gam.next_rank_name, "Rainmaker")
        self.assertEqual(gam.amount_to_next_rank, 100_000.0)
        self.assertEqual(gam.streak_days, 3)
        self.assertEqual(gam.total_logs, 3)
        self.assertGreater(gam.pace_delta_pct, 0.0)

        unlocked_ids = {b.id for b in gam.badges if b.unlocked}
        self.assertEqual(unlocked_ids, {"first_dollar", "five_fig", "combo_3", "pct_10", "pct_25"})

    def test_max_rank_at_100_percent(self):
        state = GoalState(target_amount=100_000.0, target_date="2027-09-01")
        state.add_income(40_000.0, note="Part 1")
        state.add_income(30_000.0, note="Part 2")
        state.add_income(30_000.0, note="Part 3")
        now = datetime(2026, 11, 28, 16, 0, 0)
        metrics = compute_progress(state, compute_countdown(state.target_date, now=now))
        gam = compute_gamification(state, metrics, now=now)

        self.assertEqual(gam.level, 10)
        self.assertEqual(gam.rank_name, "Legend")
        self.assertIsNone(gam.next_rank_name)
        self.assertEqual(gam.amount_to_next_rank, 0.0)
        self.assertTrue(all(b.unlocked for b in gam.badges))


class TestSteppingStones(unittest.TestCase):
    def test_auto_generate_and_roundtrip(self):
        state = GoalState(target_amount=1_000_000.0, target_date="2027-09-01")
        stones = state.auto_generate_stepping_stones(ref_date=date(2026, 11, 28))
        self.assertTrue(state.stones_initialized)
        self.assertEqual([s.amount for s in stones], [100_000.0, 250_000.0, 500_000.0])
        self.assertEqual([format_compact_currency(s.amount) for s in stones], ["$100K", "$250K", "$500K"])

        restored = GoalState.from_dict(state.to_dict())
        self.assertTrue(restored.stones_initialized)
        self.assertEqual(len(restored.stepping_stones), 3)
        self.assertEqual([s.amount for s in restored.stepping_stones], [100_000.0, 250_000.0, 500_000.0])

    def test_compute_roadmap_statuses(self):
        state = GoalState(target_amount=1_000_000.0, target_date="2027-09-01")
        state.add_stepping_stone("First 100K", 100_000.0, "2026-10-01")
        state.add_stepping_stone("Quarter Mil", 250_000.0, "2026-11-15")  # overdue as of Nov 28
        state.add_stepping_stone("Halfway", 500_000.0, "2027-03-01")
        state.add_income(150_000.0, note="Deal closed", timestamp="2026-11-28T10:00:00")

        roadmap = compute_roadmap(state, now=datetime(2026, 11, 28, 12, 0, 0))
        self.assertEqual(roadmap["total_count"], 3)
        self.assertEqual(roadmap["reached_count"], 1)
        self.assertFalse(roadmap["all_reached"])
        self.assertEqual([s["status"] for s in roadmap["stones"]], ["reached", "overdue", "upcoming"])
        self.assertEqual(roadmap["next_stone"]["title"], "Quarter Mil")
        self.assertEqual(roadmap["next_stone"]["formatted_remaining"], "$100,000")
        self.assertAlmostEqual(roadmap["next_stone"]["progress_pct"], 60.0)

        state.add_income(400_000.0, note="Big exit", timestamp="2026-11-28T15:00:00")
        finished = compute_roadmap(state, now=datetime(2026, 11, 28, 16, 0, 0))
        self.assertTrue(finished["all_reached"])
        self.assertIsNone(finished["next_stone"])

    def test_stone_validation_and_mutations(self):
        state = GoalState()
        s = state.add_stepping_stone("Launch", 50_000.0, "2027-01-15")
        updated = state.update_stepping_stone(s.id, "Launch Plus", 75_000.0, "2027-02-01")
        self.assertEqual(updated.title, "Launch Plus")
        self.assertEqual(updated.amount, 75_000.0)
        self.assertTrue(state.delete_stepping_stone(s.id))
        self.assertFalse(state.delete_stepping_stone(s.id))

        with self.assertRaises(ValueError):
            SteppingStone(id="bad", title="Zero", amount=0.0, target_date="2027-01-01")
        with self.assertRaises(ValueError):
            state.add_stepping_stone("Bad Date", 10_000.0, "2027/01/01")
        with self.assertRaises(ValueError):
            state.update_stepping_stone("missing", "X", 10_000.0, "2027-01-01")


if __name__ == "__main__":
    unittest.main()
