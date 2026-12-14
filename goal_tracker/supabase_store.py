from __future__ import annotations

import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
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
        on_status_changed: Optional[Callable[[], None]] = None,
    ) -> None:
        self.controller = controller
        self.config_path = config_path or DEFAULT_SUPABASE_CONFIG_PATH
        self.on_local_updated = on_local_updated
        self.on_status_changed = on_status_changed
        self._lock = threading.Lock()
        self._status_lock = threading.Lock()
        self._active_ops = 0
        self._last_status = "idle" if self.is_configured() else "unconfigured"
        self._last_synced_ms = 0
        self._last_synced_iso = ""
        self._last_error = ""

    def _notify_status(self) -> None:
        if self.on_status_changed is not None:
            try:
                self.on_status_changed()
            except Exception:
                pass

    def _begin_sync(self) -> None:
        with self._status_lock:
            self._active_ops += 1
            self._last_status = "syncing"
        self._notify_status()

    def _finish_sync(self, ok: bool, error: str = "") -> None:
        with self._status_lock:
            self._active_ops = max(0, self._active_ops - 1)
            if ok:
                self._last_synced_ms = int(time.time() * 1000)
                self._last_synced_iso = datetime.now(timezone.utc).isoformat()
                self._last_error = ""
                self._last_status = "syncing" if self._active_ops > 0 else "synced"
            else:
                self._last_error = error or "Sync failed"
                self._last_status = "syncing" if self._active_ops > 0 else "error"
        self._notify_status()

    def get_status(self) -> dict[str, Any]:
        configured = self.is_configured()
        with self._status_lock:
            return {
                "configured": configured,
                "provider": "supabase" if configured else "local",
                "state": self._last_status if configured else "unconfigured",
                "last_synced_ms": self._last_synced_ms,
                "last_synced_at": self._last_synced_iso,
                "error": self._last_error if configured else "",
            }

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
        self._begin_sync()
        ok = False
        err = ""
        try:
            with self._lock:
                status, rows = self._request(
                    "GET",
                    "/rest/v1/leads?select=*&order=sort_order.asc,created_at.asc",
                )
                if status != 200 or not isinstance(rows, list):
                    err = f"HTTP {status}" if status else "Network error"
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
                ok = True
                return True
        except Exception as exc:
            err = str(exc) or "Sync error"
            return False
        finally:
            self._finish_sync(ok, err)

    def upsert_many(self, leads: list[dict[str, Any]]) -> bool:
        if not self.is_configured() or not leads:
            return False
        rows = [lead_to_db_row(item, idx + 1) for idx, item in enumerate(leads)]
        self._begin_sync()
        ok = False
        err = ""
        try:
            with self._lock:
                status, _ = self._request(
                    "POST",
                    "/rest/v1/leads?on_conflict=id",
                    payload=rows,
                    extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
                )
                ok = status in (200, 201, 204)
                if not ok:
                    err = f"HTTP {status}" if status else "Network error"
                return ok
        except Exception as exc:
            err = str(exc) or "Sync error"
            return False
        finally:
            self._finish_sync(ok, err)

    def upsert_lead(self, lead_dict: dict[str, Any]) -> bool:
        if not self.is_configured():
            return False
        row = lead_to_db_row(lead_dict, lead_dict.get("sort_order") or 0.0)
        self._begin_sync()
        ok = False
        err = ""
        try:
            with self._lock:
                status, _ = self._request(
                    "POST",
                    "/rest/v1/leads?on_conflict=id",
                    payload=row,
                    extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
                )
                ok = status in (200, 201, 204)
                if not ok:
                    err = f"HTTP {status}" if status else "Network error"
                return ok
        except Exception as exc:
            err = str(exc) or "Sync error"
            return False
        finally:
            self._finish_sync(ok, err)

    def delete_lead(self, lead_id: str) -> bool:
        if not self.is_configured() or not lead_id:
            return False
        q = urllib.parse.quote(str(lead_id), safe="")
        self._begin_sync()
        ok = False
        err = ""
        try:
            with self._lock:
                status, _ = self._request("DELETE", f"/rest/v1/leads?id=eq.{q}")
                ok = status in (200, 204)
                if not ok:
                    err = f"HTTP {status}" if status else "Network error"
                return ok
        except Exception as exc:
            err = str(exc) or "Sync error"
            return False
        finally:
            self._finish_sync(ok, err)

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
