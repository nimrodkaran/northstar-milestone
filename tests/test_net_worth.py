from datetime import date, datetime
from pathlib import Path
import tempfile
import unittest

from goal_tracker.models import GoalState
from goal_tracker.net_worth import (
    NetWorthState,
    NetWorthStorage,
    compute_net_worth_dashboard,
)


class TestNetWorthSystem(unittest.TestCase):
    def test_assets_liabilities_crud_validation_and_net_worth_math(self):
        state = NetWorthState()
        a1 = state.add_asset("Checking", "Bank Balances", 40_000.50, description="Main account", updated_at="2026-11-28")
        a2 = state.add_asset("Index ETFs", "Stocks", 60_000.00, updated_at="2026-11-28")
        d1 = state.add_liability("Student Loan", "Education Loans", 20_000.50, updated_at="2026-11-28")

        self.assertAlmostEqual(state.total_assets, 100_000.50)
        self.assertAlmostEqual(state.total_liabilities, 20_000.50)
        self.assertAlmostEqual(state.net_worth, 80_000.00)

        # Duplicate prevention on same name + category (case-insensitive)
        with self.assertRaises(ValueError):
            state.add_asset("checking", "Bank Balances", 5_000.0)
        with self.assertRaises(ValueError):
            state.add_liability("student loan", "Education Loans", 1_000.0)

        # Negative / invalid input validation
        with self.assertRaises(ValueError):
            state.add_asset("Cash Stash", "Cash", -10.0)
        with self.assertRaises(ValueError):
            state.add_liability("Card", "Credit Card Debt", -5.0)
        with self.assertRaises(ValueError):
            state.add_asset("Unknown", "Cars", 1_000.0)

        # Update & delete
        state.update_asset(a1.id, "Checking", "Bank Balances", 45_000.0, description="Updated")
        state.update_liability(d1.id, "Student Loan", "Education Loans", 15_000.0)
        self.assertAlmostEqual(state.total_assets, 105_000.0)
        self.assertAlmostEqual(state.total_liabilities, 15_000.0)
        self.assertAlmostEqual(state.net_worth, 90_000.0)

        self.assertTrue(state.delete_asset(a2.id))
        self.assertFalse(state.delete_asset("missing"))
        self.assertTrue(state.delete_liability(d1.id))
        self.assertAlmostEqual(state.net_worth, 45_000.0)

    def test_negative_net_worth_and_separate_income_progress(self):
        goal_state = GoalState(target_amount=1_000_000.0, target_date="2027-09-01")
        goal_state.add_income(200_000.0, note="Salary & Consulting")  # Income is high, Net Worth is still negative

        nw_state = NetWorthState()
        nw_state.add_asset("Cash", "Cash", 10_000.0)
        nw_state.add_liability("MBA Loan", "Education Loans", 35_000.0)

        dash = compute_net_worth_dashboard(nw_state, goal_state, now=datetime(2026, 11, 28, 12, 0, 0))
        self.assertAlmostEqual(dash["net_worth"], -25_000.0)
        self.assertTrue(dash["is_negative"])
        self.assertEqual(dash["formatted_net_worth"], "-$25,000")
        self.assertAlmostEqual(dash["percentage"], -2.5)
        self.assertEqual(dash["clamped_fraction"], 0.0)  # never misleading positive bar fill
        self.assertEqual(dash["formatted_remaining"], "$1,025,000")
        # Income remains completely separate
        self.assertEqual(goal_state.current_total, 200_000.0)

    def test_immutable_monthly_snapshots_mom_change_and_reminder(self):
        goal_state = GoalState(target_amount=1_000_000.0, target_date="2027-09-01")
        nw_state = NetWorthState()
        a1 = nw_state.add_asset("Savings", "Bank Balances", 80_000.0)
        d1 = nw_state.add_liability("Credit Card", "Credit Card Debt", 10_000.0)

        # Month 1 snapshot: Oct 2026 -> $70,000 NW
        snap_oct = nw_state.create_snapshot(snapshot_date=date(2026, 10, 31))
        self.assertEqual(snap_oct.month_key, "2026-10")
        self.assertAlmostEqual(snap_oct.net_worth, 70_000.0)

        # Duplicate in same month rejected
        with self.assertRaises(ValueError):
            nw_state.create_snapshot(snapshot_date=date(2026, 10, 15))

        # Subsequent edits do NOT mutate Oct snapshot
        nw_state.update_asset(a1.id, "Savings", "Bank Balances", 120_000.0)
        nw_state.update_liability(d1.id, "Credit Card", "Credit Card Debt", 5_000.0)
        self.assertAlmostEqual(snap_oct.net_worth, 70_000.0)
        self.assertAlmostEqual(snap_oct.total_assets, 80_000.0)

        # End of Nov (Nov 28): reminder should trigger until Nov snapshot is recorded
        dash_before = compute_net_worth_dashboard(nw_state, goal_state, now=datetime(2026, 11, 28, 12, 0, 0))
        self.assertTrue(dash_before["needs_month_reminder"])
        self.assertAlmostEqual(dash_before["net_worth"], 115_000.0)
        self.assertEqual(dash_before["formatted_prev_net_worth"], "$70,000")
        self.assertEqual(dash_before["formatted_mom_delta"], "+$45,000")
        self.assertEqual(dash_before["mom_pct_label"], "+64.3%")

        # Mid-month (Nov 10) reminder should NOT trigger yet
        dash_mid = compute_net_worth_dashboard(nw_state, goal_state, now=datetime(2026, 11, 10, 12, 0, 0))
        self.assertFalse(dash_mid["needs_month_reminder"])

        # Record Nov snapshot -> clears reminder
        nw_state.create_snapshot(snapshot_date=date(2026, 11, 28))
        dash_after = compute_net_worth_dashboard(nw_state, goal_state, now=datetime(2026, 11, 28, 13, 0, 0))
        self.assertFalse(dash_after["needs_month_reminder"])
        self.assertTrue(dash_after["has_current_month_snapshot"])
        self.assertEqual(len(dash_after["snapshots"]), 2)

        # Undo Nov snapshot -> removes it, re-enables reminder, and allows re-recording
        removed = nw_state.delete_snapshot("2026-11")
        self.assertIsNotNone(removed)
        self.assertEqual(removed.month_key, "2026-11")
        self.assertIsNone(nw_state.delete_snapshot("2026-11"))
        dash_undone = compute_net_worth_dashboard(nw_state, goal_state, now=datetime(2026, 11, 28, 13, 5, 0))
        self.assertFalse(dash_undone["has_current_month_snapshot"])
        self.assertTrue(dash_undone["needs_month_reminder"])
        self.assertEqual(len(dash_undone["snapshots"]), 1)
        nw_state.create_snapshot(snapshot_date=date(2026, 11, 28))
        self.assertEqual(len(nw_state.snapshots), 2)

    def test_net_worth_storage_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "net_worth.json"
            storage = NetWorthStorage(path)
            state = NetWorthState()
            state.add_asset("BTC", "Cryptocurrency", 15_250.75, description="Cold wallet", updated_at="2026-11-28")
            state.add_liability("Auto Loan", "Personal Loans", 5_000.25, updated_at="2026-11-28")
            state.create_snapshot(snapshot_date=date(2026, 11, 28))
            storage.save(state)

            reloaded = NetWorthStorage(path).load()
            self.assertAlmostEqual(reloaded.total_assets, 15_250.75)
            self.assertAlmostEqual(reloaded.total_liabilities, 5_000.25)
            self.assertAlmostEqual(reloaded.net_worth, 10_250.50)
            self.assertEqual(len(reloaded.snapshots), 1)
            self.assertEqual(reloaded.assets[0].description, "Cold wallet")

    def test_deposit_cash_creates_or_increments_cash_asset(self):
        state = NetWorthState()
        created = state.deposit_cash(5_000.0, updated_at="2026-11-28")
        self.assertEqual(created.name, "Cash")
        self.assertEqual(created.category, "Cash")
        self.assertAlmostEqual(state.net_worth, 5_000.0)

        updated = state.deposit_cash(2_500.0, updated_at="2026-11-28")
        self.assertEqual(updated.id, created.id)
        self.assertAlmostEqual(state.total_assets, 7_500.0)
        self.assertAlmostEqual(state.net_worth, 7_500.0)

        # Withdrawing partial amount reduces Cash asset; withdrawing remaining deletes it
        self.assertTrue(state.withdraw_cash(2_500.0, asset_id=created.id, updated_at="2026-11-28"))
        self.assertAlmostEqual(state.net_worth, 5_000.0)
        self.assertEqual(len(state.assets), 1)
        self.assertTrue(state.withdraw_cash(5_000.0, asset_id=created.id, updated_at="2026-11-28"))
        self.assertEqual(len(state.assets), 0)
        self.assertAlmostEqual(state.net_worth, 0.0)

    def test_custom_net_worth_goal_and_projection(self):
        from datetime import datetime
        from goal_tracker.models import GoalState
        from goal_tracker.net_worth import compute_net_worth_dashboard

        goal_state = GoalState(target_amount=1_000_000.0, target_date="2028-01-01")
        nw = NetWorthState(goal_target=100_000.0)
        c1 = nw.add_asset("Cash", "Cash", 20_000.0, updated_at="2026-10-31")
        nw.create_snapshot(snapshot_date=date(2026, 10, 31))
        nw.update_asset(c1.id, "Cash", "Cash", 40_000.0, updated_at="2026-11-30")
        nw.create_snapshot(snapshot_date=date(2026, 11, 30))

        dash = compute_net_worth_dashboard(nw, goal_state, now=datetime(2026, 11, 30, 12, 0))
        self.assertEqual(dash["goal_target"], 100_000.0)
        self.assertAlmostEqual(dash["percentage"], 40.0)
        self.assertIn("Projected:", dash["projected_label"])


if __name__ == "__main__":
    unittest.main()
