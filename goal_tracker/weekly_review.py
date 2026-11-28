from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
import math
import os
from pathlib import Path
from typing import Any, Optional

from goal_tracker.habits import Habit, HabitState
from goal_tracker.models import GoalState, format_currency, parse_target_date
from goal_tracker.net_worth import NetWorthState
from goal_tracker.storage import JsonFileStore, default_data_dir


def default_weekly_reviews_path() -> Path:
    """Return default persistence path for structured weekly reviews and scoring config."""
    override = os.environ.get("GOAL_APP_WEEKLY_REVIEWS_PATH")
    if override:
        return Path(override).expanduser()
    return default_data_dir() / "weekly_reviews.json"


REVIEW_QUESTION_GROUPS: tuple[dict[str, Any], ...] = (
    {
        "group": "Performance",
        "questions": (
            {"id": "perf_1", "prompt": "1. What were my three biggest accomplishments this week?"},
            {"id": "perf_2", "prompt": "2. What did I fail to complete?"},
            {"id": "perf_3", "prompt": "3. Did I achieve my weekly business targets?"},
            {"id": "perf_4", "prompt": "4. How many hours did I waste?"},
            {"id": "perf_5", "prompt": "5. How disciplined was I this week?"},
        ),
    },
    {
        "group": "Business",
        "questions": (
            {"id": "biz_1", "prompt": "6. What worked best in my client acquisition efforts?"},
            {"id": "biz_2", "prompt": "7. Which outreach channels performed best?"},
            {"id": "biz_3", "prompt": "8. What mistakes did I make while approaching prospects?"},
            {"id": "biz_4", "prompt": "9. What is the biggest bottleneck preventing me from acquiring clients?"},
        ),
    },
    {
        "group": "Personal Development",
        "questions": (
            {"id": "dev_1", "prompt": "10. Did I maintain my digital detox?"},
            {"id": "dev_2", "prompt": "11. Did I improve my sales, communication or marketing skills?"},
            {"id": "dev_3", "prompt": "12. What negative behaviour or habit did I notice?"},
        ),
    },
    {
        "group": "Reflection",
        "questions": (
            {"id": "ref_1", "prompt": "13. What is the most important lesson I learned this week?"},
            {"id": "ref_2", "prompt": "14. What should I stop doing?"},
            {"id": "ref_3", "prompt": "15. What should I start doing?"},
            {"id": "ref_4", "prompt": "16. What should I continue doing?"},
        ),
    },
)

ALL_QUESTION_IDS: tuple[str, ...] = tuple(
    q["id"]
    for grp in REVIEW_QUESTION_GROUPS
    for q in grp["questions"]
)


def get_week_bounds(ref_date: Optional[date] = None, week_offset: int = 0) -> tuple[date, date]:
    """Return (monday, sunday) bounds for week_offset relative to ref_date's week."""
    day = ref_date or date.today()
    current_monday = day - timedelta(days=day.weekday())
    target_monday = current_monday + timedelta(weeks=week_offset)
    return target_monday, target_monday + timedelta(days=6)


