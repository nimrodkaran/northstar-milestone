from __future__ import annotations

import base64
import json
import threading
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Optional

from goal_tracker.leads import LeadsState

DEFAULT_CLOUD_CONFIG_PATH = Path.home() / ".config" / "northstar-milestone" / "cloud_sync.json"


def load_cloud_config(config_path: Optional[Path] = None) -> Optional[dict[str, str]]:
    path = config_path or DEFAULT_CLOUD_CONFIG_PATH
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    repo = str(data.get("repo") or "").strip()
    token = str(data.get("token") or "").strip()
    file_path = str(data.get("path") or "leads.json").strip().lstrip("/")
    if not repo or not token or not file_path:
        return None
    return {"repo": repo, "token": token, "path": file_path}


def _parse_ts(raw: Any) -> float:
    s = str(raw or "").strip()
    if not s:
        return 0.0
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.astimezone()
        return dt.timestamp()
    except Exception:
        return 0.0


def _lead_freshness(lead: dict[str, Any]) -> tuple[float, int]:
    ts = _parse_ts(lead.get("updated_at") or lead.get("created_at") or "")
    touches = int(lead.get("touch_count") or 0)
    return (ts, touches)


def merge_leads_lists(
    local_leads: list[dict[str, Any]],
    remote_leads: list[dict[str, Any]],
    deleted: Optional[dict[str, str]] = None,
) -> tuple[list[dict[str, Any]], bool, bool]:
    """Merge local and remote lead dicts by id, respecting deletion tombstones."""
    deleted_map = deleted or {}
    by_id: dict[str, dict[str, Any]] = {}
    order: list[str] = []

    def is_deleted(lead: dict[str, Any]) -> bool:
        lid = str(lead.get("id") or "")
        del_ts = _parse_ts(deleted_map.get(lid))
        if del_ts <= 0:
            return False
        lead_ts = _parse_ts(lead.get("updated_at") or lead.get("created_at") or "")
        return del_ts >= lead_ts

    changed_local = False
    for item in local_leads:
        lid = str(item.get("id") or "")
        if not lid:
            continue
        if is_deleted(item):
            changed_local = True
            continue
        by_id[lid] = item
        order.append(lid)

    for item in remote_leads:
        lid = str(item.get("id") or "")
        if not lid or is_deleted(item):
            continue
        if lid not in by_id:
            by_id[lid] = item
            order.insert(0, lid)
            changed_local = True
        else:
            if _lead_freshness(item) > _lead_freshness(by_id[lid]):
                by_id[lid] = item
                changed_local = True

    merged = [by_id[lid] for lid in order if lid in by_id]
    changed_remote = json.dumps(merged, sort_keys=True) != json.dumps(remote_leads, sort_keys=True)
    return merged, changed_local, changed_remote


