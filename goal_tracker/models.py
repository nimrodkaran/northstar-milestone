from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
import math
import re
from typing import Any, Optional
import uuid

DEFAULT_GOAL_TITLE = "Road to $1M"
DEFAULT_TARGET_AMOUNT = 1_000_000.0
DEFAULT_TARGET_DATE = "2027-09-01"
AVG_DAYS_PER_MONTH = 30.4375

RANK_TIERS = (
    (1, 0.0, "Rookie", "#94a3b8"),
    (2, 5.0, "Hustler", "#38bdf8"),
    (3, 10.0, "Builder", "#22d3ee"),
    (4, 20.0, "Operator", "#34d399"),
    (5, 35.0, "Rainmaker", "#10b981"),
    (6, 50.0, "High Roller", "#a855f7"),
    (7, 65.0, "Tycoon", "#f59e0b"),
    (8, 80.0, "Mogul", "#fb923c"),
    (9, 90.0, "Apex", "#f43f5e"),
    (10, 100.0, "Legend", "#fde047"),
)


@dataclass
class IncomeEntry:
    """Represents a single income addition or manual total adjustment."""

    id: str
    amount: float
    note: str
    timestamp: str
    added_to_cash: bool = False
    cash_asset_id: str = ""

    def to_dict(self) -> dict:
        data: dict[str, Any] = {
            "id": self.id,
            "amount": self.amount,
            "note": self.note,
            "timestamp": self.timestamp,
        }
        if self.added_to_cash:
            data["added_to_cash"] = True
            if self.cash_asset_id:
                data["cash_asset_id"] = self.cash_asset_id
        return data

    @classmethod
    def from_dict(cls, data: dict) -> IncomeEntry:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            amount=float(data["amount"]),
            note=str(data.get("note", "")),
            timestamp=str(data.get("timestamp") or datetime.now().isoformat(timespec="seconds")),
            added_to_cash=bool(data.get("added_to_cash", False)),
            cash_asset_id=str(data.get("cash_asset_id") or ""),
        )


@dataclass
class SteppingStone:
    """Represents an intermediate milestone along the way to the main goal."""

    id: str
    title: str
    amount: float
    target_date: str

    def __post_init__(self) -> None:
        self.title = self.title.strip() or "Milestone"
        if not math.isfinite(self.amount) or self.amount <= 0:
            raise ValueError("Milestone amount must be greater than zero.")
        self.amount = round(float(self.amount), 2)
        parse_target_date(self.target_date)
        self.target_date = self.target_date.strip()

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "title": self.title,
            "amount": self.amount,
            "target_date": self.target_date,
        }

    @classmethod
    def from_dict(cls, data: dict) -> SteppingStone:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            title=str(data.get("title") or "Milestone"),
            amount=float(data["amount"]),
            target_date=str(data["target_date"]),
        )


