from datetime import date, datetime
from pathlib import Path
import tempfile
import unittest

from goal_tracker.crm import (
    CRMState,
    CRMStorage,
    PIPELINE_STAGES,
    build_crm_sunday_nudge,
    compute_bottlenecks,
    compute_crm_dashboard,
    export_prospects_csv,
    preview_csv_import,
)


class TestCRMSystem(unittest.TestCase):
    def test_prospect_crud_duplicate_guard_and_stage_history(self):
        state = CRMState()
        p1 = state.add_prospect(
            {
                "company_name": "GlowSkin Co",
                "website_url": "https://www.glowskin.com/collections",
                "email": "founder@glowskin.com",
                "country": "USA",
                "industry": "Skincare",
                "prospect_source": "Instagram",
                "assigned_channel": "Instagram",
                "estimated_deal_value": 3000,
                "tags": ["Skincare", "Shopify"],
                "date_added": "2026-11-28",
            }
        )
        self.assertEqual(p1.pipeline_stage, "New prospect")
        self.assertEqual(len(p1.stage_history), 1)

        # Duplicate detection by domain, email, or brand name
        with self.assertRaises(ValueError):
            state.add_prospect({"company_name": "Different Name", "website_url": "http://glowskin.com"})
        with self.assertRaises(ValueError):
            state.add_prospect({"company_name": "Another", "email": "FOUNDER@glowskin.com"})
        with self.assertRaises(ValueError):
            state.add_prospect({"company_name": "glowskin co"})

        # Stage movement records stage_history and terminal clears follow-up
        p1 = state.update_prospect(p1.id, {"next_followup_date": "2026-11-30"})
        state.change_stage(p1.id, "Qualified", note="No welcome flow")
        state.change_stage(p1.id, "Contacted", note="Sent DM")
        self.assertEqual(len(p1.stage_history), 3)
        self.assertEqual(p1.pipeline_stage, "Contacted")

        state.change_stage(p1.id, "Lost", note="No budget")
        self.assertEqual(p1.lead_status, "Lost")
        self.assertEqual(p1.next_followup_date, "")

        # Delete removes prospect & its activities
        state.log_activity(p1.id, "Instagram DM", notes="Test")
        self.assertEqual(len(state.activities), 1)
        self.assertTrue(state.delete_prospect(p1.id))
        self.assertEqual(len(state.prospects), 0)
        self.assertEqual(len(state.activities), 0)

    def test_unique_prospect_rates_and_channel_attribution(self):
        state = CRMState()
        today = date(2026, 11, 29)
        # 2 contacted via Instagram (1 replies positively + books + wins), 1 via LinkedIn (no reply)
        p1 = state.add_prospect(
            {
                "company_name": "PureAura",
                "prospect_source": "Instagram",
                "assigned_channel": "Instagram",
                "pipeline_stage": "Qualified",
                "estimated_deal_value": 2500,
                "date_added": "2026-11-28",
            }
        )
        p2 = state.add_prospect(
            {
                "company_name": "HerbGlow",
                "prospect_source": "Instagram",
                "assigned_channel": "LinkedIn",
                "pipeline_stage": "Qualified",
                "date_added": "2026-11-28",
            }
        )
        # Multiple DMs to p1 must NOT double-count p1 as 2 unique prospects
        state.log_activity(p1.id, "Instagram DM", channel="Instagram", outcome="Sent", timestamp="2026-11-28T10:00:00")
        state.log_activity(p1.id, "Follow-up", channel="Instagram", outcome="Sent", timestamp="2026-11-28T12:00:00")
        state.log_activity(p1.id, "Reply received", channel="Instagram", outcome="Positive reply", timestamp="2026-11-28T14:00:00")
        state.log_activity(p1.id, "Sales call", channel="Instagram", outcome="Call booked", timestamp="2026-11-28T16:00:00")
        state.log_activity(p1.id, "Sales call", channel="Instagram", outcome="Call completed", timestamp="2026-11-29T10:00:00")
        state.mark_won(
            p1.id,
            {"client_type": "Paying", "service_purchased": "Klaviyo Flows", "actual_deal_value": 4000, "monthly_retainer": 2000},
            now=datetime(2026, 11, 29, 11, 0),
        )

        # p2 contacted on LinkedIn (no reply)
        state.log_activity(p2.id, "LinkedIn message", channel="LinkedIn", outcome="Sent", timestamp="2026-11-29T09:00:00")

        dash = compute_crm_dashboard(state, now=datetime(2026, 11, 29, 12, 0))
        self.assertEqual(dash["kpis"]["total_prospects"], 2)
        self.assertEqual(dash["kpis"]["prospects_contacted"], 2)
        self.assertEqual(dash["kpis"]["total_replies"], 1)
        self.assertEqual(dash["kpis"]["clients_won"], 1)
        self.assertAlmostEqual(dash["kpis"]["closed_deal_value"], 4000.0)

        # Contact-to-reply = 1/2 = 50.0%
        self.assertAlmostEqual(dash["rates"]["contact_to_reply"]["rate"], 50.0)
        # Positive reply = 1/1 = 100.0%
        self.assertAlmostEqual(dash["rates"]["positive_reply"]["rate"], 100.0)
        # Call-to-client = 1/1 = 100.0%
        self.assertAlmostEqual(dash["rates"]["call_to_client"]["rate"], 100.0)
        # Funnel sum across current stages == total_prospects (no double counting)
        self.assertEqual(sum(s["count"] for s in dash["funnel_stages"]), 2)
        self.assertEqual(len(dash["stages"]), len(PIPELINE_STAGES))

    def test_followups_overdue_due_today_upcoming_and_completion(self):
        state = CRMState()
        p_over = state.add_prospect({"company_name": "OverBrand", "next_followup_date": "2026-11-27", "date_added": "2026-11-25"})
        p_due = state.add_prospect({"company_name": "DueBrand", "next_followup_date": "2026-11-29", "date_added": "2026-11-26"})
        p_up = state.add_prospect({"company_name": "UpBrand", "next_followup_date": "2026-12-02", "date_added": "2026-11-26"})
        p_won = state.add_prospect({"company_name": "WonBrand", "pipeline_stage": "Won", "next_followup_date": "2026-11-29", "date_added": "2026-11-26"})
        # Terminal stage clears follow-up
        self.assertEqual(p_won.next_followup_date, "")

        dash = compute_crm_dashboard(state, now=datetime(2026, 11, 29, 12, 0))
        fu = dash["followups"]
        self.assertEqual(len(fu["overdue"]), 1)
        self.assertEqual(fu["overdue"][0]["company_name"], "OverBrand")
        self.assertEqual(len(fu["due_today"]), 1)
        self.assertEqual(len(fu["upcoming"]), 1)
        self.assertEqual(fu["action_needed_count"], 2)

        # Desktop nudge triggers once per day when due/overdue exist
        nudge = build_crm_sunday_nudge(state, now=datetime(2026, 11, 29, 12, 0))
        self.assertIsNotNone(nudge)

        # Completing follow-up records activity and reschedules if provided
        state.complete_followup(
            p_over.id,
            notes="Sent second Loom",
            next_followup_date="2026-12-03",
            next_action="Check reply",
            now=datetime(2026, 11, 29, 13, 0),
        )
        self.assertEqual(p_over.next_followup_date, "2026-12-03")
        self.assertEqual(len(state.activities), 1)
        self.assertEqual(state.activities[0].outcome, "Completed")

    def test_bottleneck_small_sample_and_csv_import_export(self):
        state = CRMState()
        p = state.add_prospect({"company_name": "SkinLab", "website_url": "https://skinlab.in", "country": "India", "date_added": "2026-11-28"})
        state.log_activity(p.id, "Email", outcome="Sent", timestamp="2026-11-28T10:00:00")
        dash = compute_crm_dashboard(state, now=datetime(2026, 11, 29, 12, 0))
        self.assertTrue(any("Too Small" in b["title"] for b in dash["bottlenecks"]))

        # CSV export & import preview
        csv_out = export_prospects_csv(state.prospects)
        self.assertIn("SkinLab", csv_out)

        csv_in = (
            "brand,website,email,country\n"
            "SkinLab Duplicate,https://www.skinlab.in,,India\n"
            "FreshBrand,https://freshbrand.com,hi@freshbrand.com,USA\n"
            ",https://missingname.com,,UK\n"
        )
        preview = preview_csv_import(csv_in, state)
        self.assertEqual(len(preview["valid_rows"]), 1)
        self.assertEqual(len(preview["duplicate_rows"]), 1)
        self.assertEqual(len(preview["failed_rows"]), 1)

    def test_storage_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            storage = CRMStorage(Path(tmpdir) / "crm.json")
            state = CRMState()
            p = state.add_prospect({"company_name": "VedaGlow", "country": "India", "industry": "Skincare"})
            state.log_activity(p.id, "Instagram DM", notes="First outreach")
            state.log_manual_community(2, day=date(2026, 11, 29))
            storage.save(state)

            loaded = storage.load()
            self.assertEqual(len(loaded.prospects), 1)
            self.assertEqual(loaded.prospects[0].company_name, "VedaGlow")
            self.assertEqual(len(loaded.activities), 1)
            self.assertEqual(loaded.manual_daily_logs["2026-11-29"]["community_contributions"], 2)


if __name__ == "__main__":
    unittest.main()
