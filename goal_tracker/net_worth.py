from __future__ import annotations

import calendar
from dataclasses import dataclass, field
from datetime import date, datetime
import math
import os
from pathlib import Path
from typing import Any, Optional
import uuid

from goal_tracker.models import GoalState, compute_countdown, format_currency, parse_target_date
from goal_tracker.storage import JsonFileStore, default_data_dir

AVG_DAYS_PER_MONTH = 30.4375

ASSET_CATEGORIES = (
    "Cash",
    "Bank Balances",
    "Stocks",
    "Mutual Funds",
    "Cryptocurrency",
    "Real Estate",
    "Business Equity",
    "Other Investments",
    "Other Valuable Assets",
)

LIABILITY_CATEGORIES = (
    "Credit Card Debt",
    "Personal Loans",
    "Education Loans",
    "Business Loans",
    "Other Outstanding Debts",
)


def default_net_worth_path() -> Path:
    """Return the default JSON path for persisted Net Worth data."""
    override = os.environ.get("GOAL_APP_NET_WORTH_PATH")
    if override:
        return Path(override).expanduser()
    return default_data_dir() / "net_worth.json"


def _normalize_date_str(raw: Optional[str]) -> str:
    if not raw or not str(raw).strip():
        return date.today().isoformat()
    return parse_target_date(str(raw)).isoformat()


def _validate_non_negative_amount(amount: float, field_label: str) -> float:
    if not math.isfinite(amount) or amount < 0:
        raise ValueError(f"{field_label} cannot be negative.")
    return round(float(amount), 2)


@dataclass
class AssetItem:
    """Represents a single tracked asset item in Net Worth."""

    id: str
    name: str
    category: str
    value: float
    description: str = ""
    updated_at: str = field(default_factory=lambda: date.today().isoformat())

    def __post_init__(self) -> None:
        self.name = self.name.strip()
        if not self.name:
            raise ValueError("Asset name cannot be empty.")
        self.category = self.category.strip()
        if self.category not in ASSET_CATEGORIES:
            raise ValueError(f"Asset category must be one of: {', '.join(ASSET_CATEGORIES)}.")
        self.value = _validate_non_negative_amount(float(self.value), "Asset value")
        self.description = self.description.strip()
        self.updated_at = _normalize_date_str(self.updated_at)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "value": self.value,
            "description": self.description,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AssetItem:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            name=str(data["name"]),
            category=str(data["category"]),
            value=float(data["value"]),
            description=str(data.get("description") or ""),
            updated_at=str(data.get("updated_at") or date.today().isoformat()),
        )


@dataclass
class LiabilityItem:
    """Represents a single tracked liability/debt item in Net Worth."""

    id: str
    name: str
    category: str
    amount: float
    description: str = ""
    updated_at: str = field(default_factory=lambda: date.today().isoformat())

    def __post_init__(self) -> None:
        self.name = self.name.strip()
        if not self.name:
            raise ValueError("Liability name cannot be empty.")
        self.category = self.category.strip()
        if self.category not in LIABILITY_CATEGORIES:
            raise ValueError(f"Liability category must be one of: {', '.join(LIABILITY_CATEGORIES)}.")
        self.amount = _validate_non_negative_amount(float(self.amount), "Liability amount")
        self.description = self.description.strip()
        self.updated_at = _normalize_date_str(self.updated_at)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "amount": self.amount,
            "description": self.description,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> LiabilityItem:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            name=str(data["name"]),
            category=str(data["category"]),
            amount=float(data["amount"]),
            description=str(data.get("description") or ""),
            updated_at=str(data.get("updated_at") or date.today().isoformat()),
        )


