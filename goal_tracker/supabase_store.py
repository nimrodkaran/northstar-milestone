from __future__ import annotations

import json
import threading
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable, Optional

from goal_tracker.leads import LeadsState

DEFAULT_SUPABASE_CONFIG_PATH = Path.home() / ".config" / "northstar-milestone" / "supabase.json"

LEAD_DB_COLUMNS = (
    "id",
    "brand_name",
    "contact_name",
    "website_url",
    "niche",
    "channel",
    "channels",
    "contact_info",
    "country",
    "date_contacted",
    "problem_found",
    "status",
    "follow_up_date",
    "deal_value",
    "last_outcome",
    "notes",
    "pinned",
    "touch_count",
    "activity_log",
    "sort_order",
    "created_at",
    "updated_at",
)


def load_supabase_config(config_path: Optional[Path] = None) -> Optional[dict[str, str]]:
    path = config_path or DEFAULT_SUPABASE_CONFIG_PATH
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    url = str(data.get("url") or "").strip().rstrip("/")
    key = str(data.get("key") or "").strip()
    if not url or not key:
        return None
    return {"url": url, "key": key}


def lead_to_db_row(lead_dict: dict[str, Any], fallback_sort: float = 0.0) -> dict[str, Any]:
    row = {col: lead_dict.get(col) for col in LEAD_DB_COLUMNS}
    if not row.get("sort_order"):
        row["sort_order"] = float(fallback_sort or 0.0)
    return row


class SupabaseLeadsSync:
    """Direct row-level PostgreSQL/PostgREST client for Northstar CRM leads."""

    def __init__(
        self,
        controller: Any,
        config_path: Optional[Path] = None,
        on_local_updated: Optional[Callable[[], None]] = None,
    ) -> None:
        self.controller = controller
        self.config_path = config_path or DEFAULT_SUPABASE_CONFIG_PATH
        self.on_local_updated = on_local_updated
        self._lock = threading.Lock()

    def is_configured(self) -> bool:
        return load_supabase_config(self.config_path) is not None

    def _request(
        self,
        method: str,
        path_query: str,
        payload: Any = None,
        extra_headers: Optional[dict[str, str]] = None,
    ) -> tuple[int, Any]:
        cfg = load_supabase_config(self.config_path)
        if not cfg:
            return 0, None
        url = f"{cfg['url']}{path_query}"
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {
            "apikey": cfg["key"],
            "Authorization": f"Bearer {cfg['key']}",
            "Accept": "application/json",
            **({"Content-Type": "application/json"} if data is not None else {}),
            **(extra_headers or {}),
        }
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8", errors="ignore")
            return err.code, raw
        except Exception:
            return 0, None

    def pull_all(self) -> bool:
        if not self.is_configured():
            return False
        with self._lock:
            status, rows = self._request(
                "GET",
                "/rest/v1/leads?select=*&order=sort_order.asc,created_at.asc",
            )
            if status != 200 or not isinstance(rows, list):
                return False
            local_dicts = [l.to_dict() for l in self.controller.leads_state.leads]
            new_state = LeadsState.from_dict({"leads": rows})
            new_dicts = [l.to_dict() for l in new_state.leads]
            if json.dumps(local_dicts, sort_keys=True) != json.dumps(new_dicts, sort_keys=True):
                self.controller.leads_state = new_state
                self.controller.leads_storage.save(self.controller.leads_state)
                if self.on_local_updated is not None:
                    try:
                        self.on_local_updated()
                    except Exception:
                        pass
            return True

    def upsert_many(self, leads: list[dict[str, Any]]) -> bool:
        if not self.is_configured() or not leads:
            return False
        rows = [lead_to_db_row(item, idx + 1) for idx, item in enumerate(leads)]
        with self._lock:
            status, _ = self._request(
                "POST",
                "/rest/v1/leads?on_conflict=id",
                payload=rows,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
            return status in (200, 201, 204)

    def upsert_lead(self, lead_dict: dict[str, Any]) -> bool:
        if not self.is_configured():
            return False
        row = lead_to_db_row(lead_dict, lead_dict.get("sort_order") or 0.0)
        with self._lock:
            status, _ = self._request(
                "POST",
                "/rest/v1/leads?on_conflict=id",
                payload=row,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
            return status in (200, 201, 204)

    def delete_lead(self, lead_id: str) -> bool:
        if not self.is_configured() or not lead_id:
            return False
        q = urllib.parse.quote(str(lead_id), safe="")
        with self._lock:
            status, _ = self._request("DELETE", f"/rest/v1/leads?id=eq.{q}")
            return status in (200, 204)

    def pull_async(self) -> None:
        if not self.is_configured():
            return
        threading.Thread(target=self.pull_all, daemon=True, name="sb-pull").start()

    def push_upsert_async(self, lead_dict: dict[str, Any]) -> None:
        if not self.is_configured():
            return
        threading.Thread(target=self.upsert_lead, args=(dict(lead_dict),), daemon=True, name="sb-upsert").start()

    def push_delete_async(self, lead_id: str) -> None:
        if not self.is_configured():
            return
        threading.Thread(target=self.delete_lead, args=(str(lead_id),), daemon=True, name="sb-delete").start()
