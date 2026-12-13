from datetime import date, datetime
from pathlib import Path
import tempfile
import unittest

from goal_tracker.habits import HabitState
from goal_tracker.leads import LeadsState
from goal_tracker.models import GoalState
from goal_tracker.recap import ReviewState, ReviewStorage, compute_weekly_recap


class TestWeeklyRecap(unittest.TestCase):
    def test_weekly_recap_metrics_wow_and_markdown(self):
        now = datetime(2026, 11, 28, 18, 0, 0)  # Saturday; current Monday is 2026-11-23
        goal_state = GoalState(title="Road to $1M", target_amount=1_000_000.0, target_date="2027-09-01")
        goal_state.add_stepping_stone("First 100K", 100_000.0, "2027-02-01")

        # Prior week (Nov 16 - Nov 22): $10,000
        goal_state.add_income(10_000.0, note="Old retainer", timestamp="2026-11-18T11:00:00")
        # Current week (Nov 23 - Nov 28): $45,000 across 2 logs
        goal_state.add_income(15_000.0, note="Setup fee", timestamp="2026-11-24T10:00:00")
        goal_state.add_income(30_000.0, note="Enterprise annual", timestamp="2026-11-27T15:00:00")

        habit_state = HabitState()
        h1 = habit_state.add_habit("Outbound DMs", revenue_linked=True)
        h2 = habit_state.add_habit("Deep Work", revenue_linked=False)

        # Complete both habits Mon..Fri (5 perfect days out of 6 days elapsed Mon..Sat)
        for day_num in range(23, 28):
            d = date(2026, 11, day_num)
            h1.toggle_date(d)
            h2.toggle_date(d)
        # Complete only h1 on Saturday 28th
        h1.toggle_date(date(2026, 11, 28))

        review_state = ReviewState()
        review_state.set_note("2026-11-23", "Closed Enterprise annual", "Keep outbound daily")

        recap = compute_weekly_recap(goal_state, habit_state, review_state, week_offset=0, now=now)
        self.assertEqual(recap["week_key"], "2026-11-23")
        self.assertEqual(recap["formatted_earned"], "$45,000")
        self.assertEqual(recap["wow_rev_label"], "+$35,000 vs prev wk")
        self.assertEqual(recap["top_log_label"], "$30,000 · Enterprise annual")
        self.assertEqual(recap["perfect_days"], 5)
        self.assertEqual(recap["active_days"], 6)
        self.assertAlmostEqual(recap["habit_rate"], 91.7)
        self.assertIn("Outbound DMs (100%)", recap["best_habit_label"])
        self.assertIn("Deep Work (83%)", recap["weakest_habit_label"])
        self.assertEqual(recap["verdict_kind"], "strong")
        self.assertEqual(recap["win_note"], "Closed Enterprise annual")
        self.assertEqual(recap["focus_note"], "Keep outbound daily")
        self.assertIn("# Weekly Founder Review", recap["markdown_text"])
        self.assertIn("Biggest Win", recap["markdown_text"])

        last_recap = compute_weekly_recap(goal_state, habit_state, review_state, week_offset=-1, now=now)
        self.assertEqual(last_recap["week_key"], "2026-11-16")
        self.assertEqual(last_recap["formatted_earned"], "$10,000")
        self.assertEqual(last_recap["active_days"], 7)

    def test_review_storage_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "reviews.json"
            store = ReviewStorage(path)
            state = ReviewState()
            state.set_note("2026-11-23", "Shipped v2", "Call 20 prospects/day")
            store.save(state)

            reloaded = ReviewStorage(path).load()
            note = reloaded.get_note("2026-11-23")
            self.assertEqual(note.win_note, "Shipped v2")
            self.assertEqual(note.focus_note, "Call 20 prospects/day")

    def test_weekly_recap_includes_crm_outreach(self):
        now = datetime(2026, 11, 28, 18, 0, 0)  # Monday is 2026-11-23
        goal_state = GoalState(title="Road to $1M", target_amount=1_000_000.0, target_date="2027-09-01")
        habit_state = HabitState()
        review_state = ReviewState()
        leads_state = LeadsState()
        lead = leads_state.add_lead({"brand_name": "SunGlow", "status": "To Call"})
        lead.created_at = "2026-11-24T10:00:00"
        lead.updated_at = "2026-11-25T11:00:00"
        lead.status = "Booked"
        lead.activity_log.append({"at": "2026-11-25T11:00:00", "type": "call", "status": "Booked", "summary": "Booked call"})

        recap = compute_weekly_recap(goal_state, habit_state, review_state, week_offset=0, now=now, leads_state=leads_state)
        self.assertEqual(recap["crm_stats"]["leads_added"], 1)
        self.assertEqual(recap["crm_stats"]["touches_logged"], 1)
        self.assertEqual(recap["crm_stats"]["booked"], 1)
        self.assertIn("1 added", recap["crm_summary"])
        self.assertIn("CRM Outreach:", recap["markdown_text"])


if __name__ == "__main__":
    unittest.main()
