from __future__ import annotations

import csv
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
import io
import math
import os
from pathlib import Path
import re
from typing import Any, Optional
from urllib.parse import urlparse
import uuid

from goal_tracker.models import format_currency, parse_target_date
from goal_tracker.storage import JsonFileStore, default_data_dir

PIPELINE_STAGES: tuple[str, ...] = (
    "New prospect",
    "Researched",
    "Qualified",
    "Contacted",
    "Replied",
    "Interested",
    "Call scheduled",
    "Call completed",
    "Proposal sent",
    "Negotiation",
    "Won",
    "Lost",
    "Not interested",
)

TERMINAL_STAGES: frozenset[str] = frozenset({"Won", "Lost", "Not interested"})
PRIORITIES: tuple[str, ...] = ("High", "Medium", "Low")
LEAD_STATUSES: tuple[str, ...] = ("Active", "On Hold", "Disqualified", "Won", "Lost")

ACTIVITY_TYPES: tuple[str, ...] = (
    "Instagram DM",
    "LinkedIn message",
    "TikTok message",
    "Cold call",
    "Email",
    "WhatsApp message",
    "Follow-up",
    "Reply received",
    "Sales call",
    "Meeting",
    "Proposal sent",
    "Other",
)

CHANNELS: tuple[str, ...] = (
    "Instagram",
    "LinkedIn",
    "TikTok",
    "Facebook",
    "X",
    "Reddit",
    "Cold calling",
    "Cold email",
    "WhatsApp",
    "Freelance marketplaces",
    "Communities and groups",
    "Other",
)

OUTCOMES: tuple[str, ...] = (
    "Sent",
    "Completed",
    "Positive reply",
    "Neutral reply",
    "Negative reply",
    "No response",
    "Call booked",
    "Call completed",
    "Proposal sent",
    "Won",
    "Lost",
    "Other",
)

DEFAULT_TAGS: tuple[str, ...] = (
    "Skincare",
    "Beauty",
    "Supplements",
    "Fashion",
    "Indian brand",
    "US brand",
    "Shopify",
    "Klaviyo",
    "High priority",
    "Free pilot opportunity",
)

OUTREACH_ACTIVITY_TYPES: frozenset[str] = frozenset(
    {
        "Instagram DM",
        "LinkedIn message",
        "TikTok message",
        "Cold call",
        "Email",
        "WhatsApp message",
        "Follow-up",
    }
)


def default_crm_path() -> Path:
    """Return the default JSON path for persisted CRM & Client Acquisition data."""
    override = os.environ.get("GOAL_APP_CRM_PATH")
    if override:
        return Path(override).expanduser()
    return default_data_dir() / "crm.json"


def normalize_domain(raw_url: str) -> str:
    """Extract normalized lowercase domain (without www.) for duplicate matching."""
    cleaned = str(raw_url or "").strip().lower()
    if not cleaned:
        return ""
    if "://" not in cleaned:
        cleaned = "https://" + cleaned
    parsed = urlparse(cleaned)
    host = (parsed.netloc or parsed.path.split("/")[0]).strip().lower()
    if host.startswith("www."):
        host = host[4:]
    return host.split(":")[0]


def _opt_float(raw: Any, default: float = 0.0, label: str = "Amount") -> float:
    if raw is None or str(raw).strip() == "":
        return default
    cleaned = str(raw).strip().replace("$", "").replace(",", "")
    try:
        val = float(cleaned)
    except ValueError as exc:
        raise ValueError(f"{label} must be a valid number.") from exc
    if not math.isfinite(val) or val < 0:
        raise ValueError(f"{label} cannot be negative.")
    return round(val, 2)


def _opt_int(raw: Any, default: int = 0, label: str = "Value") -> int:
    if raw is None or str(raw).strip() == "":
        return default
    cleaned = str(raw).strip().replace(",", "")
    try:
        val = int(float(cleaned))
    except ValueError as exc:
        raise ValueError(f"{label} must be a whole number.") from exc
    if val < 0:
        raise ValueError(f"{label} cannot be negative.")
    return val


def _opt_date_str(raw: Any, label: str = "Date") -> str:
    cleaned = str(raw or "").strip()
    if not cleaned:
        return ""
    parse_target_date(cleaned)
    return cleaned


def _parse_iso_date(raw: str) -> Optional[date]:
    cleaned = str(raw or "").strip()
    if not cleaned:
        return None
    try:
        if "T" in cleaned:
            return datetime.fromisoformat(cleaned).date()
        return parse_target_date(cleaned[:10])
    except ValueError:
        return None


def _channel_from_activity(activity_type: str, explicit_channel: str) -> str:
    ch = explicit_channel.strip()
    if ch in CHANNELS:
        return ch
    mapping = {
        "Instagram DM": "Instagram",
        "LinkedIn message": "LinkedIn",
        "TikTok message": "TikTok",
        "Cold call": "Cold calling",
        "Email": "Cold email",
        "WhatsApp message": "WhatsApp",
    }
    return mapping.get(activity_type, "Other")


@dataclass
class StageChangeEvent:
    from_stage: str
    to_stage: str
    timestamp: str
    note: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "from_stage": self.from_stage,
            "to_stage": self.to_stage,
            "timestamp": self.timestamp,
            "note": self.note,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> StageChangeEvent:
        return cls(
            from_stage=str(data.get("from_stage") or ""),
            to_stage=str(data.get("to_stage") or "New prospect"),
            timestamp=str(data.get("timestamp") or datetime.now().isoformat(timespec="seconds")),
            note=str(data.get("note") or ""),
        )


