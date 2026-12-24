from __future__ import annotations

import csv
import io
import uuid
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path
from typing import Any, Optional

from goal_tracker.storage import JsonFileStore, default_data_dir

LEAD_STATUSES = (
    "To Call",
    "Called",
    "Didn't Connect",
    "Follow-up",
    "Replied",
    "Booked",
    "Won",
    "Lost",
)

LEAD_CHANNELS = (
    "Cold Call",
    "Instagram DM",
    "Cold Email",
    "LinkedIn",
    "WhatsApp",
    "TikTok",
    "Facebook",
    "Other",
)


def default_leads_path() -> Path:
    """Return default persistence path for the Leads CRM."""
    return default_data_dir() / "leads.json"


@dataclass
class Lead:
    """A single sales/outreach lead record."""

    id: str
    brand_name: str
    contact_name: str = ""
    website_url: str = ""
    niche: str = ""
    channel: str = "Cold Call"
    channels: list[str] = field(default_factory=lambda: ["Cold Call"])
    contact_info: str = ""
    country: str = ""
    date_contacted: str = ""
    problem_found: str = ""
    status: str = "To Call"
    follow_up_date: str = ""
    follow_up_time: str = ""
    deal_value: float = 0.0
    last_outcome: str = ""
    notes: str = ""
    pinned: bool = False
    touch_count: int = 0
    activity_log: list[dict[str, Any]] = field(default_factory=list)
    sort_order: float = 0.0
    created_at: str = ""
    updated_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "brand_name": self.brand_name,
            "contact_name": self.contact_name,
            "website_url": self.website_url,
            "niche": self.niche,
            "channel": ", ".join(self.channels) if self.channels else self.channel,
            "channels": list(self.channels) if self.channels else ([self.channel] if self.channel else ["Cold Call"]),
            "contact_info": self.contact_info,
            "country": self.country,
            "date_contacted": self.date_contacted,
            "problem_found": self.problem_found,
            "status": self.status,
            "follow_up_date": self.follow_up_date,
            "follow_up_time": self.follow_up_time,
            "deal_value": self.deal_value,
            "last_outcome": self.last_outcome,
            "notes": self.notes,
            "pinned": self.pinned,
            "touch_count": self.touch_count,
            "activity_log": [dict(x) for x in self.activity_log],
            "sort_order": self.sort_order,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Lead:
        raw_status = str(data.get("status") or "To Call").strip()
        status = raw_status if raw_status in LEAD_STATUSES else "To Call"
        raw_val = data.get("deal_value", 0.0)
        try:
            deal_val = max(0.0, float(raw_val or 0.0))
        except (TypeError, ValueError):
            deal_val = 0.0
        now_iso = datetime.now().isoformat(timespec="seconds")
        raw_channels = data.get("channels")
        if isinstance(raw_channels, list) and raw_channels:
            channels = [str(c).strip() for c in raw_channels if str(c).strip()]
        else:
            raw_ch = str(data.get("channel") or "Cold Call").strip()
            channels = [c.strip() for c in raw_ch.split(",") if c.strip()] or ["Cold Call"]
        channel_str = ", ".join(channels)
        try:
            touch_count = min(4, max(0, int(data.get("touch_count") or 0)))
        except (TypeError, ValueError):
            touch_count = 0
        raw_log = data.get("activity_log")
        activity_log: list[dict[str, Any]] = []
        if isinstance(raw_log, list):
            for entry in raw_log[-50:]:
                if isinstance(entry, dict):
                    activity_log.append(
                        {
                            "at": str(entry.get("at") or now_iso),
                            "type": str(entry.get("type") or "status"),
                            "status": str(entry.get("status") or status),
                            "summary": str(entry.get("summary") or "").strip(),
                        }
                    )
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            brand_name=str(data.get("brand_name") or "Untitled Brand").strip() or "Untitled Brand",
            contact_name=str(data.get("contact_name") or "").strip(),
            website_url=str(data.get("website_url") or "").strip(),
            niche=str(data.get("niche") or "").strip(),
            channel=channel_str,
            channels=channels,
            contact_info=str(data.get("contact_info") or "").strip(),
            country=str(data.get("country") or "").strip(),
            date_contacted=str(data.get("date_contacted") or "").strip(),
            problem_found=str(data.get("problem_found") or "").strip(),
            status=status,
            follow_up_date=str(data.get("follow_up_date") or "").strip(),
            follow_up_time=str(data.get("follow_up_time") or "").strip()[:5],
            deal_value=deal_val,
            last_outcome=str(data.get("last_outcome") or "").strip(),
            notes=str(data.get("notes") or "").strip(),
            pinned=bool(data.get("pinned", False)),
            touch_count=touch_count,
            activity_log=activity_log,
            sort_order=float(data.get("sort_order") or 0.0),
            created_at=str(data.get("created_at") or now_iso),
            updated_at=str(data.get("updated_at") or now_iso),
        )


