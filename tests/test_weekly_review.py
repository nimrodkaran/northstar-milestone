from datetime import date, datetime
from pathlib import Path
import tempfile
import unittest

from goal_tracker.habits import HabitState
from goal_tracker.models import GoalState
from goal_tracker.net_worth import NetWorthState
from goal_tracker.weekly_review import (
    ALL_QUESTION_IDS,
    ScoreConfig,
    WeeklyMetricsLog,
    WeeklyPlan,
    WeeklyReviewStorage,
    WeeklyReviewStoreState,
    archive_weekly_review,
    collect_automatic_weekly_metrics,
    compute_weekly_review_dashboard,
    compute_weekly_score,
    find_pending_sunday_reviews,
    get_week_bounds,
    resolve_effective_metrics,
    should_send_sunday_review_nudge,
)


class WeeklyReviewTests(unittest.TestCase):
    def test_monday_to_sunday_week_bounds(self) -> None:
        # 2026-11-28 is a Saturday -> week should be Mon Nov 23 .. Sun Nov 29
        mon, sun = get_week_bounds(date(2026, 11, 28), week_offset=0)
        self.assertEqual(mon, date(2026, 11, 23))
        self.assertEqual(sun, date(2026, 11, 29))
        self.assertEqual(mon.weekday(), 0)
        self.assertEqual(sun.weekday(), 6)

        prev_mon, prev_sun = get_week_bounds(date(2026, 11, 28), week_offset=-1)
        self.assertEqual(prev_mon, date(2026, 11, 16))
        self.assertEqual(prev_sun, date(2026, 11, 22))

        next_mon, next_sun = get_week_bounds(date(2026, 11, 28), week_offset=1)
        self.assertEqual(next_mon, date(2026, 11, 30))
        self.assertEqual(next_sun, date(2026, 12, 6))

    def test_auto_collection_reuses_existing_data_without_inventing_missing(self) -> None:
        goal = GoalState(target_amount=1_000_000, target_date="2027-09-01")
        goal.add_income(2500.0, note="Client A")
        # Force timestamp inside target week 2026-11-23 .. 2026-11-29
        goal.entries[-1].timestamp = "2026-11-24T12:00:00"
        goal.add_income(1000.0, note="Old income")
        goal.entries[-1].timestamp = "2026-10-01T10:00:00"

        habits = HabitState()
        outreach = habits.add_habit(
            "Outreach DMs",
            category="Outreach",
            cadence="daily",
            habit_type="count",
            target_count=20,
            unit="DMs",
        )
        workout = habits.add_habit("Workout", category="Health", cadence="daily")
        habits.set_count(outreach.id, "2026-11-24", 15, today=date(2026, 11, 28))
        habits.set_count(outreach.id, "2026-11-25", 25, today=date(2026, 11, 28))
        habits.toggle_completion(workout.id, "2026-11-24", today=date(2026, 11, 28))

        nw = NetWorthState()
        nw.add_asset("Cash", "Cash", 40_000.0)
        nw.add_liability("Card", "Credit Card Debt", 5_000.0)

        store = WeeklyReviewStoreState()
        mon, sun = get_week_bounds(date(2026, 11, 28), 0)
        auto = collect_automatic_weekly_metrics(
            goal, habits, nw, store, mon, sun, today=date(2026, 11, 28)
        )

        self.assertEqual(auto["days_completed"], 6)  # Mon 23 .. Sat 28
        self.assertEqual(auto["outreach_auto"], 40)
        self.assertEqual(auto["workout_days_auto"], 1)
        self.assertIsNone(auto["detox_days_auto"])  # Not tracked -> remains None
        self.assertIsNone(auto["deep_work_hours_auto"])
        self.assertAlmostEqual(auto["income_logged_week"], 2500.0)
        self.assertAlmostEqual(auto["cumulative_income"], 3500.0)
        self.assertAlmostEqual(auto["current_net_worth"], 35_000.0)
        self.assertIsNone(auto["net_worth_week_delta"])  # No prior baseline week

        effective = resolve_effective_metrics(auto, WeeklyMetricsLog())
        self.assertEqual(effective["outreach_messages"], 40)
        self.assertAlmostEqual(effective["business_revenue"], 2500.0)
        self.assertEqual(effective["business_revenue_source"], "income_log")
        self.assertIsNone(effective["followups_completed"])
        self.assertIsNone(effective["meetings_booked"])
        self.assertIsNone(effective["clients_acquired"])
        self.assertIsNone(effective["deep_work_hours"])

    def test_scoring_rules_no_credit_for_blank_or_questionnaire_only(self) -> None:
        goal = GoalState()
        habits = HabitState()
        nw = NetWorthState()
        store = WeeklyReviewStoreState()

        mon, sun = get_week_bounds(date(2026, 11, 28), 0)
        rec = store.get_or_init_record(mon)
        # Fill all 16 questionnaire answers, leave quantitative metrics blank
        rec.answers = {qid: "Filled out thoughtfully" for qid in ALL_QUESTION_IDS}

        auto = collect_automatic_weekly_metrics(
            goal, habits, nw, store, mon, sun, today=date(2026, 11, 28)
        )
        eff = resolve_effective_metrics(auto, rec.metrics)
        score = compute_weekly_score(eff, store.score_config)
        self.assertEqual(score["total_score"], 0.0)

    def test_custom_weights_validation_and_exact_score(self) -> None:
        with self.assertRaises(ValueError):
            ScoreConfig(
                weight_business=50,
                weight_habits=25,
                weight_productivity=15,
                weight_development=10,
                weight_financial=10,  # sum 110 != 100
            )

        cfg = ScoreConfig(
            weight_business=40,
            weight_habits=25,
            weight_productivity=15,
            weight_development=10,
            weight_financial=10,
            target_outreach=50,
            target_followups=20,
            target_meetings=4,
            target_clients=1,
            target_habit_pct=100.0,
            target_deep_work_hours=20.0,
            target_priorities_days=5,
            target_learning_hours=5.0,
            target_weekly_revenue=5000.0,
        )
        eff = {
            "outreach_messages": 50,
            "followups_completed": 20,
            "meetings_booked": 4,
            "clients_acquired": 1,
            "habit_completion_pct": 100.0,
            "habits_scheduled": 7,
            "habits_completed": 7,
            "deep_work_hours": 20.0,
            "priorities_days": 5,
            "learning_hours": 5.0,
            "net_profit": 5000.0,
            "business_revenue": 5000.0,
        }
        res = compute_weekly_score(eff, cfg)
        self.assertAlmostEqual(res["total_score"], 100.0)

    def test_archive_preserves_history_and_sunday_nudge_fires_once(self) -> None:
        goal = GoalState()
        habits = HabitState()
        nw = NetWorthState()
        nw.add_asset("Bank", "Bank Balances", 60_000.0)
        store = WeeklyReviewStoreState()

        # Week -1 (2026-11-16 .. 2026-11-22) is past and uncompleted -> pending reminder
        pending = find_pending_sunday_reviews(store, today=date(2026, 11, 28))
        self.assertTrue(any(p["week_key"] == "2026-11-16" for p in pending))

        # Sunday evening nudge at 18:30 on 2026-11-29 (Sunday of 2026-11-23 week)
        nudge = should_send_sunday_review_nudge(store, now=datetime(2026, 11, 29, 18, 30))
        self.assertIsNotNone(nudge)
        self.assertEqual(nudge[0], "2026-11-23")

        # Mark nudge sent once -> second call on same Sunday returns None
        store.last_sunday_nudge_week = "2026-11-23"
        self.assertIsNone(should_send_sunday_review_nudge(store, now=datetime(2026, 11, 29, 20, 0)))

        # Archive week 2026-11-16 with net worth 60,000 and a One Thing
        rec_prev = store.get_or_init_record(date(2026, 11, 16))
        rec_prev.plan = WeeklyPlan(one_thing="Ship outreach sequence", objectives=["Obj 1", "", ""])
        rec_prev.answers["ref_1"] = "Follow ups close deals."
        rec_prev.metrics = WeeklyMetricsLog(outreach_messages=50, followups_completed=10)
        archived = archive_weekly_review(
            store, goal, habits, nw, "2026-11-16", now=datetime(2026, 11, 22, 20, 0)
        )
        self.assertEqual(archived.status, "completed")
        self.assertAlmostEqual(archived.snapshot_net_worth, 60_000.0)
        self.assertEqual(len(ALL_QUESTION_IDS), 16)

        # Now increase current net worth and compute dashboard for 2026-11-23 week
        nw.add_asset("Crypto", "Cryptocurrency", 15_000.0)
        dash = compute_weekly_review_dashboard(
            goal, habits, nw, store, week_offset=0, now=datetime(2026, 11, 28, 12, 0)
        )
        self.assertEqual(dash["carried_one_thing"], "Ship outreach sequence")
        self.assertAlmostEqual(dash["effective"]["net_worth_week_delta"], 15_000.0)
        self.assertAlmostEqual(archived.archived_report["total_score"], dash["last_week_score"])
        self.assertIsNotNone(dash["four_week_avg_score"])

    def test_storage_roundtrip(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            storage = WeeklyReviewStorage(Path(tmpdir) / "weekly_reviews.json")
            store = WeeklyReviewStoreState()
            rec = store.get_or_init_record(date(2026, 11, 23))
            rec.answers["perf_1"] = "Won 1 client"
            rec.plan = WeeklyPlan(one_thing="Book 5 calls", daily_outreach_target=25)
            rec.metrics = WeeklyMetricsLog(outreach_messages=60, deep_work_hours=18.5)
            store.score_config = ScoreConfig(
                weight_business=45,
                weight_habits=20,
                weight_productivity=15,
                weight_development=10,
                weight_financial=10,
            )
            storage.save(store)

            loaded = storage.load()
            self.assertEqual(loaded.score_config.weight_business, 45)
            loaded_rec = loaded.reviews["2026-11-23"]
            self.assertEqual(loaded_rec.answers["perf_1"], "Won 1 client")
            self.assertEqual(loaded_rec.plan.one_thing, "Book 5 calls")
            self.assertEqual(loaded_rec.plan.daily_outreach_target, 25)
            self.assertAlmostEqual(loaded_rec.metrics.deep_work_hours, 18.5)


if __name__ == "__main__":
    unittest.main()
