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
        pending_path: Optional[Path] = None,
        on_local_updated: Optional[Callable[[], None]] = None,
        on_status_changed: Optional[Callable[[], None]] = None,
    ) -> None:
        self.controller = controller
        self.config_path = config_path or DEFAULT_SUPABASE_CONFIG_PATH
        self.pending_path = pending_path or (self.config_path.parent / "supabase_pending.json")
        self.on_local_updated = on_local_updated
        self.on_status_changed = on_status_changed
        self._lock = threading.Lock()
        self._status_lock = threading.Lock()
        self._pending_lock = threading.Lock()
        self._pending_upserts: dict[str, dict[str, Any]] = {}
        self._pending_deletes: set[str] = set()
        self._pending_rev: dict[str, int] = {}
        self._load_pending()
        self._active_ops = 0
        self._last_status = "idle" if self.is_configured() else "unconfigured"
        self._last_synced_ms = 0
        self._last_synced_iso = ""
        self._last_error = ""

    def _load_pending(self) -> None:
        if not self.pending_path.exists():
            return
        try:
            raw = json.loads(self.pending_path.read_text(encoding="utf-8"))
        except Exception:
            return
        if not isinstance(raw, dict):
            return
        upserts = raw.get("upserts")
        deletes = raw.get("deletes")
        with self._pending_lock:
            if isinstance(upserts, dict):
                for lid, data in upserts.items():
                    key = str(lid or "").strip()
                    if key and isinstance(data, dict):
                        self._pending_upserts[key] = dict(data)
                        self._pending_rev[key] = 1
            if isinstance(deletes, list):
                for lid in deletes:
                    key = str(lid or "").strip()
                    if key:
                        self._pending_upserts.pop(key, None)
                        self._pending_deletes.add(key)
                        self._pending_rev[key] = 1

    def _save_pending_locked(self) -> None:
        """Persist queued upserts/deletes to disk (caller must hold self._pending_lock)."""
        try:
            if not self._pending_upserts and not self._pending_deletes:
                if self.pending_path.exists():
                    self.pending_path.unlink()
                return
            self.pending_path.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "upserts": self._pending_upserts,
                "deletes": sorted(self._pending_deletes),
            }
            tmp_path = self.pending_path.with_suffix(self.pending_path.suffix + ".tmp")
            tmp_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            tmp_path.replace(self.pending_path)
        except Exception:
            pass

    def _queue_upsert(self, lead_dict: dict[str, Any]) -> Optional[tuple[str, int]]:
        lead_id = str(lead_dict.get("id") or "").strip()
        if not lead_id:
            return None
        with self._pending_lock:
            self._pending_deletes.discard(lead_id)
            self._pending_upserts[lead_id] = dict(lead_dict)
            rev = self._pending_rev.get(lead_id, 0) + 1
            self._pending_rev[lead_id] = rev
            self._save_pending_locked()
            return lead_id, rev

    def _queue_delete(self, lead_id: str) -> Optional[tuple[str, int]]:
        lid = str(lead_id or "").strip()
        if not lid:
            return None
        with self._pending_lock:
            self._pending_upserts.pop(lid, None)
            self._pending_deletes.add(lid)
            rev = self._pending_rev.get(lid, 0) + 1
            self._pending_rev[lid] = rev
            self._save_pending_locked()
            return lid, rev

    def _clear_pending_upsert(self, lead_id: str, rev: int) -> None:
        with self._pending_lock:
            if self._pending_rev.get(lead_id) == rev:
                self._pending_upserts.pop(lead_id, None)
                self._save_pending_locked()

    def _clear_pending_delete(self, lead_id: str, rev: int) -> None:
        with self._pending_lock:
            if self._pending_rev.get(lead_id) == rev:
                self._pending_deletes.discard(lead_id)
                self._save_pending_locked()

    def _pending_snapshot(self) -> tuple[list[tuple[str, int, dict[str, Any]]], list[tuple[str, int]]]:
        with self._pending_lock:
            upserts = [
                (lid, self._pending_rev.get(lid, 0), dict(data))
                for lid, data in self._pending_upserts.items()
            ]
            deletes = [
                (lid, self._pending_rev.get(lid, 0))
                for lid in self._pending_deletes
            ]
            return upserts, deletes

    def _pending_count(self) -> int:
        with self._pending_lock:
            return len(self._pending_upserts) + len(self._pending_deletes)

    def _flush_pending_locked(self) -> tuple[bool, str]:
        """Retry queued local upserts/deletes while self._lock is held."""
        upserts, deletes = self._pending_snapshot()
        all_ok = True
        last_err = ""
        for lead_id, rev, data in upserts:
            row = lead_to_db_row(data, data.get("sort_order") or 0.0)
            status, _ = self._request(
                "POST",
                "/rest/v1/leads?on_conflict=id",
                payload=row,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
            if status in (200, 201, 204):
                self._clear_pending_upsert(lead_id, rev)
            else:
                all_ok = False
                last_err = f"HTTP {status}" if status else "Network error"
        for lead_id, rev in deletes:
            q = urllib.parse.quote(str(lead_id), safe="")
            status, _ = self._request("DELETE", f"/rest/v1/leads?id=eq.{q}")
            if status in (200, 204):
                self._clear_pending_delete(lead_id, rev)
            else:
                all_ok = False
                last_err = f"HTTP {status}" if status else "Network error"
        return all_ok, last_err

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
        pending = self._pending_count() if configured else 0
        with self._status_lock:
            return {
                "configured": configured,
                "provider": "supabase" if configured else "local",
                "state": self._last_status if configured else "unconfigured",
                "last_synced_ms": self._last_synced_ms,
                "last_synced_at": self._last_synced_iso,
                "error": self._last_error if configured else "",
                "pending_count": pending,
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
                flush_ok, flush_err = self._flush_pending_locked()
                status, rows = self._request(
                    "GET",
                    "/rest/v1/leads?select=*&order=sort_order.asc,created_at.asc",
                )
                if status != 200 or not isinstance(rows, list):
                    err = f"HTTP {status}" if status else "Network error"
                    return False
                merged_rows = self._merge_pending_with_remote(rows)
                local_dicts = [l.to_dict() for l in self.controller.leads_state.leads]
                new_state = LeadsState.from_dict({"leads": merged_rows})
                new_dicts = [l.to_dict() for l in new_state.leads]
                if json.dumps(local_dicts, sort_keys=True) != json.dumps(new_dicts, sort_keys=True):
                    self.controller.leads_state = new_state
                    self.controller.leads_storage.save(self.controller.leads_state)
                    if self.on_local_updated is not None:
                        try:
                            self.on_local_updated()
                        except Exception:
                            pass
                if not flush_ok:
                    ok = False
                    err = flush_err or "Pending upload failed"
                    return False
                ok = True
                return True
        except Exception as exc:
            err = str(exc) or "Sync error"
            return False
        finally:
            self._finish_sync(ok, err)

    def _merge_pending_with_remote(self, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Protect unpushed local adds/edits/deletes from being wiped by a pull."""
        with self._pending_lock:
            pending_upserts = {lid: dict(data) for lid, data in self._pending_upserts.items()}
            pending_deletes = set(self._pending_deletes)
        if not pending_upserts and not pending_deletes:
            return rows
        merged: list[dict[str, Any]] = []
        seen_ids: set[str] = set()
        for row in rows:
            rid = str(row.get("id") or "")
            if rid in pending_deletes:
                continue
            if rid in pending_upserts:
                merged.append(pending_upserts[rid])
                seen_ids.add(rid)
            else:
                merged.append(row)
                if rid:
                    seen_ids.add(rid)
        extras = [data for lid, data in pending_upserts.items() if lid not in seen_ids]
        if extras:
            merged.extend(extras)
            merged.sort(key=lambda r: (float(r.get("sort_order") or 0.0), str(r.get("created_at") or "")))
        return merged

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

    def _upsert_queued(self, lead_id: str, rev: int, fallback: dict[str, Any]) -> bool:
        if not self.is_configured():
            return False
        with self._pending_lock:
            current = self._pending_upserts.get(lead_id)
            cur_rev = self._pending_rev.get(lead_id, 0)
            if current is None:
                # Already pushed or superseded by a delete.
                return True
            data = dict(current)
            target_rev = cur_rev
        row = lead_to_db_row(data, data.get("sort_order") or 0.0)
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
                if ok:
                    self._clear_pending_upsert(lead_id, target_rev)
                else:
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
        queued = self._queue_upsert(lead_dict)
        if queued is not None:
            lead_id, rev = queued
            return self._upsert_queued(lead_id, rev, lead_dict)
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

    def _delete_queued(self, lead_id: str, rev: int) -> bool:
        if not self.is_configured() or not lead_id:
            return False
        with self._pending_lock:
            if lead_id not in self._pending_deletes:
                return True
            target_rev = self._pending_rev.get(lead_id, rev)
        q = urllib.parse.quote(str(lead_id), safe="")
        self._begin_sync()
        ok = False
        err = ""
        try:
            with self._lock:
                status, _ = self._request("DELETE", f"/rest/v1/leads?id=eq.{q}")
                ok = status in (200, 204)
                if ok:
                    self._clear_pending_delete(lead_id, target_rev)
                else:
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
        queued = self._queue_delete(lead_id)
        if queued is None:
            return False
        lid, rev = queued
        return self._delete_queued(lid, rev)

    def pull_async(self) -> None:
        if not self.is_configured():
            return
        threading.Thread(target=self.pull_all, daemon=True, name="sb-pull").start()

    def push_upsert_async(self, lead_dict: dict[str, Any]) -> None:
        if not self.is_configured():
            return
        queued = self._queue_upsert(lead_dict)
        if queued is None:
            threading.Thread(target=self.upsert_lead, args=(dict(lead_dict),), daemon=True, name="sb-upsert").start()
            return
        lead_id, rev = queued
        threading.Thread(
            target=self._upsert_queued,
            args=(lead_id, rev, dict(lead_dict)),
            daemon=True,
            name="sb-upsert",
        ).start()

    def push_delete_async(self, lead_id: str) -> None:
        if not self.is_configured():
            return
        queued = self._queue_delete(lead_id)
        if queued is None:
            return
        lid, rev = queued
        threading.Thread(target=self._delete_queued, args=(lid, rev), daemon=True, name="sb-delete").start()
