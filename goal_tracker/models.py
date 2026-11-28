from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
import math
import re
from typing import Optional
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

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "amount": self.amount,
            "note": self.note,
            "timestamp": self.timestamp,
        }

    @classmethod
    def from_dict(cls, data: dict) -> IncomeEntry:
        return cls(
            id=str(data.get("id") or uuid.uuid4().hex[:12]),
            amount=float(data["amount"]),
            note=str(data.get("note", "")),
            timestamp=str(data.get("timestamp") or datetime.now().isoformat(timespec="seconds")),
        )


@dataclass
class GoalState:
    """Persistent state for the target goal and progress entries."""

    title: str = DEFAULT_GOAL_TITLE
    target_amount: float = DEFAULT_TARGET_AMOUNT
    target_date: str = DEFAULT_TARGET_DATE
    entries: list[IncomeEntry] = field(default_factory=list)
    created_at: str = field(default_factory=lambda: datetime.now().isoformat(timespec="seconds"))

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

    def to_dict(self) -> dict:
        return {
            "title": self.title,
            "target_amount": self.target_amount,
            "target_date": self.target_date,
            "created_at": self.created_at,
            "entries": [entry.to_dict() for entry in self.entries],
        }

    @classmethod
    def from_dict(cls, data: dict) -> GoalState:
        entries = [IncomeEntry.from_dict(item) for item in data.get("entries", [])]
        return cls(
            title=str(data.get("title") or DEFAULT_GOAL_TITLE),
            target_amount=float(data.get("target_amount", DEFAULT_TARGET_AMOUNT)),
            target_date=str(data.get("target_date") or DEFAULT_TARGET_DATE),
            entries=entries,
            created_at=str(data.get("created_at") or datetime.now().isoformat(timespec="seconds")),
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
        summary = f"~{approx_months} {mo_lbl}, {rem_days} {d_lbl} remaining  •  {days:,} total days"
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