@dataclass
class GoalState:
    """Persistent state for the target goal and progress entries."""

    title: str = DEFAULT_GOAL_TITLE
    target_amount: float = DEFAULT_TARGET_AMOUNT
    target_date: str = DEFAULT_TARGET_DATE
    entries: list[IncomeEntry] = field(default_factory=list)
    created_at: str = field(default_factory=lambda: datetime.now().isoformat(timespec="seconds"))
    stepping_stones: list[SteppingStone] = field(default_factory=list)
    stones_initialized: bool = False

    def __post_init__(self) -> None:
        self.title = self.title.strip() or DEFAULT_GOAL_TITLE
        if not math.isfinite(self.target_amount) or self.target_amount <= 0:
            raise ValueError("Target amount must be greater than zero.")
        parse_target_date(self.target_date)

    @property
    def current_total(self) -> float:
        return round(sum(entry.amount for entry in self.entries), 2)

    def add_income(
        self,
        amount: float,
        note: str = "",
        timestamp: Optional[str] = None,
    ) -> IncomeEntry:
        """Add a positive income entry and return it."""
        if not math.isfinite(amount) or amount <= 0:
            raise ValueError("Income amount must be greater than zero.")
        clean_note = note.strip() or "Income added"
        entry = IncomeEntry(
            id=uuid.uuid4().hex[:12],
            amount=round(float(amount), 2),
            note=clean_note,
            timestamp=timestamp or datetime.now().isoformat(timespec="seconds"),
        )
        self.entries.append(entry)
        return entry

    def set_total(
        self,
        new_total: float,
        note: str = "Manual total adjustment",
        timestamp: Optional[str] = None,
    ) -> Optional[IncomeEntry]:
        """Adjust total directly to new_total by appending an adjustment delta entry."""
        if not math.isfinite(new_total) or new_total < 0:
            raise ValueError("Total amount cannot be negative.")
        delta = round(float(new_total) - self.current_total, 2)
        if delta == 0:
            return None
        clean_note = note.strip() or "Manual total adjustment"
        entry = IncomeEntry(
            id=uuid.uuid4().hex[:12],
            amount=delta,
            note=clean_note,
            timestamp=timestamp or datetime.now().isoformat(timespec="seconds"),
        )
        self.entries.append(entry)
        return entry

    def delete_entry(self, entry_id: str) -> bool:
        """Remove an entry by ID. Returns True if an entry was removed."""
        for idx, entry in enumerate(self.entries):
            if entry.id == entry_id:
                del self.entries[idx]
                return True
        return False

    def update_goal(self, title: str, target_amount: float, target_date: str) -> None:
        """Validate and update goal title, target amount, and target date."""
        if not math.isfinite(target_amount) or target_amount <= 0:
            raise ValueError("Target amount must be greater than zero.")
        parse_target_date(target_date)
        self.title = title.strip() or DEFAULT_GOAL_TITLE
        self.target_amount = round(float(target_amount), 2)
        self.target_date = target_date.strip()

    def add_stepping_stone(self, title: str, amount: float, target_date: str) -> SteppingStone:
        """Add an intermediate stepping-stone milestone."""
        stone = SteppingStone(
            id=uuid.uuid4().hex[:12],
            title=title,
            amount=amount,
            target_date=target_date,
        )
        self.stepping_stones.append(stone)
        self.stones_initialized = True
        return stone

    def update_stepping_stone(
        self,
        stone_id: str,
        title: str,
        amount: float,
        target_date: str,
    ) -> SteppingStone:
        """Update an existing stepping-stone milestone by ID."""
        for idx, existing in enumerate(self.stepping_stones):
            if existing.id == stone_id:
                updated = SteppingStone(
                    id=existing.id,
                    title=title,
                    amount=amount,
                    target_date=target_date,
                )
                self.stepping_stones[idx] = updated
                self.stones_initialized = True
                return updated
        raise ValueError("Milestone not found.")

    def delete_stepping_stone(self, stone_id: str) -> bool:
        """Delete a stepping-stone milestone by ID."""
        for idx, existing in enumerate(self.stepping_stones):
            if existing.id == stone_id:
                del self.stepping_stones[idx]
                self.stones_initialized = True
                return True
        return False

    def auto_generate_stepping_stones(self, ref_date: Optional[date] = None) -> list[SteppingStone]:
        """Seed 3 proportional stepping stones (10%, 25%, 50% of target) across the runway."""
        start_dt = ref_date or date.today()
        end_dt = parse_target_date(self.target_date)
        span_days = max(0, (end_dt - start_dt).days)
        presets = (
            (0.10, 0.25),
            (0.25, 0.50),
            (0.50, 0.75),
        )
        generated: list[SteppingStone] = []
        for amt_frac, time_frac in presets:
            raw_amt = self.target_amount * amt_frac
            if self.target_amount >= 10_000:
                rounded_amt = float(max(1000, round(raw_amt / 1000.0) * 1000))
            elif self.target_amount >= 1_000:
                rounded_amt = float(max(100, round(raw_amt / 100.0) * 100))
            else:
                rounded_amt = round(raw_amt, 2)
            rounded_amt = min(rounded_amt, round(self.target_amount * 0.9, 2) or raw_amt)
            offset_days = round(span_days * time_frac)
            if span_days >= 4:
                offset_days = max(1, min(span_days - 1, offset_days))
            stone_date = (start_dt + timedelta(days=offset_days)).isoformat()
            generated.append(
                SteppingStone(
                    id=uuid.uuid4().hex[:12],
                    title=f"{format_compact_currency(rounded_amt)} Milestone",
                    amount=rounded_amt,
                    target_date=stone_date,
                )
            )
        self.stepping_stones = generated
        self.stones_initialized = True
        return generated

    def to_dict(self) -> dict:
        return {
            "title": self.title,
            "target_amount": self.target_amount,
            "target_date": self.target_date,
            "created_at": self.created_at,
            "entries": [entry.to_dict() for entry in self.entries],
            "stepping_stones": [stone.to_dict() for stone in self.stepping_stones],
            "stones_initialized": self.stones_initialized,
        }

    @classmethod
    def from_dict(cls, data: dict) -> GoalState:
        entries = [IncomeEntry.from_dict(item) for item in data.get("entries", [])]
        raw_stones = data.get("stepping_stones", [])
        stones: list[SteppingStone] = []
        for item in raw_stones:
            try:
                stones.append(SteppingStone.from_dict(item))
            except (KeyError, TypeError, ValueError):
                continue
        initialized = bool(data.get("stones_initialized", bool(stones)))
        return cls(
            title=str(data.get("title") or DEFAULT_GOAL_TITLE),
            target_amount=float(data.get("target_amount", DEFAULT_TARGET_AMOUNT)),
            target_date=str(data.get("target_date") or DEFAULT_TARGET_DATE),
            entries=entries,
            created_at=str(data.get("created_at") or datetime.now().isoformat(timespec="seconds")),
            stepping_stones=stones,
            stones_initialized=initialized,
        )