@dataclass
class ScoreConfig:
    """Configurable category weights (summing to 100) and weekly quantitative targets."""

    weight_business: float = 40.0
    weight_habits: float = 25.0
    weight_productivity: float = 15.0
    weight_development: float = 10.0
    weight_financial: float = 10.0

    target_outreach: int = 50
    target_followups: int = 20
    target_meetings: int = 3
    target_clients: int = 1
    target_habit_pct: float = 80.0
    target_deep_work_hours: float = 20.0
    target_priorities_days: int = 5
    target_learning_hours: float = 5.0
    target_weekly_revenue: float = 5000.0

    def __post_init__(self) -> None:
        weights = (
            self.weight_business,
            self.weight_habits,
            self.weight_productivity,
            self.weight_development,
            self.weight_financial,
        )
        for w in weights:
            if not math.isfinite(w) or w < 0:
                raise ValueError("Score weights cannot be negative.")
        if abs(sum(weights) - 100.0) > 0.01:
            raise ValueError("Score weights must add up to 100 points.")

        for label, val in (
            ("Outreach target", self.target_outreach),
            ("Follow-ups target", self.target_followups),
            ("Meetings target", self.target_meetings),
            ("Clients target", self.target_clients),
            ("Habit rate target", self.target_habit_pct),
            ("Deep work hours target", self.target_deep_work_hours),
            ("Daily priorities target", self.target_priorities_days),
            ("Learning hours target", self.target_learning_hours),
            ("Weekly revenue target", self.target_weekly_revenue),
        ):
            if not math.isfinite(val) or val <= 0:
                raise ValueError(f"{label} must be greater than zero.")

        self.target_outreach = int(self.target_outreach)
        self.target_followups = int(self.target_followups)
        self.target_meetings = int(self.target_meetings)
        self.target_clients = int(self.target_clients)
        self.target_habit_pct = round(min(100.0, float(self.target_habit_pct)), 1)
        self.target_deep_work_hours = round(float(self.target_deep_work_hours), 1)
        self.target_priorities_days = max(1, min(7, int(self.target_priorities_days)))
        self.target_learning_hours = round(float(self.target_learning_hours), 1)
        self.target_weekly_revenue = round(float(self.target_weekly_revenue), 2)

    def to_dict(self) -> dict[str, Any]:
        return {
            "weight_business": self.weight_business,
            "weight_habits": self.weight_habits,
            "weight_productivity": self.weight_productivity,
            "weight_development": self.weight_development,
            "weight_financial": self.weight_financial,
            "target_outreach": self.target_outreach,
            "target_followups": self.target_followups,
            "target_meetings": self.target_meetings,
            "target_clients": self.target_clients,
            "target_habit_pct": self.target_habit_pct,
            "target_deep_work_hours": self.target_deep_work_hours,
            "target_priorities_days": self.target_priorities_days,
            "target_learning_hours": self.target_learning_hours,
            "target_weekly_revenue": self.target_weekly_revenue,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ScoreConfig:
        if not isinstance(data, dict):
            return cls()
        return cls(
            weight_business=float(data.get("weight_business", 40.0)),
            weight_habits=float(data.get("weight_habits", 25.0)),
            weight_productivity=float(data.get("weight_productivity", 15.0)),
            weight_development=float(data.get("weight_development", 10.0)),
            weight_financial=float(data.get("weight_financial", 10.0)),
            target_outreach=int(data.get("target_outreach", 50)),
            target_followups=int(data.get("target_followups", 20)),
            target_meetings=int(data.get("target_meetings", 3)),
            target_clients=int(data.get("target_clients", 1)),
            target_habit_pct=float(data.get("target_habit_pct", 80.0)),
            target_deep_work_hours=float(data.get("target_deep_work_hours", 20.0)),
            target_priorities_days=int(data.get("target_priorities_days", 5)),
            target_learning_hours=float(data.get("target_learning_hours", 5.0)),
            target_weekly_revenue=float(data.get("target_weekly_revenue", 5000.0)),
        )


def _opt_int(raw: Any, label: str) -> Optional[int]:
    if raw is None or str(raw).strip() == "":
        return None
    try:
        val = int(float(str(raw).strip().replace(",", "")))
    except ValueError as exc:
        raise ValueError(f"{label} must be a whole number.") from exc
    if val < 0:
        raise ValueError(f"{label} cannot be negative.")
    return val


def _opt_float(raw: Any, label: str) -> Optional[float]:
    if raw is None or str(raw).strip() == "":
        return None
    cleaned = str(raw).strip().replace("$", "").replace(",", "")
    try:
        val = float(cleaned)
    except ValueError as exc:
        raise ValueError(f"{label} must be a valid number.") from exc
    if not math.isfinite(val) or val < 0:
        raise ValueError(f"{label} must be non-negative.")
    return round(val, 2)


@dataclass
class WeeklyMetricsLog:
    """User-recorded weekly business & productivity inputs (None = unrecorded)."""

    prospects_researched: Optional[int] = None
    outreach_messages: Optional[int] = None
    followups_completed: Optional[int] = None
    replies_received: Optional[int] = None
    meetings_booked: Optional[int] = None
    proposals_sent: Optional[int] = None
    clients_acquired: Optional[int] = None
    business_revenue: Optional[float] = None
    business_expenses: Optional[float] = None
    deep_work_hours: Optional[float] = None
    priorities_days: Optional[int] = None
    workout_days: Optional[int] = None
    detox_days: Optional[int] = None
    learning_hours: Optional[float] = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "prospects_researched": self.prospects_researched,
            "outreach_messages": self.outreach_messages,
            "followups_completed": self.followups_completed,
            "replies_received": self.replies_received,
            "meetings_booked": self.meetings_booked,
            "proposals_sent": self.proposals_sent,
            "clients_acquired": self.clients_acquired,
            "business_revenue": self.business_revenue,
            "business_expenses": self.business_expenses,
            "deep_work_hours": self.deep_work_hours,
            "priorities_days": self.priorities_days,
            "workout_days": self.workout_days,
            "detox_days": self.detox_days,
            "learning_hours": self.learning_hours,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> WeeklyMetricsLog:
        if not isinstance(data, dict):
            return cls()
        return cls(
            prospects_researched=_opt_int(data.get("prospects_researched"), "Prospects researched"),
            outreach_messages=_opt_int(data.get("outreach_messages"), "Outreach messages"),
            followups_completed=_opt_int(data.get("followups_completed"), "Follow-ups completed"),
            replies_received=_opt_int(data.get("replies_received"), "Replies received"),
            meetings_booked=_opt_int(data.get("meetings_booked"), "Meetings booked"),
            proposals_sent=_opt_int(data.get("proposals_sent"), "Proposals sent"),
            clients_acquired=_opt_int(data.get("clients_acquired"), "Clients acquired"),
            business_revenue=_opt_float(data.get("business_revenue"), "Business revenue"),
            business_expenses=_opt_float(data.get("business_expenses"), "Business expenses"),
            deep_work_hours=_opt_float(data.get("deep_work_hours"), "Deep work hours"),
            priorities_days=_opt_int(data.get("priorities_days"), "Daily priorities days"),
            workout_days=_opt_int(data.get("workout_days"), "Workout days"),
            detox_days=_opt_int(data.get("detox_days"), "Digital detox days"),
            learning_hours=_opt_float(data.get("learning_hours"), "Learning hours"),
        )


@dataclass
class WeeklyPlan:
    """Next-week planning targets, objectives, and The One Thing."""

    one_thing: str = ""
    objectives: list[str] = field(default_factory=lambda: ["", "", ""])
    business_target: str = ""
    daily_outreach_target: Optional[int] = None
    revenue_target: Optional[float] = None
    learning_target: str = ""
    fitness_target: str = ""
    discipline_target: str = ""

    def __post_init__(self) -> None:
        self.one_thing = self.one_thing.strip()
        cleaned = [str(o or "").strip() for o in self.objectives[:3]]
        while len(cleaned) < 3:
            cleaned.append("")
        self.objectives = cleaned
        self.business_target = self.business_target.strip()
        self.learning_target = self.learning_target.strip()
        self.fitness_target = self.fitness_target.strip()
        self.discipline_target = self.discipline_target.strip()

    def to_dict(self) -> dict[str, Any]:
        return {
            "one_thing": self.one_thing,
            "objectives": list(self.objectives),
            "business_target": self.business_target,
            "daily_outreach_target": self.daily_outreach_target,
            "revenue_target": self.revenue_target,
            "learning_target": self.learning_target,
            "fitness_target": self.fitness_target,
            "discipline_target": self.discipline_target,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> WeeklyPlan:
        if not isinstance(data, dict):
            return cls()
        raw_objs = data.get("objectives", [])
        objs = list(raw_objs) if isinstance(raw_objs, list) else []
        return cls(
            one_thing=str(data.get("one_thing") or ""),
            objectives=objs,
            business_target=str(data.get("business_target") or ""),
            daily_outreach_target=_opt_int(data.get("daily_outreach_target"), "Daily outreach target"),
            revenue_target=_opt_float(data.get("revenue_target"), "Revenue target"),
            learning_target=str(data.get("learning_target") or ""),
            fitness_target=str(data.get("fitness_target") or ""),
            discipline_target=str(data.get("discipline_target") or ""),
        )


@dataclass
class WeeklyReviewRecord:
    """Stored weekly review draft or completed/archived executive report."""

    week_key: str  # Monday ISO YYYY-MM-DD
    week_start: str
    week_end: str
    status: str = "draft"  # "draft" or "completed"
    completed_at: str = ""
    metrics: WeeklyMetricsLog = field(default_factory=WeeklyMetricsLog)
    answers: dict[str, str] = field(default_factory=dict)
    plan: WeeklyPlan = field(default_factory=WeeklyPlan)
    snapshot_net_worth: Optional[float] = None
    archived_report: Optional[dict[str, Any]] = None
    updated_at: str = ""

    def __post_init__(self) -> None:
        start_dt = parse_target_date(self.week_start)
        end_dt = parse_target_date(self.week_end)
        self.week_key = start_dt.isoformat()
        self.week_start = start_dt.isoformat()
        self.week_end = end_dt.isoformat()
        if self.status not in ("draft", "completed"):
            self.status = "draft"
        cleaned_answers: dict[str, str] = {}
        for qid in ALL_QUESTION_IDS:
            val = str(self.answers.get(qid) or "").strip()
            if val:
                cleaned_answers[qid] = val
        self.answers = cleaned_answers

    def to_dict(self) -> dict[str, Any]:
        return {
            "week_key": self.week_key,
            "week_start": self.week_start,
            "week_end": self.week_end,
            "status": self.status,
            "completed_at": self.completed_at,
            "metrics": self.metrics.to_dict(),
            "answers": dict(self.answers),
            "plan": self.plan.to_dict(),
            "snapshot_net_worth": self.snapshot_net_worth,
            "archived_report": self.archived_report,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, week_key: str, data: dict[str, Any]) -> WeeklyReviewRecord:
        start_str = str(data.get("week_start") or week_key)
        start_dt = parse_target_date(start_str)
        end_str = str(data.get("week_end") or (start_dt + timedelta(days=6)).isoformat())
        raw_nw = data.get("snapshot_net_worth")
        snap_nw = float(raw_nw) if isinstance(raw_nw, (int, float)) else None
        raw_answers = data.get("answers")
        return cls(
            week_key=week_key,
            week_start=start_str,
            week_end=end_str,
            status=str(data.get("status") or "draft"),
            completed_at=str(data.get("completed_at") or ""),
            metrics=WeeklyMetricsLog.from_dict(data.get("metrics") or {}),
            answers=raw_answers if isinstance(raw_answers, dict) else {},
            plan=WeeklyPlan.from_dict(data.get("plan") or {}),
            snapshot_net_worth=snap_nw,
            archived_report=data.get("archived_report") if isinstance(data.get("archived_report"), dict) else None,
            updated_at=str(data.get("updated_at") or ""),
        )


@dataclass
class WeeklyReviewStoreState:
    """Root persistent container for ScoreConfig, Sunday nudge state, and weekly reviews."""

    score_config: ScoreConfig = field(default_factory=ScoreConfig)
    reviews: dict[str, WeeklyReviewRecord] = field(default_factory=dict)
    last_sunday_nudge_week: str = ""

    def get_or_init_record(self, week_start: date) -> WeeklyReviewRecord:
        key = week_start.isoformat()
        existing = self.reviews.get(key)
        if existing is not None:
            return existing
        rec = WeeklyReviewRecord(
            week_key=key,
            week_start=key,
            week_end=(week_start + timedelta(days=6)).isoformat(),
        )
        self.reviews[key] = rec
        return rec

    def peek_record(self, week_start: date) -> WeeklyReviewRecord:
        key = week_start.isoformat()
        existing = self.reviews.get(key)
        if existing is not None:
            return existing
        return WeeklyReviewRecord(
            week_key=key,
            week_start=key,
            week_end=(week_start + timedelta(days=6)).isoformat(),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "score_config": self.score_config.to_dict(),
            "last_sunday_nudge_week": self.last_sunday_nudge_week,
            "reviews": {k: v.to_dict() for k, v in sorted(self.reviews.items())},
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> WeeklyReviewStoreState:
        raw_reviews = data.get("reviews", {})
        parsed: dict[str, WeeklyReviewRecord] = {}
        if isinstance(raw_reviews, dict):
            for key, item in raw_reviews.items():
                if isinstance(item, dict):
                    try:
                        parsed[str(key)] = WeeklyReviewRecord.from_dict(str(key), item)
                    except (ValueError, KeyError, TypeError):
                        continue
        return cls(
            score_config=ScoreConfig.from_dict(data.get("score_config") or {}),
            reviews=parsed,
            last_sunday_nudge_week=str(data.get("last_sunday_nudge_week") or ""),
        )


class WeeklyReviewStorage(JsonFileStore[WeeklyReviewStoreState]):
    """Atomic JSON persistence for WeeklyReviewStoreState."""

    def __init__(self, path: Optional[Path] = None) -> None:
        super().__init__(
            path=Path(path) if path is not None else default_weekly_reviews_path(),
            factory=WeeklyReviewStoreState,
            deserializer=WeeklyReviewStoreState.from_dict,
            serializer=lambda s: s.to_dict(),
        )


def _match_habit(habit: Habit, keywords: tuple[str, ...]) -> bool:
    hay = f"{habit.name} {habit.unit} {habit.category}".lower()
    return any(kw in hay for kw in keywords)


def collect_automatic_weekly_metrics(
    goal_state: GoalState,
    habit_state: HabitState,
    nw_state: NetWorthState,
    review_store: WeeklyReviewStoreState,
    week_start: date,
    week_end: date,
    today: Optional[date] = None,
) -> dict[str, Any]:
    """Reuse actual recorded Habit, Income, Net Worth, and past Review data without inventing."""
    ref_today = today or date.today()
    is_future_week = week_start > ref_today
    effective_end = ref_today if (week_start <= ref_today <= week_end) else week_end

    if is_future_week:
        days_completed = 0
    elif ref_today >= week_end:
        days_completed = 7
    else:
        days_completed = (effective_end - week_start).days + 1

    # Habit compliance over [week_start, effective_end]
    habits_scheduled = 0
    habits_completed = 0
    ratio_sum = 0.0

    outreach_habits = [h for h in habit_state.habits if _match_habit(h, ("outreach", "dm", "prospect", "cold", "lead"))]
    deep_work_habits = [h for h in habit_state.habits if _match_habit(h, ("deep work", "deepwork", "focus work"))]
    workout_habits = [h for h in habit_state.habits if _match_habit(h, ("workout", "gym", "exercise", "fitness", "run"))]
    detox_habits = [h for h in habit_state.habits if _match_habit(h, ("detox", "screen time", "social media"))]
    priority_habits = [h for h in habit_state.habits if _match_habit(h, ("priority", "priorities", "top 3", "mit"))]

    outreach_total = 0 if outreach_habits else None
    deep_work_val: Optional[float] = 0.0 if any(h.habit_type == "count" for h in deep_work_habits) else None
    workout_days = 0 if workout_habits else None
    detox_days = 0 if detox_habits else None
    detox_sched = 0
    priority_days = 0 if priority_habits else None

    if not is_future_week:
        cursor = week_start
        while cursor <= effective_end:
            for h in habit_state.habits:
                if h.is_scheduled_on(cursor):
                    habits_scheduled += 1
                    ratio_sum += h.progress_ratio_on(cursor)
                    if h.is_completed_on(cursor):
                        habits_completed += 1

            if outreach_total is not None:
                outreach_total += sum(h.count_on(cursor) for h in outreach_habits)

            if deep_work_val is not None:
                for h in deep_work_habits:
                    if h.habit_type == "count":
                        cnt = h.count_on(cursor)
                        unit_l = h.unit.lower()
                        deep_work_val += (cnt / 60.0) if "min" in unit_l else float(cnt)

            if workout_days is not None and any(h.is_completed_on(cursor) for h in workout_habits):
                workout_days += 1

            if detox_days is not None:
                sched_detox = [h for h in detox_habits if h.is_scheduled_on(cursor)]
                if sched_detox:
                    detox_sched += 1
                    if all(h.is_completed_on(cursor) for h in sched_detox):
                        detox_days += 1

            if priority_days is not None and any(h.is_completed_on(cursor) for h in priority_habits):
                priority_days += 1

            cursor += timedelta(days=1)

    habit_completion_pct = round((ratio_sum / habits_scheduled) * 100.0, 1) if habits_scheduled > 0 else 0.0
    if deep_work_val is not None:
        deep_work_val = round(deep_work_val, 1)

    # Income entries recorded strictly in [week_start, week_end]
    income_week = 0.0
    income_logs_week = 0
    for entry in goal_state.entries:
        try:
            dt = datetime.fromisoformat(entry.timestamp).date()
        except ValueError:
            continue
        if week_start <= dt <= week_end:
            income_week += entry.amount
            if entry.amount > 0:
                income_logs_week += 1
    income_week = max(0.0, round(income_week, 2))

    # Net Worth delta only if previous week recorded a reliable snapshot_net_worth
    prev_monday = week_start - timedelta(weeks=1)
    prev_record = review_store.reviews.get(prev_monday.isoformat())
    prev_nw = prev_record.snapshot_net_worth if prev_record is not None else None
    cur_record = review_store.reviews.get(week_start.isoformat())
    effective_nw = (
        cur_record.snapshot_net_worth
        if (cur_record and cur_record.status == "completed" and cur_record.snapshot_net_worth is not None)
        else nw_state.net_worth
    )
    nw_week_delta = round(effective_nw - prev_nw, 2) if prev_nw is not None else None

    return {
        "days_completed": days_completed,
        "habits_scheduled": habits_scheduled,
        "habits_completed": habits_completed,
        "habit_completion_pct": habit_completion_pct,
        "outreach_auto": outreach_total,
        "outreach_sources": [h.name for h in outreach_habits],
        "deep_work_hours_auto": deep_work_val,
        "workout_days_auto": workout_days,
        "detox_days_auto": detox_days,
        "detox_scheduled_auto": detox_sched,
        "priorities_days_auto": priority_days,
        "income_logged_week": income_week,
        "income_logs_week": income_logs_week,
        "cumulative_income": goal_state.current_total,
        "current_net_worth": nw_state.net_worth,
        "net_worth_week_delta": nw_week_delta,
    }


def resolve_effective_metrics(auto: dict[str, Any], manual: WeeklyMetricsLog) -> dict[str, Any]:
    """Combine auto-collected metrics with explicit manual inputs (preserving None if unrecorded)."""
    outreach = manual.outreach_messages if manual.outreach_messages is not None else auto["outreach_auto"]
    deep_work = manual.deep_work_hours if manual.deep_work_hours is not None else auto["deep_work_hours_auto"]
    workout = manual.workout_days if manual.workout_days is not None else auto["workout_days_auto"]
    detox = manual.detox_days if manual.detox_days is not None else auto["detox_days_auto"]
    priorities = manual.priorities_days if manual.priorities_days is not None else auto["priorities_days_auto"]

    if manual.business_revenue is not None:
        revenue: Optional[float] = manual.business_revenue
        rev_source = "manual"
    elif auto["income_logged_week"] > 0:
        revenue = auto["income_logged_week"]
        rev_source = "income_log"
    else:
        revenue = None
        rev_source = "unrecorded"

    expenses = manual.business_expenses
    if revenue is not None or expenses is not None:
        net_profit: Optional[float] = round((revenue or 0.0) - (expenses or 0.0), 2)
    else:
        net_profit = None

    detox_pct: Optional[float] = None
    if detox is not None:
        denom = auto["detox_scheduled_auto"] or max(1, auto["days_completed"])
        detox_pct = round(min(100.0, (detox / denom) * 100.0), 1) if denom > 0 else None

    return {
        "prospects_researched": manual.prospects_researched,
        "outreach_messages": outreach,
        "followups_completed": manual.followups_completed,
        "replies_received": manual.replies_received,
        "meetings_booked": manual.meetings_booked,
        "proposals_sent": manual.proposals_sent,
        "clients_acquired": manual.clients_acquired,
        "business_revenue": revenue,
        "business_revenue_source": rev_source,
        "business_expenses": expenses,
        "net_profit": net_profit,
        "deep_work_hours": deep_work,
        "workout_days": workout,
        "detox_days": detox,
        "detox_pct": detox_pct,
        "priorities_days": priorities,
        "learning_hours": manual.learning_hours,
        "habits_completed": auto["habits_completed"],
        "habits_scheduled": auto["habits_scheduled"],
        "habit_completion_pct": auto["habit_completion_pct"],
        "cumulative_income": auto["cumulative_income"],
        "current_net_worth": auto["current_net_worth"],
        "net_worth_week_delta": auto["net_worth_week_delta"],
    }


def compute_weekly_score(
    effective: dict[str, Any],
    cfg: ScoreConfig,
) -> dict[str, Any]:
    """Compute transparent 100-pt performance score from recorded metrics vs targets."""
    def _ratio(val: Optional[float], target: float) -> float:
        if val is None or target <= 0:
            return 0.0
        return min(1.0, max(0.0, float(val) / float(target)))

    # 1. Business execution (40 default)
    outreach_r = _ratio(effective["outreach_messages"], cfg.target_outreach)
    follow_r = _ratio(effective["followups_completed"], cfg.target_followups)
    meet_r = _ratio(effective["meetings_booked"], cfg.target_meetings)
    client_r = _ratio(effective["clients_acquired"], cfg.target_clients)
    biz_fraction = (0.30 * outreach_r) + (0.20 * follow_r) + (0.25 * meet_r) + (0.25 * client_r)
    biz_pts = round(cfg.weight_business * biz_fraction, 1)

    # 2. Consistency and habits (25 default)
    if effective["habits_scheduled"] > 0:
        habit_fraction = _ratio(effective["habit_completion_pct"], cfg.target_habit_pct)
        habit_detail = f"{effective['habit_completion_pct']:.1f}% / {cfg.target_habit_pct:.0f}% target"
    else:
        habit_fraction = 0.0
        habit_detail = "No habits scheduled"
    habit_pts = round(cfg.weight_habits * habit_fraction, 1)

    # 3. Deep work and productivity (15 default) — excludes general habits to avoid double counting
    dw_r = _ratio(effective["deep_work_hours"], cfg.target_deep_work_hours)
    prio_r = _ratio(effective["priorities_days"], cfg.target_priorities_days)
    prod_fraction = (0.65 * dw_r) + (0.35 * prio_r)
    prod_pts = round(cfg.weight_productivity * prod_fraction, 1)

    # 4. Personal development (10 default) — dedicated skill/learning hours (no questionnaire credit!)
    dev_fraction = _ratio(effective["learning_hours"], cfg.target_learning_hours)
    dev_pts = round(cfg.weight_development * dev_fraction, 1)

    # 5. Financial progress (10 default)
    fin_metric = effective["net_profit"] if effective["net_profit"] is not None else effective["business_revenue"]
    fin_fraction = _ratio(fin_metric, cfg.target_weekly_revenue)
    fin_pts = round(cfg.weight_financial * fin_fraction, 1)

    total = round(min(100.0, biz_pts + habit_pts + prod_pts + dev_pts + fin_pts), 1)

    categories = [
        {
            "key": "business",
            "label": "Business Execution",
            "score": biz_pts,
            "max_score": cfg.weight_business,
            "pct": round(biz_fraction * 100.0, 1),
            "detail": (
                f"Outreach {effective['outreach_messages'] or 0}/{cfg.target_outreach} · "
                f"Follow-ups {effective['followups_completed'] or 0}/{cfg.target_followups} · "
                f"Meetings {effective['meetings_booked'] or 0}/{cfg.target_meetings} · "
                f"Clients {effective['clients_acquired'] or 0}/{cfg.target_clients}"
            ),
        },
        {
            "key": "habits",
            "label": "Consistency & Habits",
            "score": habit_pts,
            "max_score": cfg.weight_habits,
            "pct": round(habit_fraction * 100.0, 1),
            "detail": habit_detail,
        },
        {
            "key": "productivity",
            "label": "Deep Work & Priorities",
            "score": prod_pts,
            "max_score": cfg.weight_productivity,
            "pct": round(prod_fraction * 100.0, 1),
            "detail": (
                f"Deep Work {effective['deep_work_hours'] or 0:.1f}/{cfg.target_deep_work_hours:.0f}h · "
                f"Priority Days {effective['priorities_days'] or 0}/{cfg.target_priorities_days}d"
            ),
        },
        {
            "key": "development",
            "label": "Personal Development",
            "score": dev_pts,
            "max_score": cfg.weight_development,
            "pct": round(dev_fraction * 100.0, 1),
            "detail": f"Skill Practice {effective['learning_hours'] or 0:.1f}/{cfg.target_learning_hours:.0f}h",
        },
        {
            "key": "financial",
            "label": "Financial Progress",
            "score": fin_pts,
            "max_score": cfg.weight_financial,
            "pct": round(fin_fraction * 100.0, 1),
            "detail": (
                f"{format_currency(fin_metric or 0)} / {format_currency(cfg.target_weekly_revenue)} target"
                if fin_metric is not None
                else f"No weekly profit/revenue recorded / {format_currency(cfg.target_weekly_revenue)}"
            ),
        },
    ]

    return {
        "total_score": total,
        "categories": categories,
    }


def _fmt_opt_money(val: Optional[float]) -> str:
    return format_currency(val) if val is not None else "Unrecorded"


def _fmt_opt_num(val: Optional[float | int], suffix: str = "") -> str:
    if val is None:
        return "Unrecorded"
    if isinstance(val, float) and not val.is_integer():
        return f"{val:.1f}{suffix}"
    return f"{int(round(val))}{suffix}"


def build_weekly_report_payload(
    record: WeeklyReviewRecord,
    effective: dict[str, Any],
    score: dict[str, Any],
) -> dict[str, Any]:
    """Generate structured and Markdown executive report for a review week."""
    start_dt = parse_target_date(record.week_start)
    end_dt = parse_target_date(record.week_end)
    week_label = f"{start_dt.strftime('%b %d')} – {end_dt.strftime('%b %d, %Y')}"

    ans = record.answers
    plan = record.plan

    cat_lines = "\n".join(
        f"- **{c['label']}:** {c['score']:.1f} / {c['max_score']:.0f} pts ({c['detail']})"
        for c in score["categories"]
    )
    obj_lines = "\n".join(f"  {idx + 1}. {obj}" for idx, obj in enumerate(plan.objectives) if obj) or "  - None set"

    md = "\n".join([
        f"# Weekly Review Report — {week_label}",
        f"**Overall Weekly Score:** {score['total_score']:.1f} / 100",
        "",
        "## Score Breakdown",
        cat_lines,
        "",
        "## Key Metrics",
        f"- **Business:** Prospects { _fmt_opt_num(effective['prospects_researched']) } · Outreach { _fmt_opt_num(effective['outreach_messages']) } · Follow-ups { _fmt_opt_num(effective['followups_completed']) } · Replies { _fmt_opt_num(effective['replies_received']) } · Meetings { _fmt_opt_num(effective['meetings_booked']) } · Proposals { _fmt_opt_num(effective['proposals_sent']) } · Clients { _fmt_opt_num(effective['clients_acquired']) }",
        f"- **Financial:** Revenue { _fmt_opt_money(effective['business_revenue']) } · Expenses { _fmt_opt_money(effective['business_expenses']) } · Net Profit { _fmt_opt_money(effective['net_profit']) } · Current Net Worth { format_currency(effective['current_net_worth']) } · Cumulative Income { format_currency(effective['cumulative_income']) }",
        f"- **Productivity:** Habits { effective['habit_completion_pct']:.1f}% ({ effective['habits_completed'] }/{ effective['habits_scheduled'] }) · Deep Work { _fmt_opt_num(effective['deep_work_hours'], 'h') } · Workouts { _fmt_opt_num(effective['workout_days'], 'd') }",
        "",
        "## Accomplishments & Mistakes",
        f"- **Top 3 Accomplishments:** {ans.get('perf_1') or '—'}",
        f"- **Failed to Complete:** {ans.get('perf_2') or '—'}",
        f"- **Outreach Mistakes:** {ans.get('biz_3') or '—'}",
        f"- **Biggest Bottleneck:** {ans.get('biz_4') or '—'}",
        f"- **Most Important Lesson:** {ans.get('ref_1') or '—'}",
        "",
        "## Next Week Priorities",
        f"- **The One Thing:** {plan.one_thing or '—'}",
        obj_lines,
    ])

    return {
        "week_key": record.week_key,
        "week_label": week_label,
        "completed_at": record.completed_at or datetime.now().isoformat(timespec="seconds"),
        "total_score": score["total_score"],
        "categories": score["categories"],
        "accomplishments": ans.get("perf_1") or "",
        "missed_targets": ans.get("perf_2") or "",
        "mistakes": ans.get("biz_3") or "",
        "bottleneck": ans.get("biz_4") or "",
        "lesson": ans.get("ref_1") or "",
        "one_thing": plan.one_thing,
        "objectives": [o for o in plan.objectives if o],
        "business_summary": (
            f"Outreach {_fmt_opt_num(effective['outreach_messages'])} · "
            f"Meetings {_fmt_opt_num(effective['meetings_booked'])} · "
            f"Clients {_fmt_opt_num(effective['clients_acquired'])}"
        ),
        "productivity_summary": (
            f"Habits {effective['habit_completion_pct']:.1f}% · "
            f"Deep Work {_fmt_opt_num(effective['deep_work_hours'], 'h')}"
        ),
        "financial_summary": (
            f"Rev {_fmt_opt_money(effective['business_revenue'])} · "
            f"Profit {_fmt_opt_money(effective['net_profit'])} · "
            f"NW {format_currency(effective['current_net_worth'])}"
        ),
        "markdown_text": md,
    }


def archive_weekly_review(
    review_store: WeeklyReviewStoreState,
    goal_state: GoalState,
    habit_state: HabitState,
    nw_state: NetWorthState,
    week_key: str,
    now: Optional[datetime] = None,
) -> WeeklyReviewRecord:
    """Finalize and preserve a weekly review snapshot and report."""
    ref_now = (now or datetime.now()).replace(tzinfo=None)
    week_start = parse_target_date(week_key)
    week_end = week_start + timedelta(days=6)
    record = review_store.peek_record(week_start)

    auto = collect_automatic_weekly_metrics(
        goal_state, habit_state, nw_state, review_store, week_start, week_end, today=ref_now.date()
    )
    effective = resolve_effective_metrics(auto, record.metrics)
    score = compute_weekly_score(effective, review_store.score_config)

    record.status = "completed"
    record.completed_at = ref_now.isoformat(timespec="seconds")
    record.updated_at = record.completed_at
    record.snapshot_net_worth = nw_state.net_worth
    record.archived_report = build_weekly_report_payload(record, effective, score)
    review_store.reviews[record.week_key] = record
    return record


def find_pending_sunday_reviews(
    review_store: WeeklyReviewStoreState,
    today: Optional[date] = None,
    lookback_weeks: int = 4,
) -> list[dict[str, str]]:
    """Return uncompleted review weeks whose Sunday review window has arrived/passed."""
    ref_today = today or date.today()
    current_monday, _ = get_week_bounds(ref_today, 0)
    pending: list[dict[str, str]] = []

    for back in range(0, lookback_weeks):
        monday = current_monday - timedelta(weeks=back)
        sunday = monday + timedelta(days=6)
        if sunday > ref_today:
            continue
        key = monday.isoformat()
        rec = review_store.reviews.get(key)
        if rec is None or rec.status != "completed":
            pending.append(
                {
                    "week_key": key,
                    "week_label": f"{monday.strftime('%b %d')} – {sunday.strftime('%b %d, %Y')}",
                    "is_today_sunday": sunday == ref_today,
                }
            )
    return pending


def should_send_sunday_review_nudge(
    review_store: WeeklyReviewStoreState,
    now: Optional[datetime] = None,
) -> Optional[tuple[str, str, str]]:
    """Return (week_key, title, body) once on Sunday evening if this week's review isn't completed."""
    ref_now = (now or datetime.now()).replace(tzinfo=None)
    today = ref_now.date()
    if today.weekday() != 6:  # Sunday == 6
        return None
    if ref_now.hour < 18:
        return None

    monday, sunday = get_week_bounds(today, 0)
    week_key = monday.isoformat()
    if review_store.last_sunday_nudge_week == week_key:
        return None

    rec = review_store.reviews.get(week_key)
    if rec is not None and rec.status == "completed":
        return None

    title = "Sunday Weekly Review Ready"
    body = (
        f"Week of {monday.strftime('%b %d')}–{sunday.strftime('%d')}: "
        "Review your stats, complete self-assessment, identify mistakes, and set next week's One Thing."
    )
    return week_key, title, body


def compute_weekly_review_dashboard(
    goal_state: GoalState,
    habit_state: HabitState,
    nw_state: NetWorthState,
    review_store: WeeklyReviewStoreState,
    week_offset: int = 0,
    now: Optional[datetime] = None,
) -> dict[str, Any]:
    """Compute full Weekly Review dashboard view for any navigable week offset."""
    ref_now = (now or datetime.now()).replace(tzinfo=None)
    today = ref_now.date()
    week_start, week_end = get_week_bounds(today, week_offset)
    week_key = week_start.isoformat()
    week_label = f"{week_start.strftime('%b %d')} – {week_end.strftime('%b %d, %Y')}"

    record = review_store.peek_record(week_start)
    auto = collect_automatic_weekly_metrics(
        goal_state, habit_state, nw_state, review_store, week_start, week_end, today=today
    )
    effective = resolve_effective_metrics(auto, record.metrics)
    live_score = compute_weekly_score(effective, review_store.score_config)

    # Check if previous week's plan defined "The One Thing" so user confronts it this week
    prev_monday = week_start - timedelta(weeks=1)
    prev_rec = review_store.reviews.get(prev_monday.isoformat())
    carried_one_thing = prev_rec.plan.one_thing if prev_rec else ""

    # Historical score computations for This Week vs Last Week vs 4-Week Average + Chart
    history_points: list[dict[str, Any]] = []
    past_scores_for_avg: list[float] = []
    last_week_score: Optional[float] = None

    # Gather chronologically across up to last 8 weeks + any archived reviews
    all_week_keys: set[str] = {
        (get_week_bounds(today, -off)[0]).isoformat()
        for off in range(7, -1, -1)
    }
    all_week_keys.update(review_store.reviews.keys())

    for wk in sorted(all_week_keys):
        w_start = parse_target_date(wk)
        if w_start > get_week_bounds(today, 0)[0]:
            continue
        w_end = w_start + timedelta(days=6)
        w_rec = review_store.reviews.get(wk)
        if w_rec and w_rec.archived_report is not None:
            w_score = float(w_rec.archived_report.get("total_score", 0.0))
            is_archived = True
        else:
            w_auto = collect_automatic_weekly_metrics(
                goal_state, habit_state, nw_state, review_store, w_start, w_end, today=today
            )
            w_eff = resolve_effective_metrics(w_auto, w_rec.metrics if w_rec else WeeklyMetricsLog())
            w_score = compute_weekly_score(w_eff, review_store.score_config)["total_score"]
            is_archived = False

        if wk == prev_monday.isoformat():
            last_week_score = w_score
        if week_start - timedelta(weeks=4) <= w_start < week_start:
            past_scores_for_avg.append(w_score)

        has_any_data = is_archived or w_score > 0
        if has_any_data or wk == get_week_bounds(today, 0)[0].isoformat():
            history_points.append(
                {
                    "week_key": wk,
                    "week_label": w_start.strftime("%b %d"),
                    "full_label": f"{w_start.strftime('%b %d')} – {w_end.strftime('%b %d, %Y')}",
                    "score": w_score,
                    "is_archived": is_archived,
                    "is_selected": wk == week_key,
                }
            )

    four_week_avg = round(sum(past_scores_for_avg) / len(past_scores_for_avg), 1) if past_scores_for_avg else None

    archived_reports = [
        rec.archived_report
        for _, rec in sorted(review_store.reviews.items(), reverse=True)
        if rec.status == "completed" and rec.archived_report is not None
    ]

    answered_count = len(record.answers)
    total_questions = len(ALL_QUESTION_IDS)
    plan_ready = bool(record.plan.one_thing) or any(record.plan.objectives)
    pending_sundays = find_pending_sunday_reviews(review_store, today=today)

    return {
        "week_offset": week_offset,
        "week_key": week_key,
        "week_start": week_start.isoformat(),
        "week_end": week_end.isoformat(),
        "week_label": week_label,
        "is_current_week": week_offset == 0,
        "is_future_week": week_offset > 0,
        "status": record.status,
        "completed_at": record.completed_at,
        "days_completed": auto["days_completed"],
        "score": live_score,
        "score_config": review_store.score_config.to_dict(),
        "last_week_score": last_week_score,
        "four_week_avg_score": four_week_avg,
        "score_delta_vs_last": (
            round(live_score["total_score"] - last_week_score, 1)
            if last_week_score is not None
            else None
        ),
        "auto_metrics": auto,
        "manual_metrics": record.metrics.to_dict(),
        "effective": {
            **effective,
            "formatted_revenue": _fmt_opt_money(effective["business_revenue"]),
            "formatted_expenses": _fmt_opt_money(effective["business_expenses"]),
            "formatted_net_profit": _fmt_opt_money(effective["net_profit"]),
            "formatted_cumulative_income": format_currency(effective["cumulative_income"]),
            "formatted_net_worth": format_currency(effective["current_net_worth"]),
            "formatted_nw_delta": (
                f"{'+' if effective['net_worth_week_delta'] > 0 else ''}{format_currency(effective['net_worth_week_delta'])}"
                if effective["net_worth_week_delta"] is not None
                else "No baseline"
            ),
        },
        "question_groups": REVIEW_QUESTION_GROUPS,
        "answers": dict(record.answers),
        "answered_count": answered_count,
        "total_questions": total_questions,
        "plan": record.plan.to_dict(),
        "plan_ready": plan_ready,
        "carried_one_thing": carried_one_thing,
        "current_report_markdown": build_weekly_report_payload(record, effective, live_score)["markdown_text"],
        "archived_reports": archived_reports,
        "history_points": history_points,
        "pending_sunday_reviews": pending_sundays,
        "has_pending_review": len(pending_sundays) > 0,
    }
