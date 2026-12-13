from datetime import date
from pathlib import Path
import tempfile
import unittest

from goal_tracker.habit_storage import HabitStorage
from goal_tracker.habits import (
    Habit,
    HabitState,
    compute_habit_revenue_correlation,
    compute_habit_streaks,
    compute_habits_dashboard,
)
from goal_tracker.models import GoalState


class TestHabitStreaksAndDashboard(unittest.TestCase):
    def test_daily_streak_alive_when_today_not_yet_checked(self):
        habit = Habit(
            id="h1",
            name="Deep work 2h",
            cadence="daily",
            completed_dates=["2026-11-25", "2026-11-26", "2026-11-27"],
        )
        # Today is Nov 28 (not yet checked): active streak from Nov 25..27 is 3
        cur, best = compute_habit_streaks(habit, today=date(2026, 11, 28))
        self.assertEqual(cur, 3)
        self.assertEqual(best, 3)

        habit.toggle_date(date(2026, 11, 28))
        cur2, best2 = compute_habit_streaks(habit, today=date(2026, 11, 28))
        self.assertEqual(cur2, 4)
        self.assertEqual(best2, 4)

    def test_weekday_cadence_skips_weekends_without_breaking_streak(self):
        # 2026-11-26 (Thu), 2026-11-27 (Fri), 2026-11-30 (Mon)
        habit = Habit(
            id="h2",
            name="20 outreach DMs",
            cadence="weekdays",
            completed_dates=["2026-11-26", "2026-11-27", "2026-11-30"],
        )
        # Checked on Sat Nov 28 -> Thu + Fri = 2 streak
        cur_sat, _ = compute_habit_streaks(habit, today=date(2026, 11, 28))
        self.assertEqual(cur_sat, 2)

        # Checked on Mon Nov 30 -> Thu + Fri + Mon = 3 streak
        cur_mon, best_mon = compute_habit_streaks(habit, today=date(2026, 11, 30))
        self.assertEqual(cur_mon, 3)
        self.assertEqual(best_mon, 3)

    def test_dashboard_metrics_7day_matrix_and_heatmap(self):
        state = HabitState()
        h1 = state.add_habit("Workout", category="Health", cadence="daily")
        h2 = state.add_habit("Outreach", category="Growth", cadence="weekdays")

        today = date(2026, 11, 28)  # Saturday
        state.toggle_completion(h1.id, "2026-11-27", today=today)
        state.toggle_completion(h2.id, "2026-11-27", today=today)
        state.toggle_completion(h1.id, "2026-11-28", today=today)

        dash = compute_habits_dashboard(state, today=today, heatmap_weeks=16)
        self.assertEqual(dash["today_completed_count"], 1)
        self.assertEqual(dash["today_scheduled_count"], 1)  # Outreach is weekdays only, today is Saturday
        self.assertEqual(dash["today_pct"], 100.0)
        self.assertEqual(len(dash["last_7_days"]), 7)
        self.assertEqual(len(dash["heatmap"]), 16 * 7)

        today_cell = next(c for c in dash["heatmap"] if c["date"] == "2026-11-28")
        self.assertTrue(today_cell["is_today"])
        self.assertEqual(today_cell["level"], 4)

    def test_validation_and_toggle_future_rejected(self):
        state = HabitState()
        with self.assertRaises(ValueError):
            state.add_habit("   ")
        with self.assertRaises(ValueError):
            state.add_habit("Read", cadence="monthly")

        h = state.add_habit("Read")
        with self.assertRaises(ValueError):
            state.toggle_completion(h.id, "2026-12-01", today=date(2026, 11, 28))

    def test_count_habit_tracks_partial_target_and_streaks(self):
        state = HabitState()
        h = state.add_habit(
            "Outreach DMs",
            category="Growth",
            cadence="daily",
            habit_type="count",
            target_count=20,
            unit="DMs",
        )
        today = date(2026, 11, 28)
        state.set_count(h.id, "2026-11-27", 20, today=today)
        state.increment_count(h.id, "2026-11-28", 10, today=today)  # 10 / 20 = 50%

        dash = compute_habits_dashboard(state, today=today)
        row = dash["habits"][0]
        self.assertEqual(row["habit_type"], "count")
        self.assertEqual(row["count_today"], 10)
        self.assertEqual(row["target_count"], 20)
        self.assertEqual(row["progress_pct_today"], 50.0)
        self.assertEqual(dash["today_pct"], 50.0)
        self.assertFalse(row["completed_today"])
        self.assertEqual(row["daily_counts"], {"2026-11-27": 20, "2026-11-28": 10})
        self.assertEqual(row["completed_dates"], [])
        self.assertEqual(row["current_streak"], 1)  # Yesterday hit 20/20

        today_hm = next(c for c in dash["heatmap"] if c["date"] == "2026-11-28")
        self.assertEqual(today_hm["level"], 2)  # 50% ratio -> level 2

        state.increment_count(h.id, "2026-11-28", 15, today=today)  # 25 >= 20
        dash2 = compute_habits_dashboard(state, today=today)
        self.assertTrue(dash2["habits"][0]["completed_today"])
        self.assertEqual(dash2["habits"][0]["current_streak"], 2)

    def test_habit_revenue_correlation_compares_high_and_low_weeks(self):
        habit_state = HabitState()
        outreach = habit_state.add_habit("Outreach", cadence="daily", revenue_linked=True)
        water = habit_state.add_habit("Drink Water", cadence="daily", revenue_linked=False)
        goal_state = GoalState()

        # Week of Nov 16..22 (Mon..Sun): 6/7 days outreach (85.7%) -> $20,000 income
        for day_num in range(16, 22):
            outreach.toggle_date(date(2026, 11, day_num))
        goal_state.add_income(20_000.0, note="Deal 1", timestamp="2026-11-20T12:00:00")

        # Week of Nov 23..28 (Mon..Sat): 1/6 days outreach (16.7%), 6/6 water -> $5,000 income
        # Because outreach is revenue_linked=True, water is ignored in the correlation scope!
        outreach.toggle_date(date(2026, 11, 23))
        for day_num in range(23, 29):
            water.toggle_date(date(2026, 11, day_num))
        goal_state.add_income(5_000.0, note="Deal 2", timestamp="2026-11-26T12:00:00")

        corr = compute_habit_revenue_correlation(habit_state, goal_state, today=date(2026, 11, 28))
        self.assertTrue(corr["has_comparison"])
        self.assertEqual(corr["scope_label"], "1 revenue-linked habit")
        self.assertEqual(corr["high_week_count"], 1)
        self.assertEqual(corr["low_week_count"], 1)
        self.assertEqual(corr["formatted_high_avg"], "$20,000")
        self.assertEqual(corr["formatted_low_avg"], "$5,000")
        self.assertIn("4.0x higher", corr["headline"])
        self.assertEqual(len(corr["recent_weeks"]), 2)