@dataclass(frozen=True)
class CountdownSnapshot:
    """Computed countdown breakdown at a specific point in time."""

    days: int
    hours: int
    minutes: int
    seconds: int
    total_seconds: int
    is_expired: bool
    summary_text: str


@dataclass(frozen=True)
class ProgressMetrics:
    """Computed progress, required pace, monthly quota, and 30-day projection."""

    current_total: float
    target_amount: float
    remaining_amount: float
    percentage: float
    clamped_fraction: float
    needed_per_day: float
    needed_per_week: float
    needed_per_month: float
    is_goal_reached: bool
    month_earned: float = 0.0
    month_quota: float = 0.0
    month_pct: float = 0.0
    earned_last_30d: float = 0.0
    projected_date_label: str = "No pace yet"
    projected_subtext: str = "Log income to project your finish date"
    projection_status: str = "none"


@dataclass(frozen=True)
class BadgeStatus:
    """Represents a single unlockable milestone badge."""

    id: str
    name: str
    description: str
    unlocked: bool


@dataclass(frozen=True)
class GamificationSnapshot:
    """Computed RPG rank, XP progress, streak, badges, and pace-vs-clock stats."""

    level: int
    rank_name: str
    rank_color: str
    next_rank_name: Optional[str]
    amount_to_next_rank: float
    rank_progress_fraction: float
    streak_days: int
    total_logs: int
    time_elapsed_pct: float
    pace_delta_pct: float
    badges: tuple[BadgeStatus, ...]


def parse_currency(raw: str) -> float:
    """Parse a user-entered currency string (e.g. '$25,000.50') into a finite float."""
    cleaned = raw.strip().replace("$", "").replace(",", "").replace("_", "")
    if not cleaned or not re.fullmatch(r"[+-]?(\d+(\.\d*)?|\.\d+)", cleaned):
        raise ValueError("Please enter a valid dollar amount.")
    value = float(cleaned)
    if not math.isfinite(value):
        raise ValueError("Please enter a finite dollar amount.")
    return round(value, 2)


def parse_target_date(raw: str) -> date:
    """Parse a strict YYYY-MM-DD date string."""
    cleaned = raw.strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", cleaned):
        raise ValueError("Date must use YYYY-MM-DD format (e.g. 2027-09-01).")
    try:
        return date.fromisoformat(cleaned)
    except ValueError as exc:
        raise ValueError("Invalid calendar date.") from exc


def format_currency(amount: float) -> str:
    """Format a monetary amount with $ sign and commas, omitting .00 for whole dollars."""
    rounded = round(float(amount), 2)
    sign = "-" if rounded < 0 else ""
    abs_val = abs(rounded)
    if abs_val.is_integer():
        return f"{sign}${int(abs_val):,}"
    return f"{sign}${abs_val:,.2f}"


def format_compact_currency(amount: float) -> str:
    """Format a monetary amount compactly for milestone titles/chips (e.g. $100K, $1M)."""
    rounded = round(float(amount), 2)
    sign = "-" if rounded < 0 else ""
    abs_val = abs(rounded)
    if abs_val >= 1_000_000:
        scaled = abs_val / 1_000_000.0
        suffix = "M"
    elif abs_val >= 1_000:
        scaled = abs_val / 1_000.0
        suffix = "K"
    else:
        return format_currency(rounded)
    text = f"{scaled:.1f}".rstrip("0").rstrip(".")
    return f"{sign}${text}{suffix}"


