from __future__ import annotations

import hashlib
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
    "follow_up_time",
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
    cfg: dict[str, str] = {"url": url, "key": key}
    email = str(data.get("email") or "").strip()
    password = str(data.get("password") or "")
    if email and password:
        cfg["email"] = email
        cfg["password"] = password
    return cfg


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
        self.session_path = self.config_path.parent / "supabase_session.json"
        self.on_local_updated = on_local_updated
        self.on_status_changed = on_status_changed
        self._lock = threading.Lock()
        self._auth_lock = threading.Lock()
        self._session: dict[str, Any] = {}
        self._load_session()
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
        self._last_watermark = ""
        self._last_full_pull_at = 0.0
        self._state_watermark = ""
        self._state_hashes: dict[str, str] = {}
        self._state_sync_busy = False
        self._state_last_synced_ms = 0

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
                "os_last_synced_ms": self._state_last_synced_ms,
                "error": self._last_error if configured else "",
                "pending_count": pending,
            }

    def is_configured(self) -> bool:
        return load_supabase_config(self.config_path) is not None

    def _load_session(self) -> None:
        if not self.session_path.exists():
            return
        try:
            raw = json.loads(self.session_path.read_text(encoding="utf-8"))
        except Exception:
            return
        if isinstance(raw, dict):
            self._session = raw

    def _save_session(self, session: dict[str, Any]) -> None:
        self._session = dict(session)
        try:
            self.session_path.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = self.session_path.with_suffix(self.session_path.suffix + ".tmp")
            tmp_path.write_text(json.dumps(self._session, indent=2), encoding="utf-8")
            try:
                tmp_path.chmod(0o600)
            except Exception:
                pass
            tmp_path.replace(self.session_path)
        except Exception:
            pass

    def _auth_token_request(self, cfg: dict[str, str], grant_type: str, payload: dict[str, str]) -> Optional[dict[str, Any]]:
        url = f"{cfg['url']}/auth/v1/token?grant_type={urllib.parse.quote(grant_type)}"
        data = json.dumps(payload).encode("utf-8")
        headers = {
            "apikey": cfg["key"],
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        req = urllib.request.Request(url, data=data, method="POST", headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = resp.read().decode("utf-8")
                body = json.loads(raw) if raw else None
        except Exception:
            return None
        if not isinstance(body, dict) or not body.get("access_token"):
            return None
        expires_in = int(body.get("expires_in") or 3600)
        return {
            "access_token": str(body["access_token"]),
            "refresh_token": str(body.get("refresh_token") or ""),
            "expires_at": int(time.time()) + expires_in,
            "email": str((body.get("user") or {}).get("email") or cfg.get("email") or ""),
        }

    def _get_bearer_token(self, cfg: dict[str, str], force_refresh: bool = False) -> str:
        """Return JWT access token when auth credentials are configured, else API key."""
        has_creds = bool(cfg.get("email") and cfg.get("password"))
        with self._auth_lock:
            now = int(time.time())
            tok = str(self._session.get("access_token") or "")
            exp = int(self._session.get("expires_at") or 0)
            ref = str(self._session.get("refresh_token") or "")
            if not force_refresh and tok and exp > now + 60:
                return tok
            if ref:
                refreshed = self._auth_token_request(cfg, "refresh_token", {"refresh_token": ref})
                if refreshed:
                    self._save_session(refreshed)
                    return refreshed["access_token"]
            if has_creds:
                signed_in = self._auth_token_request(
                    cfg,
                    "password",
                    {"email": cfg["email"], "password": cfg["password"]},
                )
                if signed_in:
                    self._save_session(signed_in)
                    return signed_in["access_token"]
                return ""
            return cfg["key"]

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
        for attempt in range(2):
            bearer = self._get_bearer_token(cfg, force_refresh=(attempt == 1))
            if not bearer:
                return 401, "Supabase auth failed"
            headers = {
                "apikey": cfg["key"],
                "Authorization": f"Bearer {bearer}",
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
                if err.code == 401 and attempt == 0 and (cfg.get("email") or self._session.get("refresh_token")):
                    continue
                raw = err.read().decode("utf-8", errors="ignore")
                return err.code, raw
            except Exception:
                return 0, None
        return 401, "Supabase auth failed"

    def _update_watermark(self, rows: list[dict[str, Any]]) -> None:
        best = self._last_watermark
        for r in rows:
            ts = str(r.get("updated_at") or "").strip()
            if ts and ts > best:
                best = ts
        self._last_watermark = best

    def pull_all(self, force_full: bool = False) -> bool:
        if not self.is_configured():
            return False
        self._begin_sync()
        ok = False
        err = ""
        try:
            with self._lock:
                flush_ok, flush_err = self._flush_pending_locked()
                now_mono = time.time()
                do_delta = (
                    not force_full
                    and bool(self._last_watermark)
                    and (now_mono - self._last_full_pull_at) < 900.0
                )
                if do_delta:
                    q_wm = urllib.parse.quote(self._last_watermark, safe=":-.TZ")
                    status, delta_rows = self._request(
                        "GET",
                        f"/rest/v1/leads?select=*&updated_at=gt.{q_wm}&order=updated_at.asc",
                    )
                    if status != 200 or not isinstance(delta_rows, list):
                        err = f"HTTP {status}" if status else "Network error"
                        return False
                    if delta_rows:
                        self._update_watermark(delta_rows)
                        by_id = {l.id: l.to_dict() for l in self.controller.leads_state.leads}
                        for r in delta_rows:
                            rid = str(r.get("id") or "")
                            if rid:
                                by_id[rid] = r
                        merged_base = sorted(
                            by_id.values(),
                            key=lambda r: (float(r.get("sort_order") or 0.0), str(r.get("created_at") or "")),
                        )
                        merged_rows = self._merge_pending_with_remote(merged_base)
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
                else:
                    status, rows = self._request(
                        "GET",
                        "/rest/v1/leads?select=*&order=sort_order.asc,created_at.asc",
                    )
                    if status != 200 or not isinstance(rows, list):
                        err = f"HTTP {status}" if status else "Network error"
                        return False
                    self._last_full_pull_at = now_mono
                    self._update_watermark(rows)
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

    def _state_file_map(self) -> dict[str, Path]:
        base = Path.home() / ".local" / "share" / "goal-countdown-app"
        return {
            "goal": base / "data.json",
            "net_worth": base / "net_worth.json",
            "habits": base / "habits.json",
            "focus": base / "focus.json",
            "scripts": base / "scripts.json",
        }

    def _get_user_id_from_session(self, cfg: dict[str, str]) -> str:
        user = self._session.get("user") if isinstance(self._session, dict) else None
        if isinstance(user, dict) and user.get("id"):
            return str(user["id"])
        bearer = self._get_bearer_token(cfg)
        if not bearer:
            return ""
        parts = bearer.split(".")
        if len(parts) < 2:
            return ""
        try:
            import base64
            pad = parts[1] + "=" * (-len(parts[1]) % 4)
            claims = json.loads(base64.urlsafe_b64decode(pad.encode("utf-8")).decode("utf-8"))
            return str(claims.get("sub") or "")
        except Exception:
            return ""

    def sync_modules_once(self) -> bool:
        if not self.is_configured() or self._state_sync_busy:
            return False
        self._state_sync_busy = True
        changed_local = False
        try:
            cfg = load_supabase_config(self.config_path)
            if not cfg:
                return False
            uid = self._get_user_id_from_session(cfg)
            if not uid:
                return False

            # 1. Delta pull changed modules only (returns [] ~2 bytes when nothing changed)
            if self._state_watermark:
                q_wm = urllib.parse.quote(self._state_watermark, safe=":-.TZ")
                st, rows = self._request(
                    "GET",
                    f"/rest/v1/northstar_state?select=module,payload,updated_at&updated_at=gt.{q_wm}",
                )
            else:
                st, rows = self._request(
                    "GET",
                    "/rest/v1/northstar_state?select=module,payload,updated_at",
                )
            if st == 404:
                return False  # Table not created yet — silent no-op
            file_map = self._state_file_map()
            remote_mods: set[str] = set()
            if 200 <= st < 300 and isinstance(rows, list):
                for row in rows:
                    mod = str(row.get("module") or "").strip()
                    ts = str(row.get("updated_at") or "").strip()
                    if ts and ts > self._state_watermark:
                        self._state_watermark = ts
                    if mod not in file_map or not isinstance(row.get("payload"), dict):
                        continue
                    remote_mods.add(mod)
                    raw_remote = json.dumps(row["payload"], indent=2, sort_keys=False)
                    h_remote = hashlib.sha256(
                        json.dumps(row["payload"], sort_keys=True, separators=(",", ":")).encode("utf-8")
                    ).hexdigest()
                    path = file_map[mod]
                    if self._state_hashes.get(mod) and self._state_hashes.get(mod) != h_remote:
                        # Remote updated by phone — write locally & trigger UI refresh
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.write_text(raw_remote, encoding="utf-8")
                        self._state_hashes[mod] = h_remote
                        changed_local = True
                    elif not self._state_hashes.get(mod):
                        # First sync after desktop launch: compare remote updated_at vs local file mtime
                        if path.exists():
                            try:
                                loc_obj = json.loads(path.read_text(encoding="utf-8"))
                                h_local = hashlib.sha256(
                                    json.dumps(loc_obj, sort_keys=True, separators=(",", ":")).encode("utf-8")
                                ).hexdigest()
                                self._state_hashes[mod] = h_remote
                                if h_local == h_remote:
                                    continue
                                remote_epoch = 0.0
                                if ts:
                                    try:
                                        iso_norm = ts.replace("Z", "+00:00")
                                        dt = datetime.fromisoformat(iso_norm)
                                        remote_epoch = dt.timestamp()
                                    except Exception:
                                        remote_epoch = 0.0
                                local_mtime = path.stat().st_mtime
                                # If remote (e.g. phone edit) is newer than local file, ALWAYS pull it
                                if not loc_obj or remote_epoch > local_mtime:
                                    path.write_text(raw_remote, encoding="utf-8")
                                    changed_local = True
                            except Exception:
                                self._state_hashes[mod] = h_remote
                        else:
                            path.parent.mkdir(parents=True, exist_ok=True)
                            path.write_text(raw_remote, encoding="utf-8")
                            self._state_hashes[mod] = h_remote
                            changed_local = True

            # 2. Push ONLY modules whose local SHA-256 hash changed since last sync
            for mod, path in file_map.items():
                if not path.exists():
                    continue
                try:
                    loc_obj = json.loads(path.read_text(encoding="utf-8"))
                except Exception:
                    continue
                if not isinstance(loc_obj, dict):
                    continue
                h_local = hashlib.sha256(
                    json.dumps(loc_obj, sort_keys=True, separators=(",", ":")).encode("utf-8")
                ).hexdigest()
                if self._state_hashes.get(mod) == h_local:
                    continue
                pst, pres = self._request(
                    "POST",
                    "/rest/v1/northstar_state?on_conflict=user_id,module&select=updated_at",
                    {
                        "user_id": uid,
                        "module": mod,
                        "payload": loc_obj,
                    },
                    extra_headers={"Prefer": "resolution=merge-duplicates,return=representation"},
                )
                if 200 <= pst < 300:
                    self._state_hashes[mod] = h_local
                    if isinstance(pres, list) and pres:
                        ts = str(pres[0].get("updated_at") or "").strip()
                        if ts and ts > self._state_watermark:
                            self._state_watermark = ts
            self._state_last_synced_ms = int(time.time() * 1000)
            if changed_local and self.on_local_updated:
                self.on_local_updated()
            self._notify_status()
            return True
        finally:
            self._state_sync_busy = False

    def sync_modules_async(self) -> None:
        if not self.is_configured():
            return
        threading.Thread(target=self.sync_modules_once, daemon=True, name="sb-state-sync").start()

    def push_delete_async(self, lead_id: str) -> None:
        if not self.is_configured():
            return
        queued = self._queue_delete(lead_id)
        if queued is None:
            return
        lid, rev = queued
        threading.Thread(target=self._delete_queued, args=(lid, rev), daemon=True, name="sb-delete").start()

    def send_phone_push(
        self,
        title: str,
        body: str,
        url: str = "./",
        lead_id: str = "",
        brand: str = "",
        name: str = "",
        phone: str = "",
    ) -> tuple[bool, str]:
        if not self.is_configured():
            return False, "Supabase sync is not configured."
        bc_ok = False
        bc_status, _bc_data = self._request(
            "POST",
            "/realtime/v1/api/broadcast",
            {
                "messages": [
                    {
                        "topic": "northstar-dial",
                        "event": "dial_handoff",
                        "payload": {
                            "lead_id": str(lead_id or ""),
                            "brand": str(brand or "").strip(),
                            "name": str(name or "").strip(),
                            "phone": str(phone or "").strip(),
                            "title": str(title or "Northstar CRM").strip(),
                            "body": str(body or "").strip(),
                            "ts": int(time.time() * 1000),
                        },
                    }
                ]
            },
        )
        if 200 <= bc_status < 300:
            bc_ok = True

        status, data = self._request(
            "POST",
            "/functions/v1/send-push",
            {
                "mode": "custom",
                "title": str(title or "Northstar CRM").strip(),
                "body": str(body or "").strip(),
                "url": str(url or "./").strip(),
                "lead_id": str(lead_id or "").strip(),
            },
        )
        wp_sent = 0
        if 200 <= status < 300 and isinstance(data, dict):
            try:
                wp_sent = int(data.get("sent", 0) or 0)
            except (TypeError, ValueError):
                wp_sent = 0

        if bc_ok or wp_sent > 0:
            return True, "Sent to phone!"
        detail = str(data or "").strip()
        if len(detail) > 120:
            detail = detail[:120] + "…"
        return False, f"Push failed ({status or bc_status}): {detail or 'Check Supabase connection'}"