def infer_country(contact_info: str, website_url: str) -> str:
    """Infer country name from international phone prefix or website ccTLD."""
    info = str(contact_info or "").strip()
    if info:
        compact = "".join(ch for ch in info if ch.isdigit() or ch == "+")
        for prefix, name in (
            ("+971", "UAE"),
            ("+353", "Ireland"),
            ("+91", "India"),
            ("+44", "UK"),
            ("+61", "Australia"),
            ("+65", "Singapore"),
            ("+49", "Germany"),
            ("+33", "France"),
            ("+31", "Netherlands"),
            ("+64", "New Zealand"),
            ("+34", "Spain"),
            ("+39", "Italy"),
            ("+41", "Switzerland"),
            ("+46", "Sweden"),
            ("+81", "Japan"),
            ("+55", "Brazil"),
            ("+52", "Mexico"),
            ("+27", "South Africa"),
            ("+1", "USA"),
        ):
            if prefix in compact:
                return name
    raw_url = str(website_url or "").strip().lower()
    if raw_url:
        host = raw_url.split("://")[-1].split("/")[0].split("?")[0].split(":")[0]
        for tld, name in (
            (".co.in", "India"),
            (".in", "India"),
            (".co.uk", "UK"),
            (".uk", "UK"),
            (".com.au", "Australia"),
            (".au", "Australia"),
            (".ca", "Canada"),
            (".ae", "UAE"),
            (".sg", "Singapore"),
            (".de", "Germany"),
            (".fr", "France"),
            (".nl", "Netherlands"),
            (".nz", "New Zealand"),
            (".ie", "Ireland"),
            (".es", "Spain"),
            (".it", "Italy"),
            (".ch", "Switzerland"),
            (".se", "Sweden"),
            (".jp", "Japan"),
            (".br", "Brazil"),
            (".mx", "Mexico"),
            (".za", "South Africa"),
        ):
            if host.endswith(tld):
                return name
    return ""