def compute_countdown(target_date: str, now: Optional[datetime] = None) -> CountdownSnapshot:
    """Compute remaining time until midnight (00:00:00) on target_date."""
    parsed_date = parse_target_date(target_date)
    current = now or datetime.now()
    if current.tzinfo is not None:
        target_dt = datetime.combine(parsed_date, time.min, tzinfo=current.tzinfo)
    else:
        target_dt = datetime.combine(parsed_date, time.min)

    delta_seconds = int((target_dt - current).total_seconds())
    if delta_seconds <= 0:
        return CountdownSnapshot(
            days=0,
            hours=0,
            minutes=0,
            seconds=0,
            total_seconds=0,
            is_expired=True,
            summary_text="Deadline reached",
        )

    days, rem = divmod(delta_seconds, 86400)
    hours, rem = divmod(rem, 3600)
    minutes, seconds = divmod(rem, 60)

    approx_months = days // 30
    rem_days = days % 30
    if approx_months > 0:
        mo_lbl = "month" if approx_months == 1 else "months"
        d_lbl = "day" if rem_days == 1 else "days"
        summary = f"~{approx_months} {mo_lbl}, {rem_days} {d_lbl} remaining"
    elif days > 0:
        summary = f"{days} day{'s' if days != 1 else ''}, {hours}h remaining"
    else:
        summary = f"{hours}h {minutes}m {seconds}s remaining"

    return CountdownSnapshot(
        days=days,
        hours=hours,
        minutes=minutes,
        seconds=seconds,
        total_seconds=delta_seconds,
        is_expired=False,
        summary_text=summary,
    )


def compute_progress(
    state: GoalState,
    countdown: CountdownSnapshot,
    now: Optional[datetime] = None,
) -> ProgressMetrics:
    """Compute remaining amount, completion %, required pace, monthly quota, and 30d projection."""
    ref_now = (now or datetime.now()).replace(tzinfo=None)
    current = max(0.0, state.current_total)
    target = state.target_amount
    remaining = max(0.0, round(target - current, 2))
    percentage = (current / target) * 100.0 if target > 0 else 0.0
    clamped_fraction = min(1.0, max(0.0, current / target)) if target > 0 else 0.0
    is_reached = remaining <= 0.0

    if is_reached:
        per_day = 0.0
    elif countdown.is_expired or countdown.total_seconds < 86400:
        per_day = remaining
    else:
        remaining_days = countdown.total_seconds / 86400.0
        per_day = remaining / remaining_days

    window_30d_start = ref_now - timedelta(days=30)
    raw_month_earned = 0.0
    raw_30d_earned = 0.0
    for entry in state.entries:
        try:
            dt = datetime.fromisoformat(entry.timestamp).replace(tzinfo=None)
        except ValueError:
            continue
        if (dt.year, dt.month) == (ref_now.year, ref_now.month):
            raw_month_earned += entry.amount
        if window_30d_start <= dt <= ref_now:
            raw_30d_earned += entry.amount

    month_earned = max(0.0, round(raw_month_earned, 2))
    earned_last_30d = max(0.0, round(raw_30d_earned, 2))

    month_start = datetime(ref_now.year, ref_now.month, 1)
    target_dt = datetime.combine(parse_target_date(state.target_date), time.min)
    total_before_month = max(0.0, current - month_earned)
    remaining_at_month_start = max(0.0, target - total_before_month)
    days_from_month_start = max(1.0, (target_dt - month_start).total_seconds() / 86400.0)
    months_from_month_start = max(1.0, days_from_month_start / AVG_DAYS_PER_MONTH)
    month_quota = (
        round(remaining_at_month_start / months_from_month_start, 2)
        if remaining_at_month_start > 0
        else 0.0
    )
    month_pct = round((month_earned / month_quota) * 100.0, 1) if month_quota > 0 else (100.0 if is_reached else 0.0)

    if is_reached:
        projected_date_label = "Target achieved"
        projected_subtext = "Goal 100% funded"
        projection_status = "reached"
    elif earned_last_30d <= 0:
        projected_date_label = "No pace yet"
        projected_subtext = "Log income to project your finish date"
        projection_status = "none"
    else:
        daily_30d = earned_last_30d / 30.0
        days_to_go = remaining / daily_30d
        if days_to_go > 36500:
            projected_date_label = "> 100 years"
            projected_subtext = f"At {format_currency(earned_last_30d)} / 30d pace"
            projection_status = "behind"
        else:
            proj_dt = ref_now + timedelta(days=days_to_go)
            projected_date_label = proj_dt.strftime("%b %d, %Y")
            diff_days = round((target_dt - proj_dt).total_seconds() / 86400.0)
            if diff_days > 0:
                projection_status = "ahead"
                delta_note = f"{diff_days:,}d ahead of deadline"
            elif diff_days == 0:
                projection_status = "ahead"
                delta_note = "Right on deadline"
            else:
                projection_status = "behind"
                delta_note = f"{abs(diff_days):,}d after deadline"
            projected_subtext = f"At {format_currency(earned_last_30d)} / 30d · {delta_note}"

    return ProgressMetrics(
        current_total=current,
        target_amount=target,
        remaining_amount=remaining,
        percentage=percentage,
        clamped_fraction=clamped_fraction,
        needed_per_day=round(per_day, 2),
        needed_per_week=round(per_day * 7.0, 2),
        needed_per_month=round(per_day * AVG_DAYS_PER_MONTH, 2),
        is_goal_reached=is_reached,
        month_earned=month_earned,
        month_quota=month_quota,
        month_pct=month_pct,
        earned_last_30d=earned_last_30d,
        projected_date_label=projected_date_label,
        projected_subtext=projected_subtext,
        projection_status=projection_status,
    )