class CloudCrmSync:
    """Syncs CRM leads to a private GitHub repository via Contents API."""

    def __init__(
        self,
        controller: Any,
        config_path: Optional[Path] = None,
        on_local_updated: Optional[Callable[[], None]] = None,
    ) -> None:
        self.controller = controller
        self.config_path = config_path or DEFAULT_CLOUD_CONFIG_PATH
        self.state_path = self.config_path.with_name("sync_state.json")
        self.on_local_updated = on_local_updated
        self._lock = threading.Lock()

    def _load_sync_state(self) -> tuple[set[str], dict[str, str]]:
        if not self.state_path.exists():
            return set(), {}
        try:
            raw = json.loads(self.state_path.read_text(encoding="utf-8"))
            known = {str(x) for x in (raw.get("known_ids") or []) if x}
            deleted = {str(k): str(v) for k, v in (raw.get("deleted") or {}).items() if k and v}
            return known, deleted
        except Exception:
            return set(), {}

    def _save_sync_state(self, known_ids: set[str], deleted: dict[str, str]) -> None:
        try:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)
            trimmed = dict(sorted(deleted.items(), key=lambda kv: _parse_ts(kv[1]), reverse=True)[:500])
            self.state_path.write_text(
                json.dumps({"known_ids": sorted(known_ids), "deleted": trimmed}, indent=2),
                encoding="utf-8",
            )
        except Exception:
            pass

    def is_configured(self) -> bool:
        return load_cloud_config(self.config_path) is not None

    def _github_request(
        self,
        method: str,
        url: str,
        token: str,
        payload: Optional[dict[str, Any]] = None,
    ) -> tuple[int, dict[str, Any]]:
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        req = urllib.request.Request(
            url,
            data=data,
            method=method,
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github+json",
                "User-Agent": "NorthstarMilestone/1.0",
                **({"Content-Type": "application/json"} if data is not None else {}),
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, (json.loads(raw) if raw else {})
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8", errors="ignore")
            try:
                body = json.loads(raw) if raw else {}
            except Exception:
                body = {"message": raw}
            return err.code, body

    def sync_now(self) -> bool:
        cfg = load_cloud_config(self.config_path)
        if not cfg:
            return False

        with self._lock:
            api_url = f"https://api.github.com/repos/{cfg['repo']}/contents/{cfg['path']}"
            for _attempt in range(2):
                status, body = self._github_request("GET", api_url, cfg["token"])
                sha: Optional[str] = None
                remote_leads: list[dict[str, Any]] = []
                remote_deleted: dict[str, str] = {}

                if status == 200:
                    sha = body.get("sha")
                    b64 = str(body.get("content") or "").replace("\n", "")
                    if b64:
                        try:
                            decoded = json.loads(base64.b64decode(b64).decode("utf-8"))
                            if isinstance(decoded, dict):
                                if isinstance(decoded.get("leads"), list):
                                    remote_leads = decoded["leads"]
                                if isinstance(decoded.get("deleted"), dict):
                                    remote_deleted = {str(k): str(v) for k, v in decoded["deleted"].items() if k and v}
                        except Exception:
                            remote_leads = []
                elif status != 404:
                    return False

                local_leads = [lead.to_dict() for lead in self.controller.leads_state.leads]
                local_ids = {str(l.get("id") or "") for l in local_leads if l.get("id")}
                remote_ids = {str(l.get("id") or "") for l in remote_leads if l.get("id")}
                known_ids, local_deleted = self._load_sync_state()

                now_utc = datetime.now(timezone.utc).isoformat()
                merged_deleted: dict[str, str] = dict(local_deleted)
                for k, v in remote_deleted.items():
                    if _parse_ts(v) > _parse_ts(merged_deleted.get(k)):
                        merged_deleted[k] = v

                # Any previously synced ID missing from either side is treated as a deletion.
                for kid in known_ids:
                    if kid not in local_ids or (status == 200 and kid not in remote_ids):
                        merged_deleted.setdefault(kid, now_utc)

                merged, changed_local, changed_remote = merge_leads_lists(local_leads, remote_leads, merged_deleted)
                new_known = {str(l.get("id") or "") for l in merged if l.get("id")}

                if changed_local:
                    self.controller.leads_state = LeadsState.from_dict({"leads": merged})
                    self.controller.leads_storage.save(self.controller.leads_state)
                    if self.on_local_updated is not None:
                        try:
                            self.on_local_updated()
                        except Exception:
                            pass

                deleted_changed_remote = merged_deleted != remote_deleted
                if changed_remote or deleted_changed_remote or sha is None:
                    content_obj = {
                        "leads": merged,
                        "deleted": dict(sorted(merged_deleted.items(), key=lambda kv: _parse_ts(kv[1]), reverse=True)[:500]),
                        "updated_at": now_utc,
                    }
                    encoded = base64.b64encode(
                        json.dumps(content_obj, indent=2).encode("utf-8")
                    ).decode("ascii")
                    put_payload: dict[str, Any] = {
                        "message": "Sync CRM leads",
                        "content": encoded,
                    }
                    if sha:
                        put_payload["sha"] = sha
                    put_status, _ = self._github_request("PUT", api_url, cfg["token"], put_payload)
                    if put_status == 409:
                        continue
                    if put_status not in (200, 201):
                        return False

                self._save_sync_state(new_known, merged_deleted)
                return True
            return False

    def sync_async(self) -> None:
        if not self.is_configured():
            return
        t = threading.Thread(target=self.sync_now, daemon=True, name="cloud-crm-sync")
        t.start()