@dataclass(frozen=True)
class MonthlySnapshot:
    """Immutable historical record of net worth for a reporting calendar month (YYYY-MM)."""

    month_key: str
    snapshot_date: str
    total_assets: float
    total_liabilities: float
    net_worth: float

    def __post_init__(self) -> None:
        parsed_date = parse_target_date(self.snapshot_date)
        expected_key = parsed_date.strftime("%Y-%m")
        if self.month_key != expected_key:
            object.__setattr__(self, "month_key", expected_key)
        object.__setattr__(self, "snapshot_date", parsed_date.isoformat())
        object.__setattr__(self, "total_assets", round(float(self.total_assets), 2))
        object.__setattr__(self, "total_liabilities", round(float(self.total_liabilities), 2))
        object.__setattr__(self, "net_worth", round(float(self.net_worth), 2))

    def to_dict(self) -> dict[str, Any]:
        return {
            "month_key": self.month_key,
            "snapshot_date": self.snapshot_date,
            "total_assets": self.total_assets,
            "total_liabilities": self.total_liabilities,
            "net_worth": self.net_worth,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> MonthlySnapshot:
        snap_date = str(data["snapshot_date"])
        month_key = str(data.get("month_key") or snap_date[:7])
        return cls(
            month_key=month_key,
            snapshot_date=snap_date,
            total_assets=float(data["total_assets"]),
            total_liabilities=float(data["total_liabilities"]),
            net_worth=float(data["net_worth"]),
        )


@dataclass
class NetWorthState:
    """Persistent collection of assets, liabilities, and immutable monthly snapshots."""

    assets: list[AssetItem] = field(default_factory=list)
    liabilities: list[LiabilityItem] = field(default_factory=list)
    snapshots: list[MonthlySnapshot] = field(default_factory=list)
    goal_target: float = 0.0

    @property
    def total_assets(self) -> float:
        return round(sum(item.value for item in self.assets), 2)

    @property
    def total_liabilities(self) -> float:
        return round(sum(item.amount for item in self.liabilities), 2)

    @property
    def net_worth(self) -> float:
        return round(self.total_assets - self.total_liabilities, 2)

    def _ensure_unique_asset(self, name: str, category: str, exclude_id: Optional[str] = None) -> None:
        key = (name.strip().lower(), category.strip().lower())
        for existing in self.assets:
            if exclude_id is not None and existing.id == exclude_id:
                continue
            if (existing.name.lower(), existing.category.lower()) == key:
                raise ValueError(
                    f"Asset '{existing.name}' in {existing.category} already exists — edit the existing record instead."
                )

    def _ensure_unique_liability(self, name: str, category: str, exclude_id: Optional[str] = None) -> None:
        key = (name.strip().lower(), category.strip().lower())
        for existing in self.liabilities:
            if exclude_id is not None and existing.id == exclude_id:
                continue
            if (existing.name.lower(), existing.category.lower()) == key:
                raise ValueError(
                    f"Liability '{existing.name}' in {existing.category} already exists — edit the existing record instead."
                )

    def add_asset(
        self,
        name: str,
        category: str,
        value: float,
        description: str = "",
        updated_at: Optional[str] = None,
    ) -> AssetItem:
        self._ensure_unique_asset(name, category)
        item = AssetItem(
            id=uuid.uuid4().hex[:12],
            name=name,
            category=category,
            value=value,
            description=description,
            updated_at=updated_at or date.today().isoformat(),
        )
        self.assets.append(item)
        return item

    def update_asset(
        self,
        asset_id: str,
        name: str,
        category: str,
        value: float,
        description: str = "",
        updated_at: Optional[str] = None,
    ) -> AssetItem:
        for idx, existing in enumerate(self.assets):
            if existing.id == asset_id:
                self._ensure_unique_asset(name, category, exclude_id=asset_id)
                updated = AssetItem(
                    id=existing.id,
                    name=name,
                    category=category,
                    value=value,
                    description=description,
                    updated_at=updated_at or date.today().isoformat(),
                )
                self.assets[idx] = updated
                return updated
        raise ValueError("Asset not found.")

    def delete_asset(self, asset_id: str) -> bool:
        for idx, existing in enumerate(self.assets):
            if existing.id == asset_id:
                del self.assets[idx]
                return True
        return False

    def add_liability(
        self,
        name: str,
        category: str,
        amount: float,
        description: str = "",
        updated_at: Optional[str] = None,
    ) -> LiabilityItem:
        self._ensure_unique_liability(name, category)
        item = LiabilityItem(
            id=uuid.uuid4().hex[:12],
            name=name,
            category=category,
            amount=amount,
            description=description,
            updated_at=updated_at or date.today().isoformat(),
        )
        self.liabilities.append(item)
        return item

    def update_liability(
        self,
        liability_id: str,
        name: str,
        category: str,
        amount: float,
        description: str = "",
        updated_at: Optional[str] = None,
    ) -> LiabilityItem:
        for idx, existing in enumerate(self.liabilities):
            if existing.id == liability_id:
                self._ensure_unique_liability(name, category, exclude_id=liability_id)
                updated = LiabilityItem(
                    id=existing.id,
                    name=name,
                    category=category,
                    amount=amount,
                    description=description,
                    updated_at=updated_at or date.today().isoformat(),
                )
                self.liabilities[idx] = updated
                return updated
        raise ValueError("Liability not found.")

    def delete_liability(self, liability_id: str) -> bool:
        for idx, existing in enumerate(self.liabilities):
            if existing.id == liability_id:
                del self.liabilities[idx]
                return True
        return False

    def create_snapshot(self, snapshot_date: Optional[date] = None, overwrite: bool = False) -> MonthlySnapshot:
        """Create or update a snapshot for snapshot_date's month."""
        ref_day = snapshot_date or date.today()
        month_key = ref_day.strftime("%Y-%m")
        existing_idx = next((i for i, s in enumerate(self.snapshots) if s.month_key == month_key), None)
        if existing_idx is not None and not overwrite:
            month_name = ref_day.strftime("%B %Y")
            raise ValueError(f"A snapshot for {month_name} has already been recorded.")
        snap = MonthlySnapshot(
            month_key=month_key,
            snapshot_date=ref_day.isoformat(),
            total_assets=self.total_assets,
            total_liabilities=self.total_liabilities,
            net_worth=self.net_worth,
        )
        if existing_idx is not None:
            self.snapshots[existing_idx] = snap
        else:
            self.snapshots.append(snap)
        self.snapshots.sort(key=lambda s: s.month_key)
        return snap

    def deposit_cash(self, amount: float, updated_at: Optional[str] = None) -> AssetItem:
        """Add amount to the primary Cash asset, creating one if none exists."""
        if not math.isfinite(amount) or amount <= 0:
            raise ValueError("Cash deposit amount must be greater than zero.")
        target_day = updated_at or date.today().isoformat()
        cash_assets = [a for a in self.assets if a.category.lower() == "cash"]
        if cash_assets:
            preferred = next((a for a in cash_assets if a.name.strip().lower() == "cash"), cash_assets[0])
            return self.update_asset(
                preferred.id,
                preferred.name,
                preferred.category,
                round(preferred.value + amount, 2),
                description=preferred.description,
                updated_at=target_day,
            )
        return self.add_asset(
            "Cash",
            "Cash",
            round(amount, 2),
            description="Cash on hand & deposits",
            updated_at=target_day,
        )

    def withdraw_cash(
        self,
        amount: float,
        asset_id: str = "",
        updated_at: Optional[str] = None,
    ) -> bool:
        """Subtract a previously deposited cash amount, deleting the asset if it reaches 0."""
        if not math.isfinite(amount) or amount <= 0:
            return False
        target_day = updated_at or date.today().isoformat()
        target: Optional[AssetItem] = None
        if asset_id:
            target = next((a for a in self.assets if a.id == asset_id), None)
        if target is None:
            cash_assets = [a for a in self.assets if a.category.lower() == "cash"]
            if cash_assets:
                target = next((a for a in cash_assets if a.name.strip().lower() == "cash"), cash_assets[0])
        if target is None:
            return False

        remaining = round(target.value - amount, 2)
        if remaining <= 0:
            return self.delete_asset(target.id)
        self.update_asset(
            target.id,
            target.name,
            target.category,
            remaining,
            description=target.description,
            updated_at=target_day,
        )
        return True

    def delete_snapshot(self, month_key: str) -> Optional[MonthlySnapshot]:
        """Remove a recorded monthly snapshot by YYYY-MM key (e.g. to undo a mistake)."""
        cleaned = month_key.strip()
        for idx, existing in enumerate(self.snapshots):
            if existing.month_key == cleaned:
                return self.snapshots.pop(idx)
        return None

    def to_dict(self) -> dict[str, Any]:
        return {
            "assets": [item.to_dict() for item in self.assets],
            "liabilities": [item.to_dict() for item in self.liabilities],
            "snapshots": [snap.to_dict() for snap in self.snapshots],
            "goal_target": self.goal_target,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> NetWorthState:
        assets = [AssetItem.from_dict(item) for item in data.get("assets", [])]
        liabilities = [LiabilityItem.from_dict(item) for item in data.get("liabilities", [])]
        snapshots = [MonthlySnapshot.from_dict(item) for item in data.get("snapshots", [])]
        snapshots.sort(key=lambda s: s.month_key)
        try:
            goal_target = max(0.0, float(data.get("goal_target") or 0.0))
        except (TypeError, ValueError):
            goal_target = 0.0
        return cls(assets=assets, liabilities=liabilities, snapshots=snapshots, goal_target=goal_target)


class NetWorthStorage(JsonFileStore[NetWorthState]):
    """Atomic JSON persistence for NetWorthState."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_net_worth_path(),
            factory=NetWorthState,
            deserializer=NetWorthState.from_dict,
            serializer=lambda s: s.to_dict(),
        )


def _compute_category_breakdown(
    items: list[Any],
    amount_attr: str,
    total_amount: float,
) -> list[dict[str, Any]]:
    totals: dict[str, float] = {}
    counts: dict[str, int] = {}
    for item in items:
        amt = float(getattr(item, amount_attr))
        totals[item.category] = round(totals.get(item.category, 0.0) + amt, 2)
        counts[item.category] = counts.get(item.category, 0) + 1

    rows: list[dict[str, Any]] = []
    for cat, cat_total in sorted(totals.items(), key=lambda pair: (-pair[1], pair[0])):
        share = round((cat_total / total_amount) * 100.0, 1) if total_amount > 0 else 0.0
        rows.append(
            {
                "category": cat,
                "total": cat_total,
                "formatted_total": format_currency(cat_total),
                "share_pct": share,
                "count": counts[cat],
            }
        )
    return rows


def compute_net_worth_dashboard(
    nw_state: NetWorthState,
    goal_state: GoalState,
    now: Optional[datetime] = None,
) -> dict[str, Any]:
    """Compute view-ready Net Worth metrics, goal progress, breakdowns, and snapshot series."""
    ref_now = (now or datetime.now()).replace(tzinfo=None)
    today = ref_now.date()
    current_month_key = today.strftime("%Y-%m")
    days_in_month = calendar.monthrange(today.year, today.month)[1]

    total_assets = nw_state.total_assets
    total_liabilities = nw_state.total_liabilities
    net_worth = nw_state.net_worth
    target_amount = nw_state.goal_target if nw_state.goal_target > 0 else goal_state.target_amount

    remaining = max(0.0, round(target_amount - net_worth, 2))
    percentage = round((net_worth / target_amount) * 100.0, 1) if target_amount > 0 else 0.0
    clamped_fraction = min(1.0, max(0.0, net_worth / target_amount)) if target_amount > 0 else 0.0
    is_goal_reached = net_worth >= target_amount and target_amount > 0

    countdown = compute_countdown(goal_state.target_date, now=ref_now)
    if is_goal_reached:
        per_day = 0.0
    elif countdown.is_expired or countdown.total_seconds < 86400:
        per_day = remaining
    else:
        per_day = remaining / (countdown.total_seconds / 86400.0)

    ordered_assets = sorted(nw_state.assets, key=lambda a: (-a.value, a.name.lower()))
    ordered_liabilities = sorted(nw_state.liabilities, key=lambda d: (-d.amount, d.name.lower()))

    asset_breakdown = _compute_category_breakdown(nw_state.assets, "value", total_assets)
    liability_breakdown = _compute_category_breakdown(nw_state.liabilities, "amount", total_liabilities)

    sorted_snaps = sorted(nw_state.snapshots, key=lambda s: s.month_key)
    has_current_month_snapshot = any(s.month_key == current_month_key for s in sorted_snaps)
    is_end_of_month = today.day >= max(1, days_in_month - 3)
    needs_month_reminder = (not has_current_month_snapshot) and is_end_of_month

    prior_snaps = [s for s in sorted_snaps if s.month_key < current_month_key]
    prev_snap = prior_snaps[-1] if prior_snaps else (sorted_snaps[-2] if len(sorted_snaps) >= 2 else None)

    if prev_snap is not None:
        prev_month_dt = parse_target_date(prev_snap.snapshot_date)
        prev_month_label = prev_month_dt.strftime("%b %Y")
        prev_net_worth = prev_snap.net_worth
        formatted_prev_net_worth = format_currency(prev_net_worth)
        mom_delta = round(net_worth - prev_net_worth, 2)
        formatted_mom_delta = f"{'+' if mom_delta > 0 else ''}{format_currency(mom_delta)}"
        if prev_net_worth != 0:
            mom_pct_val = round((mom_delta / abs(prev_net_worth)) * 100.0, 1)
            mom_pct_label = f"{'+' if mom_pct_val > 0 else ''}{mom_pct_val:.1f}%"
        else:
            mom_pct_label = "N/A"
        mom_direction = "up" if mom_delta > 0 else ("down" if mom_delta < 0 else "flat")
    else:
        prev_month_label = "No prior snapshot"
        prev_net_worth = None
        formatted_prev_net_worth = "—"
        mom_delta = 0.0
        formatted_mom_delta = "—"
        mom_pct_label = "—"
        mom_direction = "none"

    if is_goal_reached:
        projected_label = "Goal reached!"
    elif len(sorted_snaps) >= 2:
        first_dt = parse_target_date(sorted_snaps[0].snapshot_date)
        last_dt = parse_target_date(sorted_snaps[-1].snapshot_date)
        months_elapsed = max(1.0, (last_dt - first_dt).days / AVG_DAYS_PER_MONTH)
        avg_gain = (sorted_snaps[-1].net_worth - sorted_snaps[0].net_worth) / months_elapsed
        if avg_gain > 0:
            months_left = remaining / avg_gain
            if months_left > 1200:
                projected_label = "Projected: >100 yrs"
            else:
                from datetime import timedelta
                proj_dt = today + timedelta(days=int(round(months_left * AVG_DAYS_PER_MONTH)))
                projected_label = f"Projected: {proj_dt.strftime('%b %Y')}"
        else:
            projected_label = "Projected: Flat/negative trend"
    else:
        projected_label = "Projected: Need 2+ snapshots"

    snapshot_items: list[dict[str, Any]] = []
    for idx, snap in enumerate(sorted_snaps):
        snap_dt = parse_target_date(snap.snapshot_date)
        if idx > 0:
            prev_s = sorted_snaps[idx - 1]
            s_delta = round(snap.net_worth - prev_s.net_worth, 2)
            s_delta_fmt = f"{'+' if s_delta > 0 else ''}{format_currency(s_delta)}"
            s_pct = (
                f"{'+' if s_delta > 0 else ''}{(s_delta / abs(prev_s.net_worth)) * 100.0:.1f}%"
                if prev_s.net_worth != 0
                else "N/A"
            )
        else:
            s_delta = 0.0
            s_delta_fmt = "Baseline"
            s_pct = "—"
        snapshot_items.append(
            {
                "month_key": snap.month_key,
                "month_label": snap_dt.strftime("%b %Y"),
                "snapshot_date": snap.snapshot_date,
                "total_assets": snap.total_assets,
                "total_liabilities": snap.total_liabilities,
                "net_worth": snap.net_worth,
                "formatted_assets": format_currency(snap.total_assets),
                "formatted_liabilities": format_currency(snap.total_liabilities),
                "formatted_net_worth": format_currency(snap.net_worth),
                "delta_formatted": s_delta_fmt,
                "delta_pct_label": s_pct,
                "is_positive_delta": s_delta > 0,
                "is_negative_delta": s_delta < 0,
            }
        )

    def _raw_num(val: float) -> str:
        return f"{val:,.0f}" if float(val).is_integer() else f"{val:,.2f}"

    return {
        "asset_categories": list(ASSET_CATEGORIES),
        "liability_categories": list(LIABILITY_CATEGORIES),
        "total_assets": total_assets,
        "total_liabilities": total_liabilities,
        "net_worth": net_worth,
        "is_negative": net_worth < 0,
        "formatted_total_assets": format_currency(total_assets),
        "formatted_total_liabilities": format_currency(total_liabilities),
        "formatted_net_worth": format_currency(net_worth),
        "goal_target": target_amount,
        "custom_goal_target": nw_state.goal_target,
        "projected_label": projected_label,
        "formatted_target": format_currency(target_amount),
        "remaining_amount": remaining,
        "formatted_remaining": format_currency(remaining),
        "percentage": percentage,
        "clamped_fraction": clamped_fraction,
        "is_goal_reached": is_goal_reached,
        "formatted_per_day": format_currency(round(per_day, 2)),
        "formatted_per_week": format_currency(round(per_day * 7.0, 2)),
        "formatted_per_month": format_currency(round(per_day * AVG_DAYS_PER_MONTH, 2)),
        "assets": [
            {
                "id": a.id,
                "name": a.name,
                "category": a.category,
                "value": a.value,
                "raw_value": _raw_num(a.value),
                "formatted_value": format_currency(a.value),
                "description": a.description,
                "updated_at": a.updated_at,
            }
            for a in ordered_assets
        ],
        "liabilities": [
            {
                "id": d.id,
                "name": d.name,
                "category": d.category,
                "amount": d.amount,
                "raw_amount": _raw_num(d.amount),
                "formatted_amount": format_currency(d.amount),
                "description": d.description,
                "updated_at": d.updated_at,
            }
            for d in ordered_liabilities
        ],
        "asset_breakdown": asset_breakdown,
        "liability_breakdown": liability_breakdown,
        "snapshots": snapshot_items,
        "snapshots_newest_first": list(reversed(snapshot_items)),
        "current_month_key": current_month_key,
        "current_month_label": today.strftime("%B %Y"),
        "has_current_month_snapshot": has_current_month_snapshot,
        "needs_month_reminder": needs_month_reminder,
        "prev_month_label": prev_month_label,
        "prev_net_worth": prev_net_worth,
        "formatted_prev_net_worth": formatted_prev_net_worth,
        "mom_delta": mom_delta,
        "formatted_mom_delta": formatted_mom_delta,
        "mom_pct_label": mom_pct_label,
        "mom_direction": mom_direction,
    }