def _compute_streak_days(entries: list[IncomeEntry], today: date) -> int:
    """Count consecutive calendar days ending today or yesterday with positive entries."""
    active_days: set[date] = set()
    for entry in entries:
        if entry.amount <= 0:
            continue
        try:
            active_days.add(datetime.fromisoformat(entry.timestamp).date())
        except ValueError:
            continue

    if not active_days:
        return 0

    cursor = today if today in active_days else today - timedelta(days=1)
    if cursor not in active_days:
        return 0

    streak = 0
    while cursor in active_days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def _compute_time_elapsed_pct(state: GoalState, now: datetime) -> float:
    """Estimate percentage of total timeline elapsed from created_at to target_date."""
    target_dt = datetime.combine(parse_target_date(state.target_date), time.min)
    try:
        start_dt = datetime.fromisoformat(state.created_at)
    except ValueError:
        start_dt = now

    if start_dt.tzinfo is not None:
        start_dt = start_dt.replace(tzinfo=None)
    current = now.replace(tzinfo=None) if now.tzinfo is not None else now

    total_span = (target_dt - start_dt).total_seconds()
    if total_span <= 0:
        return 100.0 if current >= target_dt else 0.0
    elapsed = (current - start_dt).total_seconds()
    return round(min(100.0, max(0.0, (elapsed / total_span) * 100.0)), 1)