class TestHabitStorage(unittest.TestCase):
    def test_storage_roundtrip_and_corrupt_recovery(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "habits.json"
            storage = HabitStorage(path)

            empty = storage.load()
            self.assertEqual(empty.habits, [])

            state = HabitState()
            h = state.add_habit("Ship code", category="Build", cadence="daily")
            state.toggle_completion(h.id, "2026-11-28", today=date(2026, 11, 28))
            storage.save(state)

            reloaded = storage.load()
            self.assertEqual(len(reloaded.habits), 1)
            self.assertEqual(reloaded.habits[0].name, "Ship code")
            self.assertEqual(reloaded.habits[0].completed_dates, ["2026-11-28"])

            path.write_text("{broken", encoding="utf-8")
            recovered = storage.load()
            self.assertEqual(recovered.habits, [])
            self.assertEqual(len(list(Path(tmpdir).glob("habits.json.corrupt.*"))), 1)

    def test_excused_day_preserves_streak_across_missed_day(self):
        from goal_tracker.habits import compute_habit_streaks
        state = HabitState()
        h = state.add_habit("Prospecting", cadence="daily")
        state.toggle_completion(h.id, "2026-11-26", today=date(2026, 11, 28))
        state.toggle_excused(h.id, "2026-11-27", today=date(2026, 11, 28))
        state.toggle_completion(h.id, "2026-11-28", today=date(2026, 11, 28))

        cur, best = compute_habit_streaks(h, today=date(2026, 11, 28))
        self.assertEqual(cur, 2)
        self.assertEqual(best, 2)


if __name__ == "__main__":
    unittest.main()