@dataclass
class ClientDeal:
    client_type: str = "Paying"  # "Paying" or "Free Pilot"
    service_purchased: str = ""
    setup_fee: float = 0.0
    monthly_retainer: float = 0.0
    contract_duration_months: int = 0
    date_won: str = ""
    start_date: str = ""
    expected_revenue: float = 0.0
    actual_deal_value: float = 0.0
    testimonial_status: str = "Pending"
    case_study_status: str = "Pending"

    def __post_init__(self) -> None:
        if self.client_type not in ("Paying", "Free Pilot"):
            self.client_type = "Paying"
        self.service_purchased = self.service_purchased.strip()
        self.setup_fee = max(0.0, round(float(self.setup_fee), 2))
        self.monthly_retainer = max(0.0, round(float(self.monthly_retainer), 2))
        self.contract_duration_months = max(0, int(self.contract_duration_months))
        self.expected_revenue = max(0.0, round(float(self.expected_revenue), 2))
        self.actual_deal_value = max(0.0, round(float(self.actual_deal_value), 2))
        self.date_won = _opt_date_str(self.date_won, "Date won")
        self.start_date = _opt_date_str(self.start_date, "Start date")
        self.testimonial_status = self.testimonial_status.strip() or "Pending"
        self.case_study_status = self.case_study_status.strip() or "Pending"

    def to_dict(self) -> dict[str, Any]:
        return {
            "client_type": self.client_type,
            "service_purchased": self.service_purchased,
            "setup_fee": self.setup_fee,
            "monthly_retainer": self.monthly_retainer,
            "contract_duration_months": self.contract_duration_months,
            "date_won": self.date_won,
            "start_date": self.start_date,
            "expected_revenue": self.expected_revenue,
            "actual_deal_value": self.actual_deal_value,
            "testimonial_status": self.testimonial_status,
            "case_study_status": self.case_study_status,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ClientDeal:
        return cls(
            client_type=str(data.get("client_type") or "Paying"),
            service_purchased=str(data.get("service_purchased") or ""),
            setup_fee=_opt_float(data.get("setup_fee"), 0.0, "Setup fee"),
            monthly_retainer=_opt_float(data.get("monthly_retainer"), 0.0, "Monthly retainer"),
            contract_duration_months=_opt_int(data.get("contract_duration_months"), 0, "Contract duration"),
            date_won=str(data.get("date_won") or ""),
            start_date=str(data.get("start_date") or ""),
            expected_revenue=_opt_float(data.get("expected_revenue"), 0.0, "Expected revenue"),
            actual_deal_value=_opt_float(data.get("actual_deal_value"), 0.0, "Agreed deal value"),
            testimonial_status=str(data.get("testimonial_status") or "Pending"),
            case_study_status=str(data.get("case_study_status") or "Pending"),
        )


@dataclass
class Prospect:
    id: str
    company_name: str
    website_url: str = ""
    contact_name: str = ""
    contact_role: str = ""
    email: str = ""
    phone: str = ""
    instagram: str = ""
    linkedin: str = ""
    tiktok: str = ""
    other_socials: str = ""
    country: str = ""
    city: str = ""
    industry: str = ""
    ecommerce_platform: str = "Shopify"
    prospect_source: str = "Instagram"
    date_added: str = ""

    # Business qualification
    business_size: str = ""
    monthly_revenue_range: str = ""
    product_count: Optional[int] = None
    email_platform: str = ""
    uses_klaviyo: Optional[bool] = None
    has_signup_form: Optional[bool] = None
    has_welcome_flow: Optional[bool] = None
    has_abandoned_cart_flow: Optional[bool] = None
    sends_regular_campaigns: Optional[bool] = None
    uses_sms_marketing: Optional[bool] = None
    main_opportunity: str = ""
    qualification_notes: str = ""

    # Pipeline information
    pipeline_stage: str = "New prospect"
    priority: str = "Medium"
    lead_status: str = "Active"
    estimated_deal_value: float = 0.0
    expected_mrr: float = 0.0
    potential_service_type: str = ""
    probability: int = 0
    expected_closing_date: str = ""
    date_last_contacted: str = ""
    next_followup_date: str = ""
    next_action: str = ""
    assigned_channel: str = "Instagram"
    notes: str = ""
    tags: list[str] = field(default_factory=list)
    stage_history: list[StageChangeEvent] = field(default_factory=list)
    deal: Optional[ClientDeal] = None
    updated_at: str = ""

    def __post_init__(self) -> None:
        self.company_name = self.company_name.strip()
        if not self.company_name:
            raise ValueError("Brand / company name cannot be empty.")
        if self.pipeline_stage not in PIPELINE_STAGES:
            raise ValueError(f"Invalid pipeline stage: {self.pipeline_stage}")
        if self.priority not in PRIORITIES:
            self.priority = "Medium"
        if self.lead_status not in LEAD_STATUSES:
            self.lead_status = "Active"
        if not self.date_added:
            self.date_added = date.today().isoformat()
        else:
            parse_target_date(self.date_added)
        self.expected_closing_date = _opt_date_str(self.expected_closing_date, "Expected closing date")
        self.date_last_contacted = _opt_date_str(self.date_last_contacted, "Date last contacted")
        self.next_followup_date = _opt_date_str(self.next_followup_date, "Next follow-up date")
        if self.pipeline_stage in TERMINAL_STAGES:
            self.next_followup_date = ""
            if self.pipeline_stage == "Won":
                self.lead_status = "Won"
            elif self.pipeline_stage == "Lost":
                self.lead_status = "Lost"
            elif self.pipeline_stage == "Not interested" and self.lead_status == "Active":
                self.lead_status = "Disqualified"
        self.estimated_deal_value = max(0.0, round(float(self.estimated_deal_value), 2))
        self.expected_mrr = max(0.0, round(float(self.expected_mrr), 2))
        self.probability = max(0, min(100, int(self.probability)))
        self.email = self.email.strip()
        self.website_url = self.website_url.strip()
        self.tags = sorted({str(t).strip() for t in self.tags if str(t).strip()})
        if not self.stage_history:
            self.stage_history = [
                StageChangeEvent(
                    from_stage="",
                    to_stage=self.pipeline_stage,
                    timestamp=f"{self.date_added}T09:00:00",
                    note="Prospect added",
                )
            ]

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "company_name": self.company_name,
            "website_url": self.website_url,
            "contact_name": self.contact_name,
            "contact_role": self.contact_role,
            "email": self.email,
            "phone": self.phone,
            "instagram": self.instagram,
            "linkedin": self.linkedin,
            "tiktok": self.tiktok,
            "other_socials": self.other_socials,
            "country": self.country,
            "city": self.city,
            "industry": self.industry,
            "ecommerce_platform": self.ecommerce_platform,
            "prospect_source": self.prospect_source,
            "date_added": self.date_added,
            "business_size": self.business_size,
            "monthly_revenue_range": self.monthly_revenue_range,
            "product_count": self.product_count,
            "email_platform": self.email_platform,
            "uses_klaviyo": self.uses_klaviyo,
            "has_signup_form": self.has_signup_form,
            "has_welcome_flow": self.has_welcome_flow,
            "has_abandoned_cart_flow": self.has_abandoned_cart_flow,
            "sends_regular_campaigns": self.sends_regular_campaigns,
            "uses_sms_marketing": self.uses_sms_marketing,
            "main_opportunity": self.main_opportunity,
            "qualification_notes": self.qualification_notes,
            "pipeline_stage": self.pipeline_stage,
            "priority": self.priority,
            "lead_status": self.lead_status,
            "estimated_deal_value": self.estimated_deal_value,
            "expected_mrr": self.expected_mrr,
            "potential_service_type": self.potential_service_type,
            "probability": self.probability,
            "expected_closing_date": self.expected_closing_date,
            "date_last_contacted": self.date_last_contacted,
            "next_followup_date": self.next_followup_date,
            "next_action": self.next_action,
            "assigned_channel": self.assigned_channel,
            "notes": self.notes,
            "tags": list(self.tags),
            "stage_history": [ev.to_dict() for ev in self.stage_history],
            "deal": self.deal.to_dict() if self.deal is not None else None,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Prospect:
        def _opt_bool(v: Any) -> Optional[bool]:
            if v is None or v == "":
                return None
            if isinstance(v, bool):
                return v
            s = str(v).strip().lower()
            if s in ("true", "1", "yes", "y"):
                return True
            if s in ("false", "0", "no", "n"):
                return False
            return None

        raw_pc = data.get("product_count")
        pc = _opt_int(raw_pc, 0, "Product count") if raw_pc not in (None, "") else None
        raw_hist = data.get("stage_history") or []
        hist = [StageChangeEvent.from_dict(x) for x in raw_hist if isinstance(x, dict)]
        raw_deal = data.get("deal")
        deal = ClientDeal.from_dict(raw_deal) if isinstance(raw_deal, dict) else None
        raw_tags = data.get("tags") or []
        if isinstance(raw_tags, str):
            raw_tags = [t.strip() for t in raw_tags.split(",") if t.strip()]

        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            company_name=str(data.get("company_name") or ""),
            website_url=str(data.get("website_url") or ""),
            contact_name=str(data.get("contact_name") or ""),
            contact_role=str(data.get("contact_role") or ""),
            email=str(data.get("email") or ""),
            phone=str(data.get("phone") or ""),
            instagram=str(data.get("instagram") or ""),
            linkedin=str(data.get("linkedin") or ""),
            tiktok=str(data.get("tiktok") or ""),
            other_socials=str(data.get("other_socials") or ""),
            country=str(data.get("country") or ""),
            city=str(data.get("city") or ""),
            industry=str(data.get("industry") or ""),
            ecommerce_platform=str(data.get("ecommerce_platform") or "Shopify"),
            prospect_source=str(data.get("prospect_source") or "Instagram"),
            date_added=str(data.get("date_added") or date.today().isoformat()),
            business_size=str(data.get("business_size") or ""),
            monthly_revenue_range=str(data.get("monthly_revenue_range") or ""),
            product_count=pc,
            email_platform=str(data.get("email_platform") or ""),
            uses_klaviyo=_opt_bool(data.get("uses_klaviyo")),
            has_signup_form=_opt_bool(data.get("has_signup_form")),
            has_welcome_flow=_opt_bool(data.get("has_welcome_flow")),
            has_abandoned_cart_flow=_opt_bool(data.get("has_abandoned_cart_flow")),
            sends_regular_campaigns=_opt_bool(data.get("sends_regular_campaigns")),
            uses_sms_marketing=_opt_bool(data.get("uses_sms_marketing")),
            main_opportunity=str(data.get("main_opportunity") or ""),
            qualification_notes=str(data.get("qualification_notes") or ""),
            pipeline_stage=str(data.get("pipeline_stage") or "New prospect"),
            priority=str(data.get("priority") or "Medium"),
            lead_status=str(data.get("lead_status") or "Active"),
            estimated_deal_value=_opt_float(data.get("estimated_deal_value"), 0.0, "Estimated deal value"),
            expected_mrr=_opt_float(data.get("expected_mrr"), 0.0, "Expected MRR"),
            potential_service_type=str(data.get("potential_service_type") or ""),
            probability=_opt_int(data.get("probability"), 0, "Probability"),
            expected_closing_date=str(data.get("expected_closing_date") or ""),
            date_last_contacted=str(data.get("date_last_contacted") or ""),
            next_followup_date=str(data.get("next_followup_date") or ""),
            next_action=str(data.get("next_action") or ""),
            assigned_channel=str(data.get("assigned_channel") or "Instagram"),
            notes=str(data.get("notes") or ""),
            tags=list(raw_tags),
            stage_history=hist,
            deal=deal,
            updated_at=str(data.get("updated_at") or ""),
        )