def compute_gamification(
    state: GoalState,
    metrics: ProgressMetrics,
    now: Optional[datetime] = None,
) -> GamificationSnapshot:
    """Compute player rank, XP progress to next rank, streak, badges, and pace delta."""
    current_dt = now or datetime.now()
    pct = max(0.0, metrics.percentage)

    current_tier = RANK_TIERS[0]
    next_tier = None
    for idx, tier in enumerate(RANK_TIERS):
        if pct >= tier[1]:
            current_tier = tier
            next_tier = RANK_TIERS[idx + 1] if idx + 1 < len(RANK_TIERS) else None

    level, tier_min_pct, rank_name, rank_color = current_tier
    if next_tier is not None:
        next_pct = next_tier[1]
        next_rank_name = next_tier[2]
        next_target_dollars = (next_pct / 100.0) * metrics.target_amount
        amount_to_next = max(0.0, round(next_target_dollars - metrics.current_total, 2))
        span = max(0.0001, next_pct - tier_min_pct)
        rank_progress_fraction = min(1.0, max(0.0, (pct - tier_min_pct) / span))
    else:
        next_rank_name = None
        amount_to_next = 0.0
        rank_progress_fraction = 1.0

    positive_logs = sum(1 for e in state.entries if e.amount > 0)
    streak_days = _compute_streak_days(state.entries, current_dt.date())
    time_elapsed_pct = _compute_time_elapsed_pct(state, current_dt)
    pace_delta_pct = round(pct - time_elapsed_pct, 1)

    five_fig_threshold = min(10_000.0, metrics.target_amount * 0.05)
    badges = (
        BadgeStatus("first_dollar", "First Blood", "Log your first income", metrics.current_total > 0),
        BadgeStatus(
            "five_fig",
            "Momentum",
            f"Reach {format_currency(five_fig_threshold)}",
            metrics.current_total >= five_fig_threshold and metrics.current_total > 0,
        ),
        BadgeStatus("combo_3", "Hat Trick", "Log 3+ positive entries", positive_logs >= 3),
        BadgeStatus("pct_10", "Ignition", "Hit 10% of your goal", pct >= 10.0),
        BadgeStatus("pct_25", "Quartermaster", "Hit 25% of your goal", pct >= 25.0),
        BadgeStatus("pct_50", "Halfway Boss", "Hit 50% of your goal", pct >= 50.0),
        BadgeStatus("pct_75", "Final Stretch", "Hit 75% of your goal", pct >= 75.0),
        BadgeStatus("pct_100", "Legend", "Hit 100% of your goal", metrics.is_goal_reached),
    )

    return GamificationSnapshot(
        level=level,
        rank_name=rank_name,
        rank_color=rank_color,
        next_rank_name=next_rank_name,
        amount_to_next_rank=amount_to_next,
        rank_progress_fraction=rank_progress_fraction,
        streak_days=streak_days,
        total_logs=positive_logs,
        time_elapsed_pct=time_elapsed_pct,
        pace_delta_pct=pace_delta_pct,
        badges=badges,
    )


def compute_roadmap(state: GoalState, now: Optional[datetime] = None) -> dict[str, Any]:
    """Compute ordered stepping-stone statuses and next-milestone metrics."""
    current_dt = now or datetime.now()
    today = current_dt.date()
    current_total = state.current_total

    ordered = sorted(
        state.stepping_stones,
        key=lambda stone: (stone.amount, stone.target_date, stone.title.lower()),
    )

    first_unreached_id: Optional[str] = None
    for stone in ordered:
        if current_total < stone.amount:
            first_unreached_id = stone.id
            break

    stone_items: list[dict[str, Any]] = []
    next_stone: Optional[dict[str, Any]] = None
    reached_count = 0

    for stone in ordered:
        target_dt = parse_target_date(stone.target_date)
        days_left = (target_dt - today).days
        is_reached = current_total >= stone.amount
        is_next = stone.id == first_unreached_id

        if is_reached:
            reached_count += 1
            status = "reached"
        elif days_left < 0:
            status = "overdue"
        elif is_next:
            status = "next"
        else:
            status = "upcoming"

        remaining = round(max(0.0, stone.amount - current_total), 2)
        progress_pct = round(min(100.0, (current_total / stone.amount) * 100.0), 1)
        needed_per_day = round(remaining / days_left, 2) if days_left > 0 else remaining

        if is_reached:
            days_label = "Reached"
        elif days_left == 0:
            days_label = "Due today"
        elif days_left > 0:
            days_label = f"{days_left}d left"
        else:
            days_label = f"{abs(days_left)}d overdue"

        raw_amt = (
            f"{stone.amount:,.0f}" if float(stone.amount).is_integer() else f"{stone.amount:,.2f}"
        )

        item = {
            "id": stone.id,
            "title": stone.title,
            "amount": stone.amount,
            "raw_amount": raw_amt,
            "formatted_amount": format_currency(stone.amount),
            "compact_amount": format_compact_currency(stone.amount),
            "target_date": stone.target_date,
            "date_label": target_dt.strftime("%b %d, %Y"),
            "days_left": days_left,
            "days_label": days_label,
            "status": status,
            "is_next": is_next,
            "progress_pct": progress_pct,
            "formatted_remaining": format_currency(remaining),
            "formatted_needed_per_day": format_currency(needed_per_day),
        }
        stone_items.append(item)
        if is_next:
            next_stone = item

    total_count = len(stone_items)
    return {
        "total_count": total_count,
        "reached_count": reached_count,
        "all_reached": total_count > 0 and reached_count == total_count,
        "next_stone": next_stone,
        "stones": stone_items,
    }