@dataclass
class LeadsState:
    """Persisted collection of Leads CRM records."""

    leads: list[Lead] = field(default_factory=list)
    _undo_stack: list[tuple[str, Any]] = field(default_factory=list, repr=False)

    def add_lead(self, payload: dict[str, Any]) -> Lead:
        now_iso = datetime.now().isoformat(timespec="seconds")
        lead = Lead.from_dict({**payload, "id": uuid.uuid4().hex[:12], "created_at": now_iso, "updated_at": now_iso})
        if not lead.country:
            lead.country = infer_country(lead.contact_info, lead.website_url)
        if lead.touch_count == 0 and lead.status != "To Call":
            lead.touch_count = 1
        if not lead.activity_log:
            lead.activity_log.append(
                {
                    "at": now_iso,
                    "type": "created",
                    "status": lead.status,
                    "summary": f"Added ({lead.status})",
                }
            )
        after_id = str(payload.get("insert_after_id") or "").strip()
        inserted = False
        if after_id:
            for idx, existing in enumerate(self.leads):
                if existing.id == after_id:
                    if not lead.sort_order:
                        prev_ord = existing.sort_order or float(idx + 1)
                        if idx + 1 < len(self.leads):
                            next_ord = self.leads[idx + 1].sort_order or float(idx + 2)
                            lead.sort_order = (prev_ord + next_ord) / 2.0
                        else:
                            lead.sort_order = prev_ord + 1.0
                    self.leads.insert(idx + 1, lead)
                    inserted = True
                    break
        if not inserted:
            if not lead.sort_order:
                max_ord = max((float(x.sort_order or 0.0) for x in self.leads), default=0.0)
                lead.sort_order = max(max_ord, float(len(self.leads))) + 1.0
            self.leads.append(lead)
        self._undo_stack.append(("add", lead.id))
        return lead

    def update_lead(self, lead_id: str, payload: dict[str, Any]) -> Optional[Lead]:
        for idx, existing in enumerate(self.leads):
            if existing.id == lead_id:
                prev_snapshot = Lead.from_dict(existing.to_dict())
                log_touch = bool(payload.get("log_touch"))
                touch_summary = str(payload.get("touch_summary") or "").strip()
                clean_payload = {k: v for k, v in payload.items() if k not in ("log_touch", "touch_summary")}
                merged = {**existing.to_dict(), **clean_payload, "id": existing.id, "created_at": existing.created_at}
                if "channels" in clean_payload and "channel" not in clean_payload:
                    ch_list = clean_payload["channels"] if isinstance(clean_payload["channels"], list) else []
                    merged["channel"] = ", ".join(str(c).strip() for c in ch_list if str(c).strip()) or "Cold Call"
                elif "channel" in clean_payload and "channels" not in clean_payload:
                    merged["channels"] = [c.strip() for c in str(clean_payload["channel"]).split(",") if c.strip()] or ["Cold Call"]
                now_iso = datetime.now().isoformat(timespec="seconds")
                merged["updated_at"] = now_iso
                updated = Lead.from_dict(merged)
                if not updated.country and ("contact_info" in clean_payload or "website_url" in clean_payload):
                    updated.country = infer_country(updated.contact_info, updated.website_url)
                if updated.status in ("Won", "Lost"):
                    updated.follow_up_date = ""
                    updated.follow_up_time = ""
                status_changed = updated.status != existing.status
                if log_touch or status_changed:
                    if log_touch or updated.status != "To Call":
                        updated.touch_count = min(4, existing.touch_count + 1)
                    summary = touch_summary
                    if not summary:
                        if status_changed:
                            summary = f"Status → {updated.status}"
                            if updated.last_outcome and updated.last_outcome != existing.last_outcome:
                                summary += f" · {updated.last_outcome}"
                        else:
                            summary = "Logged outreach touch"
                    updated.activity_log = (
                        list(existing.activity_log)
                        + [
                            {
                                "at": now_iso,
                                "type": "call" if log_touch else "status",
                                "status": updated.status,
                                "summary": summary,
                            }
                        ]
                    )[-50:]
                self._undo_stack.append(("update", prev_snapshot))
                self.leads[idx] = updated
                return updated
        return None

    def delete_lead(self, lead_id: str) -> bool:
        for idx, item in enumerate(self.leads):
            if item.id == lead_id:
                self._undo_stack.append(("delete", (idx, item)))
                del self.leads[idx]
                return True
        return False

    def undo_last_action(self) -> Optional[tuple[str, Lead]]:
        """Undo the most recent add, update, or delete action."""
        now_iso = datetime.now().isoformat(timespec="seconds")
        while self._undo_stack:
            kind, data = self._undo_stack.pop()
            if kind == "delete":
                idx, item = data
                item.updated_at = now_iso
                insert_at = min(max(0, idx), len(self.leads))
                self.leads.insert(insert_at, item)
                return ("delete", item)
            if kind == "add":
                lead_id = data
                for idx, item in enumerate(self.leads):
                    if item.id == lead_id:
                        del self.leads[idx]
                        return ("add", item)
            if kind == "update":
                prev_lead = data
                prev_lead.updated_at = now_iso
                for idx, item in enumerate(self.leads):
                    if item.id == prev_lead.id:
                        self.leads[idx] = prev_lead
                        return ("update", prev_lead)
        return None

    def undo_delete_lead(self) -> Optional[Lead]:
        undone = self.undo_last_action()
        return undone[1] if undone is not None else None

    def to_dict(self) -> dict[str, Any]:
        return {"leads": [item.to_dict() for item in self.leads]}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> LeadsState:
        raw = data.get("leads", [])
        leads = [Lead.from_dict(x) for x in raw if isinstance(x, dict)]
        return cls(leads=leads)


