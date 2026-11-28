(function () {
  const RING_CIRCUMFERENCE = 2 * Math.PI * 50;

  const BADGE_SVGS = {
    first_dollar:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/></svg>',
    five_fig:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M2 9h20"/></svg>',
    combo_3:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    pct_10:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09Z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2Z"/></svg>',
    pct_25:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>',
    pct_50:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    pct_75:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>',
    pct_100:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
  };

  let currentGoalState = null;
  let currentHabitsDash = null;
  let activePage = "countdown";
  let editingHabitId = null;
  let editingStoneId = null;
  let activeRecapKey = "this_week";
  let calendarHabitId = null;
  let calendarYear = null;
  let calendarMonth = null;
  let calendarSelectedDate = null;
  let currentNetWorthDash = null;
  let currentWeeklyReviewDash = null;
  let lastRenderedRevWeekKey = null;
  let forceSyncRevForms = true;
  let editingNwKind = "asset";
  let editingNwId = null;
  let selectedNwCategory = "Cash";
  let armedNwDeleteKey = null;
  let armedNwDeleteTimer = null;
  let newHabitType = "check";
  let editHabitType = "check";
  let newHabitCadence = "daily";
  let editHabitCadence = "daily";
  let displayedMoney = null;
  let soundEnabled = true;
  let audioCtx = null;
  let toastTimer = null;
  let lastEntriesSignature = null;
  let lastBadgesSignature = null;
  let lastHabitsSignature = null;
  let lastHeatmapSignature = null;
  let lastRankColor = null;
  let targetEpochMs = null;
  let wasExpired = false;
  let lastClock = { d: "", h: "", m: "", s: "" };
  let clearConfirmTimer = null;
  let clearConfirmArmed = false;

  const els = {
    headerCountdownMeta: document.getElementById("header-countdown-meta"),
    headerHabitsMeta: document.getElementById("header-habits-meta"),
    headerNetworthMeta: document.getElementById("header-networth-meta"),
    headerReviewMeta: document.getElementById("header-review-meta"),
    headerCountdownStats: document.getElementById("header-countdown-stats"),
    navCountdownBtn: document.getElementById("nav-countdown-btn"),
    navNetworthBtn: document.getElementById("nav-networth-btn"),
    navNwBadge: document.getElementById("nav-nw-badge"),
    navHabitsBtn: document.getElementById("nav-habits-btn"),
    navHabitsBadge: document.getElementById("nav-habits-badge"),
    navReviewBtn: document.getElementById("nav-review-btn"),
    navReviewBadge: document.getElementById("nav-review-badge"),
    pageCountdown: document.getElementById("page-countdown"),
    pageNetworth: document.getElementById("page-networth"),
    pageHabits: document.getElementById("page-habits"),
    pageReview: document.getElementById("page-review"),
    focusAddHabitBtn: document.getElementById("focus-add-habit-btn"),
    nwHeaderSnapshotBtn: document.getElementById("nw-header-snapshot-btn"),
    revHeaderArchiveBtn: document.getElementById("rev-header-archive-btn"),
    revHeaderScore: document.getElementById("rev-header-score"),
    revHeaderStatus: document.getElementById("rev-header-status"),
    revHeaderWeek: document.getElementById("rev-header-week"),
    revPendingBanner: document.getElementById("rev-pending-banner"),
    revPendingCopy: document.getElementById("rev-pending-copy"),
    revPendingActions: document.getElementById("rev-pending-actions"),
    revPrevWeekBtn: document.getElementById("rev-prev-week-btn"),
    revNextWeekBtn: document.getElementById("rev-next-week-btn"),
    revThisWeekBtn: document.getElementById("rev-this-week-btn"),
    revWeekLabel: document.getElementById("rev-week-label"),
    revWeekStatusPill: document.getElementById("rev-week-status-pill"),
    revDaysCompleted: document.getElementById("rev-days-completed"),
    revWeekSpanMeta: document.getElementById("rev-week-span-meta"),
    revStep1: document.getElementById("rev-step-1"),
    revStep2: document.getElementById("rev-step-2"),
    revStep3: document.getElementById("rev-step-3"),
    revStep4: document.getElementById("rev-step-4"),
    revCarriedCallout: document.getElementById("rev-carried-callout"),
    revCarriedText: document.getElementById("rev-carried-text"),
    revInlineFeedback: document.getElementById("rev-inline-feedback"),
    revScoreDeltaChip: document.getElementById("rev-score-delta-chip"),
    revTotalScore: document.getElementById("rev-total-score"),
    revCompThis: document.getElementById("rev-comp-this"),
    revCompLast: document.getElementById("rev-comp-last"),
    revCompAvg: document.getElementById("rev-comp-avg"),
    revScoreCategories: document.getElementById("rev-score-categories"),
    revToggleConfigBtn: document.getElementById("rev-toggle-config-btn"),
    revConfigPanel: document.getElementById("rev-config-panel"),
    revWeightsSum: document.getElementById("rev-weights-sum"),
    revConfigFeedback: document.getElementById("rev-config-feedback"),
    cfgWBiz: document.getElementById("cfg-w-biz"),
    cfgWHab: document.getElementById("cfg-w-hab"),
    cfgWProd: document.getElementById("cfg-w-prod"),
    cfgWDev: document.getElementById("cfg-w-dev"),
    cfgWFin: document.getElementById("cfg-w-fin"),
    cfgTOutreach: document.getElementById("cfg-t-outreach"),
    cfgTFollowups: document.getElementById("cfg-t-followups"),
    cfgTMeetings: document.getElementById("cfg-t-meetings"),
    cfgTClients: document.getElementById("cfg-t-clients"),
    cfgTHabitPct: document.getElementById("cfg-t-habitpct"),
    cfgTDeepWork: document.getElementById("cfg-t-deepwork"),
    cfgTPriorities: document.getElementById("cfg-t-priorities"),
    cfgTLearning: document.getElementById("cfg-t-learning"),
    cfgTRevenue: document.getElementById("cfg-t-revenue"),
    revHistoryChart: document.getElementById("rev-history-chart"),
    revKpiHabits: document.getElementById("rev-kpi-habits"),
    revKpiDeepwork: document.getElementById("rev-kpi-deepwork"),
    revKpiOutreach: document.getElementById("rev-kpi-outreach"),
    revKpiFollowups: document.getElementById("rev-kpi-followups"),
    revKpiMeetings: document.getElementById("rev-kpi-meetings"),
    revKpiClients: document.getElementById("rev-kpi-clients"),
    revKpiRevenue: document.getElementById("rev-kpi-revenue"),
    revKpiExpenses: document.getElementById("rev-kpi-expenses"),
    revKpiProfit: document.getElementById("rev-kpi-profit"),
    revKpiNetworth: document.getElementById("rev-kpi-networth"),
    revKpiIncome: document.getElementById("rev-kpi-income"),
    revKpiNwdelta: document.getElementById("rev-kpi-nwdelta"),
    revMetricsForm: document.getElementById("rev-metrics-form"),
    revMProspects: document.getElementById("rev-m-prospects"),
    revMOutreach: document.getElementById("rev-m-outreach"),
    revMFollowups: document.getElementById("rev-m-followups"),
    revMReplies: document.getElementById("rev-m-replies"),
    revMMeetings: document.getElementById("rev-m-meetings"),
    revMProposals: document.getElementById("rev-m-proposals"),
    revMClients: document.getElementById("rev-m-clients"),
    revMRevenue: document.getElementById("rev-m-revenue"),
    revMExpenses: document.getElementById("rev-m-expenses"),
    revMDeepwork: document.getElementById("rev-m-deepwork"),
    revMPriorities: document.getElementById("rev-m-priorities"),
    revMWorkout: document.getElementById("rev-m-workout"),
    revMDetox: document.getElementById("rev-m-detox"),
    revMLearning: document.getElementById("rev-m-learning"),
    revSrcOutreach: document.getElementById("rev-src-outreach"),
    revSrcRevenue: document.getElementById("rev-src-revenue"),
    revSrcDeepwork: document.getElementById("rev-src-deepwork"),
    revSrcPriorities: document.getElementById("rev-src-priorities"),
    revSrcWorkout: document.getElementById("rev-src-workout"),
    revSrcDetox: document.getElementById("rev-src-detox"),
    revHabitAutoSummary: document.getElementById("rev-habit-auto-summary"),
    revAnswersBadge: document.getElementById("rev-answers-badge"),
    revQuestionsWrap: document.getElementById("rev-questions-wrap"),
    revSaveAnswersBtn: document.getElementById("rev-save-answers-btn"),
    revPlanForm: document.getElementById("rev-plan-form"),
    revPlanOnething: document.getElementById("rev-plan-onething"),
    revPlanObj0: document.getElementById("rev-plan-obj-0"),
    revPlanObj1: document.getElementById("rev-plan-obj-1"),
    revPlanObj2: document.getElementById("rev-plan-obj-2"),
    revPlanBusiness: document.getElementById("rev-plan-business"),
    revPlanOutreach: document.getElementById("rev-plan-outreach"),
    revPlanRevenue: document.getElementById("rev-plan-revenue"),
    revPlanLearning: document.getElementById("rev-plan-learning"),
    revPlanFitness: document.getElementById("rev-plan-fitness"),
    revPlanDiscipline: document.getElementById("rev-plan-discipline"),
    revSaveDraftBtn: document.getElementById("rev-save-draft-btn"),
    revCopyMdBtn: document.getElementById("rev-copy-md-btn"),
    revArchiveBtn: document.getElementById("rev-archive-btn"),
    revArchiveCountPill: document.getElementById("rev-archive-count-pill"),
    revArchiveList: document.getElementById("rev-archive-list"),
    nwHeaderPct: document.getElementById("nw-header-pct"),
    nwHeaderPill: document.getElementById("nw-header-pill"),
    nwHeaderSub: document.getElementById("nw-header-sub"),
    openNwFromDashBtn: document.getElementById("open-nw-from-dash-btn"),
    dashNwPct: document.getElementById("dash-nw-pct"),
    dashNwVal: document.getElementById("dash-nw-val"),
    dashNwRem: document.getElementById("dash-nw-rem"),
    dashNwFill: document.getElementById("dash-nw-fill"),
    dashNwSub: document.getElementById("dash-nw-sub"),
    dashIncPct: document.getElementById("dash-inc-pct"),
    dashIncVal: document.getElementById("dash-inc-val"),
    dashIncRem: document.getElementById("dash-inc-rem"),
    dashIncFill: document.getElementById("dash-inc-fill"),
    dashIncSub: document.getElementById("dash-inc-sub"),
    nwReminderBanner: document.getElementById("nw-reminder-banner"),
    nwReminderCopy: document.getElementById("nw-reminder-copy"),
    nwReminderSnapBtn: document.getElementById("nw-reminder-snap-btn"),
    nwGoalChip: document.getElementById("nw-goal-chip"),
    nwTotalAssets: document.getElementById("nw-total-assets"),
    nwTotalLiabilities: document.getElementById("nw-total-liabilities"),
    nwNetWorth: document.getElementById("nw-net-worth"),
    nwGoalFill: document.getElementById("nw-goal-fill"),
    nwGoalRemaining: document.getElementById("nw-goal-remaining"),
    nwGoalPace: document.getElementById("nw-goal-pace"),
    nwPrevMonthLbl: document.getElementById("nw-prev-month-lbl"),
    nwPrevMonthVal: document.getElementById("nw-prev-month-val"),
    nwCurMonthVal: document.getElementById("nw-cur-month-val"),
    nwMomDelta: document.getElementById("nw-mom-delta"),
    nwMomPct: document.getElementById("nw-mom-pct"),
    nwSnapshotStatus: document.getElementById("nw-snapshot-status"),
    nwSnapshotBtn: document.getElementById("nw-snapshot-btn"),
    nwChartWrap: document.getElementById("nw-chart-wrap"),
    nwSnapshotList: document.getElementById("nw-snapshot-list"),
    nwAssetCats: document.getElementById("nw-asset-cats"),
    nwLiabilityCats: document.getElementById("nw-liability-cats"),
    nwInlineFeedback: document.getElementById("nw-inline-feedback"),
    nwAssetsTotalBadge: document.getElementById("nw-assets-total-badge"),
    nwLiabilitiesTotalBadge: document.getElementById("nw-liabilities-total-badge"),
    nwAddAssetBtn: document.getElementById("nw-add-asset-btn"),
    nwAddLiabilityBtn: document.getElementById("nw-add-liability-btn"),
    nwAssetsList: document.getElementById("nw-assets-list"),
    nwLiabilitiesList: document.getElementById("nw-liabilities-list"),
    nwItemModal: document.getElementById("nw-item-modal"),
    nwModalTitle: document.getElementById("nw-modal-title"),
    nwModalSub: document.getElementById("nw-modal-sub"),
    closeNwModalBtn: document.getElementById("close-nw-modal-btn"),
    cancelNwModalBtn: document.getElementById("cancel-nw-modal-btn"),
    nwItemForm: document.getElementById("nw-item-form"),
    nwKindToggleGroup: document.getElementById("nw-kind-toggle-group"),
    nwKindToggle: document.getElementById("nw-kind-toggle"),
    nwItemName: document.getElementById("nw-item-name"),
    nwCategoryChips: document.getElementById("nw-category-chips"),
    nwItemAmountLabel: document.getElementById("nw-item-amount-label"),
    nwItemAmount: document.getElementById("nw-item-amount"),
    nwItemDate: document.getElementById("nw-item-date"),
    nwItemDesc: document.getElementById("nw-item-desc"),
    nwModalError: document.getElementById("nw-modal-error"),
    nwModalSubmitBtn: document.getElementById("nw-modal-submit-btn"),
    habitsHeaderScore: document.getElementById("habits-header-score"),
    habitsHeaderPct: document.getElementById("habits-header-pct"),
    habitsHeaderDate: document.getElementById("habits-header-date"),
    habitsTodayPill: document.getElementById("habits-today-pill"),
    habitsTodayBar: document.getElementById("habits-today-bar"),
    habitsTodayList: document.getElementById("habits-today-list"),
    habitsMatrixWrap: document.getElementById("habits-matrix-wrap"),
    habitsKpiStreak: document.getElementById("habits-kpi-streak"),
    habitsKpiRate: document.getElementById("habits-kpi-rate"),
    habitsKpi30d: document.getElementById("habits-kpi-30d"),
    reminderTimeInput: document.getElementById("reminder-time-input"),
    reminderToggleBtn: document.getElementById("reminder-toggle-btn"),
    reminderTestBtn: document.getElementById("reminder-test-btn"),
    heatmapGrid: document.getElementById("heatmap-grid"),
    heatmapHoverInfo: document.getElementById("heatmap-hover-info"),
    habitAddForm: document.getElementById("habit-add-form"),
    habitTypeToggle: document.getElementById("habit-type-toggle"),
    habitNameInput: document.getElementById("habit-name-input"),
    habitCountFields: document.getElementById("habit-count-fields"),
    habitTargetInput: document.getElementById("habit-target-input"),
    habitUnitInput: document.getElementById("habit-unit-input"),
    habitCategoryInput: document.getElementById("habit-category-input"),
    habitCadenceToggle: document.getElementById("habit-cadence-toggle"),
    habitFeedback: document.getElementById("habit-feedback"),
    habitEditModal: document.getElementById("habit-edit-modal"),
    closeHabitModalBtn: document.getElementById("close-habit-modal-btn"),
    cancelHabitModalBtn: document.getElementById("cancel-habit-modal-btn"),
    habitEditForm: document.getElementById("habit-edit-form"),
    habitEditTypeToggle: document.getElementById("habit-edit-type-toggle"),
    habitEditCountFields: document.getElementById("habit-edit-count-fields"),
    habitEditName: document.getElementById("habit-edit-name"),
    habitEditTarget: document.getElementById("habit-edit-target"),
    habitEditUnit: document.getElementById("habit-edit-unit"),
    habitEditCategory: document.getElementById("habit-edit-category"),
    habitEditCadenceToggle: document.getElementById("habit-edit-cadence-toggle"),
    habitModalError: document.getElementById("habit-modal-error"),
    goalTitle: document.getElementById("goal-title"),
    goalSubtitle: document.getElementById("goal-subtitle"),
    rankLevel: document.getElementById("rank-level"),
    rankPill: document.getElementById("rank-pill"),
    rankXpFill: document.getElementById("rank-xp-fill"),
    rankNextLabel: document.getElementById("rank-next-label"),
    comboCount: document.getElementById("combo-count"),
    paceBattleChip: document.getElementById("pace-battle-chip"),
    targetDateBadge: document.getElementById("target-date-badge"),
    cdDays: document.getElementById("cd-days"),
    cdHours: document.getElementById("cd-hours"),
    cdMinutes: document.getElementById("cd-minutes"),
    cdSeconds: document.getElementById("cd-seconds"),
    cdSummary: document.getElementById("cd-summary"),
    pulseDot: document.getElementById("pulse-dot"),
    percentChip: document.getElementById("percent-chip"),
    ringFill: document.getElementById("ring-fill"),
    ringPct: document.getElementById("ring-pct"),
    amountMade: document.getElementById("amount-made"),
    amountTargetLine: document.getElementById("amount-target-line"),
    powerCells: document.getElementById("power-cells"),
    kpiRemaining: document.getElementById("kpi-remaining"),
    kpiDay: document.getElementById("kpi-day"),
    kpiWeek: document.getElementById("kpi-week"),
    kpiMonth: document.getElementById("kpi-month"),
    monthQuotaPct: document.getElementById("month-quota-pct"),
    monthEarnedVal: document.getElementById("month-earned-val"),
    monthQuotaVal: document.getElementById("month-quota-val"),
    monthQuotaFill: document.getElementById("month-quota-fill"),
    projStatusTag: document.getElementById("proj-status-tag"),
    projDateVal: document.getElementById("proj-date-val"),
    projSubtext: document.getElementById("proj-subtext"),
    roadmapSummaryChip: document.getElementById("roadmap-summary-chip"),
    openStonesBtn: document.getElementById("open-stones-btn"),
    nextStoneBanner: document.getElementById("next-stone-banner"),
    nextStoneTitle: document.getElementById("next-stone-title"),
    nextStoneAmount: document.getElementById("next-stone-amount"),
    nextStoneDate: document.getElementById("next-stone-date"),
    nextStoneFill: document.getElementById("next-stone-fill"),
    nextStoneRemaining: document.getElementById("next-stone-remaining"),
    nextStonePace: document.getElementById("next-stone-pace"),
    stonesGrid: document.getElementById("stones-grid"),
    stoneModal: document.getElementById("stone-modal"),
    closeStoneModalBtn: document.getElementById("close-stone-modal-btn"),
    doneStoneModalBtn: document.getElementById("done-stone-modal-btn"),
    stoneModalList: document.getElementById("stone-modal-list"),
    stoneForm: document.getElementById("stone-form"),
    stoneFormHeading: document.getElementById("stone-form-heading"),
    stoneAutoPlanBtn: document.getElementById("stone-auto-plan-btn"),
    stoneTitleInput: document.getElementById("stone-title-input"),
    stoneAmountInput: document.getElementById("stone-amount-input"),
    stoneDateInput: document.getElementById("stone-date-input"),
    stoneModalError: document.getElementById("stone-modal-error"),
    stoneCancelEditBtn: document.getElementById("stone-cancel-edit-btn"),
    stoneSubmitBtn: document.getElementById("stone-submit-btn"),
    openRecapBtn: document.getElementById("open-recap-btn"),
    recapModal: document.getElementById("recap-modal"),
    closeRecapModalBtn: document.getElementById("close-recap-modal-btn"),
    recapDoneBtn: document.getElementById("recap-done-btn"),
    recapWeekLabel: document.getElementById("recap-week-label"),
    recapWeekToggle: document.getElementById("recap-week-toggle"),
    recapCopyBtn: document.getElementById("recap-copy-btn"),
    recapVerdictBox: document.getElementById("recap-verdict-box"),
    recapVerdictHeadline: document.getElementById("recap-verdict-headline"),
    recapVerdictDetail: document.getElementById("recap-verdict-detail"),
    recapEarned: document.getElementById("recap-earned"),
    recapWowRev: document.getElementById("recap-wow-rev"),
    recapTarget: document.getElementById("recap-target"),
    recapTargetPct: document.getElementById("recap-target-pct"),
    recapHabitRate: document.getElementById("recap-habit-rate"),
    recapHabitDelta: document.getElementById("recap-habit-delta"),
    recapPerfectDays: document.getElementById("recap-perfect-days"),
    recapDaysSub: document.getElementById("recap-days-sub"),
    recapTopLog: document.getElementById("recap-top-log"),
    recapNextStone: document.getElementById("recap-next-stone"),
    recapBestHabit: document.getElementById("recap-best-habit"),
    recapWeakHabit: document.getElementById("recap-weak-habit"),
    recapProjected: document.getElementById("recap-projected"),
    recapForm: document.getElementById("recap-form"),
    recapWinInput: document.getElementById("recap-win-input"),
    recapFocusInput: document.getElementById("recap-focus-input"),
    recapFeedback: document.getElementById("recap-feedback"),
    habitCalendarModal: document.getElementById("habit-calendar-modal"),
    calHabitTitle: document.getElementById("cal-habit-title"),
    calHabitSubtitle: document.getElementById("cal-habit-subtitle"),
    closeCalModalBtn: document.getElementById("close-cal-modal-btn"),
    calDoneBtn: document.getElementById("cal-done-btn"),
    calPrevBtn: document.getElementById("cal-prev-btn"),
    calMonthLabel: document.getElementById("cal-month-label"),
    calNextBtn: document.getElementById("cal-next-btn"),
    calGrid: document.getElementById("cal-grid"),
    calModeHint: document.getElementById("cal-mode-hint"),
    calRepEditor: document.getElementById("cal-rep-editor"),
    calSelectedDateLabel: document.getElementById("cal-selected-date-label"),
    calSelectedProgress: document.getElementById("cal-selected-progress"),
    calRepInput: document.getElementById("cal-rep-input"),
    calSetTargetBtn: document.getElementById("cal-set-target-btn"),
    calModalError: document.getElementById("cal-modal-error"),
    incomeForm: document.getElementById("income-form"),
    amountInput: document.getElementById("amount-input"),
    noteInput: document.getElementById("note-input"),
    addIncomeBtn: document.getElementById("add-income-btn"),
    setTotalBtn: document.getElementById("set-total-btn"),
    feedbackBanner: document.getElementById("feedback-banner"),
    badgesCount: document.getElementById("badges-count"),
    badgesGrid: document.getElementById("badges-grid"),
    logCount: document.getElementById("log-count"),
    logList: document.getElementById("log-list"),
    undoLastBtn: document.getElementById("undo-last-btn"),
    clearAllBtn: document.getElementById("clear-all-btn"),
    editModal: document.getElementById("edit-modal"),
    openEditBtn: document.getElementById("open-edit-btn"),
    closeModalBtn: document.getElementById("close-modal-btn"),
    cancelModalBtn: document.getElementById("cancel-modal-btn"),
    editGoalForm: document.getElementById("edit-goal-form"),
    editTitle: document.getElementById("edit-title"),
    editAmount: document.getElementById("edit-amount"),
    editDate: document.getElementById("edit-date"),
    modalError: document.getElementById("modal-error"),
    confettiCanvas: document.getElementById("confetti-canvas"),
    xpFloatLayer: document.getElementById("xp-float-layer"),
    celebrationToast: document.getElementById("celebration-toast"),
    celebrationTitle: document.getElementById("celebration-title"),
    celebrationSub: document.getElementById("celebration-sub"),
  };

  function initPowerCells() {
    els.powerCells.innerHTML = Array.from({ length: 20 }, () => '<div class="power-cell"></div>').join("");
  }
  initPowerCells();

  function postAction(payload) {
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.app) {
      window.webkit.messageHandlers.app.postMessage(JSON.stringify(payload));
    }
  }

  function getAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playKaching(isBigMilestone) {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const t0 = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.45, t0);
      master.connect(ctx.destination);

      // 1. "Ka-" mechanical register drawer latch snap (filtered noise + thump)
      const noiseLen = Math.floor(ctx.sampleRate * 0.055);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.3));
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(2600, t0);
      bp.Q.setValueAtTime(2.2, t0);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.32, t0);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      noiseSrc.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(master);
      noiseSrc.start(t0);

      const thump = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thump.type = "triangle";
      thump.frequency.setValueAtTime(165, t0);
      thump.frequency.exponentialRampToValueAtTime(58, t0 + 0.05);
      thumpGain.gain.setValueAtTime(0.28, t0);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      thump.connect(thumpGain);
      thumpGain.connect(master);
      thump.start(t0);
      thump.stop(t0 + 0.06);

      // 2. Quick pre-bell metallic clink
      const clink = ctx.createOscillator();
      const clinkGain = ctx.createGain();
      clink.type = "sine";
      clink.frequency.setValueAtTime(1480, t0 + 0.058);
      clinkGain.gain.setValueAtTime(0.14, t0 + 0.058);
      clinkGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.115);
      clink.connect(clinkGain);
      clinkGain.connect(master);
      clink.start(t0 + 0.058);
      clink.stop(t0 + 0.12);

      // 3. "-CHING!" bright dual-strike cash register bell partials
      const partials = [
        { freq: 987.77, delay: 0.105, amp: 0.24, decay: 0.72 }, // B5
        { freq: 1318.51, delay: 0.113, amp: 0.3, decay: 0.85 }, // E6
        { freq: 1975.53, delay: 0.105, amp: 0.22, decay: 0.68 }, // B6
        { freq: 2637.02, delay: 0.113, amp: 0.26, decay: 0.82 }, // E7
        { freq: 3520.0, delay: 0.113, amp: 0.11, decay: 0.55 }, // metallic shimmer
        { freq: 4434.92, delay: 0.116, amp: 0.08, decay: 0.45 }, // bright bell overtone
      ];
      if (isBigMilestone) {
        partials.push({ freq: 3951.07, delay: 0.16, amp: 0.14, decay: 0.9 }); // extra B7 sparkle
      }

      partials.forEach(({ freq, delay, amp, decay }) => {
        const start = t0 + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(amp, start + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + decay);
        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + decay + 0.02);
      });
    } catch (_err) {
      // Ignore audio errors if audio device is unavailable
    }
  }

  function launchConfetti(bigBurst) {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ["#e2b468", "#34d399", "#f5f4f0", "#d4a359"];
    const count = bigBurst ? 85 : 38;
    const rect = els.addIncomeBtn.getBoundingClientRect();
    const originX = bigBurst ? canvas.width * 0.5 : rect.left + rect.width * 0.5;
    const originY = bigBurst ? canvas.height * 0.35 : rect.top;

    const particles = Array.from({ length: count }, () => ({
      x: originX,
      y: originY,
      vx: (Math.random() - 0.5) * (bigBurst ? 14 : 9),
      vy: (Math.random() - 1.15) * (bigBurst ? 13 : 9),
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      rot: Math.random() * Math.PI,
    }));

    function frame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.alpha -= 0.017;
        p.rot += 0.09;
        if (p.alpha > 0.02) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
          ctx.restore();
        }
      }
      if (alive) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    requestAnimationFrame(frame);
  }

  function spawnXpFloat(text) {
    if (!text) return;
    const rect = els.addIncomeBtn.getBoundingClientRect();
    const el = document.createElement("div");
    el.className = "xp-float";
    el.textContent = text;
    el.style.left = `${rect.left + rect.width / 2}px`;
    el.style.top = `${rect.top - 10}px`;
    els.xpFloatLayer.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  function showCelebration(title, sub) {
    els.celebrationTitle.textContent = title;
    els.celebrationSub.textContent = sub;
    els.celebrationToast.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.celebrationToast.classList.add("hidden");
    }, 3400);
  }

  function animateMoneyCounter(targetVal, formattedFallback) {
    if (displayedMoney === null || displayedMoney === targetVal) {
      displayedMoney = targetVal;
      els.amountMade.textContent = formattedFallback;
      return;
    }
    const startVal = displayedMoney;
    const startTime = performance.now();
    const duration = 450;
    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = startVal + (targetVal - startVal) * eased;
      const rounded = Math.round(val);
      const formattedStep = `${rounded < 0 ? "-$" : "$"}${Math.abs(rounded).toLocaleString("en-US")}`;
      els.amountMade.textContent = t === 1 ? formattedFallback : formattedStep;
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        displayedMoney = targetVal;
        els.amountMade.textContent = formattedFallback;
      }
    }
    requestAnimationFrame(step);
  }

  function showFeedback(message, isError) {
    els.feedbackBanner.textContent = message;
    els.feedbackBanner.className = `feedback ${isError ? "feedback-error" : "feedback-ok"}`;
  }

  function hideFeedback() {
    els.feedbackBanner.className = "feedback hidden";
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function renderPowerCells(clampedFraction) {
    const filledFloat = clampedFraction * 20;
    const fullCount = Math.floor(filledFloat);
    const hasPartial = filledFloat - fullCount >= 0.25 && fullCount < 20;
    const cells = els.powerCells.children;
    for (let i = 0; i < cells.length; i += 1) {
      if (i < fullCount) {
        cells[i].className = "power-cell lit";
      } else if (i === fullCount && hasPartial) {
        cells[i].className = "power-cell partial";
      } else {
        cells[i].className = "power-cell";
      }
    }
  }

  function renderBadges(badges) {
    const signature = badges.map((b) => `${b.id}:${b.unlocked ? 1 : 0}`).join("|");
    if (signature === lastBadgesSignature) return;
    lastBadgesSignature = signature;

    const unlockedCount = badges.filter((b) => b.unlocked).length;
    els.badgesCount.textContent = `${unlockedCount} / ${badges.length} unlocked`;
    els.badgesGrid.innerHTML = badges
      .map(
        (b) => `
      <div class="badge-card ${b.unlocked ? "unlocked" : ""}" title="${escapeHtml(b.description)}">
        <div class="badge-icon">${BADGE_SVGS[b.id] || ""}</div>
        <div class="badge-name">${escapeHtml(b.name)}</div>
        <div class="badge-desc">${escapeHtml(b.description)}</div>
      </div>`
      )
      .join("");
  }

  function playHabitTick(dayComplete) {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const freqs = dayComplete ? [523.25, 659.25, 783.99, 1046.5] : [660.0, 880.0];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t0 + idx * 0.055);
        gain.gain.setValueAtTime(0.08, t0 + idx * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.055 + (dayComplete ? 0.32 : 0.16));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0 + idx * 0.055);
        osc.stop(t0 + idx * 0.055 + (dayComplete ? 0.34 : 0.18));
      });
    } catch (_err) {
      // Ignore audio errors
    }
  }

  function showHabitFeedback(message, isError) {
    els.habitFeedback.textContent = message;
    els.habitFeedback.className = `feedback ${isError ? "feedback-error" : "feedback-ok"}`;
  }

  function hideHabitFeedback() {
    els.habitFeedback.className = "feedback hidden";
  }

  function switchPage(page) {
    if (page === "habits") {
      activePage = "habits";
    } else if (page === "networth") {
      activePage = "networth";
    } else if (page === "review") {
      activePage = "review";
    } else {
      activePage = "countdown";
    }
    const isCountdown = activePage === "countdown";
    const isNetworth = activePage === "networth";
    const isHabits = activePage === "habits";
    const isReview = activePage === "review";

    els.navCountdownBtn.classList.toggle("active", isCountdown);
    els.navNetworthBtn.classList.toggle("active", isNetworth);
    els.navHabitsBtn.classList.toggle("active", isHabits);
    els.navReviewBtn.classList.toggle("active", isReview);
    els.pageCountdown.classList.toggle("hidden", !isCountdown);
    els.pageNetworth.classList.toggle("hidden", !isNetworth);
    els.pageHabits.classList.toggle("hidden", !isHabits);
    els.pageReview.classList.toggle("hidden", !isReview);

    els.headerCountdownMeta.classList.toggle("hidden", !isCountdown);
    els.headerNetworthMeta.classList.toggle("hidden", !isNetworth);
    els.headerHabitsMeta.classList.toggle("hidden", !isHabits);
    els.headerReviewMeta.classList.toggle("hidden", !isReview);
    els.headerCountdownStats.classList.toggle("hidden", !isCountdown);
    els.openEditBtn.classList.toggle("hidden", !isCountdown);
    els.nwHeaderSnapshotBtn.classList.toggle("hidden", !isNetworth);
    els.focusAddHabitBtn.classList.toggle("hidden", !isHabits);
    els.revHeaderArchiveBtn.classList.toggle("hidden", !isReview);
  }
  window.switchAppPage = switchPage;

  function renderHabits(dash) {
    if (!dash) return;
    currentHabitsDash = dash;

    els.habitsHeaderScore.textContent = `${dash.today_completed_count}/${dash.today_scheduled_count}`;
    els.habitsHeaderPct.textContent = `${Math.round(dash.today_pct)}%`;
    els.habitsHeaderDate.textContent = dash.today_display;
    els.habitsTodayPill.textContent = `${dash.today_completed_count} / ${dash.today_scheduled_count} · ${dash.today_pct.toFixed(0)}%`;
    els.habitsTodayBar.style.width = `${Math.min(100, Math.max(0, dash.today_pct))}%`;

    if (dash.habits.length > 0) {
      els.navHabitsBadge.textContent = `${dash.today_completed_count}/${dash.today_scheduled_count}`;
      els.navHabitsBadge.classList.remove("hidden");
    } else {
      els.navHabitsBadge.classList.add("hidden");
    }

    els.habitsKpiStreak.textContent = `${dash.best_active_streak}d`;
    els.habitsKpiRate.textContent = `${dash.rate_7_days.toFixed(0)}%`;
    els.habitsKpi30d.textContent = String(dash.total_30_days);

    const habitsSig = JSON.stringify({
      today: dash.today_str,
      habits: dash.habits,
    });
    if (habitsSig !== lastHabitsSignature) {
      lastHabitsSignature = habitsSig;
      if (dash.habits.length === 0) {
        els.habitsTodayList.innerHTML = `
          <div class="empty-state">
            No habits added yet. Create your first daily habit on the right to start building streaks.
          </div>`;
        els.habitsMatrixWrap.innerHTML = `
          <div class="empty-state">Add habits to view your rolling 7-day grid.</div>`;
      } else {
        const checkSvg =
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

        els.habitsTodayList.innerHTML = dash.habits
          .map((h) => {
            const cadenceLabel = h.cadence === "weekdays" ? "Weekdays" : "Daily";
            const restTag = !h.scheduled_today ? '<span class="habit-tag rest">Rest day</span>' : "";
            const streakCls = h.current_streak > 0 ? "habit-streak-pill active" : "habit-streak-pill";
            const isCount = h.habit_type === "count";
            const unitTxt = h.unit ? ` ${escapeHtml(h.unit)}` : "";

            const leftControl = isCount
              ? `<div class="habit-count-badge ${h.completed_today ? "done" : ""}" title="${h.count_today} / ${h.target_count}${unitTxt}">${h.completed_today ? checkSvg : "#"}</div>`
              : `<button
                    class="habit-check-btn ${h.completed_today ? "checked" : ""} ${!h.scheduled_today ? "rest-day" : ""}"
                    type="button"
                    data-habit-toggle="${escapeHtml(h.id)}"
                    data-habit-date="${escapeHtml(dash.today_str)}"
                    title="${h.completed_today ? "Mark incomplete" : "Check off for today"}"
                  >${h.completed_today ? checkSvg : ""}</button>`;

            const countRow = isCount
              ? `<div class="habit-count-bar-row">
                   <div class="habit-mini-bar"><div class="habit-mini-fill" style="width:${Math.min(100, h.progress_pct_today)}%"></div></div>
                   <div class="counter-controls">
                     <button class="step-btn" type="button" data-habit-inc="${escapeHtml(h.id)}" data-delta="-1" title="Decrease by 1">−</button>
                     <input class="step-count-input" type="text" value="${h.count_today}" data-habit-count-input="${escapeHtml(h.id)}" data-habit-date="${escapeHtml(dash.today_str)}" aria-label="Count today" />
                     <span class="step-target-txt">/ ${h.target_count}${unitTxt}</span>
                     <button class="step-btn" type="button" data-habit-inc="${escapeHtml(h.id)}" data-delta="1" title="Add 1">+</button>
                     ${h.target_count >= 10 ? `<button class="step-btn" type="button" data-habit-inc="${escapeHtml(h.id)}" data-delta="5" title="Add 5">+5</button>` : ""}
                   </div>
                 </div>`
              : "";

            return `
              <div class="habit-row ${h.completed_today ? "completed" : ""}">
                <div class="habit-row-top">
                  <div class="habit-row-left">
                    ${leftControl}
                    <div class="habit-info">
                      <div class="habit-name">${escapeHtml(h.name)}</div>
                      <div class="habit-tags">
                        <span class="habit-tag">${escapeHtml(h.category)}</span>
                        <span class="habit-tag">${cadenceLabel}</span>
                        ${isCount ? `<span class="habit-tag">Target: ${h.target_count}${unitTxt}</span>` : ""}
                        ${restTag}
                      </div>
                    </div>
                  </div>
                  <div class="habit-row-right">
                    <span class="${streakCls}">${h.current_streak}d streak</span>
                    <span class="habit-best-label">Best ${h.best_streak}d</span>
                    <button class="btn-mini" type="button" data-habit-edit="${escapeHtml(h.id)}">Edit</button>
                    <button class="delete-entry-btn" type="button" data-habit-delete="${escapeHtml(h.id)}">Remove</button>
                  </div>
                </div>
                ${countRow}
              </div>`;
          })
          .join("");

        const headCells = dash.last_7_days
          .map(
            (d) =>
              `<th class="${d.is_today ? "today-col" : ""}">${escapeHtml(d.weekday)}<br/>${escapeHtml(d.day_num)}</th>`
          )
          .join("");

        const bodyRows = dash.habits
          .map((h) => {
            const isCount = h.habit_type === "count";
            const cells = h.week_cells
              .map((c) => {
                const hasPartial = isCount && !c.completed && c.count > 0;
                const cls = [
                  "matrix-btn",
                  c.completed ? "done" : "",
                  hasPartial ? "partial-count" : "",
                  c.is_today ? "today-box" : "",
                  !c.scheduled && !c.completed && !hasPartial ? "unscheduled" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                const symbol = isCount
                  ? c.count > 0
                    ? String(c.count)
                    : c.scheduled
                      ? ""
                      : "–"
                  : c.completed
                    ? "✓"
                    : c.scheduled
                      ? ""
                      : "–";
                const tooltip = isCount
                  ? `${h.name} · ${c.date} (${c.count}/${c.target_count})`
                  : `${h.name} · ${c.date}`;
                return `
                  <td class="matrix-cell-td">
                    <button
                      class="${cls}"
                      type="button"
                      data-habit-toggle="${escapeHtml(h.id)}"
                      data-habit-date="${escapeHtml(c.date)}"
                      title="${escapeHtml(tooltip)}"
                    >${symbol}</button>
                  </td>`;
              })
              .join("");
            return `<tr><td class="matrix-habit-name"><button type="button" class="matrix-habit-btn" data-habit-calendar="${escapeHtml(h.id)}" title="Open monthly calendar &amp; rep history for ${escapeHtml(h.name)}"><span class="matrix-habit-btn-lbl">${escapeHtml(h.name)}</span><svg class="matrix-cal-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></button></td>${cells}</tr>`;
          })
          .join("");

        els.habitsMatrixWrap.innerHTML = `
          <table class="matrix-table">
            <thead><tr><th>HABIT</th>${headCells}</tr></thead>
            <tbody>${bodyRows}</tbody>
          </table>`;
      }
    }

    if (calendarHabitId && els.habitCalendarModal && !els.habitCalendarModal.classList.contains("hidden")) {
      renderHabitCalendar();
    }

    const hmSig = JSON.stringify(dash.heatmap.map((c) => `${c.level}:${c.completed}:${c.scheduled}`));
    if (hmSig !== lastHeatmapSignature) {
      lastHeatmapSignature = hmSig;
      els.heatmapGrid.innerHTML = dash.heatmap
        .map((cell) => {
          const info = cell.is_future
            ? `${cell.label} — Upcoming`
            : `${cell.label} — ${cell.completed} / ${cell.scheduled} habits (${Math.round(cell.pct)}%)`;
          const cls = [
            "hm-cell",
            `lv-${cell.level}`,
            cell.is_today ? "today-cell" : "",
            cell.is_future ? "future-cell" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `<div class="${cls}" data-hm-info="${escapeHtml(info)}"></div>`;
        })
        .join("");
    }
  }

  function setNewHabitType(type) {
    newHabitType = type === "count" ? "count" : "check";
    els.habitCountFields.classList.toggle("hidden", newHabitType !== "count");
    els.habitTypeToggle.querySelectorAll("[data-habit-type]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-habit-type") === newHabitType);
    });
  }

  function setEditHabitType(type) {
    editHabitType = type === "count" ? "count" : "check";
    els.habitEditCountFields.classList.toggle("hidden", editHabitType !== "count");
    els.habitEditTypeToggle.querySelectorAll("[data-edit-habit-type]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-edit-habit-type") === editHabitType);
    });
  }

  function setNewHabitCadence(cadence) {
    newHabitCadence = cadence === "weekdays" ? "weekdays" : "daily";
    els.habitCadenceToggle.querySelectorAll("[data-cadence]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-cadence") === newHabitCadence);
    });
  }

  function setEditHabitCadence(cadence) {
    editHabitCadence = cadence === "weekdays" ? "weekdays" : "daily";
    els.habitEditCadenceToggle.querySelectorAll("[data-edit-cadence]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-edit-cadence") === editHabitCadence);
    });
  }

  function openHabitEditModal(habitId) {
    if (!currentHabitsDash) return;
    const habit = currentHabitsDash.habits.find((h) => h.id === habitId);
    if (!habit) return;
    editingHabitId = habit.id;
    els.habitEditName.value = habit.name;
    els.habitEditCategory.value = habit.category;
    els.habitEditTarget.value = String(habit.target_count || 1);
    els.habitEditUnit.value = habit.unit || "";
    setEditHabitType(habit.habit_type || "check");
    setEditHabitCadence(habit.cadence || "daily");
    els.habitModalError.className = "feedback feedback-error hidden";
    els.habitEditModal.classList.remove("hidden");
    els.habitEditName.focus();
  }

  function closeHabitEditModal() {
    editingHabitId = null;
    els.habitEditModal.classList.add("hidden");
  }

  function renderEntries(entries) {
    const count = entries.length;
    els.logCount.textContent = `${count} entr${count === 1 ? "y" : "ies"}`;
    els.undoLastBtn.disabled = count === 0;
    els.clearAllBtn.disabled = count === 0;

    const signature = entries.map((e) => e.id).join("|");
    if (signature === lastEntriesSignature) return;
    lastEntriesSignature = signature;

    if (count === 0) {
      els.logList.innerHTML = `
        <div class="empty-state">
          No entries yet. Enter an amount above to start tracking toward your goal.
        </div>`;
      return;
    }

    els.logList.innerHTML = entries
      .map((entry) => {
        const cls = entry.is_positive ? "pos" : "neg";
        return `
          <div class="log-item">
            <div class="log-item-left">
              <span class="log-dot ${cls}"></span>
              <div class="log-text">
                <div class="log-note">${escapeHtml(entry.note)}</div>
                <div class="log-time">${escapeHtml(entry.formatted_time)}</div>
              </div>
            </div>
            <div class="log-item-right">
              <span class="log-amount ${cls}">${escapeHtml(entry.formatted_amount)}</span>
              <button class="delete-entry-btn" type="button" data-delete-id="${escapeHtml(entry.id)}" title="Remove this entry">Remove</button>
            </div>
          </div>`;
      })
      .join("");
  }

  function renderRoadmap(roadmap) {
    if (!roadmap) return;
    const stones = roadmap.stones || [];
    els.roadmapSummaryChip.textContent = `${roadmap.reached_count} / ${roadmap.total_count} reached`;

    const next = roadmap.next_stone;
    els.nextStoneBanner.className = "next-stone-banner";
    if (next) {
      if (next.status === "overdue") {
        els.nextStoneBanner.classList.add("overdue");
      }
      els.nextStoneTitle.textContent = next.title;
      els.nextStoneAmount.textContent = next.formatted_amount;
      els.nextStoneDate.textContent = `${next.date_label} · ${next.days_label}`;
      els.nextStoneFill.style.width = `${Math.min(100, Math.max(0, next.progress_pct))}%`;
      els.nextStoneRemaining.textContent = `${next.formatted_remaining} to go (${next.progress_pct.toFixed(1)}%)`;
      els.nextStonePace.textContent =
        next.days_left > 0
          ? `${next.formatted_needed_per_day}/day needed`
          : `${next.formatted_remaining} needed now`;
    } else if (roadmap.all_reached) {
      els.nextStoneBanner.classList.add("all-reached");
      els.nextStoneTitle.textContent = "All Stepping Stones Complete";
      els.nextStoneAmount.textContent = currentGoalState ? currentGoalState.metrics.formatted_target : "Done";
      els.nextStoneDate.textContent = `${roadmap.total_count} / ${roadmap.total_count} cleared`;
      els.nextStoneFill.style.width = "100%";
      els.nextStoneRemaining.textContent = "Every intermediate checkpoint has been reached.";
      els.nextStonePace.textContent = "Final goal in sight";
    } else {
      els.nextStoneTitle.textContent = "No stepping stones yet";
      els.nextStoneAmount.textContent = "—";
      els.nextStoneDate.textContent = "—";
      els.nextStoneFill.style.width = "0%";
      els.nextStoneRemaining.textContent = "Break the climb into concrete dollar checkpoints.";
      els.nextStonePace.textContent = "Optional";
    }

    if (stones.length === 0) {
      els.stonesGrid.innerHTML = `
        <div class="stones-empty">
          <span>No stepping stones yet. Generate 10% / 25% / 50% checkpoints or add your own.</span>
          <button type="button" class="btn btn-secondary" data-stone-auto="1">Auto-Generate</button>
        </div>`;
    } else {
      const statusLabels = { reached: "Reached", next: "Next", upcoming: "Upcoming", overdue: "Overdue" };
      els.stonesGrid.innerHTML = stones
        .map((stone) => {
          const badgeText = statusLabels[stone.status] || "Upcoming";
          const footRight = stone.status === "reached" ? "100%" : stone.days_label;
          return `
            <div class="stone-card ${escapeHtml(stone.status)}" data-stone-card-id="${escapeHtml(stone.id)}" title="Click to manage milestones">
              <div class="stone-card-top">
                <span class="stone-card-amount">${escapeHtml(stone.compact_amount)}</span>
                <span class="stone-status-pill ${escapeHtml(stone.status)}">${badgeText}</span>
              </div>
              <div class="stone-card-title">${escapeHtml(stone.title)}</div>
              <div class="trajectory-bar-track">
                <div class="trajectory-bar-fill" style="width: ${Math.min(100, Math.max(0, stone.progress_pct))}%"></div>
              </div>
              <div class="stone-card-foot">
                <span>${escapeHtml(stone.date_label)}</span>
                <span>${escapeHtml(footRight)}</span>
              </div>
            </div>`;
        })
        .join("");
    }

    renderStoneModalList(stones);
  }

  function renderRecap() {
    if (!currentGoalState || !currentGoalState.weekly_recap || !els.recapModal) return;
    const data = currentGoalState.weekly_recap[activeRecapKey] || currentGoalState.weekly_recap.this_week;
    if (!data) return;

    els.recapWeekToggle.querySelectorAll("[data-recap-week]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-recap-week") === activeRecapKey);
    });
    els.recapWeekLabel.textContent = `${data.week_label} · ${data.is_current_week ? "In progress" : "Completed week"}`;
    els.recapVerdictBox.className = `recap-verdict ${data.verdict_kind || "idle"}`;
    els.recapVerdictHeadline.textContent = data.verdict_headline;
    els.recapVerdictDetail.textContent = data.verdict_detail;

    els.recapEarned.textContent = data.formatted_earned;
    els.recapWowRev.textContent = data.wow_rev_label;
    els.recapTarget.textContent = data.formatted_weekly_target;
    els.recapTargetPct.textContent = `${data.weekly_target_pct.toFixed(0)}% of pace`;
    els.recapHabitRate.textContent = `${data.habit_rate.toFixed(1)}%`;
    els.recapHabitDelta.textContent = data.habit_delta_label;
    els.recapPerfectDays.textContent = `${data.perfect_days} / ${data.active_days}`;
    els.recapDaysSub.textContent = `${data.active_days}-day window`;

    els.recapTopLog.textContent = data.top_log_label;
    els.recapNextStone.textContent = data.next_stone_label;
    els.recapBestHabit.textContent = data.best_habit_label;
    els.recapWeakHabit.textContent = data.weakest_habit_label;
    els.recapProjected.textContent = data.projected_date_label;

    if (document.activeElement !== els.recapWinInput) {
      els.recapWinInput.value = data.win_note || "";
    }
    if (document.activeElement !== els.recapFocusInput) {
      els.recapFocusInput.value = data.focus_note || "";
    }
  }

  function renderStoneModalList(stones) {
    if (!els.stoneModalList) return;
    if (!stones || stones.length === 0) {
      els.stoneModalList.innerHTML =
        '<div class="empty-state">No milestones saved yet. Add one below or click Auto-Generate.</div>';
      return;
    }
    const statusLabels = { reached: "Reached", next: "Next", upcoming: "Upcoming", overdue: "Overdue" };
    els.stoneModalList.innerHTML = stones
      .map((stone) => `
        <div class="stone-modal-row">
          <div class="stone-modal-info">
            <div class="stone-modal-title">${escapeHtml(stone.title)} · ${escapeHtml(stone.formatted_amount)}</div>
            <div class="stone-modal-sub">${escapeHtml(stone.date_label)} · ${statusLabels[stone.status] || stone.status} (${stone.progress_pct.toFixed(0)}%)</div>
          </div>
          <div class="stone-modal-actions">
            <button type="button" class="delete-entry-btn" data-stone-edit="${escapeHtml(stone.id)}">Edit</button>
            <button type="button" class="delete-entry-btn" data-stone-delete="${escapeHtml(stone.id)}">Delete</button>
          </div>
        </div>`)
      .join("");
  }

  function updateClockNodes(days, hours, minutes, seconds) {
    const d = String(days).padStart(2, "0");
    const h = String(hours).padStart(2, "0");
    const m = String(minutes).padStart(2, "0");
    const s = String(seconds).padStart(2, "0");
    if (d !== lastClock.d) { els.cdDays.textContent = d; lastClock.d = d; }
    if (h !== lastClock.h) { els.cdHours.textContent = h; lastClock.h = h; }
    if (m !== lastClock.m) { els.cdMinutes.textContent = m; lastClock.m = m; }
    if (s !== lastClock.s) { els.cdSeconds.textContent = s; lastClock.s = s; }
  }

  function tickLocalClock() {
    if (targetEpochMs === null) return;
    const totalSec = Math.floor((targetEpochMs - Date.now()) / 1000);
    if (totalSec <= 0) {
      updateClockNodes(0, 0, 0, 0);
      if (!wasExpired) {
        wasExpired = true;
        postAction({ action: "ready" });
      }
      return;
    }
    const days = Math.floor(totalSec / 86400);
    let rem = totalSec % 86400;
    const hours = Math.floor(rem / 3600);
    rem %= 3600;
    const minutes = Math.floor(rem / 60);
    const seconds = rem % 60;
    updateClockNodes(days, hours, minutes, seconds);
  }

  window.renderAppState = function (payload) {
    currentGoalState = payload;
    const gam = payload.gamification;

    if (gam.rank_color !== lastRankColor) {
      document.documentElement.style.setProperty("--rank-color", gam.rank_color);
      lastRankColor = gam.rank_color;
    }
    els.goalTitle.textContent = payload.title;
    els.goalSubtitle.textContent = payload.target_subtitle;
    els.targetDateBadge.textContent = payload.target_date_badge;

    els.rankLevel.textContent = String(gam.level);
    els.rankPill.textContent = gam.rank_name;
    els.rankXpFill.style.width = `${(gam.rank_progress_fraction * 100).toFixed(1)}%`;
    els.rankNextLabel.textContent = gam.next_rank_name
      ? `Next: ${gam.next_rank_name} (${gam.formatted_to_next} away)`
      : "Top tier reached";

    els.comboCount.textContent = `${gam.total_logs} log${gam.total_logs === 1 ? "" : "s"}`;

    els.pulseDot.className = payload.countdown.is_expired ? "pulse-dot stopped" : "pulse-dot";

    const delta = gam.pace_delta_pct;
    els.paceBattleChip.textContent =
      delta >= 0
        ? `Pace vs. clock: +${delta.toFixed(1)}% ahead`
        : `Pace vs. clock: ${delta.toFixed(1)}% behind`;
    els.paceBattleChip.className = delta >= 0 ? "race-chip" : "race-chip behind";

    targetEpochMs = payload.countdown.target_epoch_ms;
    wasExpired = payload.countdown.is_expired;
    updateClockNodes(
      payload.countdown.days,
      payload.countdown.hours,
      payload.countdown.minutes,
      payload.countdown.seconds
    );
    els.cdSummary.textContent = payload.countdown.summary_text;

    renderBadges(gam.badges);
    renderEntries(payload.entries);
    renderRoadmap(payload.roadmap);
    renderNetWorth(payload.net_worth, payload.metrics);
    renderRecap();
    renderHabits(payload.habits);
    renderWeeklyReview(payload.weekly_review);

    if (payload.reminder) {
      els.reminderTimeInput.value = payload.reminder.time_hhmm;
      els.reminderToggleBtn.textContent = payload.reminder.enabled ? "On" : "Paused";
      els.reminderToggleBtn.classList.toggle("active-nudge", payload.reminder.enabled);
    }
  };

  window.handleActionResult = function (result) {
    if (result.scope === "modal") {
      if (result.ok) {
        closeModal();
        showFeedback(result.message, false);
      } else {
        els.modalError.textContent = result.message;
        els.modalError.className = "feedback feedback-error";
      }
      return;
    }

    if (result.scope === "stone_modal") {
      if (result.ok) {
        if (result.reset_stone_form) {
          resetStoneForm();
        }
        els.stoneModalError.textContent = result.message;
        els.stoneModalError.className = "feedback feedback-ok";
      } else {
        els.stoneModalError.textContent = result.message;
        els.stoneModalError.className = "feedback feedback-error";
      }
      return;
    }

    if (result.scope === "recap_modal") {
      els.recapFeedback.textContent = result.message;
      els.recapFeedback.className = result.ok ? "feedback feedback-ok" : "feedback feedback-error";
      return;
    }

    if (result.scope === "nw_modal") {
      if (result.ok) {
        closeNwModal();
        showNwFeedback(result.message, false);
      } else {
        els.nwModalError.textContent = result.message;
        els.nwModalError.className = "feedback feedback-error";
      }
      return;
    }

    if (result.scope === "nw_inline") {
      showNwFeedback(result.message, !result.ok);
      return;
    }

    if (result.scope === "nw_snapshot") {
      showNwFeedback(result.message, !result.ok);
      if (result.ok) {
        launchConfetti(true);
        playKaching(true);
        showCelebration("SNAPSHOT RECORDED", `Net Worth logged at ${result.snap_net_worth}`);
      }
      return;
    }

    if (result.scope === "review_nav") {
      forceSyncRevForms = true;
      return;
    }

    if (result.scope === "review_inline") {
      if (result.ok) forceSyncRevForms = true;
      showRevFeedback(result.message, !result.ok);
      return;
    }

    if (result.scope === "review_config") {
      els.revConfigFeedback.textContent = result.message;
      els.revConfigFeedback.className = `feedback ${result.ok ? "feedback-ok" : "feedback-error"}`;
      if (result.ok) {
        forceSyncRevForms = true;
        showRevFeedback(result.message, false);
      }
      return;
    }

    if (result.scope === "review_archive") {
      if (result.ok) forceSyncRevForms = true;
      showRevFeedback(result.message, !result.ok);
      if (result.ok) {
        launchConfetti(true);
        playKaching(true);
        showCelebration("WEEKLY REVIEW ARCHIVED", `${result.week_label} · Score ${Number(result.total_score || 0).toFixed(1)}/100`);
      }
      return;
    }

    if (result.scope === "habit_modal") {
      if (result.ok) {
        closeHabitEditModal();
        showHabitFeedback(result.message, false);
      } else {
        els.habitModalError.textContent = result.message;
        els.habitModalError.className = "feedback feedback-error";
      }
      return;
    }

    if (result.scope === "habit_inline") {
      if (result.ok) {
        if (result.clear_habit_inputs) {
          els.habitNameInput.value = "";
          els.habitCategoryInput.value = "";
          els.habitUnitInput.value = "";
        }
        showHabitFeedback(result.message, false);
      } else {
        showHabitFeedback(result.message, true);
      }
      return;
    }

    if (result.scope === "habit_toggle") {
      if (result.ok && result.completed) {
        playHabitTick(Boolean(result.day_complete));
        if (result.day_complete) {
          launchConfetti(true);
          showCelebration("ALL HABITS COMPLETE", "100% of today's habits checked off!");
        }
      } else if (!result.ok && result.message) {
        showHabitFeedback(result.message, true);
      }
      return;
    }

    if (result.scope === "autostart") {
      return;
    }

    if (result.scope === "reminder") {
      showHabitFeedback(result.message, !result.ok);
      return;
    }

    if (result.ok) {
      if (result.clear_inputs) {
        els.amountInput.value = "";
        els.noteInput.value = "";
      }
      showFeedback(result.message, false);

      if (result.celebrate) {
        spawnXpFloat(result.delta_formatted);
        const crossed = result.crossed_stones && result.crossed_stones.length > 0;
        const big = Boolean(result.leveled_up || crossed || (result.unlocked_badges && result.unlocked_badges.length > 0));
        launchConfetti(big);
        playKaching(big);
      }

      if (result.crossed_stones && result.crossed_stones.length > 0) {
        showCelebration("STEPPING STONE REACHED", result.crossed_stones.join(" · "));
      } else if (result.leveled_up) {
        showCelebration(`TIER ${result.new_level} REACHED`, `Advanced to ${result.new_rank}`);
      } else if (result.unlocked_badges && result.unlocked_badges.length > 0) {
        showCelebration("MILESTONE UNLOCKED", result.unlocked_badges.join(" · "));
      }
    } else {
      showFeedback(result.message, true);
    }
  };

  function openModal() {
    if (currentGoalState) {
      els.editTitle.value = currentGoalState.title;
      els.editAmount.value = currentGoalState.raw_target_amount;
      els.editDate.value = currentGoalState.raw_target_date;
    }
    els.modalError.className = "feedback feedback-error hidden";
    els.editModal.classList.remove("hidden");
    els.editAmount.focus();
  }

  function closeModal() {
    els.editModal.classList.add("hidden");
  }

  function resetStoneForm() {
    editingStoneId = null;
    els.stoneFormHeading.textContent = "ADD MILESTONE";
    els.stoneSubmitBtn.textContent = "Add Milestone";
    els.stoneCancelEditBtn.classList.add("hidden");
    els.stoneTitleInput.value = "";
    els.stoneAmountInput.value = "";
    els.stoneDateInput.value = currentGoalState ? currentGoalState.raw_target_date : "";
  }

  function startStoneEdit(stoneId) {
    if (!currentGoalState || !currentGoalState.roadmap) return;
    const stone = (currentGoalState.roadmap.stones || []).find((s) => s.id === stoneId);
    if (!stone) return;
    editingStoneId = stone.id;
    els.stoneFormHeading.textContent = "EDIT MILESTONE";
    els.stoneSubmitBtn.textContent = "Save Milestone";
    els.stoneCancelEditBtn.classList.remove("hidden");
    els.stoneTitleInput.value = stone.title;
    els.stoneAmountInput.value = stone.raw_amount;
    els.stoneDateInput.value = stone.target_date;
    els.stoneModalError.className = "feedback feedback-error hidden";
    els.stoneTitleInput.focus();
  }

  function openStoneModal(stoneId = null) {
    els.stoneModalError.className = "feedback feedback-error hidden";
    if (currentGoalState && currentGoalState.roadmap) {
      renderStoneModalList(currentGoalState.roadmap.stones || []);
    }
    if (stoneId) {
      startStoneEdit(stoneId);
    } else {
      resetStoneForm();
    }
    els.stoneModal.classList.remove("hidden");
    if (!stoneId) els.stoneTitleInput.focus();
  }

  function closeStoneModal() {
    els.stoneModal.classList.add("hidden");
    resetStoneForm();
  }

  function openRecapModal() {
    els.recapFeedback.className = "feedback feedback-ok hidden";
    renderRecap();
    els.recapModal.classList.remove("hidden");
  }

  function closeRecapModal() {
    els.recapModal.classList.add("hidden");
  }

  function parseIsoLocalDate(isoStr) {
    const parts = (isoStr || "").split("-").map(Number);
    if (parts.length !== 3) return new Date();
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function openHabitCalendarModal(habitId) {
    if (!currentHabitsDash || !currentHabitsDash.habits) return;
    const habit = currentHabitsDash.habits.find((h) => h.id === habitId);
    if (!habit) return;
    calendarHabitId = habit.id;
    const todayDate = parseIsoLocalDate(currentHabitsDash.today_str);
    calendarYear = todayDate.getFullYear();
    calendarMonth = todayDate.getMonth();
    calendarSelectedDate = currentHabitsDash.today_str;
    els.calModalError.className = "feedback feedback-error hidden";
    renderHabitCalendar();
    els.habitCalendarModal.classList.remove("hidden");
  }

  function closeHabitCalendarModal() {
    els.habitCalendarModal.classList.add("hidden");
    calendarHabitId = null;
  }

  function renderHabitCalendar() {
    if (!currentHabitsDash || !calendarHabitId) return;
    const habit = (currentHabitsDash.habits || []).find((h) => h.id === calendarHabitId);
    if (!habit) {
      closeHabitCalendarModal();
      return;
    }

    const isCount = habit.habit_type === "count";
    const unitTxt = habit.unit ? ` ${habit.unit}` : "";
    const todayStr = currentHabitsDash.today_str;
    const todayDate = parseIsoLocalDate(todayStr);

    els.calHabitTitle.textContent = habit.name;
    els.calHabitSubtitle.textContent = isCount
      ? `Count target: ${habit.target_count}${unitTxt} · ${habit.current_streak}d streak · Best ${habit.best_streak}d`
      : `Done / Not Done · ${habit.current_streak}d streak · Best ${habit.best_streak}d`;

    const monthStart = new Date(calendarYear, calendarMonth, 1);
    els.calMonthLabel.textContent = monthStart.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    const atCurrentMonth =
      calendarYear > todayDate.getFullYear() ||
      (calendarYear === todayDate.getFullYear() && calendarMonth >= todayDate.getMonth());
    els.calNextBtn.disabled = atCurrentMonth;

    const firstWeekdayMon = (monthStart.getDay() + 6) % 7;
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const completedSet = new Set(habit.completed_dates || []);
    const countsMap = habit.daily_counts || {};

    let cellsHtml = "";
    for (let i = 0; i < firstWeekdayMon; i += 1) {
      cellsHtml += '<div class="cal-spacer"></div>';
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const mStr = String(calendarMonth + 1).padStart(2, "0");
      const dStr = String(day).padStart(2, "0");
      const iso = `${calendarYear}-${mStr}-${dStr}`;
      const isFuture = iso > todayStr;
      const isToday = iso === todayStr;
      const isSelected = isCount && iso === calendarSelectedDate;

      let isDone = false;
      let isPartial = false;
      let markText = "·";
      if (isCount) {
        const val = Number(countsMap[iso] || 0);
        isDone = val >= habit.target_count;
        isPartial = val > 0 && val < habit.target_count;
        markText = val > 0 ? String(val) : isFuture ? "" : "0";
      } else {
        isDone = completedSet.has(iso);
        markText = isDone ? "✓" : isFuture ? "" : "·";
      }

      const cls = [
        "cal-day-btn",
        isDone ? "done" : "",
        isPartial ? "partial" : "",
        isToday ? "today" : "",
        isSelected ? "selected" : "",
      ]
        .filter(Boolean)
        .join(" ");

      cellsHtml += `
        <button
          type="button"
          class="${cls}"
          data-cal-date="${iso}"
          ${isFuture ? "disabled" : ""}
          title="${escapeHtml(iso)}"
        >
          <span class="cal-day-num">${day}</span>
          <span class="cal-day-mark">${escapeHtml(markText)}</span>
        </button>`;
    }
    els.calGrid.innerHTML = cellsHtml;

    if (isCount) {
      els.calModeHint.textContent = "Click any date to select it, then edit reps below.";
      els.calRepEditor.classList.remove("hidden");
      if (!calendarSelectedDate || calendarSelectedDate > todayStr) {
        calendarSelectedDate = todayStr;
      }
      const selDateObj = parseIsoLocalDate(calendarSelectedDate);
      els.calSelectedDateLabel.textContent = selDateObj.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      const selCount = Number(countsMap[calendarSelectedDate] || 0);
      els.calSelectedProgress.textContent = `${selCount} / ${habit.target_count}${unitTxt}`;
      if (document.activeElement !== els.calRepInput) {
        els.calRepInput.value = String(selCount);
      }
    } else {
      els.calModeHint.textContent = "Click any date up to today to mark done or undo.";
      els.calRepEditor.classList.add("hidden");
    }
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => copyTextFallback(text));
    }
    return Promise.resolve(copyTextFallback(text));
  }

  function copyTextFallback(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
    } finally {
      document.body.removeChild(area);
    }
  }

  els.reminderToggleBtn.addEventListener("click", () => {
    const currentlyOn = currentGoalState && currentGoalState.reminder ? currentGoalState.reminder.enabled : true;
    postAction({
      action: "reminder_update",
      enabled: !currentlyOn,
      time_hhmm: els.reminderTimeInput.value,
    });
  });

  els.reminderTimeInput.addEventListener("change", () => {
    const currentlyOn = currentGoalState && currentGoalState.reminder ? currentGoalState.reminder.enabled : true;
    postAction({
      action: "reminder_update",
      enabled: currentlyOn,
      time_hhmm: els.reminderTimeInput.value,
    });
  });

  els.reminderTestBtn.addEventListener("click", () => {
    postAction({ action: "reminder_test" });
  });

  els.incomeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    getAudioContext();
    hideFeedback();
    postAction({
      action: "add_income",
      amount: els.amountInput.value,
      note: els.noteInput.value,
    });
  });

  els.setTotalBtn.addEventListener("click", () => {
    getAudioContext();
    hideFeedback();
    postAction({
      action: "set_total",
      amount: els.amountInput.value,
      note: els.noteInput.value,
    });
  });

  document.querySelectorAll(".chip[data-fill]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const addVal = Number(chip.getAttribute("data-fill"));
      const existing = Number(els.amountInput.value.replace(/[^0-9.]/g, "")) || 0;
      const next = existing + addVal;
      els.amountInput.value = next.toLocaleString("en-US");
      els.amountInput.focus();
    });
  });

  els.logList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-delete-id]");
    if (!btn) return;
    postAction({
      action: "delete_entry",
      id: btn.getAttribute("data-delete-id"),
    });
  });

  els.undoLastBtn.addEventListener("click", () => {
    hideFeedback();
    postAction({ action: "undo_last" });
  });

  function disarmClear() {
    clearConfirmArmed = false;
    els.clearAllBtn.textContent = "Clear All";
    if (clearConfirmTimer) {
      clearTimeout(clearConfirmTimer);
      clearConfirmTimer = null;
    }
  }

  els.clearAllBtn.addEventListener("click", () => {
    if (!clearConfirmArmed) {
      clearConfirmArmed = true;
      els.clearAllBtn.textContent = "Confirm Clear?";
      clearConfirmTimer = setTimeout(disarmClear, 3000);
      return;
    }
    disarmClear();
    hideFeedback();
    postAction({ action: "clear_entries" });
  });

  els.openEditBtn.addEventListener("click", openModal);
  els.closeModalBtn.addEventListener("click", closeModal);
  els.cancelModalBtn.addEventListener("click", closeModal);
  els.editModal.addEventListener("click", (event) => {
    if (event.target === els.editModal) closeModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!els.editModal.classList.contains("hidden")) closeModal();
      if (!els.habitEditModal.classList.contains("hidden")) closeHabitEditModal();
      if (!els.stoneModal.classList.contains("hidden")) closeStoneModal();
      if (!els.recapModal.classList.contains("hidden")) closeRecapModal();
      if (!els.habitCalendarModal.classList.contains("hidden")) closeHabitCalendarModal();
      if (!els.nwItemModal.classList.contains("hidden")) closeNwModal();
    }
    if (event.altKey && event.key === "1") {
      event.preventDefault();
      switchPage("countdown");
    }
    if (event.altKey && event.key === "2") {
      event.preventDefault();
      switchPage("networth");
    }
    if (event.altKey && event.key === "3") {
      event.preventDefault();
      switchPage("habits");
    }
    if (event.altKey && event.key === "4") {
      event.preventDefault();
      switchPage("review");
    }
  });

  els.navCountdownBtn.addEventListener("click", () => switchPage("countdown"));
  els.navNetworthBtn.addEventListener("click", () => switchPage("networth"));
  els.navHabitsBtn.addEventListener("click", () => switchPage("habits"));
  els.navReviewBtn.addEventListener("click", () => switchPage("review"));
  els.focusAddHabitBtn.addEventListener("click", () => {
    els.habitNameInput.focus();
  });

  els.habitTypeToggle.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-habit-type]");
    if (!btn) return;
    setNewHabitType(btn.getAttribute("data-habit-type"));
  });

  els.habitEditTypeToggle.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-edit-habit-type]");
    if (!btn) return;
    setEditHabitType(btn.getAttribute("data-edit-habit-type"));
  });

  els.habitCadenceToggle.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-cadence]");
    if (!btn) return;
    setNewHabitCadence(btn.getAttribute("data-cadence"));
  });

  els.habitEditCadenceToggle.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-edit-cadence]");
    if (!btn) return;
    setEditHabitCadence(btn.getAttribute("data-edit-cadence"));
  });

  els.habitAddForm.addEventListener("submit", (event) => {
    event.preventDefault();
    hideHabitFeedback();
    postAction({
      action: "habit_add",
      name: els.habitNameInput.value,
      category: els.habitCategoryInput.value,
      cadence: newHabitCadence,
      habit_type: newHabitType,
      target_count: newHabitType === "count" ? els.habitTargetInput.value : "1",
      unit: newHabitType === "count" ? els.habitUnitInput.value : "",
    });
  });

  function handleHabitClick(event) {
    const calBtn = event.target.closest("[data-habit-calendar]");
    if (calBtn) {
      openHabitCalendarModal(calBtn.getAttribute("data-habit-calendar"));
      return;
    }
    const incBtn = event.target.closest("[data-habit-inc]");
    if (incBtn && currentHabitsDash) {
      getAudioContext();
      postAction({
        action: "habit_increment",
        id: incBtn.getAttribute("data-habit-inc"),
        date: incBtn.getAttribute("data-habit-date") || currentHabitsDash.today_str,
        delta: Number(incBtn.getAttribute("data-delta") || 1),
      });
      return;
    }
    const toggleBtn = event.target.closest("[data-habit-toggle]");
    if (toggleBtn) {
      getAudioContext();
      postAction({
        action: "habit_toggle",
        id: toggleBtn.getAttribute("data-habit-toggle"),
        date: toggleBtn.getAttribute("data-habit-date"),
      });
      return;
    }
    const editBtn = event.target.closest("[data-habit-edit]");
    if (editBtn) {
      openHabitEditModal(editBtn.getAttribute("data-habit-edit"));
      return;
    }
    const delBtn = event.target.closest("[data-habit-delete]");
    if (delBtn) {
      postAction({
        action: "habit_delete",
        id: delBtn.getAttribute("data-habit-delete"),
      });
    }
  }

  els.habitsTodayList.addEventListener("click", handleHabitClick);
  els.habitsTodayList.addEventListener("change", (event) => {
    const input = event.target.closest("[data-habit-count-input]");
    if (!input) return;
    getAudioContext();
    postAction({
      action: "habit_set_count",
      id: input.getAttribute("data-habit-count-input"),
      date: input.getAttribute("data-habit-date"),
      count: input.value,
    });
  });
  els.habitsTodayList.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches("[data-habit-count-input]")) {
      event.target.blur();
    }
  });
  els.habitsMatrixWrap.addEventListener("click", handleHabitClick);

  els.heatmapGrid.addEventListener("mouseover", (event) => {
    const cell = event.target.closest("[data-hm-info]");
    if (!cell) return;
    els.heatmapHoverInfo.textContent = cell.getAttribute("data-hm-info");
  });

  els.heatmapGrid.addEventListener("mouseleave", () => {
    els.heatmapHoverInfo.textContent = "Hover any square to inspect daily completion";
  });

  els.closeHabitModalBtn.addEventListener("click", closeHabitEditModal);
  els.cancelHabitModalBtn.addEventListener("click", closeHabitEditModal);
  els.habitEditModal.addEventListener("click", (event) => {
    if (event.target === els.habitEditModal) closeHabitEditModal();
  });

  els.closeCalModalBtn.addEventListener("click", closeHabitCalendarModal);
  els.calDoneBtn.addEventListener("click", closeHabitCalendarModal);
  els.habitCalendarModal.addEventListener("click", (event) => {
    if (event.target === els.habitCalendarModal) closeHabitCalendarModal();
  });
  els.calPrevBtn.addEventListener("click", () => {
    if (calendarMonth === 0) {
      calendarMonth = 11;
      calendarYear -= 1;
    } else {
      calendarMonth -= 1;
    }
    els.calModalError.className = "feedback feedback-error hidden";
    renderHabitCalendar();
  });
  els.calNextBtn.addEventListener("click", () => {
    if (els.calNextBtn.disabled) return;
    if (calendarMonth === 11) {
      calendarMonth = 0;
      calendarYear += 1;
    } else {
      calendarMonth += 1;
    }
    els.calModalError.className = "feedback feedback-error hidden";
    renderHabitCalendar();
  });
  els.calGrid.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-cal-date]");
    if (!btn || btn.disabled || !currentHabitsDash || !calendarHabitId) return;
    const habit = (currentHabitsDash.habits || []).find((h) => h.id === calendarHabitId);
    if (!habit) return;
    const iso = btn.getAttribute("data-cal-date");
    els.calModalError.className = "feedback feedback-error hidden";

    if (habit.habit_type === "count") {
      calendarSelectedDate = iso;
      const val = Number((habit.daily_counts || {})[iso] || 0);
      els.calRepInput.value = String(val);
      renderHabitCalendar();
      els.calRepInput.focus();
      els.calRepInput.select();
    } else {
      getAudioContext();
      postAction({
        action: "habit_toggle",
        id: habit.id,
        date: iso,
      });
    }
  });
  els.calRepEditor.addEventListener("click", (event) => {
    const stepBtn = event.target.closest("[data-cal-inc]");
    if (!stepBtn || !calendarHabitId || !calendarSelectedDate) return;
    getAudioContext();
    postAction({
      action: "habit_increment",
      id: calendarHabitId,
      date: calendarSelectedDate,
      delta: Number(stepBtn.getAttribute("data-cal-inc") || 1),
    });
  });
  els.calSetTargetBtn.addEventListener("click", () => {
    if (!calendarHabitId || !calendarSelectedDate || !currentHabitsDash) return;
    const habit = (currentHabitsDash.habits || []).find((h) => h.id === calendarHabitId);
    if (!habit) return;
    getAudioContext();
    els.calRepInput.value = String(habit.target_count);
    postAction({
      action: "habit_set_count",
      id: calendarHabitId,
      date: calendarSelectedDate,
      count: String(habit.target_count),
    });
  });
  els.calRepEditor.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!calendarHabitId || !calendarSelectedDate) return;
    getAudioContext();
    postAction({
      action: "habit_set_count",
      id: calendarHabitId,
      date: calendarSelectedDate,
      count: els.calRepInput.value,
    });
  });

  els.openStonesBtn.addEventListener("click", () => openStoneModal());
  els.closeStoneModalBtn.addEventListener("click", closeStoneModal);
  els.doneStoneModalBtn.addEventListener("click", closeStoneModal);
  els.stoneCancelEditBtn.addEventListener("click", resetStoneForm);
  els.stoneModal.addEventListener("click", (event) => {
    if (event.target === els.stoneModal) closeStoneModal();
  });
  els.stoneAutoPlanBtn.addEventListener("click", () => {
    postAction({ action: "stone_auto_plan" });
  });
  els.stoneModalList.addEventListener("click", (event) => {
    const editBtn = event.target.closest("[data-stone-edit]");
    if (editBtn) {
      startStoneEdit(editBtn.getAttribute("data-stone-edit"));
      return;
    }
    const delBtn = event.target.closest("[data-stone-delete]");
    if (delBtn) {
      const id = delBtn.getAttribute("data-stone-delete");
      if (editingStoneId === id) resetStoneForm();
      postAction({ action: "stone_delete", id });
    }
  });
  els.stonesGrid.addEventListener("click", (event) => {
    const autoBtn = event.target.closest("[data-stone-auto]");
    if (autoBtn) {
      postAction({ action: "stone_auto_plan" });
      return;
    }
    const card = event.target.closest("[data-stone-card-id]");
    if (card) {
      openStoneModal(card.getAttribute("data-stone-card-id"));
    }
  });
  els.stoneForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (editingStoneId) {
      postAction({
        action: "stone_update",
        id: editingStoneId,
        title: els.stoneTitleInput.value,
        amount: els.stoneAmountInput.value,
        target_date: els.stoneDateInput.value,
      });
    } else {
      postAction({
        action: "stone_add",
        title: els.stoneTitleInput.value,
        amount: els.stoneAmountInput.value,
        target_date: els.stoneDateInput.value,
      });
    }
  });

  els.openRecapBtn.addEventListener("click", openRecapModal);
  els.closeRecapModalBtn.addEventListener("click", closeRecapModal);
  els.recapDoneBtn.addEventListener("click", closeRecapModal);
  els.recapModal.addEventListener("click", (event) => {
    if (event.target === els.recapModal) closeRecapModal();
  });
  els.recapWeekToggle.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-recap-week]");
    if (!btn) return;
    activeRecapKey = btn.getAttribute("data-recap-week");
    els.recapFeedback.className = "feedback feedback-ok hidden";
    renderRecap();
  });
  els.recapCopyBtn.addEventListener("click", () => {
    if (!currentGoalState || !currentGoalState.weekly_recap) return;
    const data = currentGoalState.weekly_recap[activeRecapKey];
    if (!data || !data.markdown_text) return;
    copyTextToClipboard(data.markdown_text).then(() => {
      els.recapFeedback.textContent = "Copied Markdown recap to clipboard.";
      els.recapFeedback.className = "feedback feedback-ok";
    });
  });
  els.recapForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!currentGoalState || !currentGoalState.weekly_recap) return;
    const data = currentGoalState.weekly_recap[activeRecapKey];
    if (!data) return;
    postAction({
      action: "recap_save_note",
      week_key: data.week_key,
      win_note: els.recapWinInput.value,
      focus_note: els.recapFocusInput.value,
    });
  });

  els.habitEditForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!editingHabitId) return;
    postAction({
      action: "habit_update",
      id: editingHabitId,
      name: els.habitEditName.value,
      category: els.habitEditCategory.value,
      cadence: editHabitCadence,
      habit_type: editHabitType,
      target_count: editHabitType === "count" ? els.habitEditTarget.value : "1",
      unit: editHabitType === "count" ? els.habitEditUnit.value : "",
    });
  });

  els.editGoalForm.addEventListener("submit", (event) => {
    event.preventDefault();
    postAction({
      action: "update_goal",
      title: els.editTitle.value,
      target_amount: els.editAmount.value,
      target_date: els.editDate.value,
    });
  });

  document.addEventListener("DOMContentLoaded", () => {
    postAction({ action: "ready" });
    setInterval(tickLocalClock, 1000);
  });

  function showNwFeedback(message, isError) {
    els.nwInlineFeedback.textContent = message;
    els.nwInlineFeedback.className = `feedback ${isError ? "feedback-error" : "feedback-ok"}`;
  }

  function disarmNwDelete() {
    armedNwDeleteKey = null;
    if (armedNwDeleteTimer) {
      clearTimeout(armedNwDeleteTimer);
      armedNwDeleteTimer = null;
    }
    document.querySelectorAll("[data-nw-delete]").forEach((btn) => {
      btn.classList.remove("armed");
      btn.textContent = "Delete";
    });
  }

  function renderNetWorthChart(snapshots) {
    if (!snapshots || snapshots.length === 0) {
      els.nwChartWrap.innerHTML =
        '<div class="empty-state">No monthly snapshots yet. Record your first snapshot above to plot wealth over time.</div>';
      return;
    }

    const width = 560;
    const height = 185;
    const padL = 62;
    const padR = 16;
    const padT = 16;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const allVals = [];
    snapshots.forEach((s) => {
      allVals.push(s.net_worth, s.total_assets, s.total_liabilities);
    });
    allVals.push(0);
    let minVal = Math.min(...allVals);
    let maxVal = Math.max(...allVals);
    if (maxVal === minVal) {
      maxVal += 1000;
    }
    const span = maxVal - minVal;
    const yFor = (val) => padT + ((maxVal - val) / span) * plotH;
    const xFor = (idx) =>
      snapshots.length === 1 ? padL + plotW / 2 : padL + (idx / (snapshots.length - 1)) * plotW;

    const yZero = yFor(0);
    const formatCompactTick = (val) => {
      const sign = val < 0 ? "-" : "";
      const abs = Math.abs(val);
      if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
      if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(0)}K`;
      return `${sign}$${Math.round(abs)}`;
    };

    const pointsFor = (key) => snapshots.map((s, i) => `${xFor(i).toFixed(1)},${yFor(s[key]).toFixed(1)}`).join(" ");
    const nwDots = snapshots
      .map(
        (s, i) => `
          <circle cx="${xFor(i).toFixed(1)}" cy="${yFor(s.net_worth).toFixed(1)}" r="4" fill="#e2b468" stroke="#111110" stroke-width="1.5">
            <title>${escapeHtml(s.month_label)}: Net Worth ${escapeHtml(s.formatted_net_worth)} (Assets ${escapeHtml(s.formatted_assets)} · Liabilities ${escapeHtml(s.formatted_liabilities)})</title>
          </circle>`
      )
      .join("");

    const xLabels = snapshots
      .map((s, i) => {
        if (snapshots.length > 8 && i % 2 === 1 && i !== snapshots.length - 1) return "";
        return `<text x="${xFor(i).toFixed(1)}" y="${height - 7}" text-anchor="middle" fill="#8a867c" font-size="9.5" font-family="monospace">${escapeHtml(s.month_label)}</text>`;
      })
      .join("");

    const lineMarkup = (key, color, dash, widthPx) =>
      snapshots.length >= 2
        ? `<polyline fill="none" stroke="${color}" stroke-width="${widthPx}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linecap="round" stroke-linejoin="round" points="${pointsFor(key)}" />`
        : "";

    els.nwChartWrap.innerHTML = `
      <svg class="nw-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <line x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" stroke="rgba(255,255,255,0.06)" />
        <line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${width - padR}" y2="${yZero.toFixed(1)}" stroke="rgba(255,255,255,0.16)" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${(padT + plotH).toFixed(1)}" x2="${width - padR}" y2="${(padT + plotH).toFixed(1)}" stroke="rgba(255,255,255,0.06)" />
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" fill="#8a867c" font-size="9.5" font-family="monospace">${escapeHtml(formatCompactTick(maxVal))}</text>
        <text x="${padL - 6}" y="${(yZero + 3).toFixed(1)}" text-anchor="end" fill="#8a867c" font-size="9.5" font-family="monospace">$0</text>
        ${minVal < 0 ? `<text x="${padL - 6}" y="${(padT + plotH + 3).toFixed(1)}" text-anchor="end" fill="#fca5a5" font-size="9.5" font-family="monospace">${escapeHtml(formatCompactTick(minVal))}</text>` : ""}
        ${lineMarkup("total_assets", "#34d399", "4 4", 1.5)}
        ${lineMarkup("total_liabilities", "#fca5a5", "4 4", 1.5)}
        ${lineMarkup("net_worth", "#e2b468", "", 2.5)}
        ${nwDots}
        ${xLabels}
      </svg>
      <div class="nw-chart-legend">
        <span class="nw-legend-item"><span class="nw-legend-dot" style="background:#e2b468"></span>Net Worth</span>
        <span class="nw-legend-item"><span class="nw-legend-dot" style="background:#34d399"></span>Total Assets</span>
        <span class="nw-legend-item"><span class="nw-legend-dot" style="background:#fca5a5"></span>Total Liabilities</span>
      </div>`;
  }

  function renderCategoryBars(el, rows, isLiability) {
    if (!rows || rows.length === 0) {
      el.innerHTML = `<div class="empty-state">${isLiability ? "No liabilities recorded." : "No assets recorded."}</div>`;
      return;
    }
    el.innerHTML = rows
      .map(
        (r) => `
          <div class="nw-cat-row">
            <div class="nw-cat-head">
              <span class="nw-cat-name">${escapeHtml(r.category)} (${r.count})</span>
              <span class="nw-cat-val">${escapeHtml(r.formatted_total)} · ${r.share_pct.toFixed(1)}%</span>
            </div>
            <div class="trajectory-bar-track">
              <div class="trajectory-bar-fill" style="width:${Math.min(100, Math.max(2, r.share_pct))}%; background:${isLiability ? "#fca5a5" : "var(--sage)"}"></div>
            </div>
          </div>`
      )
      .join("");
  }

  function renderNetWorth(nw, incMetrics) {
    if (!nw || !incMetrics) return;
    currentNetWorthDash = nw;

    // 1. Countdown Primary Hero uses Net Worth Progress toward Target
    const nwPct = nw.percentage;
    els.percentChip.textContent = `${nwPct.toFixed(1)}%`;
    els.percentChip.classList.toggle("negative", nw.is_negative);
    els.ringPct.textContent = `${Math.round(nwPct)}%`;
    els.ringFill.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - nw.clamped_fraction));

    els.amountMade.classList.toggle("negative", nw.is_negative);
    animateMoneyCounter(nw.net_worth, nw.formatted_net_worth);
    els.amountTargetLine.textContent = `of ${nw.formatted_target} net worth target`;
    renderPowerCells(nw.clamped_fraction);

    els.kpiRemaining.textContent = nw.formatted_remaining;
    els.kpiDay.textContent = nw.formatted_per_day;
    els.kpiWeek.textContent = nw.formatted_per_week;
    els.kpiMonth.textContent = nw.formatted_per_month;

    // Dual independent progress comparison cards on Countdown Dashboard
    els.dashNwPct.textContent = `${nwPct.toFixed(1)}%`;
    els.dashNwPct.classList.toggle("negative", nw.is_negative);
    els.dashNwVal.textContent = nw.formatted_net_worth;
    els.dashNwRem.textContent = `· ${nw.formatted_remaining} left`;
    els.dashNwFill.style.width = `${Math.min(100, Math.max(0, nw.clamped_fraction * 100))}%`;
    els.dashNwSub.textContent = `Assets: ${nw.formatted_total_assets} · Liabilities: ${nw.formatted_total_liabilities}`;

    const incPct = incMetrics.percentage;
    els.dashIncPct.textContent = `${incPct.toFixed(1)}%`;
    els.dashIncVal.textContent = incMetrics.formatted_current;
    els.dashIncRem.textContent = `· ${incMetrics.formatted_remaining} left`;
    els.dashIncFill.style.width = `${Math.min(100, Math.max(0, incMetrics.clamped_fraction * 100))}%`;
    els.dashIncSub.textContent = `Cumulative income earned toward ${incMetrics.formatted_target}`;

    // Income pace / projection cards stay on income metrics
    els.monthQuotaPct.textContent = `${incMetrics.month_pct.toFixed(1)}%`;
    els.monthEarnedVal.textContent = incMetrics.formatted_month_earned;
    els.monthQuotaVal.textContent = `/ ${incMetrics.formatted_month_quota}`;
    els.monthQuotaFill.style.width = `${Math.min(100, Math.max(0, incMetrics.month_pct))}%`;

    const projStatus = incMetrics.projection_status || "none";
    const statusLabels = { ahead: "On pace", behind: "Needs lift", reached: "Complete", none: "No pace" };
    els.projStatusTag.textContent = statusLabels[projStatus] || "No pace";
    els.projStatusTag.className = `trajectory-badge ${projStatus}`;
    els.projDateVal.textContent = incMetrics.projected_date_label;
    els.projSubtext.textContent = incMetrics.projected_subtext;

    // 2. Net Worth Tab Header & Summary
    els.nwHeaderPct.textContent = `${Math.round(nwPct)}%`;
    els.nwHeaderPill.textContent = nw.is_negative ? "Negative Net Worth" : `${nw.formatted_net_worth} Net Worth`;
    els.nwHeaderSub.textContent = `Assets: ${nw.formatted_total_assets} · Liabilities: ${nw.formatted_total_liabilities}`;
    els.navNwBadge.classList.toggle("hidden", !nw.needs_month_reminder);
    els.nwReminderBanner.classList.toggle("hidden", !nw.needs_month_reminder);
    if (nw.needs_month_reminder) {
      els.nwReminderCopy.textContent = `End of ${nw.current_month_label} — record your snapshot to keep historical wealth tracking complete.`;
    }

    els.nwGoalChip.textContent = `${nwPct.toFixed(1)}% of ${nw.formatted_target}`;
    els.nwGoalChip.classList.toggle("negative", nw.is_negative);
    els.nwTotalAssets.textContent = nw.formatted_total_assets;
    els.nwTotalLiabilities.textContent = nw.formatted_total_liabilities;
    els.nwNetWorth.textContent = nw.formatted_net_worth;
    els.nwNetWorth.classList.toggle("negative", nw.is_negative);
    els.nwGoalFill.style.width = `${Math.min(100, Math.max(0, nw.clamped_fraction * 100))}%`;
    els.nwGoalRemaining.textContent = `${nw.formatted_remaining} remaining to ${nw.formatted_target} Net Worth goal`;
    els.nwGoalPace.textContent = `${nw.formatted_per_month}/mo required pace`;

    els.nwPrevMonthLbl.textContent = `PREV (${nw.prev_month_label.toUpperCase()})`;
    els.nwPrevMonthVal.textContent = nw.formatted_prev_net_worth;
    els.nwCurMonthVal.textContent = nw.formatted_net_worth;
    els.nwMomDelta.textContent = nw.formatted_mom_delta;
    els.nwMomDelta.className = `kpi-value ${nw.mom_direction === "up" ? "nw-mom-up" : nw.mom_direction === "down" ? "nw-mom-down" : ""}`;
    els.nwMomPct.textContent = nw.mom_pct_label;
    els.nwMomPct.className = `kpi-value ${nw.mom_direction === "up" ? "nw-mom-up" : nw.mom_direction === "down" ? "nw-mom-down" : ""}`;

    // 3. Monthly Snapshots & Chart
    els.nwSnapshotStatus.textContent = nw.has_current_month_snapshot
      ? `Recorded for ${nw.current_month_label}`
      : `${nw.current_month_label} pending`;
    els.nwSnapshotBtn.disabled = nw.has_current_month_snapshot;
    els.nwHeaderSnapshotBtn.disabled = nw.has_current_month_snapshot;
    renderNetWorthChart(nw.snapshots);

    const snapsDesc = nw.snapshots_newest_first || [];
    if (snapsDesc.length === 0) {
      els.nwSnapshotList.innerHTML =
        '<div class="empty-state">Snapshots are immutable monthly checkpoints. Record one above!</div>';
    } else {
      els.nwSnapshotList.innerHTML = snapsDesc
        .map(
          (s) => `
            <div class="nw-snapshot-row">
              <div>
                <div class="nw-snap-month">${escapeHtml(s.month_label)}</div>
                <div class="nw-snap-date">${escapeHtml(s.snapshot_date)}</div>
              </div>
              <div class="nw-snap-breakdown">
                Assets ${escapeHtml(s.formatted_assets)} · Debt ${escapeHtml(s.formatted_liabilities)}
              </div>
              <div class="nw-snap-right">
                <div class="nw-snap-worth ${s.net_worth < 0 ? "negative" : ""}">${escapeHtml(s.formatted_net_worth)}</div>
                <div class="nw-snap-delta">${escapeHtml(s.delta_formatted)}${s.delta_pct_label !== "—" ? ` (${escapeHtml(s.delta_pct_label)})` : ""}</div>
              </div>
            </div>`
        )
        .join("");
    }

    // 4. Breakdowns & Ledgers
    renderCategoryBars(els.nwAssetCats, nw.asset_breakdown, false);
    renderCategoryBars(els.nwLiabilityCats, nw.liability_breakdown, true);

    els.nwAssetsTotalBadge.textContent = nw.formatted_total_assets;
    if (!nw.assets || nw.assets.length === 0) {
      els.nwAssetsList.innerHTML =
        '<div class="empty-state">No assets yet. Add cash, bank balances, stocks, or equity.</div>';
    } else {
      els.nwAssetsList.innerHTML = nw.assets
        .map(
          (a) => `
            <div class="nw-item-card">
              <div class="nw-item-main">
                <div class="nw-item-title-line">
                  <span class="nw-item-name">${escapeHtml(a.name)}</span>
                  <span class="habit-tag">${escapeHtml(a.category)}</span>
                </div>
                ${a.description ? `<div class="nw-item-desc">${escapeHtml(a.description)}</div>` : ""}
                <div class="nw-item-meta">Updated ${escapeHtml(a.updated_at)}</div>
              </div>
              <div class="nw-item-right">
                <span class="nw-item-val asset">${escapeHtml(a.formatted_value)}</span>
                <div class="nw-item-actions">
                  <button type="button" class="delete-entry-btn" data-nw-edit-kind="asset" data-nw-edit-id="${escapeHtml(a.id)}">Edit</button>
                  <button type="button" class="delete-entry-btn" data-nw-delete="asset:${escapeHtml(a.id)}">Delete</button>
                </div>
              </div>
            </div>`
        )
        .join("");
    }

    els.nwLiabilitiesTotalBadge.textContent = nw.formatted_total_liabilities;
    if (!nw.liabilities || nw.liabilities.length === 0) {
      els.nwLiabilitiesList.innerHTML =
        '<div class="empty-state">No liabilities recorded. Add loans or credit card debt if applicable.</div>';
    } else {
      els.nwLiabilitiesList.innerHTML = nw.liabilities
        .map(
          (d) => `
            <div class="nw-item-card">
              <div class="nw-item-main">
                <div class="nw-item-title-line">
                  <span class="nw-item-name">${escapeHtml(d.name)}</span>
                  <span class="habit-tag">${escapeHtml(d.category)}</span>
                </div>
                ${d.description ? `<div class="nw-item-desc">${escapeHtml(d.description)}</div>` : ""}
                <div class="nw-item-meta">Updated ${escapeHtml(d.updated_at)}</div>
              </div>
              <div class="nw-item-right">
                <span class="nw-item-val liability">${escapeHtml(d.formatted_amount)}</span>
                <div class="nw-item-actions">
                  <button type="button" class="delete-entry-btn" data-nw-edit-kind="liability" data-nw-edit-id="${escapeHtml(d.id)}">Edit</button>
                  <button type="button" class="delete-entry-btn" data-nw-delete="liability:${escapeHtml(d.id)}">Delete</button>
                </div>
              </div>
            </div>`
        )
        .join("");
    }
  }

  function renderNwCategoryChips() {
    if (!currentNetWorthDash) return;
    const cats =
      editingNwKind === "liability"
        ? currentNetWorthDash.liability_categories
        : currentNetWorthDash.asset_categories;
    if (!cats.includes(selectedNwCategory)) {
      selectedNwCategory = cats[0];
    }
    els.nwCategoryChips.innerHTML = cats
      .map(
        (cat) =>
          `<button type="button" class="nw-cat-chip ${cat === selectedNwCategory ? "active" : ""}" data-nw-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
      )
      .join("");
  }

  function setNwModalKind(kind) {
    editingNwKind = kind === "liability" ? "liability" : "asset";
    const isLiability = editingNwKind === "liability";
    els.nwKindToggle.querySelectorAll("[data-nw-kind]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-nw-kind") === editingNwKind);
    });
    els.nwItemAmountLabel.textContent = isLiability ? "Outstanding Amount ($)" : "Estimated Value ($)";
    if (!editingNwId) {
      els.nwModalTitle.textContent = isLiability ? "Add Liability" : "Add Asset";
    }
    renderNwCategoryChips();
  }

  function openNwModal(kind, itemId = null) {
    if (!currentNetWorthDash) return;
    editingNwId = itemId;
    els.nwModalError.className = "feedback feedback-error hidden";
    els.nwKindToggleGroup.classList.toggle("hidden", Boolean(itemId));

    const todayStr = (currentHabitsDash && currentHabitsDash.today_str) || new Date().toISOString().slice(0, 10);
    setNwModalKind(kind);

    if (itemId) {
      const sourceList = kind === "liability" ? currentNetWorthDash.liabilities : currentNetWorthDash.assets;
      const item = (sourceList || []).find((x) => x.id === itemId);
      if (!item) return;
      els.nwModalTitle.textContent = kind === "liability" ? "Edit Liability" : "Edit Asset";
      els.nwItemName.value = item.name;
      selectedNwCategory = item.category;
      renderNwCategoryChips();
      els.nwItemAmount.value = kind === "liability" ? item.raw_amount : item.raw_value;
      els.nwItemDate.value = item.updated_at;
      els.nwItemDesc.value = item.description || "";
    } else {
      els.nwItemName.value = "";
      els.nwItemAmount.value = "";
      els.nwItemDate.value = todayStr;
      els.nwItemDesc.value = "";
    }
    els.nwItemModal.classList.remove("hidden");
    els.nwItemName.focus();
  }

  function closeNwModal() {
    els.nwItemModal.classList.add("hidden");
    editingNwId = null;
  }

  function handleNwListClick(event) {
    const editBtn = event.target.closest("[data-nw-edit-id]");
    if (editBtn) {
      openNwModal(editBtn.getAttribute("data-nw-edit-kind"), editBtn.getAttribute("data-nw-edit-id"));
      return;
    }
    const delBtn = event.target.closest("[data-nw-delete]");
    if (!delBtn) return;
    const key = delBtn.getAttribute("data-nw-delete");
    if (armedNwDeleteKey !== key) {
      disarmNwDelete();
      armedNwDeleteKey = key;
      delBtn.classList.add("armed");
      delBtn.textContent = "Confirm?";
      armedNwDeleteTimer = setTimeout(disarmNwDelete, 3500);
      return;
    }
    disarmNwDelete();
    const [kind, id] = key.split(":");
    postAction({
      action: kind === "liability" ? "nw_delete_liability" : "nw_delete_asset",
      id,
    });
  }

  els.openNwFromDashBtn.addEventListener("click", () => switchPage("networth"));
  els.nwAddAssetBtn.addEventListener("click", () => openNwModal("asset"));
  els.nwAddLiabilityBtn.addEventListener("click", () => openNwModal("liability"));
  els.nwSnapshotBtn.addEventListener("click", () => postAction({ action: "nw_create_snapshot" }));
  els.nwHeaderSnapshotBtn.addEventListener("click", () => postAction({ action: "nw_create_snapshot" }));
  els.nwReminderSnapBtn.addEventListener("click", () => postAction({ action: "nw_create_snapshot" }));
  els.nwAssetsList.addEventListener("click", handleNwListClick);
  els.nwLiabilitiesList.addEventListener("click", handleNwListClick);
  els.closeNwModalBtn.addEventListener("click", closeNwModal);
  els.cancelNwModalBtn.addEventListener("click", closeNwModal);
  els.nwItemModal.addEventListener("click", (event) => {
    if (event.target === els.nwItemModal) closeNwModal();
  });
  els.nwKindToggle.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-nw-kind]");
    if (!btn || editingNwId) return;
    setNwModalKind(btn.getAttribute("data-nw-kind"));
  });
  els.nwCategoryChips.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-nw-cat]");
    if (!chip) return;
    selectedNwCategory = chip.getAttribute("data-nw-cat");
    renderNwCategoryChips();
  });
  els.nwItemForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const isLiability = editingNwKind === "liability";
    const base = {
      name: els.nwItemName.value,
      category: selectedNwCategory,
      description: els.nwItemDesc.value,
      updated_at: els.nwItemDate.value,
    };
    if (editingNwId) {
      base.id = editingNwId;
    }
    if (isLiability) {
      base.action = editingNwId ? "nw_update_liability" : "nw_add_liability";
      base.amount = els.nwItemAmount.value;
    } else {
      base.action = editingNwId ? "nw_update_asset" : "nw_add_asset";
      base.value = els.nwItemAmount.value;
    }
    postAction(base);
  });

  // ---------------------------------------------------------------------------
  // Weekly Review & Performance Analysis
  // ---------------------------------------------------------------------------

  function showRevFeedback(message, isError) {
    if (!message) {
      els.revInlineFeedback.className = "feedback hidden";
      return;
    }
    els.revInlineFeedback.textContent = message;
    els.revInlineFeedback.className = `feedback ${isError ? "feedback-error" : "feedback-ok"}`;
  }

  function updateConfigWeightsSum() {
    const sum =
      (Number(els.cfgWBiz.value) || 0) +
      (Number(els.cfgWHab.value) || 0) +
      (Number(els.cfgWProd.value) || 0) +
      (Number(els.cfgWDev.value) || 0) +
      (Number(els.cfgWFin.value) || 0);
    els.revWeightsSum.textContent = String(Math.round(sum * 10) / 10);
    els.revWeightsSum.style.color = Math.abs(sum - 100) <= 0.01 ? "var(--sage)" : "#fca5a5";
  }

  function renderWeeklyReviewChart(points) {
    if (!points || points.length === 0) {
      els.revHistoryChart.innerHTML =
        '<div class="empty-state">No weekly history yet. Complete habits or archive reviews to plot performance trends.</div>';
      return;
    }

    const width = 520;
    const height = 165;
    const padL = 38;
    const padR = 16;
    const padT = 16;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const yFor = (val) => padT + ((100 - Math.min(100, Math.max(0, val))) / 100) * plotH;
    const xFor = (idx) =>
      points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;

    const polyPoints = points.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p.score).toFixed(1)}`).join(" ");
    const dots = points
      .map((p, i) => {
        const fill = p.is_selected ? "#ffffff" : p.is_archived ? "#34d399" : "#e2b468";
        const stroke = p.is_selected ? "#e2b468" : "#111110";
        return `
          <circle cx="${xFor(i).toFixed(1)}" cy="${yFor(p.score).toFixed(1)}" r="${p.is_selected ? 5 : 3.8}" fill="${fill}" stroke="${stroke}" stroke-width="1.6">
            <title>${escapeHtml(p.full_label)}: ${p.score.toFixed(1)}/100 (${p.is_archived ? "Archived" : "Live"})</title>
          </circle>`;
      })
      .join("");

    const xLabels = points
      .map((p, i) => {
        if (points.length > 7 && i % 2 === 1 && i !== points.length - 1) return "";
        return `<text x="${xFor(i).toFixed(1)}" y="${height - 6}" text-anchor="middle" fill="${p.is_selected ? "#e2b468" : "#8a867c"}" font-size="9.5" font-family="monospace">${escapeHtml(p.week_label)}</text>`;
      })
      .join("");

    els.revHistoryChart.innerHTML = `
      <svg class="nw-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <line x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" stroke="rgba(255,255,255,0.06)" />
        <line x1="${padL}" y1="${yFor(50).toFixed(1)}" x2="${width - padR}" y2="${yFor(50).toFixed(1)}" stroke="rgba(255,255,255,0.09)" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${(padT + plotH).toFixed(1)}" x2="${width - padR}" y2="${(padT + plotH).toFixed(1)}" stroke="rgba(255,255,255,0.08)" />
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" fill="#8a867c" font-size="9" font-family="monospace">100</text>
        <text x="${padL - 6}" y="${(yFor(50) + 3).toFixed(1)}" text-anchor="end" fill="#8a867c" font-size="9" font-family="monospace">50</text>
        <text x="${padL - 6}" y="${(padT + plotH + 3).toFixed(1)}" text-anchor="end" fill="#8a867c" font-size="9" font-family="monospace">0</text>
        ${points.length >= 2 ? `<polyline fill="none" stroke="#e2b468" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${polyPoints}" />` : ""}
        ${dots}
        ${xLabels}
      </svg>`;
  }

  function renderWeeklyReviewQuestions(groups, answers) {
    if (!groups) return;
    if (els.revQuestionsWrap.childElementCount === 0) {
      els.revQuestionsWrap.innerHTML = groups
        .map(
          (grp) => `
            <div class="rev-q-group">
              <div class="rev-q-group-title">${escapeHtml(grp.group)}</div>
              ${grp.questions
                .map(
                  (q) => `
                    <div class="rev-q-item">
                      <label for="rev-q-${escapeHtml(q.id)}">${escapeHtml(q.prompt)}</label>
                      <textarea id="rev-q-${escapeHtml(q.id)}" class="rev-q-textarea" data-rev-qid="${escapeHtml(q.id)}" placeholder="Write honest reflection..."></textarea>
                    </div>`
                )
                .join("")}
            </div>`
        )
        .join("");
    }
    els.revQuestionsWrap.querySelectorAll("[data-rev-qid]").forEach((ta) => {
      const qid = ta.getAttribute("data-rev-qid");
      ta.value = (answers && answers[qid]) || "";
    });
  }

  function collectWeeklyReviewDraftPayload() {
    const valOrNull = (inputEl) => {
      const raw = inputEl.value.trim();
      return raw === "" ? null : raw;
    };
    const answers = {};
    els.revQuestionsWrap.querySelectorAll("[data-rev-qid]").forEach((ta) => {
      const val = ta.value.trim();
      if (val) answers[ta.getAttribute("data-rev-qid")] = val;
    });
    return {
      week_key: currentWeeklyReviewDash ? currentWeeklyReviewDash.week_key : "",
      metrics: {
        prospects_researched: valOrNull(els.revMProspects),
        outreach_messages: valOrNull(els.revMOutreach),
        followups_completed: valOrNull(els.revMFollowups),
        replies_received: valOrNull(els.revMReplies),
        meetings_booked: valOrNull(els.revMMeetings),
        proposals_sent: valOrNull(els.revMProposals),
        clients_acquired: valOrNull(els.revMClients),
        business_revenue: valOrNull(els.revMRevenue),
        business_expenses: valOrNull(els.revMExpenses),
        deep_work_hours: valOrNull(els.revMDeepwork),
        priorities_days: valOrNull(els.revMPriorities),
        workout_days: valOrNull(els.revMWorkout),
        detox_days: valOrNull(els.revMDetox),
        learning_hours: valOrNull(els.revMLearning),
      },
      answers,
      plan: {
        one_thing: els.revPlanOnething.value.trim(),
        objectives: [
          els.revPlanObj0.value.trim(),
          els.revPlanObj1.value.trim(),
          els.revPlanObj2.value.trim(),
        ],
        business_target: els.revPlanBusiness.value.trim(),
        daily_outreach_target: valOrNull(els.revPlanOutreach),
        revenue_target: valOrNull(els.revPlanRevenue),
        learning_target: els.revPlanLearning.value.trim(),
        fitness_target: els.revPlanFitness.value.trim(),
        discipline_target: els.revPlanDiscipline.value.trim(),
      },
    };
  }

  function fmtOptDash(val, suffix = "") {
    if (val === null || val === undefined) return "—";
    if (typeof val === "number" && !Number.isInteger(val)) return `${val.toFixed(1)}${suffix}`;
    return `${val}${suffix}`;
  }

  function renderWeeklyReview(rev) {
    if (!rev) return;
    currentWeeklyReviewDash = rev;

    const scoreVal = Number(rev.score && rev.score.total_score ? rev.score.total_score : 0);
    const isCompleted = rev.status === "completed";

    // Sidebar badge & header
    els.navReviewBadge.classList.toggle("hidden", !rev.has_pending_review);
    els.revHeaderScore.textContent = scoreVal.toFixed(0);
    els.revHeaderStatus.textContent = isCompleted ? "Archived" : "Draft";
    els.revHeaderWeek.textContent = rev.week_label;

    // Pending Sunday reminder banner
    const pendingList = rev.pending_sunday_reviews || [];
    els.revPendingBanner.classList.toggle("hidden", pendingList.length === 0);
    if (pendingList.length > 0) {
      els.revPendingCopy.textContent = `${pendingList.length} uncompleted weekly review${pendingList.length === 1 ? "" : "s"} awaiting assessment & archive:`;
      els.revPendingActions.innerHTML = pendingList
        .map(
          (p) =>
            `<button type="button" class="btn-subtle" data-rev-jump-week="${escapeHtml(p.week_key)}">${escapeHtml(p.week_label)}</button>`
        )
        .join("");
    }

    // Navigation & Steps
    els.revWeekLabel.textContent = rev.week_label;
    els.revWeekStatusPill.textContent = isCompleted ? "Completed & Archived" : "Draft in Progress";
    els.revWeekStatusPill.className = `pill-tag ${isCompleted ? "done" : ""}`;
    els.revDaysCompleted.textContent = `Days Completed: ${rev.days_completed}/7`;
    els.revWeekSpanMeta.textContent = `${rev.week_start} → ${rev.week_end}`;
    els.revThisWeekBtn.disabled = rev.is_current_week;

    els.revStep1.className = "rev-step-pill done";
    els.revStep2.textContent = `2. Assessment (${rev.answered_count}/${rev.total_questions})`;
    els.revStep2.className = `rev-step-pill ${rev.answered_count >= rev.total_questions ? "done" : rev.answered_count > 0 ? "active" : ""}`;
    els.revStep3.className = `rev-step-pill ${rev.plan_ready ? "done" : "active"}`;
    els.revStep4.className = `rev-step-pill ${isCompleted ? "done" : ""}`;

    if (rev.carried_one_thing) {
      els.revCarriedText.textContent = rev.carried_one_thing;
      els.revCarriedCallout.classList.remove("hidden");
    } else {
      els.revCarriedCallout.classList.add("hidden");
    }

    // Score hero & Week-over-week comparison
    els.revTotalScore.textContent = scoreVal.toFixed(1);
    els.revCompThis.textContent = scoreVal.toFixed(1);
    els.revCompLast.textContent = rev.last_week_score !== null ? rev.last_week_score.toFixed(1) : "—";
    els.revCompAvg.textContent = rev.four_week_avg_score !== null ? rev.four_week_avg_score.toFixed(1) : "—";
    if (rev.score_delta_vs_last !== null) {
      const d = rev.score_delta_vs_last;
      els.revScoreDeltaChip.textContent = `${d >= 0 ? "+" : ""}${d.toFixed(1)} vs last week`;
      els.revScoreDeltaChip.className = `pill-tag ${d >= 0 ? "done" : "warn"}`;
    } else {
      els.revScoreDeltaChip.textContent = "First baseline";
      els.revScoreDeltaChip.className = "pill-tag";
    }

    // Score Categories breakdown
    els.revScoreCategories.innerHTML = (rev.score.categories || [])
      .map(
        (cat) => `
          <div class="rev-cat-item">
            <div class="rev-cat-top">
              <span class="rev-cat-label">${escapeHtml(cat.label)}</span>
              <span class="rev-cat-pts">${cat.score.toFixed(1)} / ${cat.max_score.toFixed(0)} pts</span>
            </div>
            <div class="trajectory-bar-track">
              <div class="trajectory-bar-fill" style="width:${Math.min(100, Math.max(0, cat.pct))}%; background:${cat.pct >= 80 ? "var(--sage)" : "var(--gold)"}"></div>
            </div>
            <div class="rev-cat-detail">${escapeHtml(cat.detail)}</div>
          </div>`
      )
      .join("");

    // History chart & KPI summary grid
    renderWeeklyReviewChart(rev.history_points || []);
    const eff = rev.effective;
    els.revKpiHabits.textContent = `${eff.habit_completion_pct.toFixed(1)}%`;
    els.revKpiDeepwork.textContent = fmtOptDash(eff.deep_work_hours, "h");
    els.revKpiOutreach.textContent = fmtOptDash(eff.outreach_messages);
    els.revKpiFollowups.textContent = fmtOptDash(eff.followups_completed);
    els.revKpiMeetings.textContent = fmtOptDash(eff.meetings_booked);
    els.revKpiClients.textContent = fmtOptDash(eff.clients_acquired);
    els.revKpiRevenue.textContent = eff.business_revenue !== null ? eff.formatted_revenue : "—";
    els.revKpiExpenses.textContent = eff.business_expenses !== null ? eff.formatted_expenses : "—";
    els.revKpiProfit.textContent = eff.net_profit !== null ? eff.formatted_net_profit : "—";
    els.revKpiNetworth.textContent = eff.formatted_net_worth;
    els.revKpiIncome.textContent = eff.formatted_cumulative_income;
    els.revKpiNwdelta.textContent = eff.formatted_nw_delta;

    // Auto source badges & habit summary strip
    const auto = rev.auto_metrics;
    els.revSrcOutreach.textContent = auto.outreach_auto !== null ? `Auto: ${auto.outreach_auto}` : "";
    els.revSrcRevenue.textContent = eff.business_revenue_source === "income_log" ? `Auto: ${eff.formatted_revenue}` : "";
    els.revSrcDeepwork.textContent = auto.deep_work_hours_auto !== null ? `Auto: ${auto.deep_work_hours_auto}h` : "";
    els.revSrcPriorities.textContent = auto.priorities_days_auto !== null ? `Auto: ${auto.priorities_days_auto}d` : "";
    els.revSrcWorkout.textContent = auto.workout_days_auto !== null ? `Auto: ${auto.workout_days_auto}d` : "";
    els.revSrcDetox.textContent = auto.detox_days_auto !== null ? `Auto: ${auto.detox_days_auto}d` : "";
    els.revHabitAutoSummary.textContent =
      `Habits Synced: ${auto.habits_completed}/${auto.habits_scheduled} (${auto.habit_completion_pct.toFixed(1)}%)` +
      (auto.outreach_sources && auto.outreach_sources.length > 0 ? ` · Outreach Habits: ${auto.outreach_sources.join(", ")}` : "") +
      ` · Income Logged This Week: $${Number(auto.income_logged_week || 0).toLocaleString("en-US")}`;

    els.revAnswersBadge.textContent = `${rev.answered_count} / ${rev.total_questions} answered`;

    // Sync editable form inputs when week switches or right after a save/config action
    const focusInRev = els.pageReview.contains(document.activeElement);
    if (forceSyncRevForms || rev.week_key !== lastRenderedRevWeekKey || !focusInRev) {
      lastRenderedRevWeekKey = rev.week_key;
      forceSyncRevForms = false;

      const m = rev.manual_metrics || {};
      const setNumVal = (el, val) => {
        el.value = val === null || val === undefined ? "" : String(val);
      };
      setNumVal(els.revMProspects, m.prospects_researched);
      setNumVal(els.revMOutreach, m.outreach_messages);
      setNumVal(els.revMFollowups, m.followups_completed);
      setNumVal(els.revMReplies, m.replies_received);
      setNumVal(els.revMMeetings, m.meetings_booked);
      setNumVal(els.revMProposals, m.proposals_sent);
      setNumVal(els.revMClients, m.clients_acquired);
      setNumVal(els.revMRevenue, m.business_revenue);
      setNumVal(els.revMExpenses, m.business_expenses);
      setNumVal(els.revMDeepwork, m.deep_work_hours);
      setNumVal(els.revMPriorities, m.priorities_days);
      setNumVal(els.revMWorkout, m.workout_days);
      setNumVal(els.revMDetox, m.detox_days);
      setNumVal(els.revMLearning, m.learning_hours);

      renderWeeklyReviewQuestions(rev.question_groups, rev.answers || {});

      const p = rev.plan || {};
      els.revPlanOnething.value = p.one_thing || "";
      const objs = p.objectives || [];
      els.revPlanObj0.value = objs[0] || "";
      els.revPlanObj1.value = objs[1] || "";
      els.revPlanObj2.value = objs[2] || "";
      els.revPlanBusiness.value = p.business_target || "";
      els.revPlanOutreach.value = p.daily_outreach_target === null || p.daily_outreach_target === undefined ? "" : String(p.daily_outreach_target);
      els.revPlanRevenue.value = p.revenue_target === null || p.revenue_target === undefined ? "" : String(p.revenue_target);
      els.revPlanLearning.value = p.learning_target || "";
      els.revPlanFitness.value = p.fitness_target || "";
      els.revPlanDiscipline.value = p.discipline_target || "";

      const cfg = rev.score_config || {};
      els.cfgWBiz.value = cfg.weight_business ?? 40;
      els.cfgWHab.value = cfg.weight_habits ?? 25;
      els.cfgWProd.value = cfg.weight_productivity ?? 15;
      els.cfgWDev.value = cfg.weight_development ?? 10;
      els.cfgWFin.value = cfg.weight_financial ?? 10;
      els.cfgTOutreach.value = cfg.target_outreach ?? 50;
      els.cfgTFollowups.value = cfg.target_followups ?? 20;
      els.cfgTMeetings.value = cfg.target_meetings ?? 3;
      els.cfgTClients.value = cfg.target_clients ?? 1;
      els.cfgTHabitPct.value = cfg.target_habit_pct ?? 80;
      els.cfgTDeepWork.value = cfg.target_deep_work_hours ?? 20;
      els.cfgTPriorities.value = cfg.target_priorities_days ?? 5;
      els.cfgTLearning.value = cfg.target_learning_hours ?? 5;
      els.cfgTRevenue.value = cfg.target_weekly_revenue ?? 5000;
      updateConfigWeightsSum();
    }

    // Archived Weekly Reports list
    const reports = rev.archived_reports || [];
    els.revArchiveCountPill.textContent = `${reports.length} archived`;
    if (reports.length === 0) {
      els.revArchiveList.innerHTML =
        '<div class="empty-state">No archived weekly reports yet. Complete your assessment and click "Save &amp; Archive Report" to preserve a permanent record.</div>';
    } else {
      els.revArchiveList.innerHTML = reports
        .map(
          (r) => `
            <div class="rev-archive-card">
              <div class="rev-archive-head">
                <div class="rev-archive-title-wrap">
                  <span class="rev-archive-week">${escapeHtml(r.week_label)}</span>
                  <span class="pill-tag done">${Number(r.total_score || 0).toFixed(1)} / 100</span>
                </div>
                <div class="rev-archive-actions">
                  <button type="button" class="btn-mini" data-rev-jump-week="${escapeHtml(r.week_key)}">Open Week</button>
                  <button type="button" class="btn-mini" data-rev-copy-archive="${escapeHtml(r.week_key)}">Copy MD</button>
                </div>
              </div>
              <div class="rev-archive-meta">
                ${escapeHtml(r.business_summary || "")} · ${escapeHtml(r.productivity_summary || "")} · ${escapeHtml(r.financial_summary || "")}
              </div>
              <div class="rev-archive-notes">
                <div class="rev-archive-note-box">
                  <div class="rev-archive-note-label">Accomplishments</div>
                  <div>${escapeHtml(r.accomplishments || "—")}</div>
                </div>
                <div class="rev-archive-note-box">
                  <div class="rev-archive-note-label">Mistakes / Bottleneck</div>
                  <div>${escapeHtml(r.mistakes || r.bottleneck || "—")}</div>
                </div>
                <div class="rev-archive-note-box">
                  <div class="rev-archive-note-label">Lesson &amp; One Thing</div>
                  <div>${escapeHtml(r.lesson || "—")}${r.one_thing ? ` · One Thing: ${escapeHtml(r.one_thing)}` : ""}</div>
                </div>
              </div>
            </div>`
        )
        .join("");
    }
  }

  // Weekly Review event handlers
  els.revPrevWeekBtn.addEventListener("click", () => {
    forceSyncRevForms = true;
    postAction({ action: "review_select_week", delta: -1 });
  });
  els.revNextWeekBtn.addEventListener("click", () => {
    forceSyncRevForms = true;
    postAction({ action: "review_select_week", delta: 1 });
  });
  els.revThisWeekBtn.addEventListener("click", () => {
    forceSyncRevForms = true;
    postAction({ action: "review_select_week", week_offset: 0 });
  });
  els.revPendingActions.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-rev-jump-week]");
    if (!btn) return;
    forceSyncRevForms = true;
    postAction({ action: "review_select_week", week_key: btn.getAttribute("data-rev-jump-week") });
  });
  els.revArchiveList.addEventListener("click", (event) => {
    const jumpBtn = event.target.closest("[data-rev-jump-week]");
    if (jumpBtn) {
      forceSyncRevForms = true;
      postAction({ action: "review_select_week", week_key: jumpBtn.getAttribute("data-rev-jump-week") });
      return;
    }
    const copyBtn = event.target.closest("[data-rev-copy-archive]");
    if (copyBtn && currentWeeklyReviewDash) {
      const wk = copyBtn.getAttribute("data-rev-copy-archive");
      const rep = (currentWeeklyReviewDash.archived_reports || []).find((r) => r.week_key === wk);
      if (rep && rep.markdown_text) {
        copyTextToClipboard(rep.markdown_text).then(() => {
          showRevFeedback(`Copied ${rep.week_label} report to clipboard.`, false);
        });
      }
    }
  });

  function submitWeeklyDraft(actionName) {
    const payload = collectWeeklyReviewDraftPayload();
    postAction({ action: actionName, ...payload });
  }

  els.revMetricsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitWeeklyDraft("review_save_draft");
  });
  els.revSaveAnswersBtn.addEventListener("click", () => submitWeeklyDraft("review_save_draft"));
  els.revSaveDraftBtn.addEventListener("click", () => submitWeeklyDraft("review_save_draft"));
  els.revArchiveBtn.addEventListener("click", () => {
    getAudioContext();
    submitWeeklyDraft("review_archive");
  });
  els.revHeaderArchiveBtn.addEventListener("click", () => {
    getAudioContext();
    submitWeeklyDraft("review_archive");
  });
  els.revCopyMdBtn.addEventListener("click", () => {
    if (!currentWeeklyReviewDash || !currentWeeklyReviewDash.current_report_markdown) return;
    copyTextToClipboard(currentWeeklyReviewDash.current_report_markdown).then(() => {
      showRevFeedback("Copied Markdown weekly report to clipboard.", false);
    });
  });

  els.revToggleConfigBtn.addEventListener("click", () => {
    els.revConfigPanel.classList.toggle("hidden");
  });
  [els.cfgWBiz, els.cfgWHab, els.cfgWProd, els.cfgWDev, els.cfgWFin].forEach((inp) => {
    inp.addEventListener("input", updateConfigWeightsSum);
  });
  els.revConfigPanel.addEventListener("submit", (event) => {
    event.preventDefault();
    els.revConfigFeedback.className = "feedback hidden";
    postAction({
      action: "review_update_config",
      config: {
        weight_business: els.cfgWBiz.value,
        weight_habits: els.cfgWHab.value,
        weight_productivity: els.cfgWProd.value,
        weight_development: els.cfgWDev.value,
        weight_financial: els.cfgWFin.value,
        target_outreach: els.cfgTOutreach.value,
        target_followups: els.cfgTFollowups.value,
        target_meetings: els.cfgTMeetings.value,
        target_clients: els.cfgTClients.value,
        target_habit_pct: els.cfgTHabitPct.value,
        target_deep_work_hours: els.cfgTDeepWork.value,
        target_priorities_days: els.cfgTPriorities.value,
        target_learning_hours: els.cfgTLearning.value,
        target_weekly_revenue: els.cfgTRevenue.value,
      },
    });
  });

  els.revPlanForm.addEventListener("click", (event) => {
    const convBtn = event.target.closest("[data-rev-convert]");
    if (!convBtn) return;
    const src = convBtn.getAttribute("data-rev-convert");
    let req = { action: "review_convert_to_habit", category: "Weekly Plan", cadence: "daily", habit_type: "check" };
    if (src === "one_thing") {
      req.name = els.revPlanOnething.value.trim();
      req.category = "One Thing";
    } else if (src === "obj-0") {
      req.name = els.revPlanObj0.value.trim();
    } else if (src === "obj-1") {
      req.name = els.revPlanObj1.value.trim();
    } else if (src === "obj-2") {
      req.name = els.revPlanObj2.value.trim();
    } else if (src === "outreach") {
      const targetNum = parseInt(els.revPlanOutreach.value.trim(), 10);
      req.name = "Daily Outreach";
      req.category = "Outreach";
      req.habit_type = "count";
      req.target_count = Number.isFinite(targetNum) && targetNum > 0 ? targetNum : 20;
      req.unit = "outreach";
    } else if (src === "learning") {
      req.name = els.revPlanLearning.value.trim();
      req.category = "Growth";
    } else if (src === "fitness") {
      req.name = els.revPlanFitness.value.trim();
      req.category = "Health";
    } else if (src === "discipline") {
      req.name = els.revPlanDiscipline.value.trim();
      req.category = "Discipline";
    }
    postAction(req);
  });
})();