@dataclass
class ActivityRecord:
    id: str
    prospect_id: str
    activity_type: str
    timestamp: str
    channel: str = "Instagram"
    notes: str = ""
    outcome: str = "Sent"
    next_action: str = ""
    next_followup_date: str = ""

    def __post_init__(self) -> None:
        if self.activity_type not in ACTIVITY_TYPES:
            self.activity_type = "Other"
        self.channel = _channel_from_activity(self.activity_type, self.channel)
        if not self.timestamp:
            self.timestamp = datetime.now().isoformat(timespec="seconds")
        if self.outcome not in OUTCOMES:
            self.outcome = "Other"
        self.next_followup_date = _opt_date_str(self.next_followup_date, "Next follow-up date")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "prospect_id": self.prospect_id,
            "activity_type": self.activity_type,
            "timestamp": self.timestamp,
            "channel": self.channel,
            "notes": self.notes,
            "outcome": self.outcome,
            "next_action": self.next_action,
            "next_followup_date": self.next_followup_date,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ActivityRecord:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            prospect_id=str(data["prospect_id"]),
            activity_type=str(data.get("activity_type") or "Other"),
            timestamp=str(data.get("timestamp") or datetime.now().isoformat(timespec="seconds")),
            channel=str(data.get("channel") or "Other"),
            notes=str(data.get("notes") or ""),
            outcome=str(data.get("outcome") or "Sent"),
            next_action=str(data.get("next_action") or ""),
            next_followup_date=str(data.get("next_followup_date") or ""),
        )