class LeadsStorage(JsonFileStore[LeadsState]):
    """Atomic JSON persistence for LeadsState."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_leads_path(),
            factory=LeadsState,
            deserializer=LeadsState.from_dict,
            serializer=lambda s: s.to_dict(),
        )


def _follow_up_bucket(follow_up_date: str, status: str, today_str: str) -> str:
    if not follow_up_date or status in ("Won", "Lost"):
        return "none"
    if follow_up_date < today_str:
        return "overdue"
    if follow_up_date == today_str:
        return "today"
    return "upcoming"


def _local_date_str_from_iso(raw: str) -> str:
    """Extract YYYY-MM-DD in local time for timezone-aware ISO timestamps."""
    s = str(raw or "").strip()
    if not s:
        return ""
    if len(s) == 10 and s[4] == "-" and s[7] == "-":
        return s
    try:
        if s.endswith("Z") or ("+" in s[10:] or "-" in s[10:]):
            dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
            return dt.astimezone().date().isoformat()
    except ValueError:
        pass
    if len(s) >= 10 and s[4] == "-" and s[7] == "-":
        return s[:10]
    return ""


def is_lead_added_today(lead: Lead, today_str: str) -> bool:
    """Match CRM dashboard 'Added Today' rule across all sources and timezones."""
    created_day = _local_date_str_from_iso(lead.created_at)
    if created_day:
        return created_day == today_str
    return str(lead.date_contacted or "")[:10] == today_str


def compute_leads_dashboard(state: LeadsState, today: Optional[date] = None) -> dict[str, Any]:
    """Compute CRM KPIs, status counts, and enriched lead rows."""
    today_str = (today or date.today()).isoformat()
    status_counts = {s: 0 for s in LEAD_STATUSES}
    added_today_count = 0
    due_today_count = 0
    overdue_count = 0
    upcoming_count = 0
    contacted_count = 0
    pipeline_value = 0.0
    won_value = 0.0

    enriched: list[dict[str, Any]] = []
    for lead in state.leads:
        status_counts[lead.status] = status_counts.get(lead.status, 0) + 1
        if is_lead_added_today(lead, today_str):
            added_today_count += 1
        if lead.date_contacted or lead.status != "To Call":
            contacted_count += 1
        bucket = _follow_up_bucket(lead.follow_up_date, lead.status, today_str)
        if bucket == "today":
            due_today_count += 1
        elif bucket == "overdue":
            overdue_count += 1
        elif bucket == "upcoming":
            upcoming_count += 1
        if lead.status == "Won":
            won_value += lead.deal_value
        elif lead.status != "Lost":
            pipeline_value += lead.deal_value

        enriched.append({**lead.to_dict(), "follow_up_bucket": bucket})

    return {
        "today_str": today_str,
        "total_leads": len(state.leads),
        "added_today_count": added_today_count,
        "to_call_count": status_counts.get("To Call", 0),
        "contacted_count": contacted_count,
        "due_today_count": due_today_count,
        "overdue_count": overdue_count,
        "upcoming_count": upcoming_count,
        "booked_count": status_counts.get("Booked", 0),
        "won_count": status_counts.get("Won", 0),
        "pipeline_value": pipeline_value,
        "won_value": won_value,
        "status_counts": status_counts,
        "can_undo_delete": len(state._undo_stack) > 0,
        "undo_count": len(state._undo_stack),
        "leads": enriched,
    }


def export_leads_csv(state: LeadsState, lead_ids: Optional[list[str]] = None) -> str:
    """Export leads (or a filtered subset by id) as a CSV string."""
    buf = io.StringIO()
    fields = [
        "brand_name",
        "contact_name",
        "website_url",
        "niche",
        "channel",
        "contact_info",
        "country",
        "date_contacted",
        "problem_found",
        "status",
        "touch_count",
        "follow_up_date",
        "deal_value",
        "last_outcome",
        "notes",
    ]
    writer = csv.DictWriter(buf, fieldnames=fields)
    writer.writeheader()
    id_set = set(str(x) for x in lead_ids) if lead_ids is not None else None
    for lead in state.leads:
        if id_set is not None and lead.id not in id_set:
            continue
        row = lead.to_dict()
        writer.writerow({k: row.get(k, "") for k in fields})
    return buf.getvalue()