@dataclass
class DailyTargets:
    prospects_researched: int = 20
    first_outreach: int = 10
    followups_completed: int = 10
    calls_completed: int = 2
    proposals_sent: int = 1
    community_contributions: int = 3
    stale_days: int = 7

    def __post_init__(self) -> None:
        self.prospects_researched = max(1, int(self.prospects_researched))
        self.first_outreach = max(1, int(self.first_outreach))
        self.followups_completed = max(1, int(self.followups_completed))
        self.calls_completed = max(1, int(self.calls_completed))
        self.proposals_sent = max(1, int(self.proposals_sent))
        self.community_contributions = max(1, int(self.community_contributions))
        self.stale_days = max(1, int(self.stale_days))

    def to_dict(self) -> dict[str, Any]:
        return {
            "prospects_researched": self.prospects_researched,
            "first_outreach": self.first_outreach,
            "followups_completed": self.followups_completed,
            "calls_completed": self.calls_completed,
            "proposals_sent": self.proposals_sent,
            "community_contributions": self.community_contributions,
            "stale_days": self.stale_days,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> DailyTargets:
        return cls(
            prospects_researched=_opt_int(data.get("prospects_researched"), 20, "Prospects target"),
            first_outreach=_opt_int(data.get("first_outreach"), 10, "Outreach target"),
            followups_completed=_opt_int(data.get("followups_completed"), 10, "Follow-ups target"),
            calls_completed=_opt_int(data.get("calls_completed"), 2, "Calls target"),
            proposals_sent=_opt_int(data.get("proposals_sent"), 1, "Proposals target"),
            community_contributions=_opt_int(data.get("community_contributions"), 3, "Community target"),
            stale_days=_opt_int(data.get("stale_days"), 7, "Stale days threshold"),
        )


@dataclass
class CRMState:
    prospects: list[Prospect] = field(default_factory=list)
    activities: list[ActivityRecord] = field(default_factory=list)
    daily_targets: DailyTargets = field(default_factory=DailyTargets)
    manual_daily_logs: dict[str, dict[str, Any]] = field(default_factory=dict)
    last_crm_nudge_date: str = ""

    def get_prospect(self, prospect_id: str) -> Prospect:
        for p in self.prospects:
            if p.id == prospect_id:
                return p
        raise ValueError("Prospect not found.")

    def find_duplicate(
        self,
        company_name: str,
        website_url: str = "",
        email: str = "",
        exclude_id: Optional[str] = None,
    ) -> Optional[tuple[Prospect, str]]:
        name_l = company_name.strip().lower()
        dom = normalize_domain(website_url)
        email_l = email.strip().lower()
        for existing in self.prospects:
            if exclude_id and existing.id == exclude_id:
                continue
            if dom and normalize_domain(existing.website_url) == dom:
                return existing, f"matching domain ({dom})"
            if email_l and existing.email.strip().lower() == email_l:
                return existing, f"matching email ({email_l})"
            if name_l and existing.company_name.strip().lower() == name_l:
                return existing, f"matching brand name ({existing.company_name})"
        return None

    def add_prospect(self, data: dict[str, Any], allow_duplicate: bool = False) -> Prospect:
        p = Prospect.from_dict({**data, "id": data.get("id") or uuid.uuid4().hex[:12]})
        if not allow_duplicate:
            dup = self.find_duplicate(p.company_name, p.website_url, p.email)
            if dup is not None:
                existing, reason = dup
                raise ValueError(f"Possible duplicate of '{existing.company_name}' ({reason}).")
        p.updated_at = datetime.now().isoformat(timespec="seconds")
        self.prospects.append(p)
        return p

    def update_prospect(self, prospect_id: str, data: dict[str, Any]) -> Prospect:
        existing = self.get_prospect(prospect_id)
        merged = existing.to_dict()
        merged.update(data)
        merged["id"] = existing.id
        merged["stage_history"] = [ev.to_dict() for ev in existing.stage_history]
        new_stage = str(merged.get("pipeline_stage") or existing.pipeline_stage)
        updated = Prospect.from_dict(merged)
        if new_stage != existing.pipeline_stage:
            updated.stage_history.append(
                StageChangeEvent(
                    from_stage=existing.pipeline_stage,
                    to_stage=new_stage,
                    timestamp=datetime.now().isoformat(timespec="seconds"),
                    note=str(data.get("stage_note") or "Stage updated"),
                )
            )
            if new_stage in TERMINAL_STAGES:
                updated.next_followup_date = ""
                if new_stage == "Won":
                    updated.lead_status = "Won"
                elif new_stage == "Lost":
                    updated.lead_status = "Lost"
                elif new_stage == "Not interested":
                    updated.lead_status = "Disqualified"
        updated.updated_at = datetime.now().isoformat(timespec="seconds")
        for idx, item in enumerate(self.prospects):
            if item.id == prospect_id:
                self.prospects[idx] = updated
                return updated
        return updated

    def change_stage(
        self,
        prospect_id: str,
        new_stage: str,
        note: str = "",
        now: Optional[datetime] = None,
    ) -> Prospect:
        if new_stage not in PIPELINE_STAGES:
            raise ValueError(f"Invalid pipeline stage: {new_stage}")
        p = self.get_prospect(prospect_id)
        if p.pipeline_stage == new_stage:
            return p
        ts = (now or datetime.now()).isoformat(timespec="seconds")
        p.stage_history.append(
            StageChangeEvent(
                from_stage=p.pipeline_stage,
                to_stage=new_stage,
                timestamp=ts,
                note=note.strip() or f"Moved to {new_stage}",
            )
        )
        p.pipeline_stage = new_stage
        if new_stage in TERMINAL_STAGES:
            p.next_followup_date = ""
            if new_stage == "Won":
                p.lead_status = "Won"
            elif new_stage == "Lost":
                p.lead_status = "Lost"
            elif new_stage == "Not interested":
                p.lead_status = "Disqualified"
        elif p.lead_status in ("Won", "Lost", "Disqualified"):
            p.lead_status = "Active"
        p.updated_at = ts
        return p

    def mark_won(
        self,
        prospect_id: str,
        deal_data: dict[str, Any],
        now: Optional[datetime] = None,
    ) -> Prospect:
        p = self.get_prospect(prospect_id)
        ref_now = now or datetime.now()
        if not deal_data.get("date_won"):
            deal_data = {**deal_data, "date_won": ref_now.date().isoformat()}
        deal = ClientDeal.from_dict(deal_data)
        p.deal = deal
        if deal.actual_deal_value > 0:
            p.estimated_deal_value = deal.actual_deal_value
        if deal.monthly_retainer > 0:
            p.expected_mrr = deal.monthly_retainer
        p.probability = 100
        self.change_stage(prospect_id, "Won", note=f"Deal won ({deal.client_type})", now=ref_now)
        p.next_followup_date = ""
        p.next_action = ""
        return p

    def delete_prospect(self, prospect_id: str) -> bool:
        before = len(self.prospects)
        self.prospects = [p for p in self.prospects if p.id != prospect_id]
        if len(self.prospects) == before:
            return False
        self.activities = [a for a in self.activities if a.prospect_id != prospect_id]
        return True

    def log_activity(
        self,
        prospect_id: str,
        activity_type: str,
        channel: str = "",
        notes: str = "",
        outcome: str = "Sent",
        next_action: str = "",
        next_followup_date: str = "",
        timestamp: str = "",
    ) -> ActivityRecord:
        p = self.get_prospect(prospect_id)
        ts = timestamp.strip() or datetime.now().isoformat(timespec="seconds")
        act = ActivityRecord(
            id=uuid.uuid4().hex[:12],
            prospect_id=prospect_id,
            activity_type=activity_type,
            timestamp=ts,
            channel=channel or p.assigned_channel,
            notes=notes.strip(),
            outcome=outcome,
            next_action=next_action.strip(),
            next_followup_date=next_followup_date.strip(),
        )
        self.activities.append(act)

        act_day = _parse_iso_date(act.timestamp)
        if act_day and act.activity_type in OUTREACH_ACTIVITY_TYPES:
            act_iso = act_day.isoformat()
            if not p.date_last_contacted or act_iso > p.date_last_contacted:
                p.date_last_contacted = act_iso
        if act.next_action:
            p.next_action = act.next_action
        if act.next_followup_date and p.pipeline_stage not in TERMINAL_STAGES:
            p.next_followup_date = act.next_followup_date
        p.updated_at = ts
        return act

    def complete_followup(
        self,
        prospect_id: str,
        notes: str = "",
        next_followup_date: str = "",
        next_action: str = "",
        new_stage: str = "",
        now: Optional[datetime] = None,
    ) -> ActivityRecord:
        p = self.get_prospect(prospect_id)
        ref_now = now or datetime.now()
        act = self.log_activity(
            prospect_id=prospect_id,
            activity_type="Follow-up",
            channel=p.assigned_channel,
            notes=notes.strip() or "Follow-up completed",
            outcome="Completed",
            next_action=next_action,
            next_followup_date=next_followup_date,
            timestamp=ref_now.isoformat(timespec="seconds"),
        )
        if not next_followup_date.strip():
            p.next_followup_date = ""
        if new_stage and new_stage in PIPELINE_STAGES and new_stage != p.pipeline_stage:
            self.change_stage(prospect_id, new_stage, note="Updated on follow-up completion", now=ref_now)
        return act

    def log_manual_community(self, delta: int, day: Optional[date] = None) -> int:
        day_iso = (day or date.today()).isoformat()
        entry = self.manual_daily_logs.setdefault(day_iso, {"community_contributions": 0})
        cur = max(0, int(entry.get("community_contributions", 0)) + delta)
        entry["community_contributions"] = cur
        return cur

    def to_dict(self) -> dict[str, Any]:
        return {
            "prospects": [p.to_dict() for p in self.prospects],
            "activities": [a.to_dict() for a in self.activities],
            "daily_targets": self.daily_targets.to_dict(),
            "manual_daily_logs": self.manual_daily_logs,
            "last_crm_nudge_date": self.last_crm_nudge_date,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CRMState:
        prospects = [
            Prospect.from_dict(item)
            for item in data.get("prospects", [])
            if isinstance(item, dict)
        ]
        activities = [
            ActivityRecord.from_dict(item)
            for item in data.get("activities", [])
            if isinstance(item, dict)
        ]
        return cls(
            prospects=prospects,
            activities=activities,
            daily_targets=DailyTargets.from_dict(data.get("daily_targets") or {}),
            manual_daily_logs=dict(data.get("manual_daily_logs") or {}),
            last_crm_nudge_date=str(data.get("last_crm_nudge_date") or ""),
        )


class CRMStorage(JsonFileStore[CRMState]):
    """Atomic JSON persistence for CRMState with corrupt-file backup recovery."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_crm_path(),
            factory=CRMState,
            deserializer=CRMState.from_dict,
            serializer=lambda s: s.to_dict(),
        )


# ---------------------------------------------------------------------------
# Date Range Filtering & Analytics Engine
# ---------------------------------------------------------------------------

def resolve_date_range(
    range_key: str,
    today: date,
    custom_start: str = "",
    custom_end: str = "",
) -> tuple[Optional[date], Optional[date], str]:
    key = (range_key or "all_time").strip().lower()
    if key == "today":
        return today, today, "Today"
    if key == "last_7":
        return today - timedelta(days=6), today, "Last 7 Days"
    if key == "last_30":
        return today - timedelta(days=29), today, "Last 30 Days"
    if key == "this_month":
        return today.replace(day=1), today, today.strftime("%B %Y")
    if key == "last_month":
        first_this = today.replace(day=1)
        last_prev = first_this - timedelta(days=1)
        return last_prev.replace(day=1), last_prev, last_prev.strftime("%B %Y")
    if key == "custom":
        s = _parse_iso_date(custom_start)
        e = _parse_iso_date(custom_end)
        if s and e and s <= e:
            return s, e, f"{s.isoformat()} → {e.isoformat()}"
        if s:
            return s, today, f"Since {s.isoformat()}"
    return None, None, "All Time"


def _in_range(day: Optional[date], start: Optional[date], end: Optional[date]) -> bool:
    if start is None and end is None:
        return True
    if day is None:
        return False
    if start is not None and day < start:
        return False
    if end is not None and day > end:
        return False
    return True


def _safe_rate(num: int, den: int) -> Optional[float]:
    if den <= 0:
        return None
    return round((num / den) * 100.0, 1)


def _prospect_reached_stage(p: Prospect, stage_names: set[str]) -> bool:
    if p.pipeline_stage in stage_names:
        return True
    return any(ev.to_stage in stage_names for ev in p.stage_history)


def _prospect_deal_value(p: Prospect) -> float:
    if p.deal is not None and p.deal.actual_deal_value > 0:
        return p.deal.actual_deal_value
    return p.estimated_deal_value


def compute_funnel_and_rates(
    prospects: list[Prospect],
    activities: list[ActivityRecord],
    start: Optional[date] = None,
    end: Optional[date] = None,
) -> dict[str, Any]:
    """Compute unique-prospect funnel counts and honest conversion rates."""
    scoped_prospects = [p for p in prospects if _in_range(_parse_iso_date(p.date_added), start, end)]
    scoped_ids = {p.id for p in scoped_prospects}
    scoped_activities = [
        a for a in activities
        if a.prospect_id in scoped_ids and _in_range(_parse_iso_date(a.timestamp), start, end)
    ]

    # Unique sets for exact denominators
    qualified_stages = {
        "Qualified", "Contacted", "Replied", "Interested", "Call scheduled",
        "Call completed", "Proposal sent", "Negotiation", "Won", "Lost", "Not interested",
    }
    contacted_stages = {
        "Contacted", "Replied", "Interested", "Call scheduled",
        "Call completed", "Proposal sent", "Negotiation", "Won", "Lost", "Not interested",
    }
    replied_stages = {"Replied", "Interested", "Call scheduled", "Call completed", "Proposal sent", "Negotiation", "Won"}
    call_booked_stages = {"Call scheduled", "Call completed", "Proposal sent", "Negotiation", "Won"}
    call_completed_stages = {"Call completed", "Proposal sent", "Negotiation", "Won"}
    proposal_stages = {"Proposal sent", "Negotiation", "Won"}

    act_contacted_ids = {a.prospect_id for a in scoped_activities if a.activity_type in OUTREACH_ACTIVITY_TYPES}
    act_replied_ids = {
        a.prospect_id for a in scoped_activities
        if a.activity_type == "Reply received" or a.outcome in ("Positive reply", "Neutral reply", "Negative reply")
    }
    act_pos_replied_ids = {
        a.prospect_id for a in scoped_activities
        if a.outcome == "Positive reply"
    }
    act_call_booked_ids = {a.prospect_id for a in scoped_activities if a.outcome == "Call booked"}
    act_call_done_ids = {
        a.prospect_id for a in scoped_activities
        if a.activity_type == "Sales call" or a.outcome == "Call completed"
    }
    act_proposal_ids = {
        a.prospect_id for a in scoped_activities
        if a.activity_type == "Proposal sent" or a.outcome == "Proposal sent"
    }

    qualified_ids = {p.id for p in scoped_prospects if _prospect_reached_stage(p, qualified_stages)}
    contacted_ids = {p.id for p in scoped_prospects if _prospect_reached_stage(p, contacted_stages)} | act_contacted_ids
    replied_ids = {p.id for p in scoped_prospects if _prospect_reached_stage(p, replied_stages)} | act_replied_ids
    pos_replied_ids = {
        p.id for p in scoped_prospects
        if _prospect_reached_stage(p, {"Interested", "Call scheduled", "Call completed", "Proposal sent", "Negotiation", "Won"})
    } | act_pos_replied_ids
    call_booked_ids = {p.id for p in scoped_prospects if _prospect_reached_stage(p, call_booked_stages)} | act_call_booked_ids
    call_done_ids = {p.id for p in scoped_prospects if _prospect_reached_stage(p, call_completed_stages)} | act_call_done_ids
    proposal_ids = {p.id for p in scoped_prospects if _prospect_reached_stage(p, proposal_stages)} | act_proposal_ids
    won_ids = {p.id for p in scoped_prospects if p.pipeline_stage == "Won"}
    lost_ids = {p.id for p in scoped_prospects if p.pipeline_stage == "Lost"}

    paying_clients = [p for p in scoped_prospects if p.pipeline_stage == "Won" and (not p.deal or p.deal.client_type == "Paying")]
    free_pilots = [p for p in scoped_prospects if p.pipeline_stage == "Won" and p.deal and p.deal.client_type == "Free Pilot"]

    potential_value = sum(
        p.estimated_deal_value for p in scoped_prospects if p.pipeline_stage not in ("Lost", "Not interested")
    )
    closed_value = sum(_prospect_deal_value(p) for p in scoped_prospects if p.pipeline_stage == "Won")

    # Current stage distribution (each prospect counted ONCE in its single current stage)
    stage_counts: dict[str, int] = {st: 0 for st in PIPELINE_STAGES}
    for p in scoped_prospects:
        stage_counts[p.pipeline_stage] = stage_counts.get(p.pipeline_stage, 0) + 1

    funnel_stages = []
    prev_reached = len(scoped_prospects)
    for st in PIPELINE_STAGES:
        cur_cnt = stage_counts[st]
        # Cumulative progression count for non-terminal stages gives honest step conversion
        pct_of_total = round((cur_cnt / len(scoped_prospects)) * 100.0, 1) if scoped_prospects else 0.0
        funnel_stages.append(
            {
                "stage": st,
                "count": cur_cnt,
                "pct_of_total": pct_of_total,
                "is_terminal": st in TERMINAL_STAGES,
            }
        )

    contacted_who_replied = len(contacted_ids & replied_ids)
    replied_with_pos = len(replied_ids & pos_replied_ids)
    replied_who_booked = len(replied_ids & call_booked_ids)
    calls_who_won = len(call_done_ids & won_ids)
    qual_who_won = len(qualified_ids & won_ids)

    rates = {
        "contact_to_reply": {
            "label": "Contact → Reply Rate",
            "rate": _safe_rate(contacted_who_replied, len(contacted_ids)),
            "num": contacted_who_replied,
            "den": len(contacted_ids),
            "formula": "Unique contacted prospects who replied ÷ Unique contacted prospects",
        },
        "positive_reply": {
            "label": "Positive Reply Rate",
            "rate": _safe_rate(replied_with_pos, len(replied_ids)),
            "num": replied_with_pos,
            "den": len(replied_ids),
            "formula": "Unique prospects with positive reply ÷ Unique prospects who replied",
        },
        "reply_to_call": {
            "label": "Reply → Call Rate",
            "rate": _safe_rate(replied_who_booked, len(replied_ids)),
            "num": replied_who_booked,
            "den": len(replied_ids),
            "formula": "Unique prospects who booked a call ÷ Unique prospects who replied",
        },
        "call_to_client": {
            "label": "Call → Client Rate",
            "rate": _safe_rate(calls_who_won, len(call_done_ids)),
            "num": calls_who_won,
            "den": len(call_done_ids),
            "formula": "Unique clients won ÷ Unique prospects with completed sales calls",
        },
        "prospect_to_client": {
            "label": "Qualified → Client Rate",
            "rate": _safe_rate(qual_who_won, len(qualified_ids)),
            "num": qual_who_won,
            "den": len(qualified_ids),
            "formula": "Unique clients won ÷ Unique qualified prospects",
        },
    }

    return {
        "kpis": {
            "total_prospects": len(scoped_prospects),
            "qualified_prospects": len(qualified_ids),
            "prospects_contacted": len(contacted_ids),
            "total_replies": len(replied_ids),
            "positive_replies": len(pos_replied_ids),
            "calls_booked": len(call_booked_ids),
            "calls_completed": len(call_done_ids),
            "proposals_sent": len(proposal_ids),
            "clients_won": len(won_ids),
            "clients_lost": len(lost_ids),
            "paying_clients": len(paying_clients),
            "free_pilot_clients": len(free_pilots),
            "potential_deal_value": round(potential_value, 2),
            "formatted_potential_value": format_currency(potential_value),
            "closed_deal_value": round(closed_value, 2),
            "formatted_closed_value": format_currency(closed_value),
            "total_activities": len(scoped_activities),
        },
        "funnel_stages": funnel_stages,
        "rates": rates,
        "unique_sets": {
            "qualified": len(qualified_ids),
            "contacted": len(contacted_ids),
            "replied": len(replied_ids),
            "positive": len(pos_replied_ids),
            "calls_booked": len(call_booked_ids),
            "calls_completed": len(call_done_ids),
            "proposals": len(proposal_ids),
            "won": len(won_ids),
        },
    }


def compute_channel_performance(
    prospects: list[Prospect],
    activities: list[ActivityRecord],
    start: Optional[date] = None,
    end: Optional[date] = None,
) -> list[dict[str, Any]]:
    """Compare discovery vs outreach channel performance without double-counting."""
    by_id = {p.id: p for p in prospects}
    rows: list[dict[str, Any]] = []

    for ch in CHANNELS:
        discovered_ids = {
            p.id for p in prospects
            if p.prospect_source == ch and _in_range(_parse_iso_date(p.date_added), start, end)
        }
        ch_acts = [
            a for a in activities
            if a.channel == ch and _in_range(_parse_iso_date(a.timestamp), start, end)
        ]
        contacted_ids = {
            a.prospect_id for a in ch_acts if a.activity_type in OUTREACH_ACTIVITY_TYPES
        } | {
            p.id for p in prospects
            if p.assigned_channel == ch
            and _prospect_reached_stage(p, {"Contacted", "Replied", "Interested", "Call scheduled", "Call completed", "Proposal sent", "Negotiation", "Won", "Lost"})
            and _in_range(_parse_iso_date(p.date_added), start, end)
        }
        replied_ids = {
            a.prospect_id for a in ch_acts
            if a.activity_type == "Reply received" or a.outcome in ("Positive reply", "Neutral reply", "Negative reply")
        }
        pos_ids = {a.prospect_id for a in ch_acts if a.outcome == "Positive reply"}
        call_ids = {a.prospect_id for a in ch_acts if a.outcome == "Call booked" or a.activity_type == "Sales call"}
        prop_ids = {a.prospect_id for a in ch_acts if a.activity_type == "Proposal sent" or a.outcome == "Proposal sent"}

        # Clients won attributed to discovery or primary assigned channel
        won_prospects = [
            p for p in prospects
            if p.pipeline_stage == "Won"
            and (p.prospect_source == ch or p.assigned_channel == ch)
            and _in_range(_parse_iso_date(p.deal.date_won if p.deal and p.deal.date_won else p.date_added), start, end)
        ]
        rev = sum(_prospect_deal_value(p) for p in won_prospects)

        reply_rate = _safe_rate(len(contacted_ids & replied_ids), len(contacted_ids))
        conv_rate = _safe_rate(len(won_prospects), len(contacted_ids or discovered_ids))

        rows.append(
            {
                "channel": ch,
                "discovered": len(discovered_ids),
                "contacted": len(contacted_ids),
                "activities": len(ch_acts),
                "replies": len(replied_ids),
                "positive_replies": len(pos_ids),
                "calls_booked": len(call_ids),
                "proposals_sent": len(prop_ids),
                "clients_acquired": len(won_prospects),
                "revenue": round(rev, 2),
                "formatted_revenue": format_currency(rev),
                "reply_rate": reply_rate,
                "conversion_rate": conv_rate,
            }
        )

    rows.sort(key=lambda r: (r["clients_acquired"], r["revenue"], r["replies"], r["activities"], r["discovered"]), reverse=True)
    return rows


def compute_bottlenecks(funnel_data: dict[str, Any], overdue_count: int) -> list[dict[str, Any]]:
    """Identify acquisition bottlenecks strictly from recorded data, flagging small sample sizes."""
    u = funnel_data["unique_sets"]
    k = funnel_data["kpis"]
    findings: list[dict[str, Any]] = []

    if k["total_prospects"] == 0:
        return [
            {
                "severity": "info",
                "title": "No Prospects Recorded Yet",
                "metric": "0 prospects",
                "diagnosis": "Add or import your first DTC brands to start measuring funnel health.",
            }
        ]

    if u["qualified"] >= 5 and u["contacted"] < max(2, int(u["qualified"] * 0.4)):
        findings.append(
            {
                "severity": "warn",
                "title": "Execution Gap: Qualified Leads Sitting Uncontacted",
                "metric": f"{u['contacted']} contacted / {u['qualified']} qualified",
                "diagnosis": "Many qualified prospects haven't received outreach yet. Block 60 mins daily for first-touch outreach.",
            }
        )

    if overdue_count >= 3:
        findings.append(
            {
                "severity": "danger",
                "title": "Follow-up Discipline Bottleneck",
                "metric": f"{overdue_count} overdue follow-ups",
                "diagnosis": "Most DTC deals close between follow-up 2 and 5. Clear overdue follow-ups before adding cold leads.",
            }
        )

    if u["contacted"] >= 10:
        reply_rate = (u["replied"] / u["contacted"]) * 100.0
        if reply_rate < 12.0:
            findings.append(
                {
                    "severity": "danger",
                    "title": "Targeting or First-Line Messaging Bottleneck",
                    "metric": f"{u['replied']}/{u['contacted']} replied ({reply_rate:.1f}%)",
                    "diagnosis": "Low reply rate across 10+ contacted brands. Audit Klaviyo/signup-form qualification or sharpen your Loom/audit hook.",
                }
            )
    elif u["contacted"] > 0:
        findings.append(
            {
                "severity": "info",
                "title": "Sample Too Small for Reply Rate Verdict",
                "metric": f"{u['replied']}/{u['contacted']} contacted",
                "diagnosis": "Contact at least 10 unique prospects before judging messaging performance.",
            }
        )

    if u["replied"] >= 5 and u["positive"] < max(1, int(u["replied"] * 0.3)):
        findings.append(
            {
                "severity": "warn",
                "title": "Offer or Positioning Friction",
                "metric": f"{u['positive']} positive / {u['replied']} replies",
                "diagnosis": "Prospects are replying, but few show buying intent. Test a low-friction free Klaviyo audit or Free Pilot offer.",
            }
        )

    if u["positive"] >= 3 and u["calls_booked"] < max(1, int(u["positive"] * 0.4)):
        findings.append(
            {
                "severity": "warn",
                "title": "Reply-to-Call Conversion Bottleneck",
                "metric": f"{u['calls_booked']} calls booked / {u['positive']} positive replies",
                "diagnosis": "Interested leads aren't landing on calls. Send 2 specific time slots + a 15-minute audit agenda.",
            }
        )

    if u["calls_completed"] >= 3 and u["proposals"] < max(1, int(u["calls_completed"] * 0.5)):
        findings.append(
            {
                "severity": "warn",
                "title": "Sales Qualification Bottleneck",
                "metric": f"{u['proposals']} proposals / {u['calls_completed']} completed calls",
                "diagnosis": "Calls aren't turning into proposals. Verify revenue/email gap before the call and present a clear 30-day roadmap.",
            }
        )

    if u["proposals"] >= 3 and u["won"] == 0:
        findings.append(
            {
                "severity": "danger",
                "title": "Closing / Pricing Bottleneck",
                "metric": f"0 won / {u['proposals']} proposals sent",
                "diagnosis": "Proposals aren't closing. Consider offering a performance-backed or Free Pilot tier to lock in your first case study.",
            }
        )

    if not findings:
        findings.append(
            {
                "severity": "ok",
                "title": "Funnel Moving Cleanly",
                "metric": f"{u['contacted']} contacted · {u['replied']} replies · {u['won']} won",
                "diagnosis": "No major bottleneck detected at current volume. Keep daily outreach and follow-up cadence consistent.",
            }
        )
    return findings


def compute_daily_execution(state: CRMState, today: date) -> dict[str, Any]:
    """Compute today's execution targets vs actual recorded prospect/activity data."""
    today_iso = today.isoformat()

    # Count unique prospects created/qualified today (never double-counted on edits)
    researched_today = sum(1 for p in state.prospects if p.date_added == today_iso)

    # First outreach = unique prospects whose earliest outreach activity was today
    earliest_outreach_day: dict[str, str] = {}
    followups_today = 0
    calls_today = 0
    proposals_today = 0
    today_activities: list[ActivityRecord] = []

    for a in sorted(state.activities, key=lambda x: x.timestamp):
        aday = _parse_iso_date(a.timestamp)
        if not aday:
            continue
        ad_iso = aday.isoformat()
        if a.activity_type in OUTREACH_ACTIVITY_TYPES and a.activity_type != "Follow-up":
            if a.prospect_id not in earliest_outreach_day or ad_iso < earliest_outreach_day[a.prospect_id]:
                earliest_outreach_day[a.prospect_id] = ad_iso
        if ad_iso == today_iso:
            today_activities.append(a)
            if a.activity_type == "Follow-up" or a.outcome == "Completed":
                followups_today += 1
            if a.activity_type == "Sales call" or a.outcome == "Call completed":
                calls_today += 1
            if a.activity_type == "Proposal sent" or a.outcome == "Proposal sent":
                proposals_today += 1

    first_outreach_today = sum(1 for d in earliest_outreach_day.values() if d == today_iso)
    manual = state.manual_daily_logs.get(today_iso, {})
    community_today = int(manual.get("community_contributions", 0))

    t = state.daily_targets
    rows = [
        {"key": "prospects_researched", "label": "Qualified Prospects Researched", "actual": researched_today, "target": t.prospects_researched, "manual": False},
        {"key": "first_outreach", "label": "First Outreach Messages", "actual": first_outreach_today, "target": t.first_outreach, "manual": False},
        {"key": "followups_completed", "label": "Follow-ups Completed", "actual": followups_today, "target": t.followups_completed, "manual": False},
        {"key": "calls_completed", "label": "Sales Calls Completed", "actual": calls_today, "target": t.calls_completed, "manual": False},
        {"key": "proposals_sent", "label": "Proposals Sent", "actual": proposals_today, "target": t.proposals_sent, "manual": False},
        {"key": "community_contributions", "label": "Community Contributions", "actual": community_today, "target": t.community_contributions, "manual": True},
    ]
    for r in rows:
        r["remaining"] = max(0, r["target"] - r["actual"])
        r["pct"] = round(min(100.0, (r["actual"] / r["target"]) * 100.0), 1) if r["target"] > 0 else 0.0

    return {
        "date": today_iso,
        "rows": rows,
        "today_activities_count": len(today_activities),
        "overall_pct": round(sum(r["pct"] for r in rows) / len(rows), 1) if rows else 0.0,
    }


def compute_followups_and_reminders(state: CRMState, today: date) -> dict[str, Any]:
    """Classify non-terminal follow-ups into overdue, due today, and upcoming + in-app reminders."""
    today_iso = today.isoformat()
    overdue: list[dict[str, Any]] = []
    due_today: list[dict[str, Any]] = []
    upcoming: list[dict[str, Any]] = []
    upcoming_calls: list[dict[str, Any]] = []
    closing_soon: list[dict[str, Any]] = []
    stale_prospects: list[dict[str, Any]] = []

    acts_by_prospect: dict[str, list[ActivityRecord]] = {}
    for a in state.activities:
        acts_by_prospect.setdefault(a.prospect_id, []).append(a)
    for lst in acts_by_prospect.values():
        lst.sort(key=lambda x: x.timestamp, reverse=True)

    stale_cutoff = today - timedelta(days=state.daily_targets.stale_days)

    for p in state.prospects:
        if p.pipeline_stage in TERMINAL_STAGES or p.lead_status in ("Won", "Lost", "Disqualified"):
            continue
        p_acts = acts_by_prospect.get(p.id, [])
        last_act = p_acts[0] if p_acts else None
        last_interaction = (
            f"{last_act.timestamp[:10]} · {last_act.activity_type}" if last_act else (p.date_last_contacted or "None yet")
        )

        if p.next_followup_date:
            fdate = _parse_iso_date(p.next_followup_date)
            item = {
                "prospect_id": p.id,
                "company_name": p.company_name,
                "contact_name": p.contact_name or "—",
                "channel": p.assigned_channel,
                "pipeline_stage": p.pipeline_stage,
                "priority": p.priority,
                "last_interaction": last_interaction,
                "followup_date": p.next_followup_date,
                "next_action": p.next_action or "Follow up",
                "notes": p.notes,
            }
            if fdate is not None:
                if fdate < today:
                    item["days_overdue"] = (today - fdate).days
                    overdue.append(item)
                elif fdate == today:
                    due_today.append(item)
                else:
                    upcoming.append(item)

        if p.pipeline_stage == "Call scheduled":
            upcoming_calls.append({"prospect_id": p.id, "company_name": p.company_name, "date": p.next_followup_date or p.expected_closing_date or "Scheduled"})

        if p.expected_closing_date:
            cdate = _parse_iso_date(p.expected_closing_date)
            if cdate and today <= cdate <= today + timedelta(days=7):
                closing_soon.append({"prospect_id": p.id, "company_name": p.company_name, "date": p.expected_closing_date})

        last_day = _parse_iso_date(last_act.timestamp) if last_act else _parse_iso_date(p.date_added)
        if last_day and last_day <= stale_cutoff and p.lead_status == "Active":
            stale_prospects.append({"prospect_id": p.id, "company_name": p.company_name, "days_idle": (today - last_day).days})

    overdue.sort(key=lambda x: x["followup_date"])
    upcoming.sort(key=lambda x: x["followup_date"])

    return {
        "overdue": overdue,
        "due_today": due_today,
        "upcoming": upcoming,
        "action_needed_count": len(overdue) + len(due_today),
        "reminders": {
            "due_today_count": len(due_today),
            "overdue_count": len(overdue),
            "upcoming_calls": upcoming_calls,
            "closing_soon": closing_soon,
            "stale_prospects": stale_prospects[:10],
            "stale_count": len(stale_prospects),
        },
    }


def compute_trends(
    prospects: list[Prospect],
    activities: list[ActivityRecord],
    today: date,
    granularity: str = "weekly",
) -> list[dict[str, Any]]:
    """Build chronological trend buckets (daily / weekly / monthly) for charts."""
    gran = granularity if granularity in ("daily", "weekly", "monthly") else "weekly"
    buckets: list[tuple[date, date, str]] = []

    if gran == "daily":
        for i in range(13, -1, -1):
            d = today - timedelta(days=i)
            buckets.append((d, d, d.strftime("%b %d")))
    elif gran == "monthly":
        cur = today.replace(day=1)
        for i in range(5, -1, -1):
            m_year = cur.year
            m_month = cur.month - i
            while m_month <= 0:
                m_month += 12
                m_year -= 1
            s = date(m_year, m_month, 1)
            next_m = date(m_year + (1 if m_month == 12 else 0), 1 if m_month == 12 else m_month + 1, 1)
            e = next_m - timedelta(days=1)
            buckets.append((s, e, s.strftime("%b %y")))
    else:  # weekly Monday-Sunday
        cur_mon = today - timedelta(days=today.weekday())
        for i in range(7, -1, -1):
            mon = cur_mon - timedelta(weeks=i)
            sun = mon + timedelta(days=6)
            buckets.append((mon, sun, mon.strftime("%b %d")))

    series: list[dict[str, Any]] = []
    for s, e, label in buckets:
        new_p = sum(1 for p in prospects if _in_range(_parse_iso_date(p.date_added), s, e))
        b_acts = [a for a in activities if _in_range(_parse_iso_date(a.timestamp), s, e)]
        outreach_acts = [a for a in b_acts if a.activity_type in OUTREACH_ACTIVITY_TYPES]
        contacted_u = len({a.prospect_id for a in outreach_acts})
        replied_u = len({
            a.prospect_id for a in b_acts
            if a.activity_type == "Reply received" or a.outcome in ("Positive reply", "Neutral reply", "Negative reply")
        })
        pos_u = len({a.prospect_id for a in b_acts if a.outcome == "Positive reply"})
        won_cnt = sum(
            1 for p in prospects
            if p.pipeline_stage == "Won"
            and _in_range(_parse_iso_date(p.deal.date_won if p.deal and p.deal.date_won else p.updated_at), s, e)
        )
        pos_rate = round((pos_u / replied_u) * 100.0, 1) if replied_u > 0 else 0.0
        series.append(
            {
                "label": label,
                "start": s.isoformat(),
                "end": e.isoformat(),
                "new_prospects": new_p,
                "contacted": contacted_u,
                "outreach_volume": len(outreach_acts),
                "replies": replied_u,
                "positive_rate": pos_rate,
                "clients_won": won_cnt,
            }
        )
    return series


def compute_weekly_acquisition_report(
    state: CRMState,
    week_offset: int = 0,
    today: Optional[date] = None,
) -> dict[str, Any]:
    """Generate Monday-Sunday weekly acquisition report with week-over-week comparison."""
    ref_today = today or date.today()
    cur_mon = ref_today - timedelta(days=ref_today.weekday()) + timedelta(weeks=week_offset)
    cur_sun = cur_mon + timedelta(days=6)
    prev_mon = cur_mon - timedelta(weeks=1)
    prev_sun = prev_mon + timedelta(days=6)

    def _week_stats(s: date, e: date) -> dict[str, Any]:
        new_p = sum(1 for p in state.prospects if _in_range(_parse_iso_date(p.date_added), s, e))
        qual_p = sum(
            1 for p in state.prospects
            if _in_range(_parse_iso_date(p.date_added), s, e) and _prospect_reached_stage(p, {"Qualified", "Contacted", "Replied", "Interested", "Call scheduled", "Call completed", "Proposal sent", "Negotiation", "Won"})
        )
        w_acts = [a for a in state.activities if _in_range(_parse_iso_date(a.timestamp), s, e)]
        first_outreach = len({a.prospect_id for a in w_acts if a.activity_type in OUTREACH_ACTIVITY_TYPES and a.activity_type != "Follow-up"})
        followups = sum(1 for a in w_acts if a.activity_type == "Follow-up" or a.outcome == "Completed")
        total_outreach = sum(1 for a in w_acts if a.activity_type in OUTREACH_ACTIVITY_TYPES)
        replies = len({a.prospect_id for a in w_acts if a.activity_type == "Reply received" or a.outcome in ("Positive reply", "Neutral reply", "Negative reply")})
        pos_replies = len({a.prospect_id for a in w_acts if a.outcome == "Positive reply"})
        calls_booked = len({a.prospect_id for a in w_acts if a.outcome == "Call booked"})
        calls_done = len({a.prospect_id for a in w_acts if a.activity_type == "Sales call" or a.outcome == "Call completed"})
        proposals = len({a.prospect_id for a in w_acts if a.activity_type == "Proposal sent" or a.outcome == "Proposal sent"})
        won_p = [
            p for p in state.prospects
            if p.pipeline_stage == "Won"
            and _in_range(_parse_iso_date(p.deal.date_won if p.deal and p.deal.date_won else p.updated_at), s, e)
        ]
        lost_p = [
            p for p in state.prospects
            if p.pipeline_stage == "Lost" and _in_range(_parse_iso_date(p.updated_at), s, e)
        ]
        closed_rev = sum(_prospect_deal_value(p) for p in won_p)
        channels = compute_channel_performance(state.prospects, state.activities, s, e)
        funnel = compute_funnel_and_rates(state.prospects, state.activities, s, e)
        return {
            "new_prospects": new_p,
            "qualified": qual_p,
            "first_outreach": first_outreach,
            "followups": followups,
            "total_outreach": total_outreach,
            "replies": replies,
            "positive_replies": pos_replies,
            "calls_booked": calls_booked,
            "calls_completed": calls_done,
            "proposals_sent": proposals,
            "clients_won": len(won_p),
            "clients_lost": len(lost_p),
            "closed_revenue": round(closed_rev, 2),
            "formatted_closed_revenue": format_currency(closed_rev),
            "channels": [c for c in channels if c["activities"] > 0 or c["discovered"] > 0 or c["clients_acquired"] > 0],
            "rates": funnel["rates"],
        }

    cur = _week_stats(cur_mon, cur_sun)
    prev = _week_stats(prev_mon, prev_sun)

    compare_keys = (
        ("new_prospects", "New Prospects"),
        ("first_outreach", "First Outreach"),
        ("followups", "Follow-ups"),
        ("replies", "Replies"),
        ("calls_booked", "Calls Booked"),
        ("proposals_sent", "Proposals Sent"),
        ("clients_won", "Clients Won"),
    )
    improved: list[str] = []
    declined: list[str] = []
    for k, lbl in compare_keys:
        diff = cur[k] - prev[k]
        if diff > 0:
            improved.append(f"{lbl} (+{diff})")
        elif diff < 0:
            declined.append(f"{lbl} ({diff})")

    best_channel = cur["channels"][0]["channel"] if cur["channels"] else "No channel activity recorded"
    fu = compute_followups_and_reminders(state, ref_today)
    all_funnel = compute_funnel_and_rates(state.prospects, state.activities, cur_mon, cur_sun)
    bottlenecks = compute_bottlenecks(all_funnel, len(fu["overdue"]))

    return {
        "week_offset": week_offset,
        "week_start": cur_mon.isoformat(),
        "week_end": cur_sun.isoformat(),
        "week_label": f"{cur_mon.strftime('%b %d')} – {cur_sun.strftime('%b %d, %Y')}",
        "current": cur,
        "previous": prev,
        "improved": improved,
        "declined": declined,
        "best_channel": best_channel,
        "overdue_followups": len(fu["overdue"]),
        "biggest_bottleneck": bottlenecks[0] if bottlenecks else None,
        "next_week_priority": bottlenecks[0]["diagnosis"] if bottlenecks else "Keep daily outreach cadence consistent.",
    }


def build_crm_sunday_nudge(state: CRMState, now: Optional[datetime] = None) -> Optional[tuple[str, str]]:
    """Return desktop notification (title, body) once per day when follow-ups are due/overdue."""
    ref_now = now or datetime.now()
    today_iso = ref_now.date().isoformat()
    if state.last_crm_nudge_date == today_iso:
        return None
    if ref_now.hour < 10:
        return None
    fu = compute_followups_and_reminders(state, ref_now.date())
    due_cnt = len(fu["due_today"])
    over_cnt = len(fu["overdue"])
    if due_cnt == 0 and over_cnt == 0:
        return None
    parts = []
    if over_cnt > 0:
        parts.append(f"{over_cnt} overdue")
    if due_cnt > 0:
        parts.append(f"{due_cnt} due today")
    return (
        "Client Acquisition Follow-ups",
        f"You have {' and '.join(parts)} prospect follow-up{'s' if (over_cnt + due_cnt) != 1 else ''} requiring action.",
    )


# ---------------------------------------------------------------------------
# CSV Export & Import with Field Mapping and Duplicate Checking
# ---------------------------------------------------------------------------

CSV_EXPORT_FIELDS: tuple[str, ...] = (
    "company_name",
    "website_url",
    "contact_name",
    "contact_role",
    "email",
    "phone",
    "instagram",
    "linkedin",
    "tiktok",
    "country",
    "city",
    "industry",
    "ecommerce_platform",
    "prospect_source",
    "assigned_channel",
    "pipeline_stage",
    "priority",
    "lead_status",
    "estimated_deal_value",
    "expected_mrr",
    "next_followup_date",
    "next_action",
    "tags",
    "main_opportunity",
    "notes",
    "date_added",
)


def export_prospects_csv(prospects: list[Prospect]) -> str:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(CSV_EXPORT_FIELDS))
    writer.writeheader()
    for p in prospects:
        raw = p.to_dict()
        row = {}
        for f in CSV_EXPORT_FIELDS:
            val = raw.get(f, "")
            if f == "tags" and isinstance(val, list):
                val = ", ".join(val)
            row[f] = "" if val is None else val
        writer.writerow(row)
    return buf.getvalue()


def preview_csv_import(
    csv_text: str,
    state: CRMState,
    mapping: Optional[dict[str, str]] = None,
) -> dict[str, Any]:
    """Parse CSV headers/rows, apply optional mapping, detect duplicates & validation errors."""
    text = (csv_text or "").strip()
    if not text:
        raise ValueError("CSV content is empty.")
    reader = csv.DictReader(io.StringIO(text))
    headers = list(reader.fieldnames or [])
    if not headers:
        raise ValueError("CSV must contain a header row.")

    # Auto-guess mapping when omitted
    auto_map: dict[str, str] = {}
    aliases = {
        "company_name": ("company_name", "brand", "brand_name", "company", "name"),
        "website_url": ("website_url", "website", "url", "domain"),
        "contact_name": ("contact_name", "contact", "founder", "person"),
        "email": ("email", "email_address"),
        "phone": ("phone", "phone_number"),
        "instagram": ("instagram", "ig"),
        "linkedin": ("linkedin",),
        "country": ("country",),
        "city": ("city",),
        "industry": ("industry", "niche"),
        "ecommerce_platform": ("ecommerce_platform", "platform"),
        "prospect_source": ("prospect_source", "source", "channel"),
        "assigned_channel": ("assigned_channel", "channel"),
        "pipeline_stage": ("pipeline_stage", "stage"),
        "priority": ("priority",),
        "estimated_deal_value": ("estimated_deal_value", "deal_value", "value"),
        "tags": ("tags",),
        "notes": ("notes",),
    }
    if mapping:
        auto_map = {k: v for k, v in mapping.items() if v}
    else:
        lower_headers = {h.strip().lower(): h for h in headers}
        for target_field, candidates in aliases.items():
            for cand in candidates:
                if cand in lower_headers:
                    auto_map[target_field] = lower_headers[cand]
                    break

    valid_rows: list[dict[str, Any]] = []
    duplicate_rows: list[dict[str, Any]] = []
    failed_rows: list[dict[str, Any]] = []

    for idx, raw_row in enumerate(reader, start=2):
        mapped: dict[str, Any] = {}
        for target_field, csv_col in auto_map.items():
            if csv_col in raw_row:
                mapped[target_field] = (raw_row[csv_col] or "").strip()

        try:
            p = Prospect.from_dict(mapped)
        except ValueError as exc:
            failed_rows.append({"row_num": idx, "reason": str(exc), "raw": dict(raw_row)})
            continue

        dup = state.find_duplicate(p.company_name, p.website_url, p.email)
        if dup is not None:
            existing, reason = dup
            duplicate_rows.append(
                {
                    "row_num": idx,
                    "reason": reason,
                    "existing_name": existing.company_name,
                    "data": mapped,
                }
            )
        else:
            valid_rows.append({"row_num": idx, "data": mapped})

    return {
        "headers": headers,
        "mapping": auto_map,
        "valid_rows": valid_rows,
        "duplicate_rows": duplicate_rows,
        "failed_rows": failed_rows,
    }


def compute_crm_dashboard(
    state: CRMState,
    date_range: str = "all_time",
    custom_start: str = "",
    custom_end: str = "",
    trend_granularity: str = "weekly",
    report_week_offset: int = 0,
    now: Optional[datetime] = None,
) -> dict[str, Any]:
    """Assemble the complete Client Acquisition dashboard payload."""
    ref_now = now or datetime.now()
    today = ref_now.date()
    start, end, range_label = resolve_date_range(date_range, today, custom_start, custom_end)

    funnel_data = compute_funnel_and_rates(state.prospects, state.activities, start, end)
    channels = compute_channel_performance(state.prospects, state.activities, start, end)
    followups = compute_followups_and_reminders(state, today)
    daily_exec = compute_daily_execution(state, today)
    bottlenecks = compute_bottlenecks(funnel_data, len(followups["overdue"]))
    trends = compute_trends(state.prospects, state.activities, today, granularity=trend_granularity)
    weekly_report = compute_weekly_acquisition_report(state, week_offset=report_week_offset, today=today)

    # Sort activities newest first and enrich with brand name
    by_id = {p.id: p for p in state.prospects}
    enriched_activities = []
    for a in sorted(state.activities, key=lambda x: x.timestamp, reverse=True):
        p = by_id.get(a.prospect_id)
        enriched_activities.append(
            {
                **a.to_dict(),
                "company_name": p.company_name if p else "Deleted prospect",
            }
        )

    # Enrich prospects with activity count for CRM views
    act_counts: dict[str, int] = {}
    for a in state.activities:
        act_counts[a.prospect_id] = act_counts.get(a.prospect_id, 0) + 1

    prospects_out = [
        {
            **p.to_dict(),
            "activity_count": act_counts.get(p.id, 0),
            "formatted_deal_value": format_currency(p.estimated_deal_value),
            "formatted_mrr": format_currency(p.expected_mrr),
        }
        for p in sorted(state.prospects, key=lambda x: (x.updated_at or x.date_added), reverse=True)
    ]

    won_clients = [p for p in prospects_out if p["pipeline_stage"] == "Won"]

    return {
        "today_str": today.isoformat(),
        "date_range": date_range,
        "range_label": range_label,
        "custom_start": custom_start,
        "custom_end": custom_end,
        "trend_granularity": trend_granularity,
        "stages": list(PIPELINE_STAGES),
        "terminal_stages": sorted(TERMINAL_STAGES),
        "priorities": list(PRIORITIES),
        "lead_statuses": list(LEAD_STATUSES),
        "activity_types": list(ACTIVITY_TYPES),
        "channels": list(CHANNELS),
        "outcomes": list(OUTCOMES),
        "default_tags": list(DEFAULT_TAGS),
        "kpis": funnel_data["kpis"],
        "funnel_stages": funnel_data["funnel_stages"],
        "rates": funnel_data["rates"],
        "channels_performance": channels,
        "followups": followups,
        "daily_execution": daily_exec,
        "bottlenecks": bottlenecks,
        "trends": trends,
        "weekly_report": weekly_report,
        "daily_targets": state.daily_targets.to_dict(),
        "prospects": prospects_out,
        "won_clients": won_clients,
        "activities": enriched_activities,
    }
