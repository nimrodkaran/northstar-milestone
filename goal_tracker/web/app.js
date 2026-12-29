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
  let activePage = "leads";
  let editingHabitId = null;
  let editingStoneId = null;
  let activeRecapKey = "this_week";
  let calendarHabitId = null;
  let calendarYear = null;
  let calendarMonth = null;
  let calendarSelectedDate = null;
  let currentNetWorthDash = null;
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
    headerCountdownStats: document.getElementById("header-countdown-stats"),
    navCountdownBtn: document.getElementById("nav-countdown-btn"),
    navNetworthBtn: document.getElementById("nav-networth-btn"),
    navNwBadge: document.getElementById("nav-nw-badge"),
    navHabitsBtn: document.getElementById("nav-habits-btn"),
    navHabitsBadge: document.getElementById("nav-habits-badge"),
    navFocusBtn: document.getElementById("nav-focus-btn"),
    navFocusBadge: document.getElementById("nav-focus-badge"),
    pageFocus: document.getElementById("page-focus"),
    headerFocusMeta: document.getElementById("header-focus-meta"),
    focusHeaderToday: document.getElementById("focus-header-today"),
    focusHeaderPct: document.getElementById("focus-header-pct"),
    focusHeaderGoal: document.getElementById("focus-header-goal"),
    focusSetGoalBtn: document.getElementById("focus-set-goal-btn"),
    focusModeStopwatch: document.getElementById("focus-mode-stopwatch"),
    focusModeTimer: document.getElementById("focus-mode-timer"),
    focusTaskInput: document.getElementById("focus-task-input"),
    focusCategorySelect: document.getElementById("focus-category-select"),
    focusPresetsRow: document.getElementById("focus-presets-row"),
    focusQuickChips: document.getElementById("focus-quick-chips"),
    focusRingProgress: document.getElementById("focus-ring-progress"),
    focusStatusPill: document.getElementById("focus-status-pill"),
    focusClockDisplay: document.getElementById("focus-clock-display"),
    focusStartBtn: document.getElementById("focus-start-btn"),
    focusFinishBtn: document.getElementById("focus-finish-btn"),
    focusResetBtn: document.getElementById("focus-reset-btn"),
    focusFeedback: document.getElementById("focus-feedback"),
    focusGoalPill: document.getElementById("focus-goal-pill"),
    focusGoalBar: document.getElementById("focus-goal-bar"),
    focusKpiToday: document.getElementById("focus-kpi-today"),
    focusKpiWeek: document.getElementById("focus-kpi-week"),
    focusKpiSessions: document.getElementById("focus-kpi-sessions"),
    focusCategoriesList: document.getElementById("focus-categories-list"),
    focusSessionsList: document.getElementById("focus-sessions-list"),
    navLeadsBtn: document.getElementById("nav-leads-btn"),
    navLeadsBadge: document.getElementById("nav-leads-badge"),
    pageLeads: document.getElementById("page-leads"),
    headerLeadsMeta: document.getElementById("header-leads-meta"),
    leadsSyncBtn: document.getElementById("leads-sync-btn"),
    leadsSyncLabel: document.getElementById("leads-sync-label"),
    leadsLastSynced: document.getElementById("leads-last-synced"),
    leadsScriptBtn: document.getElementById("leads-script-btn"),
    leadsExportBtn: document.getElementById("leads-export-btn"),
    leadsFloatBtn: document.getElementById("leads-float-btn"),
    leadsAddBtn: document.getElementById("leads-add-btn"),
    sidebarNav: document.getElementById("sidebar-nav"),
    sidebarCollapseBtn: document.getElementById("sidebar-collapse-btn"),
    sidebarNwPill: document.getElementById("sidebar-nw-pill"),
    pageCountdown: document.getElementById("page-countdown"),
    pageNetworth: document.getElementById("page-networth"),
    pageHabits: document.getElementById("page-habits"),
    focusAddHabitBtn: document.getElementById("focus-add-habit-btn"),
    nwHeaderSnapshotBtn: document.getElementById("nw-header-snapshot-btn"),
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
    sbDays: document.getElementById("sb-days"),
    sbHours: document.getElementById("sb-hours"),
    sbMinutes: document.getElementById("sb-minutes"),
    sbSeconds: document.getElementById("sb-seconds"),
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
    recapCrmSummary: document.getElementById("recap-crm-summary"),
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
    addToCashCheckbox: document.getElementById("add-to-cash-checkbox"),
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

  const toastHideTimers = new WeakMap();
  function scheduleToastHide(el, isError) {
    if (!el) return;
    const prev = toastHideTimers.get(el);
    if (prev) clearTimeout(prev);
    const id = setTimeout(() => {
      el.className = "feedback hidden";
      toastHideTimers.delete(el);
    }, isError ? 5000 : 3200);
    toastHideTimers.set(el, id);
  }
  function clearToastHide(el) {
    if (!el) return;
    const prev = toastHideTimers.get(el);
    if (prev) {
      clearTimeout(prev);
      toastHideTimers.delete(el);
    }
  }

  function showFeedback(message, isError) {
    els.feedbackBanner.textContent = message;
    els.feedbackBanner.className = `feedback ${isError ? "feedback-error" : "feedback-ok"}`;
    scheduleToastHide(els.feedbackBanner, isError);
  }

  function hideFeedback() {
    clearToastHide(els.feedbackBanner);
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
    scheduleToastHide(els.habitFeedback, isError);
  }

  function hideHabitFeedback() {
    clearToastHide(els.habitFeedback);
    els.habitFeedback.className = "feedback hidden";
  }

  function switchPage(page) {
    if (page === "habits") {
      activePage = "habits";
    } else if (page === "networth") {
      activePage = "networth";
    } else if (page === "focus") {
      activePage = "focus";
    } else if (page === "leads") {
      activePage = "leads";
    } else {
      activePage = "countdown";
    }
    const isCountdown = activePage === "countdown";
    const isNetworth = activePage === "networth";
    const isHabits = activePage === "habits";
    const isFocus = activePage === "focus";
    const isLeads = activePage === "leads";

    els.navCountdownBtn.classList.toggle("active", isCountdown);
    els.navNetworthBtn.classList.toggle("active", isNetworth);
    els.navHabitsBtn.classList.toggle("active", isHabits);
    if (els.navFocusBtn) els.navFocusBtn.classList.toggle("active", isFocus);
    if (els.navLeadsBtn) els.navLeadsBtn.classList.toggle("active", isLeads);
    els.pageCountdown.classList.toggle("hidden", !isCountdown);
    els.pageNetworth.classList.toggle("hidden", !isNetworth);
    els.pageHabits.classList.toggle("hidden", !isHabits);
    if (els.pageFocus) els.pageFocus.classList.toggle("hidden", !isFocus);
    if (els.pageLeads) els.pageLeads.classList.toggle("hidden", !isLeads);

    els.headerCountdownMeta.classList.add("hidden");
    els.headerNetworthMeta.classList.add("hidden");
    els.headerHabitsMeta.classList.add("hidden");
    if (els.headerFocusMeta) els.headerFocusMeta.classList.add("hidden");
    if (els.headerLeadsMeta) els.headerLeadsMeta.classList.remove("hidden");
    const nsModSub = document.getElementById("ns-header-module-sub");
    if (nsModSub) {
      nsModSub.textContent = isLeads ? "CRM" : isCountdown ? "GOAL" : isHabits ? "HABITS" : isNetworth ? "NET WORTH" : isFocus ? "FOCUS" : "CRM";
    }
    els.headerCountdownStats.classList.toggle("hidden", !isCountdown);
    els.openEditBtn.classList.toggle("hidden", !isCountdown);
    if (els.openRecapBtn) els.openRecapBtn.classList.toggle("hidden", isFocus || isLeads);

    if (currentGoalState) {
      if (isHabits) renderHabits(currentGoalState.habits);
      else if (isNetworth) renderNetWorth(currentGoalState.net_worth);
      else if (isFocus) renderFocus(currentGoalState.focus);
      else if (isLeads) renderLeads(currentGoalState.leads);
    }
    if (els.nwHeaderSnapshotBtn) els.nwHeaderSnapshotBtn.classList.toggle("hidden", true);
    const nwHeaderGoalBtn = document.getElementById("nw-goal-edit-btn");
    if (nwHeaderGoalBtn) nwHeaderGoalBtn.classList.toggle("hidden", !isNetworth);
    els.focusAddHabitBtn.classList.toggle("hidden", !isHabits);
    if (els.focusSetGoalBtn) els.focusSetGoalBtn.classList.toggle("hidden", !isFocus);
    if (els.leadsExportBtn) els.leadsExportBtn.classList.toggle("hidden", !isLeads);
    if (els.leadsFloatBtn) els.leadsFloatBtn.classList.toggle("hidden", !isLeads);
    if (els.leadsAddBtn) els.leadsAddBtn.classList.toggle("hidden", !isLeads);
  }
  window.switchAppPage = switchPage;

  let latestLeadsSync = null;

  function formatLastSyncedText(syncInfo) {
    const ms = Number((syncInfo && syncInfo.last_synced_ms) || 0);
    if (!ms) {
      if (!syncInfo || !syncInfo.configured || syncInfo.state === "unconfigured") {
        return "Cloud sync not configured";
      }
      if (syncInfo.state === "error") {
        return syncInfo.error ? `Sync failed (${syncInfo.error})` : "Cloud sync failed";
      }
      return "Checking cloud...";
    }
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    let rel = "just now";
    if (diffSec >= 10 && diffSec < 60) rel = `${diffSec}s ago`;
    else if (diffSec >= 60 && diffSec < 3600) rel = `${Math.floor(diffSec / 60)}m ago`;
    else if (diffSec >= 3600 && diffSec < 86400) rel = `${Math.floor(diffSec / 3600)}h ago`;
    else if (diffSec >= 86400) rel = `${Math.floor(diffSec / 86400)}d ago`;
    const dt = new Date(ms);
    const pad = (n) => String(n).padStart(2, "0");
    const clock = `${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
    const base = `Last synced: ${rel} (${clock})`;
    const osMs = Number((syncInfo && syncInfo.os_last_synced_ms) || 0);
    let osSuffix = "";
    if (osMs > 0) {
      const osDiff = Math.max(0, Math.floor((Date.now() - osMs) / 1000));
      let osRel = "just now";
      if (osDiff >= 10 && osDiff < 60) osRel = `${osDiff}s ago`;
      else if (osDiff >= 60 && osDiff < 3600) osRel = `${Math.floor(osDiff / 60)}m ago`;
      else if (osDiff >= 3600) osRel = `${Math.floor(osDiff / 3600)}h ago`;
      osSuffix = ` · OS: ${osRel}`;
    }
    const pending = Number((syncInfo && syncInfo.pending_count) || 0);
    const pendingSuffix = pending > 0 ? ` · ${pending} pending` : "";
    if (syncInfo && syncInfo.state === "error") {
      return `${syncInfo.error ? `Sync error: ${syncInfo.error}` : "Sync failed"}${pendingSuffix} · ${base}${osSuffix}`;
    }
    return `${base}${osSuffix}${pendingSuffix}`;
  }

  function renderLeadsSyncStatus() {
    if (!els.leadsSyncBtn || !els.leadsSyncLabel || !els.leadsLastSynced) return;
    const info = latestLeadsSync || { configured: false, state: "unconfigured", last_synced_ms: 0, error: "" };
    const st = String(info.state || "unconfigured");
    els.leadsSyncBtn.classList.remove("is-synced", "is-syncing", "is-error", "is-local");
    if (!info.configured || st === "unconfigured") {
      els.leadsSyncBtn.classList.add("is-local");
      els.leadsSyncLabel.textContent = "Local Only";
    } else if (st === "syncing") {
      els.leadsSyncBtn.classList.add("is-syncing");
      els.leadsSyncLabel.textContent = "Syncing…";
    } else if (st === "error") {
      els.leadsSyncBtn.classList.add("is-error");
      els.leadsSyncLabel.textContent = "Sync Error";
    } else {
      els.leadsSyncBtn.classList.add("is-synced");
      els.leadsSyncLabel.textContent = info.last_synced_ms ? "Synced" : "Cloud Ready";
    }
    els.leadsLastSynced.textContent = formatLastSyncedText(info);
    els.leadsSyncBtn.title = info.error
      ? `Cloud sync error: ${info.error} (click to retry)`
      : "Click to sync all dashboards with cloud now";
  }

  window.updateLeadsSyncStatus = function (syncInfo) {
    if (syncInfo && typeof syncInfo === "object") {
      latestLeadsSync = syncInfo;
    }
    renderLeadsSyncStatus();
  };

  if (els.leadsSyncBtn) {
    els.leadsSyncBtn.addEventListener("click", () => {
      if (latestLeadsSync && latestLeadsSync.configured) {
        latestLeadsSync = { ...latestLeadsSync, state: "syncing" };
        renderLeadsSyncStatus();
      }
      postAction({ action: "leads_sync_now" });
    });
  }

  setInterval(() => {
    if (latestLeadsSync && latestLeadsSync.last_synced_ms) {
      renderLeadsSyncStatus();
    }
  }, 10000);

  switchPage(activePage);

  const winTitlebar = document.getElementById("win-titlebar");
  const winMinBtn = document.getElementById("win-min-btn");
  const winMaxBtn = document.getElementById("win-max-btn");
  const winCloseBtn = document.getElementById("win-close-btn");
  if (winMinBtn) winMinBtn.addEventListener("click", () => postAction({ action: "window_minimize" }));
  if (winMaxBtn) winMaxBtn.addEventListener("click", () => postAction({ action: "window_toggle_maximize" }));
  if (winCloseBtn) winCloseBtn.addEventListener("click", () => postAction({ action: "window_close" }));
  window.setMaximizedState = function (isMax) {
    if (!winMaxBtn) return;
    winMaxBtn.title = isMax ? "Restore" : "Maximize";
    winMaxBtn.innerHTML = isMax
      ? '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="3.5" width="6.5" height="6.5" rx="1"/><path d="M4 3.5V2.2a.7.7 0 0 1 .7-.7h5.1a.7.7 0 0 1 .7.7v5.1a.7.7 0 0 1-.7.7H8.5"/></svg>'
      : '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="2" width="8" height="8" rx="1"/></svg>';
  };
  if (winTitlebar) {
    winTitlebar.addEventListener("dblclick", (e) => {
      if (!e.target.closest("button")) postAction({ action: "window_toggle_maximize" });
    });
    winTitlebar.addEventListener("mousedown", (e) => {
      if (e.button === 0 && !e.target.closest("button")) {
        postAction({ action: "window_begin_drag" });
      }
    });
  }

  function isoToDmy(iso) {
    if (!iso) return "";
    const m = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso);
  }

  function dmyToIso(dmy) {
    if (!dmy) return "";
    const s = String(dmy).trim();
    const m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
  }

  function localDateStrFromIso(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (s.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(s)) {
      const dt = new Date(s);
      if (!Number.isNaN(dt.getTime())) {
        return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      }
    }
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : "";
  }

  function isLeadAddedToday(lead, today) {
    const createdDay = localDateStrFromIso(lead && lead.created_at);
    if (createdDay) return createdDay === today;
    return dmyToIso((lead && lead.date_contacted) || "") === today;
  }

  let currentLeadsDash = null;
  let leadsActiveView = "sheet";
  let desktopFocusLeadId = null;
  let desktopFocusLastIdx = 0;
  let desktopFocusShowAll = false;
  let leadsStatusTab = "All";
  let leadsBucketFilter = "";
  let leadsSort = { field: "", dir: "asc" };
  let leadsSelectMode = false;
  let desktopSelectedLeadIds = new Set();

  function formatTime12h(hhmm) {
    const m = String(hhmm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return "";
    const h = Math.max(0, Math.min(23, Number(m[1])));
    return `${String(h).padStart(2, "0")}:${m[2]}`;
  }

  function updateDesktopBulkBar() {
    const selBtn = document.getElementById("leads-select-btn");
    const bar = document.getElementById("desktop-bulk-bar");
    const cntEl = document.getElementById("desktop-bulk-count");
    const canSelect = leadsActiveView === "sheet" || leadsActiveView === "tabs";
    if (selBtn) {
      selBtn.classList.toggle("hidden", !canSelect);
      selBtn.classList.toggle("active", leadsSelectMode);
      selBtn.setAttribute("aria-pressed", leadsSelectMode ? "true" : "false");
      selBtn.textContent = leadsSelectMode ? "Cancel" : "Select";
    }
    if (!bar || !cntEl) return;
    if (!leadsSelectMode || !canSelect) {
      bar.classList.add("hidden");
      return;
    }
    cntEl.textContent = `${desktopSelectedLeadIds.size} selected`;
    bar.classList.remove("hidden");
  }

  function toggleDesktopLeadSelection(id) {
    if (!id) return;
    if (desktopSelectedLeadIds.has(id)) desktopSelectedLeadIds.delete(id);
    else desktopSelectedLeadIds.add(id);
    updateDesktopBulkBar();
    renderLeads(currentLeadsDash);
  }

  function getSelectableDesktopLeadIds() {
    const filtered = getFilteredLeads();
    if (leadsActiveView === "tabs" && leadsStatusTab !== "All") {
      return filtered.filter((l) => l.status === leadsStatusTab).map((l) => l.id);
    }
    return filtered.map((l) => l.id);
  }

  function applyDesktopBulkUpdate(patchFn, labelMsg) {
    const ids = [...desktopSelectedLeadIds];
    if (!ids.length) {
      showToast("Select at least 1 lead first");
      return;
    }
    const allLeads = (currentLeadsDash && currentLeadsDash.leads) || [];
    ids.forEach((id) => {
      const lead = allLeads.find((l) => l.id === id);
      if (lead) postAction({ action: "lead_update", id, ...patchFn(lead) });
    });
    desktopSelectedLeadIds.clear();
    leadsSelectMode = false;
    updateDesktopBulkBar();
    renderLeads(currentLeadsDash);
    showToast(`${labelMsg} (${ids.length} lead${ids.length === 1 ? "" : "s"})`);
  }

  function getFilteredLeads() {
    if (!currentLeadsDash || !currentLeadsDash.leads) return [];
    const q = ((document.getElementById("leads-search-input") || {}).value || "").trim().toLowerCase();
    const ch = ((document.getElementById("leads-channel-filter") || {}).value || "").trim();
    const niche = ((document.getElementById("leads-niche-filter") || {}).value || "").trim().toLowerCase();
    const st = ((document.getElementById("leads-status-filter") || {}).value || "").trim();
    const qDigits = q.replace(/\D+/g, "");
    const qCompact = q.replace(/\s+/g, "");
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const scored = [];
    for (const l of currentLeadsDash.leads) {
      const chList = Array.isArray(l.channels) && l.channels.length ? l.channels : [l.channel];
      if (ch && !chList.includes(ch)) continue;
      if (niche && (l.niche || "").trim().toLowerCase() !== niche) continue;
      if (st && l.status !== st) continue;
      if (leadsBucketFilter === "added_today") {
        if (!isLeadAddedToday(l, currentLeadsDash.today_str || localIsoDate(0))) continue;
      } else if (leadsBucketFilter && l.follow_up_bucket !== leadsBucketFilter) continue;
      if (q) {
        const brand = String(l.brand_name || "").toLowerCase();
        const url = String(l.website_url || "").toLowerCase();
        const info = String(l.contact_info || "").toLowerCase();
        const infoDigits = info.replace(/\D+/g, "");
        const hay = `${brand} ${url} ${l.contact_name || ""} ${l.niche || ""} ${l.problem_found || ""} ${info} ${l.notes || ""}`.toLowerCase();
        const brandCompact = brand.replace(/\s+/g, "");
        const digitMatch = qDigits.length >= 3 && infoDigits.includes(qDigits);
        const tokenMatch = tokens.every((t) => hay.includes(t));
        const compactMatch = qCompact.length >= 2 && brandCompact.includes(qCompact);
        if (!digitMatch && !tokenMatch && !compactMatch) continue;
        let score = 0;
        if (brand === q || brandCompact === qCompact) score = 5;
        else if (brand.startsWith(q) || brandCompact.startsWith(qCompact)) score = 4;
        else if (brand.includes(q) || compactMatch) score = 3;
        else if (digitMatch || info.includes(q) || url.includes(q)) score = 2;
        else score = 1;
        scored.push({ l, score });
      } else {
        scored.push({ l, score: 0 });
      }
    }
    if (q && !leadsSort.field) {
      scored.sort((a, b) => b.score - a.score);
    }
    return scored.map((x) => x.l);
  }

  let pendingDesktopLeadsRender = null;

  function isDesktopEditingInline() {
    if (!els.pageLeads) return false;
    if (els.pageLeads.querySelector('[data-editing="1"], .card-inline-textarea')) return true;
    const act = document.activeElement;
    return Boolean(
      act &&
      act.closest &&
      act.closest("#leads-view-sheet") &&
      (act.tagName === "INPUT" || act.tagName === "TEXTAREA")
    );
  }

  function renderLeads(dash) {
    if (!dash || !els.pageLeads) return;
    currentLeadsDash = dash;
    if (isDesktopEditingInline()) {
      pendingDesktopLeadsRender = dash;
      return;
    }
    pendingDesktopLeadsRender = null;
    const dueTotal = (dash.to_call_count || 0) + (dash.due_today_count || 0) + (dash.overdue_count || 0);
    const dueEl = document.getElementById("leads-header-due");
    if (dueEl) dueEl.textContent = String(dueTotal);

    if (els.navLeadsBadge) {
      if (dueTotal > 0) {
        els.navLeadsBadge.textContent = String(dueTotal);
        els.navLeadsBadge.classList.remove("hidden");
      } else {
        els.navLeadsBadge.classList.add("hidden");
      }
    }

    const nicheFilter = document.getElementById("leads-niche-filter");
    if (nicheFilter) {
      const prevNiche = nicheFilter.value;
      const niches = [...new Set((dash.leads || []).map((l) => String(l.niche || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
      nicheFilter.innerHTML = `<option value="">All Niches</option>` + niches.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");
      if (niches.includes(prevNiche)) nicheFilter.value = prevNiche;
    }

    const counts = dash.status_counts || {};
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val); };
    const todayStr = dash.today_str || localIsoDate(0);
    const addedTodayCount = typeof dash.added_today_count === "number"
      ? dash.added_today_count
      : (dash.leads || []).filter((l) => isLeadAddedToday(l, todayStr)).length;
    const toCallToday = (dash.leads || []).filter(
      (l) => l.status === "To Call" && (l.date_contacted === dash.today_str || (!l.date_contacted && String(l.created_at || "").startsWith(dash.today_str || "")))
    ).length;
    setTxt("leads-kpi-total", dash.total_leads || 0);
    setTxt("leads-kpi-added-today", addedTodayCount);
    setTxt("leads-kpi-tocall", `${toCallToday} / ${dash.to_call_count || 0}`);
    setTxt("leads-kpi-due", `${dash.due_today_count || 0} / ${counts["Follow-up"] || 0}`);
    setTxt("leads-kpi-overdue", dash.overdue_count || 0);
    setTxt("leads-kpi-didnt-connect", counts["Didn't Connect"] || 0);
    setTxt("leads-kpi-replied", counts.Replied || 0);
    setTxt("leads-kpi-booked", dash.booked_count || 0);
    setTxt("leads-kpi-lost", counts.Lost || 0);
    setTxt("leads-kpi-won", `${dash.won_count || 0} ($${Math.round(dash.won_value || 0).toLocaleString()})`);

    const activeStVal = ((document.getElementById("leads-status-filter") || {}).value || "").trim();
    document.querySelectorAll(".leads-kpi-card[data-kpi-filter]").forEach((card) => {
      const f = card.getAttribute("data-kpi-filter") || "";
      const isActive =
        (f === "all" && !activeStVal && !leadsBucketFilter) ||
        (f.startsWith("status:") && activeStVal === f.slice(7) && !leadsBucketFilter) ||
        (f.startsWith("bucket:") && leadsBucketFilter === f.slice(7));
      card.classList.toggle("active-kpi", isActive);
    });

    const filtered = getFilteredLeads();
    if (!leadsSort.field && activeStVal === "Follow-up") {
      const bucketRank = { overdue: 0, today: 1, upcoming: 2 };
      filtered.sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        const ra = bucketRank[a.follow_up_bucket] ?? 3;
        const rb = bucketRank[b.follow_up_bucket] ?? 3;
        if (ra !== rb) return ra - rb;
        return String(a.follow_up_date || "9999").localeCompare(String(b.follow_up_date || "9999"));
      });
    } else if (leadsSort.field) {
      const f = leadsSort.field;
      const mult = leadsSort.dir === "desc" ? -1 : 1;
      filtered.sort((a, b) => {
        if (f === "deal_value" || f === "touch_count") return (Number(a[f] || 0) - Number(b[f] || 0)) * mult;
        const va = String(a[f] || "").toLowerCase();
        const vb = String(b[f] || "").toLowerCase();
        if (!va && vb) return 1;
        if (va && !vb) return -1;
        return va.localeCompare(vb) * mult;
      });
    } else {
      if (!activeStVal && !leadsBucketFilter && leadsActiveView === "tabs") {
        const rank = { "Booked": 1, "Replied": 2, "To Call": 3, "Follow-up": 4, "Called": 5, "Didn't Connect": 6, "Won": 7, "Lost": 8 };
        filtered.sort((a, b) => {
          const pb = (Boolean(b.pinned) ? 1 : 0) - (Boolean(a.pinned) ? 1 : 0);
          if (pb) return pb;
          return (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
        });
      } else {
        filtered.sort((a, b) => (Boolean(b.pinned) ? 1 : 0) - (Boolean(a.pinned) ? 1 : 0));
      }
    }
    document.querySelectorAll(".sortable-th").forEach((th) => {
      const f = th.getAttribute("data-sort");
      th.classList.toggle("sort-asc", leadsSort.field === f && leadsSort.dir === "asc");
      th.classList.toggle("sort-desc", leadsSort.field === f && leadsSort.dir === "desc");
    });
    const statuses = ["To Call", "Called", "Didn't Connect", "Follow-up", "Replied", "Booked", "Won", "Lost"];
    const channels = ["Cold Call", "Instagram DM", "Cold Email", "LinkedIn", "WhatsApp", "TikTok", "Facebook", "Other"];

    const renderContactActions = (raw) => {
      const text = String(raw || "");
      const emails = [...new Set(text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [])];
      const urls = [...new Set(text.match(/(?:https?:\/\/|www\.|(?:instagram|facebook|fb|tiktok|linkedin)\.com\/)[^\s,;]+/gi) || [])];
      if (!emails.length && !urls.length) return "";
      const urlLabel = (u) => {
        const cleanRaw = String(u || "").replace(/[).,;:]+$/, "");
        const full = /^https?:\/\//i.test(cleanRaw) ? cleanRaw : `https://${cleanRaw}`;
        let parsed = null;
        try { parsed = new URL(full); } catch { parsed = null; }
        const host = (parsed ? parsed.hostname : "").replace(/^www\./i, "").toLowerCase();
        const segs = (parsed ? parsed.pathname : "")
          .split("/")
          .map((s) => { try { return decodeURIComponent(s).trim(); } catch { return s.trim(); } })
          .filter(Boolean);
        if (/instagram\.com|instagr\.am/i.test(host) || /instagram|instagr/i.test(full)) {
          const reserved = new Set(["p", "reel", "reels", "explore", "accounts", "tv", "direct", "stories"]);
          let h = "";
          if (segs[0] && segs[0].toLowerCase() === "stories" && segs[1]) h = segs[1];
          else if (segs[0] && !reserved.has(segs[0].toLowerCase())) h = segs[0];
          return h ? h.replace(/^@+/, "") : "Instagram";
        }
        if (/wa\.me|whatsapp/i.test(host) || /wa\.me|whatsapp/i.test(full)) {
          const num = (segs[0] || "").replace(/[^\d+]/g, "");
          return num ? `+${num.replace(/^\+/, "")}` : "WhatsApp";
        }
        if (/linkedin\.com/i.test(host) || /linkedin/i.test(full)) {
          if ((segs[0] === "in" || segs[0] === "company" || segs[0] === "school") && segs[1]) return segs[1];
          return segs[0] || "LinkedIn";
        }
        if (/facebook\.com|fb\.com/i.test(host) || /facebook|fb\.com/i.test(full)) {
          const reserved = new Set(["share", "sharer", "groups", "pages", "watch", "reel", "reels", "events", "marketplace"]);
          if (segs[0] && !reserved.has(segs[0].toLowerCase())) return segs[0];
          return segs[1] || "Facebook";
        }
        if (/tiktok\.com/i.test(host) || /tiktok/i.test(full)) {
          return segs[0] ? segs[0].replace(/^@+/, "") : "TikTok";
        }
        return host || "Link";
      };
      const pills = [
        ...emails.map((em) => `<button type="button" class="sheet-mini-pill" data-copy-text="${escapeHtml(em)}" title="Copy ${escapeHtml(em)}">📋 ${escapeHtml(em)}</button>`),
        ...urls.map((u) => `<button type="button" class="sheet-mini-pill" data-open-url="${escapeHtml(u)}" title="Open ${escapeHtml(u)}">↗ ${escapeHtml(urlLabel(u))}</button>`),
      ];
      return `<div class="sheet-contact-actions">${pills.join("")}</div>`;
    };

    // 1. Sheet view (Windowed Editable Spreadsheet + Quick-Add Row)
    const tbody = document.getElementById("leads-table-body");
    if (tbody) {
      const chOpts = (sel) => channels.map((c) => `<option value="${c}" ${sel === c ? "selected" : ""}>${c}</option>`).join("");
      const stOpts = (sel) => statuses.map((s) => `<option value="${s}" ${sel === s ? "selected" : ""}>${s}</option>`).join("");

      const newRowHtml = `
        <tr class="leads-new-row">
          <td class="sheet-rownum-cell">${filtered.length + 1}</td>
          <td><input id="sheet-new-brand" class="sheet-cell-input" type="text" /></td>
          <td><input id="sheet-new-contact" class="sheet-cell-input" type="text" /></td>
          <td><select id="sheet-new-channel" class="sheet-cell-select"><option value=""></option>${chOpts("")}</select></td>
          <td><input id="sheet-new-info" class="sheet-cell-input" type="text" /></td>
          <td><input id="sheet-new-niche" class="sheet-cell-input" type="text" /></td>
          <td><input id="sheet-new-problem" class="sheet-cell-input" type="text" /></td>
          <td><input id="sheet-new-contacted" class="sheet-cell-input app-date-input" type="text" placeholder="DD-MM-YYYY" /></td>
          <td><input id="sheet-new-followup" class="sheet-cell-input app-date-input" type="text" placeholder="DD-MM-YYYY" /></td>
          <td><select id="sheet-new-status" class="sheet-cell-select"><option value=""></option>${stOpts("")}</select></td>
          <td class="sheet-touch-td" style="text-align:center; color:var(--text-muted);">—</td>
          <td><input id="sheet-new-value" class="sheet-cell-input sheet-num" type="number" min="0" /></td>
          <td><input id="sheet-new-notes" class="sheet-cell-input" type="text" /></td>
        </tr>`;

      const brandCounts = new Map();
      const domainCounts = new Map();
      const normDom = (u) => String(u || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
      (dash.leads || []).forEach((item) => {
        const bn = String(item.brand_name || "").trim().toLowerCase();
        if (bn) brandCounts.set(bn, (brandCounts.get(bn) || 0) + 1);
        const dm = normDom(item.website_url);
        if (dm) domainCounts.set(dm, (domainCounts.get(dm) || 0) + 1);
      });

      const renderSheetRow = (l, idx) => {
        const fuCls = l.follow_up_bucket === "overdue" ? "fu-overdue" : l.follow_up_bucket === "today" ? "fu-today" : "";
        const dcTxt = isoToDmy(l.date_contacted || "");
        const fuTxt = isoToDmy(l.follow_up_date || "");
        const isDup = (brandCounts.get(String(l.brand_name || "").trim().toLowerCase()) || 0) > 1 || (normDom(l.website_url) && (domainCounts.get(normDom(l.website_url)) || 0) > 1);
        const isSel = desktopSelectedLeadIds.has(l.id);
        return `
          <tr class="${idx % 2 === 1 ? "sheet-row-alt" : ""} ${isSel ? "is-selected" : ""}" data-sheet-row-id="${escapeHtml(l.id)}">
            <td class="sheet-rownum-cell" data-row-lead-id="${escapeHtml(l.id)}" title="${leadsSelectMode ? "Click to select lead" : "Right-click for row options"}">${leadsSelectMode ? `<input type="checkbox" class="desktop-bulk-chk" data-desktop-select-id="${escapeHtml(l.id)}" ${isSel ? "checked" : ""} aria-label="Select ${escapeHtml(l.brand_name)}" />` : idx + 1}</td>
            <td>
              <div class="sheet-brand-row">
                <button type="button" class="sheet-pin-btn ${l.pinned ? "pinned" : ""}" data-lead-pin="${escapeHtml(l.id)}" title="${l.pinned ? "Unpin lead" : "Pin priority lead"}">${l.pinned ? "★" : "☆"}</button>
                <span class="sheet-ro-val sheet-ro-brand" data-ro-edit="brand_name" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(l.brand_name)}</span>
                ${isDup ? `<span class="sheet-dup-badge" title="Duplicate brand or domain">DUP</span>` : ""}
                <button type="button" class="sheet-brand-copy-btn" data-copy-lead-summary="${escapeHtml(l.id)}" title="Copy brand, URL, contact, problem, touches &amp; notes"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
              </div>
              <div class="sheet-url-row">
                <span class="sheet-ro-val sheet-ro-url ${l.website_url ? "" : "is-empty"}" data-ro-edit="website_url" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(l.website_url || "website url")}</span>
                ${l.website_url ? `<button class="sheet-url-open" type="button" data-open-url="${escapeHtml(l.website_url)}" title="Open in Firefox">↗</button>` : ""}
              </div>
            </td>
            <td class="sheet-contact-td"><div class="sheet-ro-val sheet-ro-multi ${l.contact_name ? "" : "is-empty"}" data-ro-edit="contact_name" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(l.contact_name || "—")}</div></td>
            <td><button type="button" class="sheet-cell-input sheet-channel-btn" data-lead-ch-id="${escapeHtml(l.id)}" title="Click to toggle channels">${escapeHtml((l.channels && l.channels.length ? l.channels.join(", ") : l.channel) || "Cold Call")}</button></td>
            <td class="sheet-contact-td"><div class="sheet-ro-val sheet-ro-multi ${l.contact_info ? "" : "is-empty"}" data-ro-edit="contact_info" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(l.contact_info || "—")}</div>${renderContactActions(l.contact_info)}</td>
            <td><div class="sheet-ro-val ${l.niche ? "" : "is-empty"}" data-ro-edit="niche" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(l.niche || "—")}</div></td>
            <td class="sheet-problem-td"><div class="sheet-ro-val sheet-ro-multi ${l.problem_found ? "" : "is-empty"}" data-ro-edit="problem_found" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(l.problem_found || "—")}</div></td>
            <td><div class="sheet-ro-val ${dcTxt ? "" : "is-empty"}" data-ro-edit="date_contacted" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(dcTxt || "—")}</div></td>
            <td><div class="sheet-ro-val ${fuTxt ? fuCls : "is-empty"}" data-ro-edit="follow_up_date" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(fuTxt || "—")}</div></td>
            <td><div class="sheet-ro-val sheet-ro-status" data-ro-edit="status" data-lead-id="${escapeHtml(l.id)}" data-status="${escapeHtml(l.status)}">${escapeHtml(l.status)}</div></td>
            <td class="sheet-touch-td"><div class="sheet-touch-wrap"><button type="button" class="sheet-touch-plus" data-lead-dec-touch="${escapeHtml(l.id)}" ${(l.touch_count || 0) <= 0 ? 'disabled title="Min 0 touches"' : 'title="Remove 1 touch"'}>−</button><span class="sheet-ro-val sheet-touch-ro ${(l.touch_count || 0) > 0 ? "has-touches" : ""}" data-ro-edit="touch_count" data-lead-id="${escapeHtml(l.id)}">${l.touch_count || 0}</span><button type="button" class="sheet-touch-plus" data-lead-log-touch="${escapeHtml(l.id)}" ${(l.touch_count || 0) >= 4 ? 'disabled title="Max 4 touches"' : 'title="Log +1 touch"'}>+</button></div></td>
            <td><div class="sheet-ro-val sheet-num ${l.deal_value > 0 ? "" : "is-empty"}" data-ro-edit="deal_value" data-lead-id="${escapeHtml(l.id)}">${l.deal_value > 0 ? Math.round(l.deal_value) : "0"}</div></td>
            <td class="sheet-problem-td"><div class="sheet-ro-val sheet-ro-multi ${l.notes ? "" : "is-empty"}" data-ro-edit="notes" data-lead-id="${escapeHtml(l.id)}">${escapeHtml(l.notes || "—")}</div></td>
          </tr>`;
      };

      const hasActiveFilter = Boolean(
        leadsBucketFilter ||
        ((document.getElementById("leads-status-filter") || {}).value || "").trim() ||
        ((document.getElementById("leads-channel-filter") || {}).value || "").trim() ||
        ((document.getElementById("leads-niche-filter") || {}).value || "").trim() ||
        ((document.getElementById("leads-search-input") || {}).value || "").trim()
      );
      const emptyFilterRow = (!filtered.length && (dash.total_leads || 0) > 0)
        ? `<tr><td colspan="13" style="padding:44px 16px; text-align:center; border:0;"><div style="color:var(--text-secondary); font-size:0.86rem; font-weight:600; margin-bottom:6px;">No leads in this filter</div><div style="color:var(--text-muted); font-size:0.74rem; margin-bottom:12px;">Everything here is cleared out or handled.</div><button type="button" class="btn-mini" id="leads-clear-filter-btn" style="border-color:var(--gold-border); color:var(--gold); padding:5px 14px;">Show All Leads</button></td></tr>`
        : "";

      const wrap = document.querySelector("#leads-view-sheet .leads-table-wrap");
      const sheetSection = document.getElementById("leads-view-sheet");
      const OVERSCAN = 8;
      const WIN = 28;
      const renderWindow = (force) => {
        const ROW_H = 54;
        if (!filtered.length) {
          tbody._winState = null;
          tbody.innerHTML = emptyFilterRow + (hasActiveFilter ? "" : newRowHtml);
          if (wrap) wrap.scrollLeft = 0;
          return;
        }
        if (filtered.length <= 32) {
          tbody._winState = null;
          tbody.innerHTML = filtered.map((l, idx) => renderSheetRow(l, idx)).join("") + (hasActiveFilter ? "" : newRowHtml);
          return;
        }
        const st = wrap ? wrap.scrollTop : 0;
        const vh = wrap ? (wrap.clientHeight || 600) : 600;
        const visFirst = Math.floor(st / ROW_H);
        const visLast = Math.ceil((st + vh) / ROW_H);
        const prev = tbody._winState;
        if (
          !force &&
          prev &&
          prev.total === filtered.length &&
          (prev.start === 0 || visFirst >= prev.start + 3) &&
          (prev.end === filtered.length || visLast <= prev.end - 3)
        ) {
          return;
        }
        const start = Math.max(0, visFirst - OVERSCAN);
        const end = Math.min(filtered.length, start + WIN);
        tbody._winState = { start, end, total: filtered.length };
        const topPad = start > 0 ? `<tr class="sheet-spacer-row" style="height:${start * ROW_H}px"><td colspan="13"></td></tr>` : "";
        const botPad = end < filtered.length ? `<tr class="sheet-spacer-row" style="height:${(filtered.length - end) * ROW_H}px"><td colspan="13"></td></tr>` : "";
        const sliceHtml = filtered.slice(start, end).map((l, i) => renderSheetRow(l, start + i)).join("");
        tbody.innerHTML = topPad + sliceHtml + botPad + (!hasActiveFilter && end === filtered.length ? newRowHtml : "");
      };

      tbody._renderWindow = renderWindow;
      if (wrap && !wrap._sheetScrollBound) {
        wrap._sheetScrollBound = true;
        let rafId = 0;
        wrap.addEventListener("scroll", () => {
          if (rafId) return;
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            if (tbody._renderWindow) tbody._renderWindow(false);
          });
        }, { passive: true });
      }
      renderWindow(true);
      if (window._pendingSheetFocus) {
        const pf = window._pendingSheetFocus;
        window._pendingSheetFocus = null;
        const targetRo = tbody.querySelector(`[data-ro-edit="${CSS.escape(pf.field)}"][data-lead-id="${CSS.escape(pf.id)}"]`);
        if (targetRo && typeof window._openSheetCellEditor === "function") {
          window._openSheetCellEditor(targetRo);
        }
      }
    }

    const socialIcons = {
      ig: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#ns-ig-g)"/><rect x="5.5" y="5.5" width="13" height="13" rx="3.8" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="16.1" cy="7.9" r="1.05" fill="#fff"/></svg>',
      wa: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#25D366"/><path fill="#fff" d="M12 5.2a6.6 6.6 0 0 0-5.7 9.9l-.8 3 3.1-.8A6.6 6.6 0 1 0 12 5.2zm3.7 9.3c-.2.5-.9.9-1.3 1-.3.1-.8.1-1.3-.1a10.4 10.4 0 0 1-1.2-.4c-2.1-.9-3.4-3-3.5-3.1-.1-.1-.9-1.1-.9-2.2s.6-1.6.8-1.8c.2-.2.4-.3.6-.3h.4c.1 0 .3 0 .4.3l.6 1.4c.1.1.1.2 0 .4-.1.1-.1.2-.2.3l-.3.3c-.1.1-.2.2-.1.4.1.2.6 1 1.3 1.6.9.8 1.6 1.1 1.9 1.2.2.1.3.1.4-.1l.6-.7c.1-.2.3-.2.5-.1l1.4.7c.2.1.3.2.3.3.1.1.1.6-.1 1z"/></svg>',
      fb: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#1877F2"/><path fill="#fff" d="M15.4 12.8l.4-2.7h-2.6V8.4c0-.7.4-1.4 1.5-1.4h1.2V4.7s-1.1-.2-2.1-.2c-2.1 0-3.5 1.3-3.5 3.6v2H8v2.7h2.3v6.5h2.9v-6.5h2.2z"/></svg>',
      li: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#0A66C2"/><circle cx="7.4" cy="7.6" r="1.45" fill="#fff"/><rect x="6.15" y="10.1" width="2.5" height="7.7" rx="0.4" fill="#fff"/><path fill="#fff" d="M10.4 10.1h2.4v1.1h.04c.33-.63 1.15-1.3 2.38-1.3 2.54 0 3.01 1.67 3.01 3.85v4.05h-2.51v-3.59c0-.86-.02-1.96-1.2-1.96-1.2 0-1.38.94-1.38 1.9v3.65H10.4v-7.7z"/></svg>',
      tt: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#010101"/><path fill="#25F4EE" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z" transform="translate(-0.55 -0.4)"/><path fill="#FE2C55" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z" transform="translate(0.55 0.45)"/><path fill="#fff" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z"/></svg>',
      dc: '<svg class="social-icon social-icon-dc" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.01.06.02.09.01 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z"/></svg>',
      x: '<svg class="social-icon social-icon-x" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2H21.5l-7.11 8.13L22.75 22h-6.54l-5.12-6.69L5.24 22H1.98l7.61-8.7L1.5 2h6.7l4.63 6.12L18.244 2zm-1.14 18h1.8L7.23 3.9H5.3L17.104 20z"></path></svg>',
      yt: '<svg class="social-icon social-icon-yt" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"></path><polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="currentColor"></polygon></svg>',
      tg: '<svg class="social-icon social-icon-tg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>',
      gmail: '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285f4" d="M2 7.5V19a1.5 1.5 0 0 0 1.5 1.5H7V11L2 7.5z"/><path fill="#34a853" d="M22 7.5V19a1.5 1.5 0 0 1-1.5 1.5H17V11l5-3.5z"/><path fill="#fbbc04" d="M17 11V5.5l2.2-1.65A1.75 1.75 0 0 1 22 5.25V7.5L17 11z"/><path fill="#ea4335" d="M7 11V5.5L12 9.25 17 5.5V11l-5 3.75L7 11z"/><path fill="#c5221f" d="M2 5.25a1.75 1.75 0 0 1 2.8-1.4L7 5.5V11L2 7.5V5.25z"/></svg>',
      call: '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.58.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.58 1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>',
      other: '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>',
    };

    const channelIconMap = {
      "Cold Call": socialIcons.call,
      "Instagram DM": socialIcons.ig,
      "Cold Email": socialIcons.gmail,
      "LinkedIn": socialIcons.li,
      "WhatsApp": socialIcons.wa,
      "TikTok": socialIcons.tt,
      "Facebook": socialIcons.fb,
      "Other": socialIcons.other,
    };

    const formatChannelsSubHtml = (lead) => {
      const chList = Array.isArray(lead.channels) && lead.channels.length
        ? lead.channels
        : String(lead.channel || "Cold Call").split(",").map((s) => s.trim()).filter(Boolean);
      return chList.map((c) => `<span class="ch-opt-lbl">${channelIconMap[c] || ""}<span>${escapeHtml(c)}</span></span>`).join(`<span style="opacity:0.45;">, </span>`);
    };

    const formatSocialBadgeHtml = (rawUrl) => {
      const cleanRaw = String(rawUrl || "").replace(/[).,;:]+$/, "");
      const full = /^https?:\/\//i.test(cleanRaw) ? cleanRaw : `https://${cleanRaw}`;
      let parsed = null;
      try {
        parsed = new URL(full);
      } catch {
        parsed = null;
      }
      const host = (parsed ? parsed.hostname : "").replace(/^www\./i, "").toLowerCase();
      const segs = (parsed ? parsed.pathname : "")
        .split("/")
        .map((s) => {
          try { return decodeURIComponent(s).trim(); } catch { return s.trim(); }
        })
        .filter(Boolean);

      if (/instagram\.com|instagr\.am/i.test(host) || /instagram|instagr/i.test(full)) {
        const reserved = new Set(["p", "reel", "reels", "explore", "accounts", "tv", "direct", "stories"]);
        let handle = "";
        if (segs[0] && segs[0].toLowerCase() === "stories" && segs[1]) {
          handle = segs[1];
        } else if (segs[0] && !reserved.has(segs[0].toLowerCase())) {
          handle = segs[0];
        }
        handle = handle.replace(/^@+/, "");
        return `${socialIcons.ig}<span>${escapeHtml(handle || "Instagram")}</span>`;
      }
      if (/wa\.me|whatsapp/i.test(host) || /wa\.me|whatsapp/i.test(full)) {
        const num = (segs[0] || "").replace(/[^\d+]/g, "");
        return `${socialIcons.wa}<span>${escapeHtml(num ? `+${num.replace(/^\+/, "")}` : "WhatsApp")}</span>`;
      }
      if (/linkedin\.com|lnkd\.in/i.test(host) || /linkedin/i.test(full)) {
        const idx = ["in", "company", "school"].includes((segs[0] || "").toLowerCase()) ? 1 : 0;
        const handle = (segs[idx] || "").replace(/^@+/, "");
        return `${socialIcons.li}<span>${escapeHtml(handle || "LinkedIn")}</span>`;
      }
      if (/tiktok\.com/i.test(host) || /tiktok/i.test(full)) {
        const handle = (segs[0] || "").replace(/^@+/, "");
        return `${socialIcons.tt}<span>${escapeHtml(handle ? `@${handle}` : "TikTok")}</span>`;
      }
      if (/facebook\.com|fb\.com/i.test(host) || /facebook|fb\.com/i.test(full)) {
        const skip = new Set(["profile.php", "pages", "groups", "watch", "share"]);
        const handle = segs[0] && !skip.has(segs[0].toLowerCase()) ? segs[0].replace(/^@+/, "") : "";
        return `${socialIcons.fb}<span>${escapeHtml(handle || "Facebook")}</span>`;
      }
      if (/discord\.gg|discord\.com|discordapp\.com/i.test(host) || /discord/i.test(full)) {
        const idx = ["invite", "users", "channels"].includes((segs[0] || "").toLowerCase()) ? 1 : 0;
        const handle = segs[idx] || "";
        return `${socialIcons.dc}<span>${escapeHtml(handle || "Discord")}</span>`;
      }
      if (/^(?:mobile\.)?(?:x\.com|twitter\.com)$/i.test(host)) {
        const skip = new Set(["i", "home", "explore", "search", "hashtag", "intent"]);
        const handle = segs[0] && !skip.has(segs[0].toLowerCase()) ? segs[0].replace(/^@+/, "") : "";
        return `${socialIcons.x}<span>${escapeHtml(handle ? `@${handle}` : "X")}</span>`;
      }
      if (/youtube\.com|youtu\.be/i.test(host)) {
        const idx = ["c", "channel", "user"].includes((segs[0] || "").toLowerCase()) ? 1 : 0;
        const handle = (segs[idx] || "").replace(/^@+/, "");
        return `${socialIcons.yt}<span>${escapeHtml(handle || "YouTube")}</span>`;
      }
      if (/^(?:t\.me|telegram\.me)$/i.test(host)) {
        const handle = (segs[0] || "").replace(/^@+/, "");
        return `${socialIcons.tg}<span>${escapeHtml(handle ? `@${handle}` : "Telegram")}</span>`;
      }
      return `🔗 ${escapeHtml(host || "Link")}`;
    };

    const hasWhatsAppChannel = (lead) => {
      if (!lead) return false;
      const arr = Array.isArray(lead.channels) ? lead.channels : [];
      if (arr.some((c) => /whatsapp/i.test(String(c)))) return true;
      return /whatsapp/i.test(String(lead.channel || ""));
    };

    const phoneToWaDigits = (rawPhone, country) => {
      const clean = String(rawPhone || "").trim();
      let digits = clean.replace(/\D/g, "");
      if (!digits || digits.length < 7) return "";
      if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
      if (!clean.startsWith("+") && digits.length === 10) {
        if (/india/i.test(String(country || "")) || (!country && /^[6-9]/.test(digits))) {
          digits = `91${digits}`;
        }
      }
      return digits;
    };

    const getDesktopWaMap = () => {
      try { return JSON.parse(localStorage.getItem("northstar_wa_numbers_v1") || "{}") || {}; } catch (_e) { return {}; }
    };
    const setDesktopWaDigitsForLead = (leadId, digitsArr) => {
      if (!leadId) return;
      const map = getDesktopWaMap();
      if (digitsArr === null) delete map[leadId];
      else map[leadId] = digitsArr;
      try { localStorage.setItem("northstar_wa_numbers_v1", JSON.stringify(map)); } catch (_e) {}
    };
    const getDesktopLeadWaDigitsSet = (leadId) => {
      const map = getDesktopWaMap();
      if (!leadId || !Object.prototype.hasOwnProperty.call(map, leadId)) return null;
      return new Set(Array.isArray(map[leadId]) ? map[leadId] : []);
    };

    const renderCardContactPills = (raw, lead = null) => {
      const text = String(raw || "");
      const pills = [];
      const seen = new Set();
      const seenWaDigits = new Set();
      const pushPill = (btnHtml, key) => {
        if (seen.has(key)) return;
        seen.add(key);
        pills.push(btnHtml);
      };
      (text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []).forEach((em) => {
        pushPill(`<button type="button" class="lead-card-contact-pill" data-copy-text="${escapeHtml(em)}" title="Copy ${escapeHtml(em)}">${socialIcons.gmail}<span>${escapeHtml(em)}</span></button>`, `em:${em}`);
      });
      const urlRe = /(?:https?:\/\/|www\.|(?:instagram|instagr|facebook|fb|tiktok|linkedin|discord|twitter|youtube|telegram|wa)\.(?:com|am|me|gg|be)\/|t\.me\/|x\.com\/|youtu\.be\/)[^\s,;]+/gi;
      (text.match(urlRe) || []).forEach((rawU) => {
        const u = rawU.replace(/[).,;:]+$/, "");
        const waM = u.match(/wa\.me\/(\d+)/i);
        if (waM) seenWaDigits.add(waM[1]);
        pushPill(`<button type="button" class="lead-card-contact-pill" data-open-url="${escapeHtml(u)}" title="Open ${escapeHtml(u)}">${formatSocialBadgeHtml(u)}</button>`, `url:${u}`);
      });
      const stripped = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, " ").replace(urlRe, " ");
      const waEnabled = hasWhatsAppChannel(lead);
      const allowedWaSet = lead && lead.id ? getDesktopLeadWaDigitsSet(lead.id) : null;
      (stripped.match(/\+?\d[\d\s\-().]{6,}\d/g) || []).forEach((ph) => {
        const clean = ph.trim();
        if (clean.replace(/\D+/g, "").length >= 7) {
          pushPill(`<button type="button" class="lead-card-contact-pill" data-copy-text="${escapeHtml(clean)}" title="Copy ${escapeHtml(clean)}">${socialIcons.call}<span>${escapeHtml(clean)}</span></button>`, `ph:${clean}`);
          if (waEnabled) {
            const waDigits = phoneToWaDigits(clean, lead && lead.country);
            const allowThis = allowedWaSet === null ? true : allowedWaSet.has(waDigits);
            if (waDigits && allowThis && !seenWaDigits.has(waDigits)) {
              seenWaDigits.add(waDigits);
              const waUrl = `https://wa.me/${waDigits}`;
              pushPill(`<button type="button" class="lead-card-contact-pill lead-card-contact-wa-icon" data-open-url="${waUrl}" title="Open WhatsApp chat with ${escapeHtml(clean)}" aria-label="WhatsApp ${escapeHtml(clean)}">${socialIcons.wa}</button>`, `wa:${waDigits}`);
            }
          }
        }
      });
      if (lead && lead.id) {
        pills.push(`<button type="button" class="lead-card-contact-pill lead-card-contact-add" data-dc-edit-id="${escapeHtml(lead.id)}" title="Add or remove contact info" aria-label="Add or remove contact info">+</button>`);
      }
      return pills.length ? `<div class="lead-card-contacts">${pills.join("")}</div>` : "";
    };

    const renderEditableCardBox = (lead, field, label, boxClass, placeholder) => {
      const val = String((lead && lead[field]) || "");
      const hasVal = val.trim().length > 0;
      return `<div class="${boxClass} lead-card-editable ${hasVal ? "" : "is-empty"}" data-card-edit-id="${escapeHtml(lead.id)}" data-card-edit-field="${field}" role="button" tabindex="0"><span class="lead-box-lbl"><span>${label}</span><span class="lead-edit-hint" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg></span></span><span class="lead-box-val">${hasVal ? escapeHtml(val) : escapeHtml(placeholder)}</span></div>`;
    };

    const openInlineCardBoxEditor = (boxEl) => {
      if (!boxEl || boxEl.dataset.editing === "1" || !currentLeadsDash) return;
      const lid = boxEl.getAttribute("data-card-edit-id");
      const field = boxEl.getAttribute("data-card-edit-field");
      const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
      if (!lead || !field) return;
      const valEl = boxEl.querySelector(".lead-box-val");
      if (!valEl) return;

      const origRaw = String(lead[field] || "");
      const placeholder = field === "problem_found" ? "Click to add problem..." : "Click to add notes...";
      boxEl.dataset.editing = "1";
      boxEl.classList.add("is-editing");
      boxEl.removeAttribute("role");
      boxEl.removeAttribute("tabindex");

      const wrap = document.createElement("div");
      const ta = document.createElement("textarea");
      ta.className = "card-inline-textarea";
      ta.rows = 2;
      ta.value = origRaw;
      const chipsWrap = document.createElement("div");
      chipsWrap.className = "card-inline-chips";
      const chipDefs = field === "problem_found"
        ? [
            { label: "No popup", full: "No signup popup" },
            { label: "No incentive", full: "No incentive" },
            { label: "No footer", full: "No footer form" },
            { label: "No welcome", full: "No welcome flow" },
            { label: "Spam", full: "Landed in spam" },
            { label: "Double opt-in", full: "Double opt-in" },
            { label: "Weak cart", full: "Weak abandoned cart" },
            { label: "No SMS", full: "No SMS" },
          ]
        : [
            { label: "Left voicemail", full: "Left voicemail" },
            { label: "Gatekeeper", full: "Gatekeeper" },
            { label: "Sent email", full: "Sent email" },
            { label: "Sent DM", full: "Sent DM" },
            { label: "Requested deck", full: "Requested deck" },
            { label: "Busy — call later", full: "Busy — call later" },
          ];
      const syncInlineChips = () => {
        const parts = ta.value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
        chipsWrap.querySelectorAll("[data-inline-chip]").forEach((btn) => {
          const full = btn.getAttribute("data-inline-chip") || "";
          btn.classList.toggle("active", parts.includes(full.toLowerCase()));
        });
      };
      chipDefs.forEach((c) => {
        const cb = document.createElement("button");
        cb.type = "button";
        cb.className = "btn-mini";
        cb.setAttribute("data-inline-chip", c.full);
        cb.textContent = c.label;
        cb.addEventListener("pointerdown", (ev) => ev.preventDefault());
        cb.addEventListener("mousedown", (ev) => ev.preventDefault());
        cb.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const cur = ta.value.split(",").map((s) => s.trim()).filter(Boolean);
          const idx = cur.findIndex((x) => x.toLowerCase() === c.full.toLowerCase());
          if (idx >= 0) cur.splice(idx, 1);
          else cur.push(c.full);
          if (field === "problem_found") {
            cur.sort((a, b) => desktopProblemOrderRank(a) - desktopProblemOrderRank(b));
          }
          ta.value = cur.join(", ");
          syncInlineChips();
          ta.focus();
        });
        chipsWrap.appendChild(cb);
      });
      syncInlineChips();
      ta.addEventListener("input", syncInlineChips);

      const actions = document.createElement("div");
      actions.className = "card-inline-actions";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn-mini";
      cancelBtn.textContent = "Cancel";
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn-mini active";
      saveBtn.textContent = "Save";
      actions.append(cancelBtn, saveBtn);
      wrap.append(ta, chipsWrap, actions);

      valEl.replaceWith(wrap);
      const stopTaPropagation = (ev) => ev.stopPropagation();
      ta.addEventListener("pointerdown", stopTaPropagation);
      ta.addEventListener("mousedown", stopTaPropagation);
      ta.addEventListener("click", stopTaPropagation);
      requestAnimationFrame(() => {
        if (!settled) {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      });

      let settled = false;
      const finish = (save) => {
        if (settled) return;
        settled = true;
        const nextVal = ta.value.trim();
        const nextDisplay = save ? nextVal : origRaw;
        const nextSpan = document.createElement("span");
        nextSpan.className = "lead-box-val";
        nextSpan.textContent = nextDisplay || placeholder;
        boxEl.classList.toggle("is-empty", !nextDisplay);
        boxEl.classList.remove("is-editing");
        boxEl.setAttribute("role", "button");
        boxEl.setAttribute("tabindex", "0");
        delete boxEl.dataset.editing;
        wrap.replaceWith(nextSpan);

        if (save && nextVal !== origRaw.trim()) {
          lead[field] = nextVal;
          postAction({ action: "lead_update", id: lid, [field]: nextVal });
        } else if (pendingDesktopLeadsRender) {
          const pending = pendingDesktopLeadsRender;
          pendingDesktopLeadsRender = null;
          renderLeads(pending);
        }
      };

      const preventBlur = (ev) => ev.preventDefault();
      cancelBtn.addEventListener("mousedown", preventBlur);
      saveBtn.addEventListener("mousedown", preventBlur);
      cancelBtn.addEventListener("click", (ev) => { ev.stopPropagation(); finish(false); });
      saveBtn.addEventListener("click", (ev) => { ev.stopPropagation(); finish(true); });
      ta.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "Escape") {
          ev.preventDefault();
          finish(false);
        } else if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          finish(true);
        }
      });
      ta.addEventListener("blur", () => {
        setTimeout(() => {
          if (settled) return;
          if (boxEl.contains(document.activeElement)) return;
          finish(true);
        }, 0);
      });
    };
    window._openInlineCardBoxEditor = openInlineCardBoxEditor;

    const formatContactNames = (raw) => {
      const pre = String(raw || "")
        .replace(/([a-z])((?:Dr|Mr|Mrs|Ms|Prof)\.)/g, "$1\n$2")
        .replace(/([a-z]{2,})([A-Z][a-z]{2,})/g, (m, a, b) => (/^(?:mc|mac|de|la|le|van|von)$/i.test(a) ? m : `${a}\n${b}`));
      return pre
        .split(/[\r\n;]+/)
        .map((s) => s.replace(/,+$/, "").trim())
        .filter(Boolean)
        .join(", ");
    };
    window._formatContactNames = formatContactNames;

    const COUNTRY_META_MAP = {
      india: { tz: "Asia/Kolkata", flag: "🇮🇳" },
      in: { tz: "Asia/Kolkata", flag: "🇮🇳" },
      usa: { tz: "America/New_York", flag: "🇺🇸" },
      us: { tz: "America/New_York", flag: "🇺🇸" },
      "united states": { tz: "America/New_York", flag: "🇺🇸" },
      america: { tz: "America/New_York", flag: "🇺🇸" },
      uk: { tz: "Europe/London", flag: "🇬🇧" },
      "united kingdom": { tz: "Europe/London", flag: "🇬🇧" },
      gb: { tz: "Europe/London", flag: "🇬🇧" },
      england: { tz: "Europe/London", flag: "🇬🇧" },
      britain: { tz: "Europe/London", flag: "🇬🇧" },
      canada: { tz: "America/Toronto", flag: "🇨🇦" },
      ca: { tz: "America/Toronto", flag: "🇨🇦" },
      australia: { tz: "Australia/Sydney", flag: "🇦🇺" },
      au: { tz: "Australia/Sydney", flag: "🇦🇺" },
      uae: { tz: "Asia/Dubai", flag: "🇦🇪" },
      dubai: { tz: "Asia/Dubai", flag: "🇦🇪" },
      "united arab emirates": { tz: "Asia/Dubai", flag: "🇦🇪" },
      singapore: { tz: "Asia/Singapore", flag: "🇸🇬" },
      sg: { tz: "Asia/Singapore", flag: "🇸🇬" },
      germany: { tz: "Europe/Berlin", flag: "🇩🇪" },
      de: { tz: "Europe/Berlin", flag: "🇩🇪" },
      france: { tz: "Europe/Paris", flag: "🇫🇷" },
      fr: { tz: "Europe/Paris", flag: "🇫🇷" },
      netherlands: { tz: "Europe/Amsterdam", flag: "🇳🇱" },
      nl: { tz: "Europe/Amsterdam", flag: "🇳🇱" },
      "new zealand": { tz: "Pacific/Auckland", flag: "🇳🇿" },
      nz: { tz: "Pacific/Auckland", flag: "🇳🇿" },
      ireland: { tz: "Europe/Dublin", flag: "🇮🇪" },
      ie: { tz: "Europe/Dublin", flag: "🇮🇪" },
      spain: { tz: "Europe/Madrid", flag: "🇪🇸" },
      es: { tz: "Europe/Madrid", flag: "🇪🇸" },
      italy: { tz: "Europe/Rome", flag: "🇮🇹" },
      it: { tz: "Europe/Rome", flag: "🇮🇹" },
      switzerland: { tz: "Europe/Zurich", flag: "🇨🇭" },
      ch: { tz: "Europe/Zurich", flag: "🇨🇭" },
      sweden: { tz: "Europe/Stockholm", flag: "🇸🇪" },
      se: { tz: "Europe/Stockholm", flag: "🇸🇪" },
      japan: { tz: "Asia/Tokyo", flag: "🇯🇵" },
      jp: { tz: "Asia/Tokyo", flag: "🇯🇵" },
      brazil: { tz: "America/Sao_Paulo", flag: "🇧🇷" },
      br: { tz: "America/Sao_Paulo", flag: "🇧🇷" },
      mexico: { tz: "America/Mexico_City", flag: "🇲🇽" },
      mx: { tz: "America/Mexico_City", flag: "🇲🇽" },
      "south africa": { tz: "Africa/Johannesburg", flag: "🇿🇦" },
      za: { tz: "Africa/Johannesburg", flag: "🇿🇦" },
    };

    const inferCountryFromLead = (contactInfo, websiteUrl) => {
      const info = String(contactInfo || "").trim();
      if (info) {
        const compact = info.replace(/[^+\d]/g, "");
        const prefixes = [
          ["+971", "UAE"], ["+353", "Ireland"], ["+91", "India"], ["+44", "UK"], ["+61", "Australia"],
          ["+65", "Singapore"], ["+49", "Germany"], ["+33", "France"], ["+31", "Netherlands"],
          ["+64", "New Zealand"], ["+34", "Spain"], ["+39", "Italy"], ["+41", "Switzerland"],
          ["+46", "Sweden"], ["+81", "Japan"], ["+55", "Brazil"], ["+52", "Mexico"], ["+27", "South Africa"],
          ["+1", "USA"],
        ];
        for (const [p, name] of prefixes) {
          if (compact.includes(p)) return name;
        }
      }
      const rawUrl = String(websiteUrl || "").trim().toLowerCase();
      if (rawUrl) {
        const host = rawUrl.split("://").pop().split("/")[0].split("?")[0].split(":")[0];
        const tlds = [
          [".co.in", "India"], [".in", "India"], [".co.uk", "UK"], [".uk", "UK"],
          [".com.au", "Australia"], [".au", "Australia"], [".ca", "Canada"],
          [".ae", "UAE"], [".sg", "Singapore"], [".de", "Germany"], [".fr", "France"],
          [".nl", "Netherlands"], [".nz", "New Zealand"], [".ie", "Ireland"],
          [".es", "Spain"], [".it", "Italy"], [".ch", "Switzerland"], [".se", "Sweden"],
          [".jp", "Japan"], [".br", "Brazil"], [".mx", "Mexico"], [".za", "South Africa"],
        ];
        for (const [tld, name] of tlds) {
          if (host.endsWith(tld)) return name;
        }
      }
      return "";
    };

    const formatCountryBadge = (country) => {
      const c = String(country || "").trim();
      if (!c) return "";
      const meta = COUNTRY_META_MAP[c.toLowerCase()];
      const flag = (meta && meta.flag) || "🌍";
      const tz = meta && meta.tz;
      if (!tz) return `${flag} ${c}`;
      try {
        const tm = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
        return `${flag} ${tm}`;
      } catch (_e) {
        return `${flag} ${c}`;
      }
    };

    const getStaleDays = (lead, today) => {
      if (!lead || !["Replied", "Follow-up"].includes(lead.status)) return 0;
      let refIso = dmyToIso(lead.date_contacted || "");
      const log = Array.isArray(lead.activity_log) ? lead.activity_log : [];
      if (log.length) {
        const lastAt = String(log[log.length - 1].at || "").slice(0, 10);
        if (lastAt && lastAt > refIso) refIso = lastAt;
      }
      const updIso = String(lead.updated_at || "").slice(0, 10);
      if (updIso && updIso > refIso) refIso = updIso;
      if (!refIso || !today || refIso >= today) return 0;
      const diffMs = Date.parse(`${today}T00:00:00`) - Date.parse(`${refIso}T00:00:00`);
      const days = Math.floor(diffMs / 86400000);
      return days >= 7 ? days : 0;
    };

    const isoToDmyShort = (iso) => {
      const full = isoToDmy(iso);
      const m = String(full || "").match(/^(\d{2})-(\d{2})-(\d{4})$/);
      return m ? `${m[1]}-${m[2]}-${m[3].slice(-2)}` : full;
    };

    const renderLeadCard = (l, primaryLabel, cardNum = 0) => {
      const addedToday = isLeadAddedToday(l, todayStr);
      const dcIso = dmyToIso(l.date_contacted || "");
      const fuIso = dmyToIso(l.follow_up_date || "");
      const fuCls = l.follow_up_bucket === "overdue" ? "is-overdue" : l.follow_up_bucket === "today" ? "is-today" : "";
      const fuLbl = l.follow_up_bucket === "overdue" ? " (Overdue)" : "";
      const chHtml = formatChannelsSubHtml(l);
      const dealVal = Number(l.deal_value || 0);
      const siteStr = String(l.website_url || "").trim();
      const siteRowHtml = siteStr ? `<div class="lead-card-subrow"><button type="button" class="lead-card-site-btn" data-open-url="${escapeHtml(siteStr)}" title="Open in Firefox">${escapeHtml(siteStr)}</button></div>` : "";
      const metaParts = [];
      if (l.niche) metaParts.push(`<span>${escapeHtml(l.niche)}</span>`);
      if (chHtml) metaParts.push(chHtml);
      const metaRowHtml = metaParts.length ? `<div class="lead-card-subrow">${metaParts.join(`<span style="opacity:0.45;">·</span>`)}</div>` : "";
      const touches = Number(l.touch_count || 0);
      const staleDays = getStaleDays(l, todayStr);
      const countryStr = l.country || inferCountryFromLead(l.contact_info, l.website_url);
      const isSel = desktopSelectedLeadIds.has(l.id);
      return `
      <div class="lead-card ${l.pinned ? "pinned" : ""} ${addedToday ? "is-today" : ""} ${isSel ? "is-selected" : ""}" data-desktop-card-id="${escapeHtml(l.id)}">
        <div class="lead-card-top">
          <div class="lead-card-head">
            <div class="lead-card-title-row">
              ${leadsSelectMode ? `<input type="checkbox" class="desktop-bulk-chk" data-desktop-select-id="${escapeHtml(l.id)}" ${isSel ? "checked" : ""} aria-label="Select ${escapeHtml(l.brand_name)}" />` : ""}
              ${cardNum > 0 ? `<span class="lead-card-num">#${cardNum}</span>` : ""}
              <button type="button" class="sheet-pin-btn ${l.pinned ? "pinned" : ""}" data-lead-pin="${escapeHtml(l.id)}" title="${l.pinned ? "Unpin lead" : "Pin priority lead"}">${l.pinned ? "★" : "☆"}</button>
              <div class="lead-card-title" data-card-brand-id="${escapeHtml(l.id)}" title="Click to edit brand name">${escapeHtml(l.brand_name)}</div>
              ${addedToday ? `<span class="lead-today-tag">Today</span>` : ""}
            </div>
            ${siteRowHtml}
          </div>
          <div class="lead-card-top-right">
            <button type="button" class="lead-card-status-btn" data-card-status-id="${escapeHtml(l.id)}" data-status="${escapeHtml(l.status)}">
              <span>${escapeHtml(l.status)}</span>
              <span style="opacity:0.75; font-size:0.7rem;">▾</span>
            </button>
            <button type="button" class="lead-card-menu-btn" data-card-menu-id="${escapeHtml(l.id)}" title="More options">⋮</button>
          </div>
        </div>
        ${metaRowHtml}
        ${formatContactNames(l.contact_name) ? `<div class="lead-sub lead-contact-name" data-card-cname-id="${escapeHtml(l.id)}" title="Click to edit contact name"><svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg><span>${escapeHtml(formatContactNames(l.contact_name))}</span></div>` : `<div class="lead-sub lead-contact-name is-empty" data-card-cname-id="${escapeHtml(l.id)}" title="Click to add contact name"><svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg><span>+ Add contact name</span></div>`}
        ${renderCardContactPills(l.contact_info, l)}
        <div class="lead-card-badges">
          <button type="button" class="lead-card-badge lead-card-badge-btn ${dcIso ? "" : "is-empty-fu"}" data-card-dc-id="${escapeHtml(l.id)}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg><span>${dcIso ? escapeHtml(isoToDmyShort(dcIso)) : "Set Date"}</span></button>
          <button type="button" class="lead-card-badge lead-card-badge-btn ${fuIso ? fuCls : "is-empty-fu"}" data-card-fu-id="${escapeHtml(l.id)}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg><span>${fuIso ? `${escapeHtml(isoToDmyShort(fuIso))}${l.follow_up_time ? ` · ${escapeHtml(formatTime12h(l.follow_up_time))}` : ""}${fuLbl}` : "Set FU"}</span></button>
          ${dealVal > 0 ? `<span class="lead-card-badge is-deal">💰 $${Math.round(dealVal).toLocaleString()}</span>` : ""}
          <button type="button" class="lead-card-badge lead-card-badge-btn" data-card-touch-id="${escapeHtml(l.id)}" aria-label="Touches: ${touches}" title="Touches: ${touches}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg><span>${touches}</span></button>
          ${staleDays > 0 ? `<span class="lead-card-badge is-overdue">⏳ Stale · ${staleDays}d</span>` : ""}
          ${countryStr ? `<span class="lead-card-badge">${escapeHtml(formatCountryBadge(countryStr))}</span>` : ""}
        </div>
        ${renderEditableCardBox(l, "problem_found", "Problem Found", "lead-card-problem", "Click to add problem...")}
        ${renderEditableCardBox(l, "notes", "Notes", "lead-card-notes", "Click to add notes...")}
        <div class="lead-card-footer">
          <div class="lead-card-footer-btns">
            ${touches >= 4 && (l.status === "Called" || l.status === "Didn't Connect" || l.status === "Follow-up") ? `<button class="btn-mini btn-mini-danger" type="button" data-lead-mark-lost="${escapeHtml(l.id)}" title="Max 4 touches reached — mark Lost">Mark Lost</button>` : ""}
            ${primaryLabel === "Done Today" ? `<button class="btn-mini" type="button" data-lead-called="${escapeHtml(l.id)}">${primaryLabel}</button>` : ""}
            <button class="btn-mini" type="button" data-lead-send-phone="${escapeHtml(l.id)}" title="Send call-back notification to phone">To Phone</button>
            <button class="btn-mini" type="button" data-copy-lead-summary="${escapeHtml(l.id)}">Copy</button>
            <button class="btn-mini" type="button" data-lead-edit="${escapeHtml(l.id)}">Edit</button>
          </div>
        </div>
      </div>`;
    };

    // 2. Status Tabs view
    const pillsEl = document.getElementById("leads-status-pills");
    const cardsEl = document.getElementById("leads-cards-grid");
    if (pillsEl && cardsEl) {
      pillsEl.classList.add("hidden");
      leadsStatusTab = "All";
      const tabLeads = filtered;
      if (tabLeads.length === 0) {
        cardsEl.innerHTML = `<div class="empty-state">No leads in "${escapeHtml(leadsStatusTab)}".</div>`;
      } else {
        cardsEl.innerHTML = tabLeads.map((l, idx) => renderLeadCard(l, "Called Today", idx + 1)).join("");
      }
    }

    // 2b. Desktop Focus Mode (segmented Due | All, priority order, « First, Script, Sprint)
    const focusEl = document.getElementById("leads-view-focus");
    if (focusEl) {
      const todayIsoStr = dash.today_str || localIsoDate(0);
      const dueRank = { "Booked": 1, "Replied": 2, "To Call": 3, "Follow-up": 4 };
      const allRank = { "Booked": 1, "Replied": 2, "To Call": 3, "Follow-up": 4, "Called": 5, "Didn't Connect": 6, "Won": 7, "Lost": 8 };
      const getFocusQueue = (list) => {
        const ordered = desktopFocusShowAll
          ? list.slice().sort((a, b) => {
              const pb = (Boolean(b.pinned) ? 1 : 0) - (Boolean(a.pinned) ? 1 : 0);
              if (pb) return pb;
              return (allRank[a.status] ?? 9) - (allRank[b.status] ?? 9);
            })
          : list.filter((l) => {
              if (l.status === "Won" || l.status === "Lost") return false;
              const dc = String(l.date_contacted || "").slice(0, 10);
              const fu = String(l.follow_up_date || "").slice(0, 10);
              if (l.status === "Booked" || l.status === "Replied") return !fu || fu <= todayIsoStr;
              if (l.status === "To Call" && (!dc || dc <= todayIsoStr)) return true;
              if (l.status === "Follow-up" && fu && fu <= todayIsoStr) return true;
              return Boolean(fu && fu <= todayIsoStr);
            }).sort((a, b) => {
              const pb = (Boolean(b.pinned) ? 1 : 0) - (Boolean(a.pinned) ? 1 : 0);
              if (pb) return pb;
              return (dueRank[a.status] ?? 9) - (dueRank[b.status] ?? 9);
            });
        return ordered;
      };
      const baseList = getFilteredLeads();
      const queue = getFocusQueue(baseList);
      const renderSprintBar = () => {
        if (!window._dSprint || !window._dSprint.active) return "";
        const s = window._dSprint;
        const rem = Math.max(0, Math.floor((s.endMs - Date.now()) / 1000));
        const mm = String(Math.floor(rem / 60)).padStart(2, "0");
        const ss = String(rem % 60).padStart(2, "0");
        const elapsedHrs = Math.max(1 / 60, (Date.now() - s.startMs) / 3600000);
        const pace = Math.round(s.dials / elapsedHrs);
        return `<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:7px 11px; border-radius:10px; border:1px solid rgba(52,211,153,0.35); background:rgba(52,211,153,0.08); font-size:12px;">
          <div style="display:flex; align-items:center; gap:10px; color:rgba(255,255,255,0.75);">
            <span id="dfocus-sprint-clock" style="font-family:ui-monospace,monospace; font-weight:800; color:#34d399;">${mm}:${ss}</span>
            <span><b style="color:#fff;">${s.dials}</b> dials</span>
            <span><b style="color:#fff;">${s.connects}</b> conn</span>
            <span><b style="color:#fff;">${s.followups}</b> fu</span>
            <span><b style="color:#fff;">${s.booked}</b> bk</span>
            <span>${pace}/hr</span>
          </div>
          <button type="button" class="btn-mini" id="dfocus-sprint-end-btn">End</button>
        </div>`;
      };
      if (!queue.length) {
        desktopFocusLeadId = null;
        desktopFocusLastIdx = 0;
        focusEl.innerHTML = `
          <div class="dfocus-wrap">
            <div class="dfocus-topbar">
              <div class="dfocus-top-group">
                <span class="dfocus-count-pill">0 / 0</span>
                <div style="display:inline-flex; gap:2px; padding:2px; border-radius:8px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1);">
                  <button type="button" class="btn-mini" id="dfocus-due-btn" style="padding:3px 10px; ${desktopFocusShowAll ? "border-color:transparent; background:transparent; color:rgba(255,255,255,0.55);" : "background:#f5f4f0; border-color:#f5f4f0; color:#11110f; font-weight:700;"}">Due</button>
                  <button type="button" class="btn-mini" id="dfocus-all-btn" style="padding:3px 10px; ${desktopFocusShowAll ? "background:#f5f4f0; border-color:#f5f4f0; color:#11110f; font-weight:700;" : "border-color:transparent; background:transparent; color:rgba(255,255,255,0.55);"}">All</button>
                </div>
              </div>
              <div class="dfocus-top-group">
                <button type="button" class="btn-mini" id="dfocus-script-btn" style="padding:4px 12px;">Script</button>
                <button type="button" class="btn-mini" id="dfocus-sprint-btn" style="padding:4px 12px; ${window._dSprint && window._dSprint.active ? "background:rgba(52,211,153,0.16); border-color:rgba(52,211,153,0.45); color:#34d399; font-weight:700;" : ""}">${window._dSprint && window._dSprint.active ? "Sprint ●" : "Sprint"}</button>
              </div>
              <div class="dfocus-top-group">
                <button type="button" class="btn-mini" disabled style="opacity:0.4;">« First</button>
                <button type="button" class="btn-mini" disabled style="opacity:0.4;">‹ Prev</button>
                <button type="button" class="btn-mini" disabled style="opacity:0.4;">Next ›</button>
              </div>
            </div>
            ${renderSprintBar()}
            <div class="dfocus-empty">
              <div style="font-size:1.6rem;">🎉</div>
              <div style="font-weight:700; font-size:1.05rem;">All caught up for today!</div>
              <div style="font-size:0.84rem; color:var(--text-muted);">No Booked, Replied, To Call, or Follow-up leads due right now.</div>
              ${baseList.length ? `<button type="button" class="btn-mini active" id="dfocus-browse-all-btn" style="margin-top:4px; padding:7px 14px;">Browse All ${baseList.length} Leads</button>` : ""}
            </div>
          </div>`;
      } else {
        let idx = desktopFocusLeadId ? queue.findIndex((x) => x.id === desktopFocusLeadId) : -1;
        if (idx < 0) idx = Math.max(0, Math.min(desktopFocusLastIdx, queue.length - 1));
        const curLead = queue[idx];
        desktopFocusLeadId = curLead.id;
        desktopFocusLastIdx = idx;
        const pct = Math.round(((idx + 1) / queue.length) * 100);
        const cardHtml = renderLeadCard(curLead, "Called Today", idx + 1).replace('class="lead-card ', 'class="lead-card dfocus-card ');
        focusEl.innerHTML = `
          <div class="dfocus-wrap">
            <div class="dfocus-topbar">
              <div class="dfocus-top-group">
                <span class="dfocus-count-pill">${idx + 1} / ${queue.length}</span>
                <div style="display:inline-flex; gap:2px; padding:2px; border-radius:8px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1);">
                  <button type="button" class="btn-mini" id="dfocus-due-btn" style="padding:3px 10px; ${desktopFocusShowAll ? "border-color:transparent; background:transparent; color:rgba(255,255,255,0.55);" : "background:#f5f4f0; border-color:#f5f4f0; color:#11110f; font-weight:700;"}">Due</button>
                  <button type="button" class="btn-mini" id="dfocus-all-btn" style="padding:3px 10px; ${desktopFocusShowAll ? "background:#f5f4f0; border-color:#f5f4f0; color:#11110f; font-weight:700;" : "border-color:transparent; background:transparent; color:rgba(255,255,255,0.55);"}">All</button>
                </div>
              </div>
              <div class="dfocus-top-group">
                <button type="button" class="btn-mini" id="dfocus-script-btn" style="padding:4px 12px;">Script</button>
                <button type="button" class="btn-mini" id="dfocus-sprint-btn" style="padding:4px 12px; ${window._dSprint && window._dSprint.active ? "background:rgba(52,211,153,0.16); border-color:rgba(52,211,153,0.45); color:#34d399; font-weight:700;" : ""}">${window._dSprint && window._dSprint.active ? "Sprint ●" : "Sprint"}</button>
              </div>
              <div class="dfocus-top-group">
                <button type="button" class="btn-mini" id="dfocus-first-btn" ${idx <= 0 ? 'disabled style="opacity:0.4;"' : ""}>« First</button>
                <button type="button" class="btn-mini" id="dfocus-prev-btn" ${idx <= 0 ? 'disabled style="opacity:0.4;"' : ""}>‹ Prev</button>
                <button type="button" class="btn-mini" id="dfocus-next-btn" ${idx >= queue.length - 1 ? 'disabled style="opacity:0.4;"' : ""}>Next ›</button>
              </div>
            </div>
            ${renderSprintBar()}
            <div class="dfocus-progress"><div class="dfocus-progress-fill" style="width:${pct}%;"></div></div>
            ${cardHtml}
            <div class="dfocus-dock">
              <button type="button" class="dfocus-act-btn muted" data-dfocus-act="noans">No Ans</button>
              <button type="button" class="dfocus-act-btn blue" data-dfocus-act="replied">Replied</button>
              <button type="button" class="dfocus-act-btn amber" data-dfocus-act="booked">Booked</button>
              <button type="button" class="dfocus-act-btn red" data-dfocus-act="lost">Lost</button>
            </div>
          </div>`;
      }
      if (!focusEl.dataset.bound) {
        focusEl.dataset.bound = "1";
        focusEl.addEventListener("click", (ev) => {
          if (ev.target.closest("#dfocus-due-btn")) {
            desktopFocusShowAll = false;
            desktopFocusLeadId = null;
            desktopFocusLastIdx = 0;
            renderLeads(currentLeadsDash);
            return;
          }
          if (ev.target.closest("#dfocus-all-btn") || ev.target.closest("#dfocus-browse-all-btn")) {
            desktopFocusShowAll = true;
            desktopFocusLeadId = null;
            desktopFocusLastIdx = 0;
            renderLeads(currentLeadsDash);
            return;
          }
          if (ev.target.closest("#dfocus-script-btn")) {
            if (typeof window.openDesktopScriptForLead === "function") {
              window.openDesktopScriptForLead(desktopFocusLeadId || "");
            }
            return;
          }
          if (ev.target.closest("#dfocus-sprint-btn")) {
            if (window._dSprint && window._dSprint.active) window.endDesktopSprint();
            else document.getElementById("desktop-sprint-setup-modal")?.classList.remove("hidden");
            return;
          }
          if (ev.target.closest("#dfocus-sprint-end-btn")) {
            if (typeof window.endDesktopSprint === "function") window.endDesktopSprint();
            return;
          }
          const tStr = (currentLeadsDash && currentLeadsDash.today_str) || localIsoDate(0);
          const curBase = getFilteredLeads();
          const dRank = { "Booked": 1, "Replied": 2, "To Call": 3, "Follow-up": 4 };
          const aRank = { "Booked": 1, "Replied": 2, "To Call": 3, "Follow-up": 4, "Called": 5, "Didn't Connect": 6, "Won": 7, "Lost": 8 };
          const qNow = desktopFocusShowAll
            ? curBase.slice().sort((a, b) => {
                const pb = (Boolean(b.pinned) ? 1 : 0) - (Boolean(a.pinned) ? 1 : 0);
                if (pb) return pb;
                return (aRank[a.status] ?? 9) - (aRank[b.status] ?? 9);
              })
            : curBase.filter((l) => {
                if (l.status === "Won" || l.status === "Lost") return false;
                const dc = String(l.date_contacted || "").slice(0, 10);
                const f = String(l.follow_up_date || "").slice(0, 10);
                if (l.status === "Booked" || l.status === "Replied") return !f || f <= tStr;
                if (l.status === "To Call" && (!dc || dc <= tStr)) return true;
                if (l.status === "Follow-up" && f && f <= tStr) return true;
                return Boolean(f && f <= tStr);
              }).sort((a, b) => {
                const pb = (Boolean(b.pinned) ? 1 : 0) - (Boolean(a.pinned) ? 1 : 0);
                if (pb) return pb;
                return (dRank[a.status] ?? 9) - (dRank[b.status] ?? 9);
              });
          if (!qNow.length) return;
          let i = desktopFocusLeadId ? qNow.findIndex((x) => x.id === desktopFocusLeadId) : 0;
          if (i < 0) i = Math.max(0, Math.min(desktopFocusLastIdx, qNow.length - 1));
          const lead = qNow[i];
          if (ev.target.closest("#dfocus-first-btn")) {
            desktopFocusLeadId = qNow[0].id;
            desktopFocusLastIdx = 0;
            renderLeads(currentLeadsDash);
            return;
          }
          if (ev.target.closest("#dfocus-prev-btn") && i > 0) {
            desktopFocusLeadId = qNow[i - 1].id;
            desktopFocusLastIdx = i - 1;
            renderLeads(currentLeadsDash);
            return;
          }
          if (ev.target.closest("#dfocus-next-btn") && i < qNow.length - 1) {
            desktopFocusLeadId = qNow[i + 1].id;
            desktopFocusLastIdx = i + 1;
            renderLeads(currentLeadsDash);
            return;
          }
          const actBtn = ev.target.closest("[data-dfocus-act]");
          if (actBtn && lead) {
            const act = actBtn.getAttribute("data-dfocus-act");
            const statusMap = {
              noans: "Didn't Connect",
              replied: "Replied",
              booked: "Booked",
              lost: "Lost",
            };
            const nextStatus = statusMap[act];
            if (nextStatus) {
              desktopFocusLastIdx = i;
              if (window._dSprint && window._dSprint.active) {
                window._dSprint.dials += 1;
                if (["Replied", "Booked", "Won"].includes(nextStatus)) window._dSprint.connects += 1;
                if (nextStatus === "Booked") window._dSprint.booked += 1;
              }
              postAction({
                action: "lead_update",
                id: lead.id,
                status: nextStatus,
                log_touch: true,
                touch_summary: `${nextStatus} (Focus Mode)`,
              });
            }
          }
        });
      }
    }

    // 3. Follow-ups view
    const fuWrap = document.getElementById("leads-followups-wrap");
    if (fuWrap) {
      const overdue = (dash.leads || []).filter((l) => l.follow_up_bucket === "overdue");
      const todayList = (dash.leads || []).filter((l) => l.follow_up_bucket === "today");
      const upcoming = (dash.leads || []).filter((l) => l.follow_up_bucket === "upcoming");
      const renderGroup = (title, items, cls) => {
        if (items.length === 0) return "";
        return `
          <div class="fu-group">
            <div class="eyebrow ${cls}" style="margin-bottom: 10px;">${title} (${items.length})</div>
            <div class="leads-cards-grid">
              ${items.map((l, idx) => renderLeadCard(l, "Done Today", idx + 1)).join("")}
            </div>
          </div>`;
      };
      fuWrap.innerHTML = renderGroup("OVERDUE FOLLOW-UPS", overdue, "fu-overdue")
        + renderGroup("DUE TODAY", todayList, "fu-today")
        + renderGroup("UPCOMING", upcoming, "")
        || '<div class="empty-state">No follow-ups scheduled yet. Add a follow-up date on any lead.</div>';
    }

    // 4. To Call & 5. Booked views
    const toCallGrid = document.getElementById("leads-tocall-grid");
    if (toCallGrid) {
      const list = filtered.filter((l) => l.status === "To Call");
      toCallGrid.innerHTML = list.length > 0
        ? list.map((l, idx) => renderLeadCard(l, "Called Today", idx + 1)).join("")
        : '<div class="empty-state">No leads marked "To Call".</div>';
    }

    const bookedGrid = document.getElementById("leads-booked-grid");
    if (bookedGrid) {
      const list = filtered.filter((l) => l.status === "Booked");
      bookedGrid.innerHTML = list.length > 0
        ? list.map((l, idx) => renderLeadCard(l, "Called Today", idx + 1)).join("")
        : '<div class="empty-state">No leads marked "Booked" yet.</div>';
    }

    // 6. Outreach Analytics & Conversion Funnel
    const analyticsEl = document.getElementById("leads-view-analytics");
    if (analyticsEl) {
      if (!window._desktopAnaTab) window._desktopAnaTab = "channels";
      const all = dash.leads || [];
      const total = all.length;
      const pct = (num, den) => (den > 0 ? `${((num / den) * 100).toFixed(1)}%` : "0.0%");
      const barW = (num, den) => (den > 0 ? Math.min(100, Math.round((num / den) * 100)) : 0);
      const contactedLeads = all.filter((l) => l.status !== "To Call");
      const repliedPlus = all.filter((l) => ["Replied", "Booked", "Won"].includes(l.status));
      const bookedPlus = all.filter((l) => ["Booked", "Won"].includes(l.status));
      const wonLeads = all.filter((l) => l.status === "Won");
      const totalTouches = all.reduce((s, l) => s + Number(l.touch_count || 0), 0);
      const avgTouches = total > 0 ? (totalTouches / total).toFixed(1) : "0.0";
      const wonVal = wonLeads.reduce((s, l) => s + Number(l.deal_value || 0), 0);
      const pipeVal = all
        .filter((l) => ["Replied", "Booked", "Follow-up"].includes(l.status))
        .reduce((s, l) => s + Number(l.deal_value || 0), 0);

      const stages = [
        { label: "Total Leads", val: total, pctTxt: "100%", w: total > 0 ? 100 : 0, color: "#f472b6" },
        { label: "Contacted", val: contactedLeads.length, pctTxt: pct(contactedLeads.length, total), w: barW(contactedLeads.length, total), color: "#a78bfa" },
        { label: "Replied+", val: repliedPlus.length, pctTxt: pct(repliedPlus.length, contactedLeads.length), w: barW(repliedPlus.length, contactedLeads.length), color: "#60a5fa" },
        { label: "Booked+", val: bookedPlus.length, pctTxt: pct(bookedPlus.length, contactedLeads.length), w: barW(bookedPlus.length, contactedLeads.length), color: "#f59e0b" },
        { label: "Won", val: wonLeads.length, pctTxt: pct(wonLeads.length, contactedLeads.length), w: barW(wonLeads.length, contactedLeads.length), color: "var(--sage)" },
      ];

      const touchBuckets = [0, 1, 2, 3, 4].map((n) => {
        const subset = all.filter((l) => Math.min(4, Math.max(0, Number(l.touch_count || 0))) === n);
        const rep = subset.filter((l) => ["Replied", "Booked", "Won"].includes(l.status)).length;
        return { n, count: subset.length, rep };
      });

      const buildBreakdown = (getKeys) => {
        const map = new Map();
        all.forEach((l) => {
          getKeys(l).forEach((k) => {
            if (!map.has(k)) map.set(k, { key: k, total: 0, contacted: 0, replied: 0, booked: 0, won: 0 });
            const row = map.get(k);
            row.total += 1;
            if (l.status !== "To Call") row.contacted += 1;
            if (["Replied", "Booked", "Won"].includes(l.status)) row.replied += 1;
            if (["Booked", "Won"].includes(l.status)) row.booked += 1;
            if (l.status === "Won") row.won += 1;
          });
        });
        return [...map.values()].sort((a, b) => b.total - a.total || b.replied - a.replied);
      };

      const chRows = buildBreakdown((l) => (Array.isArray(l.channels) && l.channels.length ? l.channels : [l.channel || "Cold Call"]));
      const nicheRows = buildBreakdown((l) => [String(l.niche || "").trim() || "Unspecified"]);
      const marketRows = buildBreakdown((l) => [l.country || inferCountryFromLead(l.contact_info, l.website_url) || "Unknown"]);

      const probMap = new Map();
      all.forEach((l) => {
        String(l.problem_found || "").split(",").map((s) => s.trim()).filter(Boolean).forEach((p) => {
          if (!probMap.has(p)) probMap.set(p, { key: p, total: 0, contacted: 0, replied: 0, booked: 0, won: 0 });
          const item = probMap.get(p);
          item.total += 1;
          if (l.status !== "To Call") item.contacted += 1;
          if (["Replied", "Booked", "Won"].includes(l.status)) item.replied += 1;
          if (["Booked", "Won"].includes(l.status)) item.booked += 1;
          if (l.status === "Won") item.won += 1;
        });
      });
      const probRows = [...probMap.values()].sort((a, b) => b.total - a.total).slice(0, 10);

      const renderBreakdownList = (rows, kind) => {
        if (!rows.length) return '<div class="empty-state">No data logged yet.</div>';
        const maxTot = Math.max(1, ...rows.map((r) => r.total));
        return `<div class="ana-rows">${rows.map((r) => {
          let labelHtml = escapeHtml(r.key);
          if (kind === "markets") {
            const meta = COUNTRY_META_MAP[String(r.key || "").toLowerCase()];
            const flag = (meta && meta.flag) || "🌍";
            labelHtml = `${flag} ${escapeHtml(r.key)}`;
          }
          const attr = kind === "channels"
            ? `data-ana-ch="${escapeHtml(r.key)}"`
            : (kind === "niches" && r.key !== "Unspecified")
              ? `data-ana-niche="${escapeHtml(r.key)}"`
              : "";
          const tag = attr ? "button" : "div";
          const barPct = Math.max(4, Math.round((r.total / maxTot) * 100));
          return `
            <${tag} ${attr ? 'type="button"' : ""} class="ana-row-card ${attr ? "" : "no-click"}" ${attr}>
              <div class="ana-row-top">
                <span class="ana-row-name">${labelHtml}</span>
                <span class="ana-rate-pill">${pct(r.replied, r.contacted)} rep</span>
              </div>
              <div class="ana-row-meta">${r.total} leads · ${r.contacted} sent · ${r.replied} rep+ · ${r.booked} bk+ · ${r.won} won</div>
              <div class="ana-row-bar"><div class="ana-row-bar-fill" style="width:${barPct}%;"></div></div>
            </${tag}>`;
        }).join("")}</div>`;
      };

      const activeTab = window._desktopAnaTab;
      const activeRows = activeTab === "niches"
        ? renderBreakdownList(nicheRows, "niches")
        : activeTab === "problems"
          ? renderBreakdownList(probRows, "problems")
          : activeTab === "markets"
            ? renderBreakdownList(marketRows, "markets")
            : renderBreakdownList(chRows, "channels");

      analyticsEl.innerHTML = `
        <div class="ana-hero-grid">
          <div class="ana-hero-card" style="border-color:rgba(167,139,250,0.38); background:rgba(167,139,250,0.08);">
            <div class="ana-hero-lbl">Contacted</div>
            <div class="ana-hero-val" style="color:#a78bfa;">${pct(contactedLeads.length, total)}</div>
            <div class="ana-hero-sub">${contactedLeads.length} of ${total} leads</div>
          </div>
          <div class="ana-hero-card" style="border-color:rgba(96,165,250,0.38); background:rgba(96,165,250,0.08);">
            <div class="ana-hero-lbl">Reply Rate</div>
            <div class="ana-hero-val" style="color:#60a5fa;">${pct(repliedPlus.length, contactedLeads.length)}</div>
            <div class="ana-hero-sub">${repliedPlus.length} replied · ${bookedPlus.length} booked+</div>
          </div>
          <div class="ana-hero-card" style="border-color:rgba(245,158,11,0.38); background:rgba(245,158,11,0.08);">
            <div class="ana-hero-lbl">Open Pipeline</div>
            <div class="ana-hero-val" style="color:#fbbf24;">$${Math.round(pipeVal).toLocaleString()}</div>
            <div class="ana-hero-sub">${bookedPlus.length - wonLeads.length} booked · ${totalTouches} touches</div>
          </div>
          <div class="ana-hero-card sage">
            <div class="ana-hero-lbl">Closed Won</div>
            <div class="ana-hero-val" style="color:var(--sage);">$${Math.round(wonVal).toLocaleString()}</div>
            <div class="ana-hero-sub">${wonLeads.length} won · ${avgTouches}t avg/lead</div>
          </div>
        </div>

        <div class="ana-mid-grid">
          <div class="ana-panel">
            <div class="ana-sec-head">
              <span class="ana-sec-title">Conversion Funnel</span>
              <span class="ana-sec-sub">${total} leads</span>
            </div>
            <div class="ana-funnel-list">
              ${stages.map((st) => `
                <div class="ana-funnel-row">
                  <div class="ana-funnel-top"><span>${st.label}</span><span>${st.val} <span style="color:var(--text-muted);">(${st.pctTxt})</span></span></div>
                  <div class="ana-funnel-track"><div class="ana-funnel-fill" style="width:${st.w}%; background:${st.color};"></div></div>
                </div>`).join("")}
            </div>
          </div>

          <div class="ana-panel">
            <div class="ana-sec-head">
              <span class="ana-sec-title">Touch Depth (0–4)</span>
              <span class="ana-sec-sub">${totalTouches} total · ${avgTouches} avg</span>
            </div>
            <div class="ana-touch-grid">
              ${touchBuckets.map((b) => `
                <div class="ana-touch-cell">
                  <div class="ana-touch-cnt">${b.count}</div>
                  <div class="ana-touch-lbl">${b.n}t${b.rep ? ` · ${b.rep}r` : ""}</div>
                </div>`).join("")}
            </div>
          </div>
        </div>

        <div class="ana-panel">
          <div class="ana-sec-head">
            <span class="ana-sec-title">Breakdown</span>
            <span class="ana-sec-sub">Click a channel or niche to filter leads</span>
          </div>
          <div class="ana-tabs" role="tablist">
            <button type="button" class="ana-tab-btn ${activeTab === "channels" ? "active" : ""}" data-ana-tab="channels">Channels</button>
            <button type="button" class="ana-tab-btn ${activeTab === "niches" ? "active" : ""}" data-ana-tab="niches">Niches</button>
            <button type="button" class="ana-tab-btn ${activeTab === "problems" ? "active" : ""}" data-ana-tab="problems">Problems</button>
            <button type="button" class="ana-tab-btn ${activeTab === "markets" ? "active" : ""}" data-ana-tab="markets">Markets</button>
          </div>
          ${activeRows}
        </div>`;

      if (!analyticsEl.dataset.anaBound) {
        analyticsEl.dataset.anaBound = "1";
        analyticsEl.addEventListener("click", (ev) => {
          const tabBtn = ev.target.closest("[data-ana-tab]");
          if (tabBtn) {
            window._desktopAnaTab = tabBtn.getAttribute("data-ana-tab") || "channels";
            renderLeads(currentLeadsDash);
            return;
          }
          const chBtn = ev.target.closest("[data-ana-ch]");
          if (chBtn) {
            const chFilter = document.getElementById("leads-channel-filter");
            if (chFilter) chFilter.value = chBtn.getAttribute("data-ana-ch") || "";
            const sheetTab = document.querySelector('[data-leads-view="sheet"]');
            if (sheetTab) sheetTab.click();
            renderLeads(currentLeadsDash);
            return;
          }
          const niBtn = ev.target.closest("[data-ana-niche]");
          if (niBtn) {
            const niFilter = document.getElementById("leads-niche-filter");
            if (niFilter) niFilter.value = niBtn.getAttribute("data-ana-niche") || "";
            const sheetTab = document.querySelector('[data-leads-view="sheet"]');
            if (sheetTab) sheetTab.click();
            renderLeads(currentLeadsDash);
          }
        });
      }
    }
  }

  function renderFocus(dash) {
    if (!dash || !els.pageFocus) return;
    els.focusHeaderToday.textContent = dash.today_display || "0m";
    els.focusHeaderPct.textContent = `${Math.round(dash.today_pct || 0)}%`;
    els.focusHeaderGoal.textContent = `Daily Goal: ${dash.daily_goal_minutes}m`;

    if (dash.today_seconds > 0) {
      els.navFocusBadge.textContent = dash.today_display;
      els.navFocusBadge.classList.remove("hidden");
    } else {
      els.navFocusBadge.classList.add("hidden");
    }

    const todayMins = Math.floor((dash.today_seconds || 0) / 60);
    els.focusGoalPill.textContent = `${todayMins}m / ${dash.daily_goal_minutes}m · ${Math.round(dash.today_pct || 0)}%`;
    els.focusGoalBar.style.width = `${Math.min(100, Math.max(0, dash.today_pct || 0))}%`;
    els.focusKpiToday.textContent = dash.today_display || "0m";
    els.focusKpiWeek.textContent = dash.week_display || "0m";
    els.focusKpiSessions.textContent = String(dash.sessions_today || 0);

    if (els.focusQuickChips && Array.isArray(dash.quick_starts) && dash.quick_starts.length) {
      currentFocusQuickStarts = dash.quick_starts.slice();
      els.focusQuickChips.innerHTML = dash.quick_starts
        .map(
          (q) =>
            `<button class="btn-mini focus-quick-chip" type="button" data-task="${escapeHtml(q.label || "")}" data-cat="${escapeHtml(q.cat || "Work")}" data-mins="${Number(q.min || 25)}">${escapeHtml(q.label || "")} · ${Number(q.min || 25)}m</button>`
        )
        .join("");
    }

    if (!dash.categories || dash.categories.length === 0) {
      els.focusCategoriesList.innerHTML = '<div class="empty-state">Log a focus session to see your 7-day category breakdown.</div>';
    } else {
      els.focusCategoriesList.innerHTML = dash.categories
        .map((c) => `
          <div class="focus-cat-row">
            <div class="focus-cat-top">
              <span class="focus-cat-name">${escapeHtml(c.category)}</span>
              <span class="focus-cat-val">${escapeHtml(c.display)} · ${Math.round(c.pct)}%</span>
            </div>
            <div class="habit-mini-bar"><div class="habit-mini-fill" style="width:${Math.min(100, c.pct)}%"></div></div>
          </div>`)
        .join("");
    }

    if (!dash.recent_sessions || dash.recent_sessions.length === 0) {
      els.focusSessionsList.innerHTML = '<div class="empty-state">No sessions logged yet. Start the timer on the left!</div>';
    } else {
      els.focusSessionsList.innerHTML = dash.recent_sessions
        .map((s) => `
          <div class="focus-session-row">
            <div class="focus-session-left">
              <div class="focus-session-title">${escapeHtml(s.task_name)}</div>
              <div class="habit-tags">
                <span class="habit-tag">${escapeHtml(s.category)}</span>
                <span class="habit-tag">${escapeHtml(s.date)}</span>
              </div>
            </div>
            <div class="focus-session-right">
              <span class="habit-streak-pill active">${escapeHtml(s.duration_display)}</span>
              <button class="delete-entry-btn" type="button" data-focus-delete="${escapeHtml(s.id)}">Remove</button>
            </div>
          </div>`)
        .join("");
    }
  }

  let activeHabitCategory = "All";

  function renderHabits(dash) {
    if (!dash) return;
    currentHabitsDash = dash;

    const catFiltersEl = document.getElementById("habits-cat-filters");
    if (catFiltersEl) {
      const cats = ["All", ...new Set((dash.habits || []).map((h) => h.category).filter(Boolean))];
      if (!cats.includes(activeHabitCategory)) activeHabitCategory = "All";
      catFiltersEl.innerHTML = cats.length > 2
        ? cats.map((c) => `<button class="btn-mini habit-cat-pill ${activeHabitCategory === c ? "active" : ""}" type="button" data-habit-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("")
        : "";
    }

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
      cat: activeHabitCategory,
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

        const visibleHabits = activeHabitCategory === "All"
          ? dash.habits
          : dash.habits.filter((h) => h.category === activeHabitCategory);

        els.habitsTodayList.innerHTML = visibleHabits
          .map((h, idx) => {
            const cadenceLabel = h.cadence === "weekdays" ? "Weekdays" : (h.cadence === "weekends" ? "Weekends" : "Daily");
            const restTag = !h.scheduled_today ? '<span class="habit-tag rest">Rest day</span>' : "";
            const streakCls = h.current_streak > 0 ? "habit-streak-pill active" : "habit-streak-pill";
            const isCount = h.habit_type === "count";
            const unitTxt = h.unit ? ` ${escapeHtml(h.unit)}` : "";
            const isFirst = idx === 0;
            const isLast = idx === visibleHabits.length - 1;

            const orderControls = `
              <div class="habit-order-controls">
                <button class="habit-order-btn" type="button" data-habit-move="${escapeHtml(h.id)}" data-dir="up" title="Move up" ${isFirst ? "disabled" : ""}>▲</button>
                <button class="habit-order-btn" type="button" data-habit-move="${escapeHtml(h.id)}" data-dir="down" title="Move down" ${isLast ? "disabled" : ""}>▼</button>
              </div>`;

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
                     ${h.target_count >= 20 ? `<button class="step-btn" type="button" data-habit-inc="${escapeHtml(h.id)}" data-delta="10" title="Add 10">+10</button>` : ""}
                   </div>
                 </div>`
              : "";

            return `
              <div class="habit-row ${h.completed_today ? "completed" : ""} ${h.excused_today ? "excused" : ""}">
                <div class="habit-row-top">
                  <div class="habit-row-left">
                    ${orderControls}
                    ${leftControl}
                    <div class="habit-info">
                      <div class="habit-name">${escapeHtml(h.name)}</div>
                      <div class="habit-tags">
                        <span class="habit-tag">${escapeHtml(h.category)}</span>
                        <span class="habit-tag">${cadenceLabel}</span>
                        ${isCount ? `<span class="habit-tag">Target: ${h.target_count}${unitTxt}</span>` : ""}
                        ${h.excused_today ? `<span class="habit-tag" style="color:#93c5fd; border-color:rgba(96,165,250,0.4);">Frozen</span>` : ""}
                        ${restTag}
                      </div>
                    </div>
                  </div>
                  <div class="habit-row-right">
                    <span class="${streakCls}">${h.current_streak}d streak</span>
                    <span class="habit-best-label">Best ${h.best_streak}d</span>
                    <button class="btn-mini habit-freeze-btn ${h.excused_today ? "active" : ""}" type="button" data-habit-freeze="${escapeHtml(h.id)}" data-habit-date="${escapeHtml(dash.today_str)}" title="${h.excused_today ? "Remove streak freeze" : "Freeze / Excuse today without breaking streak"}">❄</button>
                    <button class="btn-mini habit-icon-btn" type="button" data-habit-edit="${escapeHtml(h.id)}" title="Edit habit" aria-label="Edit habit">✎</button>
                    <button class="delete-entry-btn habit-icon-btn" type="button" data-habit-delete="${escapeHtml(h.id)}" title="Remove habit" aria-label="Remove habit">×</button>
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
                const isExcused = Boolean(c.excused) && !c.completed;
                const cls = [
                  "matrix-btn",
                  c.completed ? "done" : "",
                  isExcused ? "excused" : "",
                  hasPartial ? "partial-count" : "",
                  c.is_today ? "today-box" : "",
                  !c.scheduled && !c.completed && !hasPartial && !isExcused ? "unscheduled" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                const symbol = isExcused
                  ? "❄"
                  : isCount
                    ? c.count > 0
                      ? String(c.count)
                      : c.scheduled
                        ? ""
                        : "–"
                    : c.completed
                      ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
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

    const hmSig = JSON.stringify(dash.heatmap.map((c) => `${c.level}:${c.completed}:${c.scheduled}:${c.excused || 0}`));
    if (hmSig !== lastHeatmapSignature) {
      lastHeatmapSignature = hmSig;
      els.heatmapGrid.innerHTML = dash.heatmap
        .map((cell) => {
          const excNote = cell.excused ? ` · ${cell.excused} frozen` : "";
          const info = cell.is_future
            ? `${cell.label} — Upcoming`
            : `${cell.label} — ${cell.completed} / ${cell.scheduled} habits (${Math.round(cell.pct)}%)${excNote}`;
          const isFrozenCell = !cell.is_future && cell.excused > 0 && cell.completed === 0;
          const cls = [
            "hm-cell",
            isFrozenCell ? "is-frozen" : `lv-${cell.level}`,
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
    newHabitCadence = cadence === "weekdays" || cadence === "weekends" ? cadence : "daily";
    els.habitCadenceToggle.querySelectorAll("[data-cadence]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-cadence") === newHabitCadence);
    });
  }

  function setEditHabitCadence(cadence) {
    editHabitCadence = cadence === "weekdays" || cadence === "weekends" ? cadence : "daily";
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

    const signature = entries.map((e) => `${e.id}:${e.added_to_cash ? 1 : 0}`).join("|");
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
        const nwBadge = entry.added_to_cash
          ? `<span style="font-size:0.58rem; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:var(--sage); background:rgba(52,211,153,0.12); border:1px solid rgba(52,211,153,0.3); padding:1px 6px; border-radius:999px; margin-left:6px; vertical-align:middle;">Net Worth</span>`
          : "";
        return `
          <div class="log-item">
            <div class="log-item-left">
              <span class="log-dot ${cls}"></span>
              <div class="log-text">
                <div class="log-note">${escapeHtml(entry.note)}${nwBadge}</div>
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
    els.roadmapSummaryChip.textContent = `${roadmap.reached_count} / ${roadmap.total_count}`;

    const fmtStoneDmy = (iso, fallback) => {
      const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}-${m[2]}-${m[1]}` : (fallback || "—");
    };

    const next = roadmap.next_stone;
    els.nextStoneBanner.className = "next-stone-banner";
    if (next) {
      if (next.status === "overdue") {
        els.nextStoneBanner.classList.add("overdue");
      }
      els.nextStoneTitle.textContent = next.title;
      els.nextStoneAmount.textContent = next.formatted_amount;
      els.nextStoneDate.textContent = `${next.progress_pct.toFixed(1)}% · ${fmtStoneDmy(next.target_date, next.date_label)}`;
      els.nextStoneFill.style.width = `${Math.min(100, Math.max(0, next.progress_pct))}%`;
      els.nextStoneRemaining.textContent = `${next.formatted_remaining} left`;
      els.nextStonePace.textContent =
        next.days_left > 0
          ? `${next.formatted_needed_per_day}/day pace`
          : `${next.formatted_remaining} needed now`;
    } else if (roadmap.all_reached) {
      els.nextStoneBanner.classList.add("all-reached");
      els.nextStoneTitle.textContent = "All Milestones Complete";
      els.nextStoneAmount.textContent = currentGoalState ? currentGoalState.metrics.formatted_target : "Done";
      els.nextStoneDate.textContent = `${roadmap.total_count} / ${roadmap.total_count} cleared`;
      els.nextStoneFill.style.width = "100%";
      els.nextStoneRemaining.textContent = "Every milestone has been reached.";
      els.nextStonePace.textContent = "Goal complete";
    } else {
      els.nextStoneTitle.textContent = "No milestones yet";
      els.nextStoneAmount.textContent = "—";
      els.nextStoneDate.textContent = "—";
      els.nextStoneFill.style.width = "0%";
      els.nextStoneRemaining.textContent = "Break the climb into dollar checkpoints.";
      els.nextStonePace.textContent = "Optional";
    }

    if (stones.length === 0) {
      els.stonesGrid.innerHTML = `
        <div class="stones-empty">
          <span>No milestones yet. Auto-generate checkpoints or add your own.</span>
          <button type="button" class="btn btn-secondary" data-stone-auto="1">Auto-Generate</button>
        </div>`;
    } else {
      const badgeMap = { reached: "DONE", next: "NEXT", upcoming: "", overdue: "OVERDUE" };
      els.stonesGrid.innerHTML = stones
        .map((stone) => {
          const isNext = stone.status === "next";
          const isDone = stone.status === "reached";
          const isOver = stone.status === "overdue";
          const badge = badgeMap[stone.status] || "";
          const badgeHtml = badge ? `<span class="ms-pill ${escapeHtml(stone.status)}">${badge}</span>` : "";
          const dTxt = fmtStoneDmy(stone.target_date, stone.date_label);
          const metaSub = !isDone && stone.days_label ? `${dTxt} · ${stone.days_label}` : dTxt;
          return `
            <div class="ms-ledger-row ${escapeHtml(stone.status)}" data-stone-card-id="${escapeHtml(stone.id)}" title="Click to manage milestones">
              <span class="ms-dot ${isDone ? "is-done" : (isNext ? "is-next" : (isOver ? "is-over" : ""))}"></span>
              <div class="ms-ledger-body">
                <div class="ms-ledger-title">${escapeHtml(stone.title)}${badgeHtml}</div>
                <div class="ms-ledger-meta">${escapeHtml(metaSub)}</div>
              </div>
              <span class="ms-ledger-amt ${isDone ? "is-done" : ""}">${escapeHtml(stone.formatted_amount)}</span>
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
    if (els.recapCrmSummary) els.recapCrmSummary.textContent = data.crm_summary || "—";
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
    const fmtStoneDmy = (iso, fallback) => {
      const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}-${m[2]}-${m[1]}` : (fallback || "—");
    };
    els.stoneModalList.innerHTML = stones
      .map((stone) => {
        const isDone = stone.status === "reached";
        const isNext = stone.status === "next";
        const isOver = stone.status === "overdue";
        const dotCls = isDone ? "is-done" : (isNext ? "is-next" : (isOver ? "is-over" : ""));
        return `
        <div class="stone-modal-row">
          <span class="ms-dot ${dotCls}"></span>
          <div class="stone-modal-info" data-stone-edit="${escapeHtml(stone.id)}" style="cursor:pointer;">
            <div class="stone-modal-title">${escapeHtml(stone.title)}</div>
            <div class="stone-modal-sub">${escapeHtml(fmtStoneDmy(stone.target_date, stone.date_label))}</div>
          </div>
          <span class="ms-ledger-amt ${isDone ? "is-done" : ""}" style="margin-right:6px;">${escapeHtml(stone.formatted_amount)}</span>
          <div class="stone-modal-actions">
            <button type="button" class="stone-icon-btn" data-stone-edit="${escapeHtml(stone.id)}" aria-label="Edit milestone" title="Edit"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
            <button type="button" class="stone-icon-btn is-danger" data-stone-delete="${escapeHtml(stone.id)}" aria-label="Delete milestone" title="Delete"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
          </div>
        </div>`;
      })
      .join("");
  }

  function updateClockNodes(days, hours, minutes, seconds) {
    const d = String(days).padStart(2, "0");
    const h = String(hours).padStart(2, "0");
    const m = String(minutes).padStart(2, "0");
    const s = String(seconds).padStart(2, "0");
    if (d !== lastClock.d) { els.cdDays.textContent = d; if (els.sbDays) els.sbDays.textContent = d; lastClock.d = d; }
    if (h !== lastClock.h) { els.cdHours.textContent = h; if (els.sbHours) els.sbHours.textContent = h; lastClock.h = h; }
    if (m !== lastClock.m) { els.cdMinutes.textContent = m; if (els.sbMinutes) els.sbMinutes.textContent = m; lastClock.m = m; }
    if (s !== lastClock.s) { els.cdSeconds.textContent = s; if (els.sbSeconds) els.sbSeconds.textContent = s; lastClock.s = s; }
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
    const remDays = Number(payload.countdown.days || 0);
    const totalDays = Math.max(remDays, Number((payload.metrics && payload.metrics.total_days) || remDays || 275));
    const paceDays = Math.round(Math.abs(delta / 100) * totalDays);
    els.paceBattleChip.textContent =
      delta >= 0
        ? `${paceDays}d ahead (+${delta.toFixed(1)}%)`
        : `${paceDays}d behind (${delta.toFixed(1)}%)`;
    els.paceBattleChip.className = delta >= 0 ? "race-chip" : "race-chip behind";

    const weekChip = document.getElementById("week-sprint-chip");
    if (weekChip) {
      const dow = (new Date().getDay() + 6) % 7;
      const leftInWeek = 7 - dow;
      weekChip.textContent = `${leftInWeek}d left in week`;
    }

    targetEpochMs = payload.countdown.target_epoch_ms;
    wasExpired = payload.countdown.is_expired;
    updateClockNodes(
      payload.countdown.days,
      payload.countdown.hours,
      payload.countdown.minutes,
      payload.countdown.seconds
    );
    els.cdSummary.textContent = payload.countdown.summary_text;
    const workdaysEl = document.getElementById("cd-workdays");
    if (workdaysEl) {
      const wks = Math.floor(remDays / 7);
      const workdays = Math.round(remDays * (5 / 7));
      workdaysEl.textContent = `· ${wks} wks · ${workdays} workdays`;
    }

    renderBadges(gam.badges);
    renderEntries(payload.entries);
    renderRoadmap(payload.roadmap);
    renderNetWorth(payload.net_worth, payload.metrics);
    renderRecap();
    if (els.sidebarNwPill && payload.net_worth) {
      const nw = Number(payload.net_worth.net_worth || 0);
      const abs = Math.abs(nw);
      const sign = nw < 0 ? "-" : "";
      const fullNw = payload.net_worth.net_worth_display || `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
      const compactNw = abs >= 1000000
        ? `${sign}$${(abs / 1000000).toFixed(1)}M`
        : abs >= 1000
          ? `${sign}$${Math.round(abs / 1000)}k`
          : `${sign}$${Math.round(abs)}`;
      els.sidebarNwPill.dataset.full = fullNw;
      els.sidebarNwPill.dataset.compact = compactNw;
      const isCollapsed = els.sidebarNav && els.sidebarNav.classList.contains("collapsed");
      els.sidebarNwPill.textContent = isCollapsed ? compactNw : fullNw;
    }

    renderHabits(payload.habits);
    if (payload.leads_sync && window.updateLeadsSyncStatus) {
      window.updateLeadsSyncStatus(payload.leads_sync);
    }
    if (activePage === "focus") renderFocus(payload.focus);
    else if (activePage === "leads") renderLeads(payload.leads);

    if (payload.reminder) {
      els.reminderTimeInput.value = payload.reminder.time_hhmm;
      els.reminderToggleBtn.textContent = payload.reminder.enabled ? "On" : "Paused";
      els.reminderToggleBtn.classList.toggle("active-nudge", payload.reminder.enabled);
    }
  };

  window.handleActionResult = function (result) {
    if (result.scope === "lead_send_phone") {
      const btn = result.lead_id
        ? document.querySelector(`[data-lead-send-phone="${CSS.escape(result.lead_id)}"]`)
        : null;
      if (btn) {
        btn.disabled = false;
        btn.textContent = result.ok ? "Sent ✓" : "Failed";
        btn.style.color = result.ok ? "#34d399" : "#f87171";
        btn.title = result.message || "Send call-back notification to phone";
        setTimeout(() => {
          btn.textContent = "To Phone";
          btn.style.color = "";
          btn.title = "Send call-back notification to phone";
        }, 2500);
      }
      return;
    }

    if (result.scope === "clipboard_read") {
      const raw = String(result.text || "").trim();
      if (!raw) return;
      if (result.target === "url") {
        const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
        let host = raw;
        try {
          host = new URL(target).hostname.toLowerCase().replace(/^www\./, "") || raw;
        } catch (_e) {}
        if (leadUrlInp) leadUrlInp.value = host;
        if (leadBrandInp && !leadBrandInp.value.trim() && host) {
          const part = host.split(".")[0] || "";
          if (part) {
            leadBrandInp.value = part.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
          }
        }
        checkModalDuplicate();
      } else if (result.target === "info") {
        const cleaned = raw
          .split(/\r?\n/)
          .map((line) => line.trim().replace(/^https?:\/\//i, "").trim())
          .filter(Boolean)
          .join("\n");
        const inp = document.getElementById("lead-info-input");
        if (inp && cleaned) {
          const cur = inp.value.trim();
          inp.value = cur ? `${cur}\n${cleaned}` : cleaned;
          inp.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
      return;
    }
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
      scheduleToastHide(els.recapFeedback, !result.ok);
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

    if (result.scope === "lead_inline") {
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
        if (els.noteInput) els.noteInput.value = "";
        if (els.addToCashCheckbox) els.addToCashCheckbox.checked = false;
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

    const excusedSet = new Set(Array.isArray(habit.excused_dates) ? habit.excused_dates : []);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const mStr = String(calendarMonth + 1).padStart(2, "0");
      const dStr = String(day).padStart(2, "0");
      const iso = `${calendarYear}-${mStr}-${dStr}`;
      const isFuture = iso > todayStr;
      const isToday = iso === todayStr;
      const isSelected = isCount && iso === calendarSelectedDate;
      const isFrozen = excusedSet.has(iso);

      let isDone = false;
      let isPartial = false;
      let markText = "·";
      if (isCount) {
        const val = Number(countsMap[iso] || 0);
        isDone = val >= habit.target_count;
        isPartial = val > 0 && val < habit.target_count;
        markText = val > 0 ? String(val) : (isFrozen ? "❄" : (isFuture ? "" : "0"));
      } else {
        isDone = completedSet.has(iso);
        markText = isDone ? "✓" : (isFrozen ? "❄" : (isFuture ? "" : "·"));
      }

      const cls = [
        "cal-day-btn",
        isDone ? "done" : "",
        !isDone && isFrozen ? "frozen" : "",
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
      note: els.noteInput ? els.noteInput.value : "",
      add_to_cash: Boolean(els.addToCashCheckbox && els.addToCashCheckbox.checked),
    });
  });

  if (els.setTotalBtn) {
    els.setTotalBtn.addEventListener("click", () => {
      getAudioContext();
      hideFeedback();
      postAction({
        action: "set_total",
        amount: els.amountInput.value,
        note: els.noteInput ? els.noteInput.value : "",
      });
    });
  }

  document.querySelectorAll("[data-fill]").forEach((chip) => {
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
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      postAction({ action: "toggle_lead_widget" });
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openCmdPalette();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "f") {
      if (activePage === "leads") {
        event.preventDefault();
        const searchInp = document.getElementById("leads-search-input");
        if (searchInp) {
          searchInp.focus();
          searchInp.select();
        }
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z") {
      if (activePage === "leads") {
        const active = document.activeElement;
        const tag = active ? active.tagName : "";
        const isTypingField = tag === "INPUT" || tag === "TEXTAREA";
        if (isTypingField) {
          if (active.value !== active.defaultValue) {
            event.preventDefault();
            active.value = active.defaultValue;
            return;
          }
          if (active.closest(".modal-backdrop")) return;
        } else if (active && active.isContentEditable) {
          return;
        }
        event.preventDefault();
        postAction({ action: "lead_undo" });
      }
    }
  });

  if (els.sidebarCollapseBtn && els.sidebarNav) {
    const applySidebarCollapsed = (collapsed) => {
      els.sidebarNav.classList.toggle("collapsed", collapsed);
      els.sidebarCollapseBtn.textContent = collapsed ? "»" : "«";
      els.sidebarCollapseBtn.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
      if (els.sidebarNwPill && els.sidebarNwPill.dataset.full) {
        els.sidebarNwPill.textContent = collapsed ? els.sidebarNwPill.dataset.compact : els.sidebarNwPill.dataset.full;
      }
    };
    try {
      if (localStorage.getItem("sidebarCollapsed") === "1") {
        applySidebarCollapsed(true);
      }
    } catch (_e) {}
    els.sidebarCollapseBtn.addEventListener("click", () => {
      const collapsed = !els.sidebarNav.classList.contains("collapsed");
      applySidebarCollapsed(collapsed);
      try {
        localStorage.setItem("sidebarCollapsed", collapsed ? "1" : "0");
      } catch (_e) {}
    });
  }

  els.navCountdownBtn.addEventListener("click", () => switchPage("countdown"));

  document.querySelectorAll("[data-cd-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-cd-tab");
      document.querySelectorAll("[data-cd-tab]").forEach((b) => b.classList.toggle("active", b === btn));
      const panes = {
        roadmap: document.getElementById("cd-pane-roadmap"),
        history: document.getElementById("cd-pane-history"),
      };
      Object.entries(panes).forEach(([k, el]) => {
        if (el) el.classList.toggle("hidden", k !== target);
      });
    });
  });
  els.navNetworthBtn.addEventListener("click", () => switchPage("networth"));
  els.navHabitsBtn.addEventListener("click", () => switchPage("habits"));
  if (els.navFocusBtn) els.navFocusBtn.addEventListener("click", () => switchPage("focus"));
  if (els.navLeadsBtn) els.navLeadsBtn.addEventListener("click", () => switchPage("leads"));

  // Leads CRM Event Wiring
  const leadModal = document.getElementById("lead-modal");
  const leadForm = document.getElementById("lead-form");
  const closeLeadModal = () => leadModal && leadModal.classList.add("hidden");
  function syncProblemChipStates() {
    const inp = document.getElementById("lead-problem-input");
    if (!inp) return;
    const parts = inp.value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    document.querySelectorAll(".lead-problem-chip").forEach((chip) => {
      const val = (chip.getAttribute("data-problem") || "").toLowerCase();
      chip.classList.toggle("active", parts.includes(val));
    });
  }

  const leadProbInp = document.getElementById("lead-problem-input");
  if (leadProbInp) leadProbInp.addEventListener("input", syncProblemChipStates);

  let leadModalAutoDate = false;
  let leadModalDupLead = null;
  let leadModalChannels = ["Cold Call"];

  const DESKTOP_CHANNEL_ICONS = {
    "Cold Call": '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.58.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.58 1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>',
    "Instagram DM": '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#ns-ig-g)"/><rect x="5.5" y="5.5" width="13" height="13" rx="3.8" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="16.1" cy="7.9" r="1.05" fill="#fff"/></svg>',
    "Cold Email": '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285f4" d="M2 7.5V19a1.5 1.5 0 0 0 1.5 1.5H7V11L2 7.5z"/><path fill="#34a853" d="M22 7.5V19a1.5 1.5 0 0 1-1.5 1.5H17V11l5-3.5z"/><path fill="#fbbc04" d="M17 11V5.5l2.2-1.65A1.75 1.75 0 0 1 22 5.25V7.5L17 11z"/><path fill="#ea4335" d="M7 11V5.5L12 9.25 17 5.5V11l-5 3.75L7 11z"/><path fill="#c5221f" d="M2 5.25a1.75 1.75 0 0 1 2.8-1.4L7 5.5V11L2 7.5V5.25z"/></svg>',
    "LinkedIn": '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#0A66C2"/><circle cx="7.4" cy="7.6" r="1.45" fill="#fff"/><rect x="6.15" y="10.1" width="2.5" height="7.7" rx="0.4" fill="#fff"/><path fill="#fff" d="M10.4 10.1h2.4v1.1h.04c.33-.63 1.15-1.3 2.38-1.3 2.54 0 3.01 1.67 3.01 3.85v4.05h-2.51v-3.59c0-.86-.02-1.96-1.2-1.96-1.2 0-1.38.94-1.38 1.9v3.65H10.4v-7.7z"/></svg>',
    "WhatsApp": '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#25D366"/><path fill="#fff" d="M12 5.2a6.6 6.6 0 0 0-5.7 9.9l-.8 3 3.1-.8A6.6 6.6 0 1 0 12 5.2zm3.7 9.3c-.2.5-.9.9-1.3 1-.3.1-.8.1-1.3-.1a10.4 10.4 0 0 1-1.2-.4c-2.1-.9-3.4-3-3.5-3.1-.1-.1-.9-1.1-.9-2.2s.6-1.6.8-1.8c.2-.2.4-.3.6-.3h.4c.1 0 .3 0 .4.3l.6 1.4c.1.1.1.2 0 .4-.1.1-.1.2-.2.3l-.3.3c-.1.1-.2.2-.1.4.1.2.6 1 1.3 1.6.9.8 1.6 1.1 1.9 1.2.2.1.3.1.4-.1l.6-.7c.1-.2.3-.2.5-.1l1.4.7c.2.1.3.2.3.3.1.1.1.6-.1 1z"/></svg>',
    "TikTok": '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#010101"/><path fill="#25F4EE" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z" transform="translate(-0.55 -0.4)"/><path fill="#FE2C55" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z" transform="translate(0.55 0.45)"/><path fill="#fff" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z"/></svg>',
    "Facebook": '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#1877F2"/><path fill="#fff" d="M15.4 12.8l.4-2.7h-2.6V8.4c0-.7.4-1.4 1.5-1.4h1.2V4.7s-1.1-.2-2.1-.2c-2.1 0-3.5 1.3-3.5 3.6v2H8v2.7h2.3v6.5h2.9v-6.5h2.2z"/></svg>',
    "Other": '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  };
  function desktopProblemOrderRank(text) {
    const s = String(text || "").toLowerCase();
    if (/pop[\s-]?up/.test(s)) return 0;
    if (/incentive/.test(s)) return 1;
    if (/footer/.test(s)) return 2;
    if (/spam/.test(s)) return 3;
    if (/double[\s-]?opt/.test(s)) return 4;
    if (/welcome/.test(s)) return 5;
    return 100;
  }
  const DESKTOP_EXTRA_PROBLEMS = ["Landed in spam", "Double opt-in", "Weak abandoned cart", "No SMS"];
  const DESKTOP_STATUSES = ["To Call", "Called", "Didn't Connect", "Follow-up", "Replied", "Booked", "Won", "Lost"];

  function updateModalChannelBtn() {
    const btn = document.getElementById("lead-modal-channel-btn");
    const lbl = document.getElementById("lead-modal-channel-label");
    if (!btn) return;
    const txt = leadModalChannels.length === 1 ? leadModalChannels[0] : `${leadModalChannels.length} Channels (${leadModalChannels.join(", ")})`;
    if (lbl) {
      if (leadModalChannels.length === 1) {
        const ch = leadModalChannels[0];
        lbl.innerHTML = `<span class="lm-ch-opt-lbl">${DESKTOP_CHANNEL_ICONS[ch] || ""}<span>${escapeHtml(ch)}</span></span>`;
      } else {
        const icons = leadModalChannels.slice(0, 3).map((c) => DESKTOP_CHANNEL_ICONS[c] || "").join("");
        lbl.innerHTML = `<span class="lm-ch-opt-lbl">${icons}<span>${leadModalChannels.length} Channels</span></span>`;
      }
    }
    btn.title = txt;
  }

  function updateModalStatusBtn(statusVal) {
    const st = statusVal || "To Call";
    const hidden = document.getElementById("lead-status-input");
    const btn = document.getElementById("lead-modal-status-btn");
    const lbl = document.getElementById("lead-modal-status-label");
    if (hidden) hidden.value = st;
    if (btn) btn.setAttribute("data-status", st);
    if (lbl) lbl.textContent = st;
  }

  function detectChannelsFromContactInfo(raw) {
    const text = String(raw || "");
    const found = [];
    const noEmailNoUrl = text
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, " ")
      .replace(/(?:https?:\/\/|www\.|(?:instagram|instagr|facebook|fb|tiktok|linkedin|wa)\.(?:com|am|me)\/?)[^\s,;]+/gi, " ");
    if (/\d[\d\s\-().]{5,}\d/.test(noEmailNoUrl) || noEmailNoUrl.replace(/\D+/g, "").length >= 7) {
      found.push("Cold Call");
    }
    if (/(?:instagram\.com|instagr\.am)/i.test(text)) found.push("Instagram DM");
    if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text)) found.push("Cold Email");
    if (/linkedin\.com/i.test(text)) found.push("LinkedIn");
    if (/wa\.me|whatsapp/i.test(text)) found.push("WhatsApp");
    if (/tiktok\.com/i.test(text)) found.push("TikTok");
    if (/facebook\.com|fb\.com/i.test(text)) found.push("Facebook");
    return found;
  }

  const stripLinkProtocols = (s) => String(s || "").replace(/https?:\/\//gi, "");

  const leadInfoInp = document.getElementById("lead-info-input");
  if (leadInfoInp) {
    leadInfoInp.addEventListener("input", () => {
      if (/https?:\/\//i.test(leadInfoInp.value || "")) {
        const prev = leadInfoInp.value;
        const cleaned = stripLinkProtocols(prev);
        const pos = leadInfoInp.selectionStart;
        leadInfoInp.value = cleaned;
        if (typeof pos === "number") {
          const nextPos = Math.max(0, pos - (prev.length - cleaned.length));
          try { leadInfoInp.setSelectionRange(nextPos, nextPos); } catch (_e) {}
        }
      }
      const detected = detectChannelsFromContactInfo(leadInfoInp.value);
      if (detected.length) {
        leadModalChannels = detected;
        updateModalChannelBtn();
      }
    });
  }

  const leadMoreDetails = document.getElementById("lead-more-details");
  if (leadMoreDetails) {
    leadMoreDetails.addEventListener("toggle", () => {
      if (!leadMoreDetails.open && leadForm) {
        leadForm.scrollTop = 0;
      }
    });
  }

  function showLeadModalFeedback(msg, isError, dupLead) {
    const fb = document.getElementById("lead-form-feedback");
    if (!fb) return;
    leadModalDupLead = dupLead || null;
    if (!msg) {
      clearToastHide(fb);
      fb.textContent = "";
      fb.className = "feedback hidden";
      return;
    }
    fb.className = isError ? "feedback feedback-error" : "feedback feedback-ok";
    if (dupLead) {
      clearToastHide(fb);
      fb.innerHTML = `${escapeHtml(msg)} <button type="button" class="btn-mini" id="lead-modal-dup-edit-btn" style="margin-left:8px;">Edit</button>`;
    } else {
      fb.textContent = msg;
      scheduleToastHide(fb, isError);
    }
  }

  function findDuplicateLeadModal(brand, url) {
    if (!currentLeadsDash || !currentLeadsDash.leads) return null;
    const b = String(brand || "").trim().toLowerCase();
    const norm = (s) => String(s || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
    const u = norm(url);
    for (const lead of currentLeadsDash.leads) {
      if (b && String(lead.brand_name || "").trim().toLowerCase() === b) return lead;
      if (u) {
        const lu = norm(lead.website_url);
        if (lu && (lu === u || lu.split("/")[0] === u.split("/")[0])) return lead;
      }
    }
    return null;
  }

  function checkModalDuplicate() {
    const id = (document.getElementById("lead-id-input") || {}).value || "";
    if (id.trim()) {
      if (leadModalDupLead) showLeadModalFeedback("", false, null);
      return;
    }
    const brand = (document.getElementById("lead-brand-input") || {}).value || "";
    const url = (document.getElementById("lead-url-input") || {}).value || "";
    const dup = (brand.trim() || url.trim()) ? findDuplicateLeadModal(brand, url) : null;
    if (dup) {
      showLeadModalFeedback("Already in CRM", true, dup);
    } else if (leadModalDupLead) {
      showLeadModalFeedback("", false, null);
    }
  }

  const leadBrandInp = document.getElementById("lead-brand-input");
  const leadUrlInp = document.getElementById("lead-url-input");
  let _modalNicheTimer = 0;
  function getDesktopLearnedNiches() {
    const presetNiches = ["Skincare", "Apparel", "Face & Body Care", "Beauty", "Supplements", "Beverages", "Food", "Clothing Accessories", "Candy & Sweets", "Perfumes & Fragrances"];
    const nCounts = new Map();
    const nCasings = new Map();
    const allLeads = (currentLeadsDash && Array.isArray(currentLeadsDash.leads)) ? currentLeadsDash.leads : [];
    for (const l of allLeads) {
      const raw = String((l && l.niche) || "").trim();
      if (!raw) continue;
      const key = raw.toLowerCase();
      nCounts.set(key, (nCounts.get(key) || 0) + 1);
      if (!nCasings.has(key)) nCasings.set(key, new Map());
      const cm = nCasings.get(key);
      cm.set(raw, (cm.get(raw) || 0) + 1);
    }
    const niches = [...nCounts.entries()]
      .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
      .map(([key]) => [...nCasings.get(key).entries()].sort((a, b) => b[1] - a[1])[0][0]);
    const seenNiches = new Set(niches.map((n) => n.toLowerCase()));
    for (const p of presetNiches) {
      const pk = p.toLowerCase();
      if (!seenNiches.has(pk)) {
        seenNiches.add(pk);
        niches.push(p);
      }
    }
    return niches;
  }
  function scheduleModalNicheDetect() {
    const nicheInp = document.getElementById("lead-niche-input");
    const brandInp = document.getElementById("lead-brand-input");
    if (!leadUrlInp || !nicheInp) return;
    if ((document.getElementById("lead-id-input") || {}).value) return;
    const rawUrl = leadUrlInp.value.trim();
    if (!rawUrl || !rawUrl.includes(".")) return;
    if (_modalNicheTimer) clearTimeout(_modalNicheTimer);
    _modalNicheTimer = setTimeout(async () => {
      const targetUrl = leadUrlInp.value.trim();
      if (!targetUrl || !targetUrl.includes(".")) return;
      try {
        const res = await postAction({
          action: "detect_niche",
          url: targetUrl,
          allowed_niches: getDesktopLearnedNiches(),
        });
        if (leadUrlInp.value.trim() !== targetUrl) return;
        const foundNiche = res && res.niche ? String(res.niche).trim() : "";
        if (foundNiche && !nicheInp.value.trim()) {
          nicheInp.value = foundNiche;
        }
        const foundBrand = res && res.brand ? String(res.brand).trim() : "";
        if (brandInp && foundBrand) {
          const curBrand = brandInp.value.trim();
          const slugGuess = targetUrl.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0].split(".")[0].replace(/-/g, " ").toLowerCase();
          if (!curBrand || curBrand.toLowerCase() === slugGuess || curBrand === brandInp.dataset.autoBrand) {
            brandInp.value = foundBrand;
            brandInp.dataset.autoBrand = foundBrand;
          }
        }
        const hintEl = document.getElementById("lead-audit-hint");
        const pills = [];
        if (res && res.has_footer_form === false) {
          const pInp = document.getElementById("lead-problem-input");
          if (pInp) {
            const parts = pInp.value.split(",").map((s) => s.trim()).filter(Boolean);
            if (!parts.some((x) => /footer/i.test(x))) {
              parts.push("No footer form");
              parts.sort((a, b) => desktopProblemOrderRank(a) - desktopProblemOrderRank(b));
              pInp.value = parts.join(", ");
              syncProblemChipStates();
            }
          }
          pills.push('<span style="padding:2px 8px; border-radius:999px; border:1px solid rgba(245,158,11,0.35); background:rgba(245,158,11,0.08); color:#fbbf24; font-weight:600;">No footer form detected</span>');
        } else if (res && res.has_footer_form === true) {
          pills.push('<span style="padding:2px 8px; border-radius:999px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.04);">Footer form found</span>');
        }
        if (res && res.esp) {
          pills.push(`<span style="padding:2px 8px; border-radius:999px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.04);">ESP: ${escapeHtml(res.esp)}</span>`);
        }
        if (hintEl) {
          hintEl.innerHTML = pills.join("");
          hintEl.classList.toggle("hidden", pills.length === 0);
        }
      } catch (_err) {}
    }, 450);
  }
  if (leadBrandInp) leadBrandInp.addEventListener("input", checkModalDuplicate);
  if (leadUrlInp) {
    leadUrlInp.addEventListener("input", () => {
      checkModalDuplicate();
      scheduleModalNicheDetect();
    });
  }

  const leadInfoPasteBtn = document.getElementById("lead-info-paste-btn");
  if (leadInfoPasteBtn) {
    leadInfoPasteBtn.addEventListener("click", async () => {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.app) {
        postAction({ action: "clipboard_read", target: "info" });
        return;
      }
      if (!navigator.clipboard || !navigator.clipboard.readText) return;
      try {
        const raw = (await navigator.clipboard.readText() || "").trim();
        if (!raw) return;
        const cleaned = raw.replace(/^https?:\/\//i, "").trim();
        const inp = document.getElementById("lead-info-input");
        if (!inp) return;
        const cur = inp.value.trim();
        inp.value = cur ? `${cur}\n${cleaned}` : cleaned;
        inp.dispatchEvent(new Event("input", { bubbles: true }));
      } catch (_e) {}
    });
  }

  const modalStatusPopover = document.getElementById("app-status-popover");
  const extraProbPopover = document.getElementById("app-extra-prob-popover");
  document.addEventListener("mousedown", (e) => {
    const statusDropBtn = e.target.closest("#lead-modal-status-btn");
    if (statusDropBtn && modalStatusPopover) {
      e.preventDefault();
      if (!modalStatusPopover.classList.contains("hidden")) {
        modalStatusPopover.classList.add("hidden");
        return;
      }
      const curSt = (document.getElementById("lead-status-input") || {}).value || "To Call";
      modalStatusPopover.innerHTML = DESKTOP_STATUSES.map((s) => {
        const on = curSt === s;
        return `<button type="button" class="sp-option ${on ? "active" : ""}" data-st="${escapeHtml(s)}" data-modal-st-opt="${escapeHtml(s)}"><span>${escapeHtml(s)}</span><span class="sp-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
      modalStatusPopover.classList.remove("hidden");
      const r = statusDropBtn.getBoundingClientRect();
      modalStatusPopover.style.minWidth = `${Math.max(160, r.width)}px`;
      const popH = modalStatusPopover.offsetHeight || 260;
      const top = r.bottom + popH + 8 > window.innerHeight ? Math.max(10, r.top - popH - 4) : r.bottom + 4;
      const left = Math.min(window.innerWidth - 180, Math.max(8, r.left));
      modalStatusPopover.style.top = `${top}px`;
      modalStatusPopover.style.left = `${left}px`;
      return;
    }
    if (modalStatusPopover && !modalStatusPopover.classList.contains("hidden") && !e.target.closest("#app-status-popover") && !e.target.closest("[data-card-status-id]") && !e.target.closest("#lead-modal-status-btn")) {
      modalStatusPopover.classList.add("hidden");
      delete modalStatusPopover.dataset.cardLeadId;
    }
    const extraBtn = e.target.closest("#lead-modal-extra-prob-btn");
    if (extraBtn && extraProbPopover) {
      e.preventDefault();
      if (!extraProbPopover.classList.contains("hidden")) {
        extraProbPopover.classList.add("hidden");
        return;
      }
      const inp = document.getElementById("lead-problem-input");
      const curParts = (inp ? inp.value : "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
      extraProbPopover.innerHTML = DESKTOP_EXTRA_PROBLEMS.map((p) => {
        const on = curParts.includes(p.toLowerCase());
        return `<button type="button" class="sp-option ${on ? "active" : ""}" data-extra-prob-opt="${escapeHtml(p)}">${on ? "✓ " : ""}${escapeHtml(p)}</button>`;
      }).join("");
      extraProbPopover.classList.remove("hidden");
      const r = extraBtn.getBoundingClientRect();
      extraProbPopover.style.minWidth = "185px";
      const popH = extraProbPopover.offsetHeight || 160;
      const top = r.bottom + popH + 8 > window.innerHeight ? Math.max(10, r.top - popH - 4) : r.bottom + 4;
      const left = Math.min(window.innerWidth - 200, Math.max(8, r.left));
      extraProbPopover.style.top = `${top}px`;
      extraProbPopover.style.left = `${left}px`;
      return;
    }
    if (extraProbPopover && !extraProbPopover.classList.contains("hidden") && !e.target.closest("#app-extra-prob-popover")) {
      extraProbPopover.classList.add("hidden");
    }
  });
  if (modalStatusPopover) {
    modalStatusPopover.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-modal-st-opt]");
      if (!opt) return;
      const nextSt = opt.getAttribute("data-modal-st-opt") || "To Call";
      updateModalStatusBtn(nextSt);
      const contactedInp = document.getElementById("lead-contacted-input");
      if (contactedInp) {
        if (nextSt !== "To Call" && !contactedInp.value.trim()) {
          contactedInp.value = isoToDmy(localIsoDate(0));
          leadModalAutoDate = true;
        } else if (nextSt === "To Call" && leadModalAutoDate) {
          contactedInp.value = "";
          leadModalAutoDate = false;
        }
      }
      modalStatusPopover.classList.add("hidden");
    });
  }
  if (extraProbPopover) {
    extraProbPopover.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-extra-prob-opt]");
      if (!opt) return;
      const val = opt.getAttribute("data-extra-prob-opt") || "";
      const inp = document.getElementById("lead-problem-input");
      if (!inp) return;
      const parts = inp.value.split(",").map((s) => s.trim()).filter(Boolean);
      const idx = parts.findIndex((p) => p.toLowerCase() === val.toLowerCase());
      if (idx >= 0) parts.splice(idx, 1);
      else parts.push(val);
      inp.value = parts.join(", ");
      syncProblemChipStates();
      extraProbPopover.classList.add("hidden");
    });
  }

  const leadUrlPasteBtn = document.getElementById("lead-url-paste-btn");
  if (leadUrlPasteBtn) {
    leadUrlPasteBtn.addEventListener("click", async () => {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.app) {
        postAction({ action: "clipboard_read", target: "url" });
        return;
      }
      if (!navigator.clipboard || !navigator.clipboard.readText) return;
      try {
        const raw = (await navigator.clipboard.readText() || "").trim();
        if (!raw) return;
        const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
        let host = raw;
        try {
          host = new URL(target).hostname.toLowerCase().replace(/^www\./, "") || raw;
        } catch (_e) {}
        if (leadUrlInp) leadUrlInp.value = host;
        if (leadBrandInp && !leadBrandInp.value.trim() && host) {
          const part = host.split(".")[0] || "";
          if (part) {
            leadBrandInp.value = part.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
          }
        }
        checkModalDuplicate();
      } catch (_e) {}
    });
  }

  const leadStatusSel = document.getElementById("lead-status-input");
  const leadContactedInp = document.getElementById("lead-contacted-input");
  if (leadContactedInp) {
    leadContactedInp.addEventListener("change", () => { leadModalAutoDate = false; });
    leadContactedInp.addEventListener("input", () => { leadModalAutoDate = false; });
  }
  if (leadStatusSel && leadContactedInp) {
    leadStatusSel.addEventListener("change", () => {
      const st = leadStatusSel.value || "To Call";
      if (st !== "To Call") {
        if (!leadContactedInp.value.trim()) {
          leadContactedInp.value = isoToDmy(localIsoDate(0));
          leadModalAutoDate = true;
        }
      } else if (leadModalAutoDate) {
        leadContactedInp.value = "";
        leadModalAutoDate = false;
      }
    });
  }

  function formatActivityTime(iso) {
    if (!iso) return "";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return String(iso).slice(0, 16).replace("T", " ");
    return dt.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }

  function renderLeadActivitySection(lead) {
    const sec = document.getElementById("lead-activity-section");
    const badge = document.getElementById("lead-touch-badge");
    const list = document.getElementById("lead-activity-list");
    if (!sec || !badge || !list) return;
    if (!lead) {
      sec.classList.add("hidden");
      list.innerHTML = "";
      return;
    }
    sec.classList.remove("hidden");
    const tc = Number(lead.touch_count || 0);
    badge.textContent = `${tc} ${tc === 1 ? "touch" : "touches"}`;
    const logs = Array.isArray(lead.activity_log) ? [...lead.activity_log].reverse() : [];
    if (!logs.length) {
      list.innerHTML = `<div class="lead-activity-item"><span class="lead-activity-summary" style="color:var(--text-muted);">No touches logged yet.</span></div>`;
      return;
    }
    list.innerHTML = logs.map((item) => `
      <div class="lead-activity-item">
        <span class="lead-activity-summary">${escapeHtml(item.summary || item.status || "Updated")}</span>
        <span class="lead-activity-time">${escapeHtml(formatActivityTime(item.at))}</span>
      </div>`).join("");
  }

  function openLeadModal(lead) {
    if (!leadModal) return;
    leadModalAutoDate = false;
    showLeadModalFeedback("", false, null);
    document.getElementById("lead-modal-title").textContent = lead ? `Edit ${lead.brand_name}` : "Add Lead";
    document.getElementById("lead-id-input").value = lead ? lead.id : "";
    document.getElementById("lead-brand-input").value = lead ? lead.brand_name : "";
    document.getElementById("lead-contact-input").value = lead ? lead.contact_name : "";
    document.getElementById("lead-url-input").value = lead ? lead.website_url : "";
    document.getElementById("lead-niche-input").value = lead ? lead.niche : "";
    const chList = lead && Array.isArray(lead.channels) && lead.channels.length
      ? lead.channels
      : (lead && lead.channel ? String(lead.channel).split(",").map((s) => s.trim()).filter(Boolean) : ["Cold Call"]);
    leadModalChannels = chList.length ? [...chList] : ["Cold Call"];
    updateModalChannelBtn();
    document.getElementById("lead-info-input").value = lead ? lead.contact_info : "";
    document.getElementById("lead-country-input").value = lead ? lead.country : "";
    updateModalStatusBtn(lead ? (lead.status || "To Call") : "To Call");
    document.getElementById("lead-contacted-input").value = lead ? isoToDmy(lead.date_contacted) : "";
    document.getElementById("lead-followup-input").value = lead ? isoToDmy(lead.follow_up_date) : "";
    document.getElementById("lead-value-input").value = lead && lead.deal_value ? lead.deal_value : "";
    document.getElementById("lead-outcome-input").value = lead ? lead.last_outcome : "";
    document.getElementById("lead-problem-input").value = lead ? lead.problem_found : "";
    syncProblemChipStates();
    document.getElementById("lead-notes-input").value = lead ? lead.notes : "";
    const moreDetails = document.getElementById("lead-more-details");
    if (moreDetails) moreDetails.open = Boolean(lead);
    const saveBtn = document.getElementById("save-lead-btn");
    if (saveBtn) saveBtn.textContent = lead ? "Update Lead" : "Save Lead";
    renderLeadActivitySection(lead);
    const saveAnotherBtn = document.getElementById("save-and-another-lead-btn");
    if (saveAnotherBtn) saveAnotherBtn.classList.toggle("hidden", Boolean(lead));
    leadModal.classList.remove("hidden");
    document.getElementById("lead-brand-input").focus();
  }

  if (els.leadsAddBtn) els.leadsAddBtn.addEventListener("click", () => openLeadModal(null));
  const closeLeadBtn = document.getElementById("close-lead-modal-btn");
  const cancelLeadBtn = document.getElementById("cancel-lead-modal-btn");
  if (closeLeadBtn) closeLeadBtn.addEventListener("click", closeLeadModal);
  if (cancelLeadBtn) cancelLeadBtn.addEventListener("click", closeLeadModal);

  function localIsoDate(offsetDays = 0) {
    const dt = new Date();
    dt.setDate(dt.getDate() + offsetDays);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  if (leadModal) {
    leadModal.addEventListener("click", (e) => {
      if (e.target.closest("#lead-log-touch-btn")) {
        const lid = (document.getElementById("lead-id-input") || {}).value || "";
        if (!lid) return;
        const stVal = (document.getElementById("lead-status-input") || {}).value || "Called";
        const outVal = ((document.getElementById("lead-outcome-input") || {}).value || "").trim();
        postAction({
          action: "lead_update",
          id: lid,
          status: stVal === "To Call" ? "Called" : stVal,
          date_contacted: localIsoDate(0),
          log_touch: true,
          touch_summary: outVal ? `Logged touch · ${outVal}` : "Logged outreach touch",
        });
        setTimeout(() => {
          const updatedLead = (currentLeadsDash && currentLeadsDash.leads || []).find((x) => x.id === lid);
          if (updatedLead) {
            updateModalStatusBtn(updatedLead.status || "Called");
            renderLeadActivitySection(updatedLead);
          }
        }, 80);
        return;
      }
      if (e.target.closest("#lead-modal-dup-edit-btn") && leadModalDupLead) {
        openLeadModal(leadModalDupLead);
        return;
      }
      const fuChip = e.target.closest(".lead-fu-chip");
      if (fuChip) {
        const days = Number(fuChip.getAttribute("data-days") || 1);
        document.getElementById("lead-followup-input").value = isoToDmy(localIsoDate(days));
        return;
      }
      if (e.target.closest(".lead-contacted-today-btn")) {
        document.getElementById("lead-contacted-input").value = isoToDmy(localIsoDate(0));
        return;
      }
      if (e.target.closest(".lead-contacted-tomorrow-btn")) {
        document.getElementById("lead-contacted-input").value = isoToDmy(localIsoDate(1));
        return;
      }
      const chChip = e.target.closest(".lead-channel-chip");
      if (chChip) {
        chChip.classList.toggle("active");
        return;
      }
      const probChip = e.target.closest(".lead-problem-chip");
      if (probChip) {
        const inp = document.getElementById("lead-problem-input");
        const val = probChip.getAttribute("data-problem") || "";
        const parts = inp.value.split(",").map((s) => s.trim()).filter(Boolean);
        const idx = parts.findIndex((p) => p.toLowerCase() === val.toLowerCase());
        if (idx >= 0) {
          parts.splice(idx, 1);
        } else {
          parts.push(val);
        }
        parts.sort((a, b) => desktopProblemOrderRank(a) - desktopProblemOrderRank(b));
        inp.value = parts.join(", ");
        syncProblemChipStates();
      }
    });
  }

  function submitLeadForm(keepOpen) {
    const id = document.getElementById("lead-id-input").value.trim();
    const brand = document.getElementById("lead-brand-input").value.trim();
    if (!brand) {
      showLeadModalFeedback("Brand name is required.", true);
      document.getElementById("lead-brand-input").focus();
      return;
    }
    const url = document.getElementById("lead-url-input").value.trim();
    if (!url) {
      showLeadModalFeedback("Website URL is required.", true);
      document.getElementById("lead-url-input").focus();
      return;
    }
    const contactInfo = document.getElementById("lead-info-input").value.trim();
    if (!contactInfo) {
      showLeadModalFeedback("Contact info is required.", true);
      document.getElementById("lead-info-input").focus();
      return;
    }
    const dateContacted = dmyToIso(document.getElementById("lead-contacted-input").value);
    if (!dateContacted) {
      showLeadModalFeedback("Date contacted is required.", true);
      document.getElementById("lead-contacted-input").focus();
      return;
    }
    const problemFound = document.getElementById("lead-problem-input").value.trim();
    if (!problemFound) {
      showLeadModalFeedback("Problem found is required.", true);
      document.getElementById("lead-problem-input").focus();
      return;
    }
    const finalCh = leadModalChannels.length ? leadModalChannels : ["Cold Call"];
    postAction({
      action: id ? "lead_update" : "lead_add",
      id,
      brand_name: brand,
      contact_name: document.getElementById("lead-contact-input").value,
      website_url: url,
      niche: document.getElementById("lead-niche-input").value,
      channel: finalCh.join(", "),
      channels: finalCh,
      contact_info: contactInfo,
      country: document.getElementById("lead-country-input").value,
      status: document.getElementById("lead-status-input").value,
      date_contacted: dateContacted,
      follow_up_date: dmyToIso(document.getElementById("lead-followup-input").value),
      deal_value: document.getElementById("lead-value-input").value || 0,
      last_outcome: document.getElementById("lead-outcome-input").value,
      problem_found: problemFound,
      notes: document.getElementById("lead-notes-input").value,
    });
    if (keepOpen) {
      openLeadModal(null);
    } else {
      closeLeadModal();
    }
  }

  const saveAndAnotherBtn = document.getElementById("save-and-another-lead-btn");
  if (saveAndAnotherBtn) {
    saveAndAnotherBtn.addEventListener("click", () => submitLeadForm(true));
  }

  if (leadForm) {
    leadForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitLeadForm(false);
    });
  }

  document.querySelectorAll("[data-leads-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      leadsActiveView = btn.getAttribute("data-leads-view") || "sheet";
      document.querySelectorAll("[data-leads-view]").forEach((b) => b.classList.toggle("active", b === btn));
      ["sheet", "tabs", "focus", "followups", "tocall", "booked", "analytics"].forEach((v) => {
        const el = document.getElementById(`leads-view-${v}`);
        if (el) el.classList.toggle("hidden", v !== leadsActiveView);
      });
      if (leadsActiveView !== "sheet" && leadsActiveView !== "tabs" && leadsSelectMode) {
        leadsSelectMode = false;
        desktopSelectedLeadIds.clear();
      }
      updateDesktopBulkBar();
    });
  });

  // Desktop Select Leads & Bulk Action Bar bindings
  const desktopSelectBtn = document.getElementById("leads-select-btn");
  if (desktopSelectBtn) {
    desktopSelectBtn.addEventListener("click", () => {
      leadsSelectMode = !leadsSelectMode;
      if (!leadsSelectMode) desktopSelectedLeadIds.clear();
      updateDesktopBulkBar();
      renderLeads(currentLeadsDash);
    });
  }
  const desktopBulkAllBtn = document.getElementById("desktop-bulk-all");
  if (desktopBulkAllBtn) {
    desktopBulkAllBtn.addEventListener("click", () => {
      const ids = getSelectableDesktopLeadIds();
      const allSel = ids.length > 0 && ids.every((id) => desktopSelectedLeadIds.has(id));
      if (allSel) desktopSelectedLeadIds.clear();
      else ids.forEach((id) => desktopSelectedLeadIds.add(id));
      updateDesktopBulkBar();
      renderLeads(currentLeadsDash);
    });
  }
  const desktopBulkDoneBtn = document.getElementById("desktop-bulk-done");
  if (desktopBulkDoneBtn) {
    desktopBulkDoneBtn.addEventListener("click", () => {
      leadsSelectMode = false;
      desktopSelectedLeadIds.clear();
      updateDesktopBulkBar();
      renderLeads(currentLeadsDash);
    });
  }
  const desktopBulkStatusBtn = document.getElementById("desktop-bulk-status");
  if (desktopBulkStatusBtn) {
    desktopBulkStatusBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!desktopSelectedLeadIds.size) {
        showToast("Select at least 1 lead first");
        return;
      }
      if (!selectPopover) return;
      if (!selectPopover.classList.contains("hidden") && activeLeadStatusPick && activeLeadStatusPick.anchorEl === desktopBulkStatusBtn) {
        selectPopover.classList.add("hidden");
        activeLeadStatusPick = null;
        desktopBulkStatusBtn.setAttribute("aria-expanded", "false");
        return;
      }
      activeSelectEl = null;
      activeLeadTouchPick = null;
      activeLeadStatusPick = {
        leadId: "__bulk__",
        anchorEl: desktopBulkStatusBtn,
        onPick: (st) => {
          desktopBulkStatusBtn.setAttribute("aria-expanded", "false");
          applyDesktopBulkUpdate(() => ({ status: st }), `Status → ${st}`);
        },
      };
      const statusList = ["To Call", "Called", "Didn't Connect", "Follow-up", "Replied", "Booked", "Won", "Lost"];
      selectPopover.innerHTML = statusList.map((s) =>
        `<button type="button" class="sp-option" data-sp-val="${escapeHtml(s)}" data-sp-status="${escapeHtml(s)}"><span>${escapeHtml(s)}</span></button>`
      ).join("");
      delete selectPopover.dataset.touchLeadId;
      selectPopover.classList.remove("hidden");
      selectPopover.style.minWidth = "168px";
      const r = desktopBulkStatusBtn.getBoundingClientRect();
      const popW = selectPopover.offsetWidth || 168;
      const popH = selectPopover.offsetHeight || 260;
      const left = Math.min(window.innerWidth - popW - 10, Math.max(10, r.left));
      const top = Math.max(10, r.top - popH - 8);
      selectPopover.style.left = `${left}px`;
      selectPopover.style.top = `${top}px`;
      desktopBulkStatusBtn.setAttribute("aria-expanded", "true");
    });
  }
  const desktopBulkDateBtn = document.getElementById("desktop-bulk-date");
  if (desktopBulkDateBtn) {
    desktopBulkDateBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!desktopSelectedLeadIds.size) {
        showToast("Select at least 1 lead first");
        return;
      }
      if (!datePopover) return;
      if (!datePopover.classList.contains("hidden") && activeCardDatePick && activeCardDatePick.anchorEl === desktopBulkDateBtn) {
        datePopover.classList.add("hidden");
        activeCardDatePick = null;
        return;
      }
      activeDateInput = null;
      const now = new Date();
      pickerYear = now.getFullYear();
      pickerMonth = now.getMonth();
      activeCardDatePick = {
        leadId: "__bulk__",
        field: "date_contacted",
        anchorEl: desktopBulkDateBtn,
        valueIso: localIsoDate(0),
        onPick: (pickedIso) => {
          if (pickedIso) applyDesktopBulkUpdate(() => ({ date_contacted: pickedIso }), `Date → ${isoToDmy(pickedIso)}`);
        },
      };
      renderDatePopover();
      datePopover.classList.remove("hidden");
      positionDatePopover(desktopBulkDateBtn);
    });
  }
  const desktopBulkFuBtn = document.getElementById("desktop-bulk-fu");
  if (desktopBulkFuBtn) {
    desktopBulkFuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!desktopSelectedLeadIds.size) {
        showToast("Select at least 1 lead first");
        return;
      }
      if (!datePopover) return;
      if (!datePopover.classList.contains("hidden") && activeCardDatePick && activeCardDatePick.anchorEl === desktopBulkFuBtn) {
        datePopover.classList.add("hidden");
        activeCardDatePick = null;
        return;
      }
      activeDateInput = null;
      const defIso = localIsoDate(3);
      const parts = defIso.split("-").map(Number);
      pickerYear = parts[0];
      pickerMonth = parts[1] - 1;
      activeCardDatePick = {
        leadId: "__bulk__",
        field: "follow_up_date",
        anchorEl: desktopBulkFuBtn,
        valueIso: defIso,
        onPick: (pickedIso) => {
          applyDesktopBulkUpdate(() => ({ follow_up_date: pickedIso }), pickedIso ? `FU → ${isoToDmy(pickedIso)}` : "Cleared FU");
        },
      };
      renderDatePopover();
      datePopover.classList.remove("hidden");
      positionDatePopover(desktopBulkFuBtn);
    });
  }
  updateDesktopBulkBar();

  ["leads-search-input", "leads-channel-filter", "leads-status-filter"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener(id === "leads-search-input" ? "input" : "change", () => {
        if (id === "leads-status-filter") leadsBucketFilter = "";
        const wrap = document.querySelector("#leads-view-sheet .leads-table-wrap");
        if (wrap) wrap.scrollTop = 0;
        renderLeads(currentLeadsDash);
      });
    }
  });

  if (els.pageLeads) {
    const submitSheetNewRow = () => {
      const brandEl = document.getElementById("sheet-new-brand");
      const brand = brandEl ? brandEl.value.trim() : "";
      if (!brand) {
        if (brandEl) brandEl.focus();
        return;
      }
      postAction({
        action: "lead_add",
        brand_name: brand,
        contact_name: (document.getElementById("sheet-new-contact") || {}).value || "",
        channel: (document.getElementById("sheet-new-channel") || {}).value || "Cold Call",
        contact_info: (document.getElementById("sheet-new-info") || {}).value || "",
        niche: (document.getElementById("sheet-new-niche") || {}).value || "",
        problem_found: (document.getElementById("sheet-new-problem") || {}).value || "",
        date_contacted: dmyToIso((document.getElementById("sheet-new-contacted") || {}).value || ""),
        follow_up_date: dmyToIso((document.getElementById("sheet-new-followup") || {}).value || ""),
        status: (document.getElementById("sheet-new-status") || {}).value || "To Call",
        deal_value: (document.getElementById("sheet-new-value") || {}).value || 0,
        notes: (document.getElementById("sheet-new-notes") || {}).value || "",
      });
    };

    const nicheFilterEl = document.getElementById("leads-niche-filter");
    if (nicheFilterEl) {
      nicheFilterEl.addEventListener("change", () => {
        const wrap = document.querySelector("#leads-view-sheet .leads-table-wrap");
        if (wrap) wrap.scrollTop = 0;
        renderLeads(currentLeadsDash);
      });
    }

    els.pageLeads.addEventListener("click", (e) => {
      if (e.target.closest("#leads-clear-filter-btn")) {
        leadsBucketFilter = "";
        const stEl = document.getElementById("leads-status-filter");
        const chEl = document.getElementById("leads-channel-filter");
        const niEl = document.getElementById("leads-niche-filter");
        const qEl = document.getElementById("leads-search-input");
        if (stEl) stEl.value = "";
        if (chEl) chEl.value = "";
        if (niEl) niEl.value = "";
        if (qEl) qEl.value = "";
        renderLeads(currentLeadsDash);
        return;
      }
      const kpiCard = e.target.closest(".leads-kpi-card[data-kpi-filter]");
      if (kpiCard) {
        const f = kpiCard.getAttribute("data-kpi-filter") || "all";
        const stEl = document.getElementById("leads-status-filter");
        if (f === "all") {
          leadsBucketFilter = "";
          if (stEl) stEl.value = "";
        } else if (f.startsWith("status:")) {
          const targetSt = f.slice(7);
          leadsBucketFilter = "";
          if (stEl) stEl.value = stEl.value === targetSt ? "" : targetSt;
        } else if (f.startsWith("bucket:")) {
          const targetBucket = f.slice(7);
          if (stEl) stEl.value = "";
          leadsBucketFilter = leadsBucketFilter === targetBucket ? "" : targetBucket;
        }
        renderLeads(currentLeadsDash);
        const wrap = document.querySelector("#leads-view-sheet .leads-table-wrap");
        if (wrap) wrap.scrollTop = 0;
        const tabsEl = document.getElementById("leads-view-tabs");
        if (tabsEl) tabsEl.scrollTop = 0;
        return;
      }
      const sortTh = e.target.closest(".sortable-th");
      if (sortTh) {
        if (window._sheetJustResized) {
          window._sheetJustResized = false;
          return;
        }
        const field = sortTh.getAttribute("data-sort") || "";
        if (leadsSort.field === field) {
          leadsSort.dir = leadsSort.dir === "asc" ? "desc" : "";
          if (!leadsSort.dir) leadsSort.field = "";
        } else {
          leadsSort = { field, dir: "asc" };
        }
        renderLeads(currentLeadsDash);
        const wrap = document.querySelector("#leads-view-sheet .leads-table-wrap");
        if (wrap) wrap.scrollTop = 0;
        const tabsEl = document.getElementById("leads-view-tabs");
        if (tabsEl) tabsEl.scrollTop = 0;
        return;
      }
      const desktopSelChk = e.target.closest("[data-desktop-select-id]");
      if (desktopSelChk) {
        e.stopPropagation();
        toggleDesktopLeadSelection(desktopSelChk.getAttribute("data-desktop-select-id"));
        return;
      }
      if (leadsSelectMode && !e.target.closest("button, a, input, textarea, select")) {
        const rowNumCell = e.target.closest(".sheet-rownum-cell[data-row-lead-id]");
        if (rowNumCell) {
          toggleDesktopLeadSelection(rowNumCell.getAttribute("data-row-lead-id"));
          return;
        }
        const cardEl = e.target.closest(".lead-card[data-desktop-card-id]");
        if (cardEl) {
          toggleDesktopLeadSelection(cardEl.getAttribute("data-desktop-card-id"));
          return;
        }
      }
      const copyBtn = e.target.closest("[data-copy-text]");
      if (copyBtn) {
        const val = copyBtn.getAttribute("data-copy-text") || "";
        if (val && navigator.clipboard) {
          navigator.clipboard.writeText(val).then(() => {
            const orig = copyBtn.textContent;
            copyBtn.textContent = "✓";
            setTimeout(() => { copyBtn.textContent = orig; }, 1000);
          }).catch(() => {});
        }
        return;
      }
      const urlBtn = e.target.closest("[data-open-url]");
      if (urlBtn) {
        postAction({ action: "open_url", url: urlBtn.getAttribute("data-open-url") });
        return;
      }
      if (e.target.closest("#sheet-new-save-btn")) {
        submitSheetNewRow();
        return;
      }
      const cnameEl = e.target.closest("[data-card-cname-id]");
      if (cnameEl && currentLeadsDash) {
        if (cnameEl.dataset.editing === "1") return;
        const lid = cnameEl.getAttribute("data-card-cname-id");
        const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
        if (!lead) return;
        const orig = String(lead.contact_name || "");
        const ta = document.createElement("textarea");
        ta.className = "lead-contact-input";
        ta.rows = 1;
        ta.value = orig;
        ta.placeholder = "Contact name (Shift+Enter for another)...";
        ta.setAttribute("data-editing", "1");
        cnameEl.dataset.editing = "1";
        cnameEl.replaceWith(ta);
        const autoSize = () => {
          ta.style.height = "auto";
          ta.style.height = `${Math.min(96, Math.max(30, ta.scrollHeight))}px`;
        };
        autoSize();
        ta.addEventListener("input", autoSize);
        requestAnimationFrame(() => {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        });
        let settled = false;
        const finishCname = (save) => {
          if (settled) return;
          settled = true;
          const nextVal = ta.value.trim();
          const finalVal = save ? nextVal : orig;
          const formatted = window._formatContactNames ? window._formatContactNames(finalVal) : finalVal;
          delete cnameEl.dataset.editing;
          cnameEl.classList.toggle("is-empty", !formatted);
          const span = cnameEl.querySelector("span");
          if (span) span.textContent = formatted || "+ Add contact name";
          ta.replaceWith(cnameEl);
          if (save && nextVal !== orig.trim()) {
            lead.contact_name = nextVal;
            postAction({ action: "lead_update", id: lid, contact_name: nextVal });
          } else if (pendingDesktopLeadsRender) {
            const pending = pendingDesktopLeadsRender;
            pendingDesktopLeadsRender = null;
            renderLeads(pending);
          }
        };
        ta.addEventListener("click", (ev) => ev.stopPropagation());
        ta.addEventListener("keydown", (ev) => {
          ev.stopPropagation();
          if (ev.key === "Enter" && !ev.shiftKey) {
            ev.preventDefault();
            finishCname(true);
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            finishCname(false);
          }
        });
        ta.addEventListener("blur", () => finishCname(true));
        return;
      }
      const cardBrandEl = e.target.closest("[data-card-brand-id]");
      if (cardBrandEl && currentLeadsDash) {
        if (cardBrandEl.dataset.editing === "1") return;
        const lid = cardBrandEl.getAttribute("data-card-brand-id");
        const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
        if (!lead) return;
        const orig = String(lead.brand_name || "");
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "lead-card-brand-input";
        inp.value = orig;
        inp.setAttribute("data-editing", "1");
        inp.setAttribute("aria-label", "Edit brand name");
        cardBrandEl.dataset.editing = "1";
        cardBrandEl.replaceWith(inp);
        requestAnimationFrame(() => {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        });
        let settled = false;
        const finishBrand = (save) => {
          if (settled) return;
          settled = true;
          const nextVal = inp.value.trim();
          const finalVal = save && nextVal ? nextVal : orig;
          delete cardBrandEl.dataset.editing;
          cardBrandEl.textContent = finalVal;
          inp.replaceWith(cardBrandEl);
          if (save && nextVal && nextVal !== orig) {
            lead.brand_name = nextVal;
            postAction({ action: "lead_update", id: lid, brand_name: nextVal });
          } else if (pendingDesktopLeadsRender) {
            const pending = pendingDesktopLeadsRender;
            pendingDesktopLeadsRender = null;
            renderLeads(pending);
          }
        };
        inp.addEventListener("click", (ev) => ev.stopPropagation());
        inp.addEventListener("keydown", (ev) => {
          ev.stopPropagation();
          if (ev.key === "Enter") {
            ev.preventDefault();
            finishBrand(true);
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            finishBrand(false);
          }
        });
        inp.addEventListener("blur", () => finishBrand(true));
        return;
      }
      const cardEditBox = e.target.closest("[data-card-edit-id]");
      if (cardEditBox) {
        if (cardEditBox.dataset.editing === "1" || e.target.closest(".card-inline-textarea, .card-inline-chips, .card-inline-actions")) {
          return;
        }
        if (typeof window._openInlineCardBoxEditor === "function") {
          window._openInlineCardBoxEditor(cardEditBox);
        }
        return;
      }
      const stBtn = e.target.closest("[data-lead-statustab]");
      if (stBtn) {
        leadsStatusTab = stBtn.getAttribute("data-lead-statustab") || "All";
        renderLeads(currentLeadsDash);
        const wrap = document.querySelector("#leads-view-sheet .leads-table-wrap");
        if (wrap) wrap.scrollTop = 0;
        const tabsEl = document.getElementById("leads-view-tabs");
        if (tabsEl) tabsEl.scrollTop = 0;
        return;
      }
      const sendPhoneBtn = e.target.closest("[data-lead-send-phone]");
      if (sendPhoneBtn) {
        if (sendPhoneBtn.disabled) return;
        sendPhoneBtn.disabled = true;
        sendPhoneBtn.textContent = "Sending…";
        postAction({ action: "lead_send_phone", id: sendPhoneBtn.getAttribute("data-lead-send-phone") });
        return;
      }
      const editBtn = e.target.closest("[data-lead-edit]");
      if (editBtn && currentLeadsDash) {
        const found = (currentLeadsDash.leads || []).find((x) => x.id === editBtn.getAttribute("data-lead-edit"));
        if (found) openLeadModal(found);
        return;
      }
      const delBtn = e.target.closest("[data-lead-delete]");
      if (delBtn) {
        postAction({ action: "lead_delete", id: delBtn.getAttribute("data-lead-delete") });
        return;
      }
      const calledBtn = e.target.closest("[data-lead-called]");
      if (calledBtn && currentLeadsDash) {
        postAction({
          action: "lead_update",
          id: calledBtn.getAttribute("data-lead-called"),
          status: "Called",
          date_contacted: currentLeadsDash.today_str,
          follow_up_date: "",
          log_touch: true,
          touch_summary: "Called Today",
        });
      }
      const markLostBtn = e.target.closest("[data-lead-mark-lost]");
      if (markLostBtn) {
        postAction({
          action: "lead_update",
          id: markLostBtn.getAttribute("data-lead-mark-lost"),
          status: "Lost",
          follow_up_date: "",
        });
        return;
      }
      const decTouchBtn = e.target.closest("[data-lead-dec-touch]");
      if (decTouchBtn && currentLeadsDash) {
        const lid = decTouchBtn.getAttribute("data-lead-dec-touch");
        const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
        if (lead) {
          postAction({ action: "lead_update", id: lid, touch_count: Math.max(0, Number(lead.touch_count || 0) - 1) });
        }
        return;
      }
      const logTouchBtn = e.target.closest("[data-lead-log-touch]");
      if (logTouchBtn) {
        const lid = logTouchBtn.getAttribute("data-lead-log-touch");
        const lead = currentLeadsDash ? (currentLeadsDash.leads || []).find((x) => x.id === lid) : null;
        if (lid && Number(lead?.touch_count || 0) < 4) {
          postAction({
            action: "lead_update",
            id: lid,
            log_touch: true,
            touch_summary: "Logged outreach touch",
          });
        }
      }
      const cardMenuBtn = e.target.closest("[data-card-menu-id]");
      if (cardMenuBtn && rowMenu) {
        const clickedId = cardMenuBtn.getAttribute("data-card-menu-id");
        if (!rowMenu.classList.contains("hidden") && rowMenuLeadId === clickedId) {
          rowMenu.classList.add("hidden");
          rowMenuLeadId = null;
          return;
        }
        setRowMenuMode("card");
        rowMenuLeadId = clickedId;
        rowMenu.classList.remove("hidden");
        const r = cardMenuBtn.getBoundingClientRect();
        const mw = 185;
        const mh = rowMenu.offsetHeight || 190;
        const left = Math.min(window.innerWidth - mw - 8, Math.max(8, r.right - mw));
        const top = r.bottom + mh + 8 > window.innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4;
        rowMenu.style.left = `${left}px`;
        rowMenu.style.top = `${top}px`;
        return;
      }
      const pinBtn = e.target.closest("[data-lead-pin]");
      if (pinBtn && currentLeadsDash) {
        const lid = pinBtn.getAttribute("data-lead-pin");
        const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
        if (lead) {
          postAction({ action: "lead_update", id: lead.id, pinned: !lead.pinned });
        }
      }
      const expandBtn = e.target.closest("[data-expand-lead]");
      if (expandBtn && currentLeadsDash) {
        const lid = expandBtn.getAttribute("data-expand-lead");
        const field = expandBtn.getAttribute("data-expand-field");
        const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
        if (lead && field) openSheetExpandPopover(expandBtn, lead, field);
      }
      const copySummaryBtn = e.target.closest("[data-copy-lead-summary]");
      if (copySummaryBtn && currentLeadsDash) {
        const lid = copySummaryBtn.getAttribute("data-copy-lead-summary");
        const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
        if (lead) {
          const lines = [
            `Brand: ${lead.brand_name || ""}`,
            lead.website_url ? `URL: ${lead.website_url}` : "",
            (lead.contact_name || lead.contact_info) ? `Contact: ${[lead.contact_name, lead.contact_info].filter(Boolean).join(" · ")}` : "",
            lead.problem_found ? `Problem Found: ${lead.problem_found}` : "",
            `Touches: ${lead.touch_count || 0}`,
            lead.notes ? `Notes: ${lead.notes}` : "",
          ].filter(Boolean);
          copyTextToClipboard(lines.join("\n"));
          const origHtml = copySummaryBtn.innerHTML;
          copySummaryBtn.classList.add("copied");
          copySummaryBtn.innerHTML = "✓";
          setTimeout(() => {
            copySummaryBtn.classList.remove("copied");
            copySummaryBtn.innerHTML = origHtml;
          }, 1200);
        }
      }
      const roEl = e.target.closest("[data-ro-edit]");
      if (roEl && currentLeadsDash && typeof window._openSheetCellEditor === "function") {
        window._openSheetCellEditor(roEl);
      }
    });

    window._openSheetCellEditor = function openSheetCellEditor(roEl) {
      if (!roEl || !currentLeadsDash) return;
      const lid = roEl.getAttribute("data-lead-id");
      const field = roEl.getAttribute("data-ro-edit");
      const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
      if (!lead || !field) return;

      if (field === "status") {
        openLeadStatusPopover(roEl, lead);
        return;
      }

      let ed;
      if (field === "contact_name" || field === "contact_info" || field === "problem_found" || field === "notes") {
        ed = document.createElement("textarea");
        ed.className = "sheet-cell-input sheet-cell-textarea";
        ed.rows = 2;
        ed.value = lead[field] || "";
      } else {
        ed = document.createElement("input");
        if (field === "touch_count" || field === "deal_value") {
          ed.type = "number";
          ed.min = "0";
          if (field === "touch_count") ed.max = "4";
          ed.className = field === "touch_count"
            ? `sheet-cell-input sheet-num sheet-touch-input ${(lead.touch_count || 0) > 0 ? "has-touches" : ""}`
            : "sheet-cell-input sheet-num";
          ed.value = field === "touch_count" ? String(lead.touch_count || 0) : (lead.deal_value > 0 ? String(Math.round(lead.deal_value)) : "");
        } else {
          ed.type = "text";
          if (field === "date_contacted" || field === "follow_up_date") {
            ed.className = "sheet-cell-input app-date-input";
            ed.value = isoToDmy(lead[field] || "");
          } else if (field === "brand_name") {
            ed.className = "sheet-cell-input sheet-brand";
            ed.value = lead.brand_name || "";
          } else if (field === "website_url") {
            ed.className = "sheet-cell-input sheet-url";
            ed.value = lead.website_url || "";
          } else {
            ed.className = "sheet-cell-input";
            ed.value = lead[field] || "";
          }
        }
      }
      ed.setAttribute("data-lead-id", lid);
      ed.setAttribute("data-lead-field", field);
      const tr = roEl.closest("tr");
      const prevH = roEl.getBoundingClientRect ? roEl.getBoundingClientRect().height : 0;
      const parent = roEl.parentNode;
      parent.replaceChild(ed, roEl);
      if (ed.tagName === "TEXTAREA") {
        const autoSizeSheetTa = () => {
          ed.style.height = "auto";
          ed.style.height = `${Math.max(36, prevH, ed.scrollHeight)}px`;
        };
        autoSizeSheetTa();
        ed.addEventListener("input", autoSizeSheetTa);
      }
      ed.focus();
      if (ed.tagName === "INPUT" && typeof ed.select === "function") ed.select();

      ed.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          if (ed.parentNode) ed.parentNode.replaceChild(roEl, ed);
          return;
        }
        if (ev.key === "Tab") {
          ev.preventDefault();
          const editableList = tr ? Array.from(tr.querySelectorAll("[data-ro-edit], [data-lead-field]")) : [];
          const curIdx = editableList.indexOf(ed);
          const step = ev.shiftKey ? -1 : 1;
          let nextTarget = editableList[curIdx + step];
          if (!nextTarget && tr) {
            const adjTr = ev.shiftKey ? tr.previousElementSibling : tr.nextElementSibling;
            if (adjTr && !adjTr.classList.contains("sheet-spacer-row")) {
              const adjList = Array.from(adjTr.querySelectorAll("[data-ro-edit], [data-lead-field]"));
              nextTarget = ev.shiftKey ? adjList[adjList.length - 1] : adjList[0];
            }
          }
          const nextId = nextTarget ? nextTarget.getAttribute("data-lead-id") : null;
          const nextField = nextTarget ? (nextTarget.getAttribute("data-ro-edit") || nextTarget.getAttribute("data-lead-field")) : null;
          if (nextId && nextField) {
            window._pendingSheetFocus = { id: nextId, field: nextField };
          }
          const changed = (ed.tagName === "SELECT" ? ed.value !== (lead.status || "To Call") : ed.value !== (field === "date_contacted" || field === "follow_up_date" ? isoToDmy(lead[field] || "") : String(field === "touch_count" ? (lead.touch_count || 0) : (field === "deal_value" ? (lead.deal_value > 0 ? Math.round(lead.deal_value) : "") : (lead[field] || "")))));
          if (changed) {
            ed.dispatchEvent(new Event("change", { bubbles: true }));
          } else {
            if (ed.parentNode) ed.parentNode.replaceChild(roEl, ed);
            if (nextTarget && nextTarget.hasAttribute("data-ro-edit")) {
              window._pendingSheetFocus = null;
              openSheetCellEditor(nextTarget);
            }
          }
          return;
        }
        if (ev.key === "Enter" && ed.tagName !== "TEXTAREA") {
          ed.blur();
        }
      });

      ed.addEventListener("blur", () => {
        setTimeout(() => {
          const datePop = document.getElementById("app-date-popover");
          const selPop = document.getElementById("app-select-popover");
          if ((field === "date_contacted" || field === "follow_up_date") && datePop && !datePop.classList.contains("hidden")) {
            return;
          }
          if (field === "status" && selPop && !selPop.classList.contains("hidden")) {
            return;
          }
          if (ed.parentNode && document.activeElement !== ed) {
            ed.parentNode.replaceChild(roEl, ed);
          }
        }, 150);
      });
    };

    // Paste rows directly from Google Sheets / Excel (tab-separated)
    els.pageLeads.addEventListener("paste", (e) => {
      if (activePage !== "leads" || leadsActiveView !== "sheet") return;
      const active = document.activeElement;
      const insideEditor = active && active.closest && active.closest("#leads-table-body") && active.id !== "sheet-new-brand";
      const raw = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
      if (!raw.includes("\t")) return;
      if (insideEditor && !raw.includes("\n")) return;
      const lines = raw.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
      if (!lines.length) return;
      e.preventDefault();
      let addedCount = 0;
      lines.forEach((line) => {
        let cols = line.split("\t").map((c) => c.trim());
        if (cols.length >= 6 && /^\d+$/.test(cols[0])) cols = cols.slice(1);
        const brand = cols[0] || "";
        if (!brand) return;
        const payload = { action: "lead_add", brand_name: brand };
        if (cols.length === 2) {
          const c1 = cols[1] || "";
          if (c1.includes("@") || /^\+?[\d\s\-()]{6,}$/.test(c1)) payload.contact_info = c1;
          else payload.website_url = c1;
        } else {
          if (cols[1]) payload.website_url = cols[1];
          if (cols[2]) payload.contact_name = cols[2];
          if (cols[3]) payload.channel = cols[3];
          if (cols[4]) payload.contact_info = cols[4];
          if (cols[5]) payload.niche = cols[5];
          if (cols[6]) payload.problem_found = cols[6];
          if (cols[7]) payload.date_contacted = dmyToIso(cols[7]) || cols[7];
          if (cols[8]) payload.follow_up_date = dmyToIso(cols[8]) || cols[8];
          if (cols[9]) payload.status = cols[9];
          if (cols[10]) payload.deal_value = Number(cols[10]) || 0;
          if (cols[11]) payload.notes = cols[11];
        }
        postAction(payload);
        addedCount += 1;
      });
      if (addedCount > 0 && els.leadsSub) {
        const prevTxt = els.leadsSub.textContent;
        els.leadsSub.textContent = `Pasted ${addedCount} ${addedCount === 1 ? "lead" : "leads"} from clipboard`;
        setTimeout(() => { if (els.leadsSub) els.leadsSub.textContent = prevTxt; }, 2500);
      }
    });

    els.pageLeads.addEventListener("change", (e) => {
      const cell = e.target.closest("[data-lead-field]");
      if (cell) {
        const id = cell.getAttribute("data-lead-id");
        const field = cell.getAttribute("data-lead-field");
        if (id && field) {
          if (field === "status") cell.setAttribute("data-status", cell.value);
          let val = (field === "date_contacted" || field === "follow_up_date") ? dmyToIso(cell.value) : cell.value;
          if (field === "touch_count") val = Math.min(4, Math.max(0, Math.round(Number(val || 0))));
          postAction({ action: "lead_update", id, [field]: val });
        }
        return;
      }
      const sel = e.target.closest("[data-lead-status]");
      if (!sel) return;
      postAction({ action: "lead_update", id: sel.getAttribute("data-lead-status"), status: sel.value });
    });

    els.pageLeads.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.closest(".leads-new-row")) {
        e.preventDefault();
        submitSheetNewRow();
      }
    });

    const rowMenu = document.getElementById("sheet-row-menu");
    let rowMenuLeadId = null;
    const setRowMenuMode = (mode) => {
      if (!rowMenu) return;
      const isCard = mode === "card";
      const histBtn = rowMenu.querySelector('[data-row-act="history"]');
      const editBtn = rowMenu.querySelector('[data-row-act="edit"]');
      const delBtn = rowMenu.querySelector('[data-row-act="delete"]');
      if (histBtn) histBtn.classList.toggle("hidden", !isCard);
      if (editBtn) editBtn.textContent = isCard ? "Edit Lead" : "Edit Full Details";
      if (delBtn) delBtn.textContent = isCard ? "Delete Lead" : "Delete Row";
      ["log_call", "called", "fu3", "duplicate", "insert_below"].forEach((act) => {
        const el = rowMenu.querySelector(`[data-row-act="${act}"]`);
        if (el) el.classList.toggle("hidden", isCard);
      });
    };
    els.pageLeads.addEventListener("contextmenu", (e) => {
      const cell = e.target.closest(".sheet-rownum-cell[data-row-lead-id]");
      if (!cell || !rowMenu) return;
      e.preventDefault();
      setRowMenuMode("sheet");
      rowMenuLeadId = cell.getAttribute("data-row-lead-id");
      rowMenu.classList.remove("hidden");
      const mw = 185;
      const mh = rowMenu.offsetHeight || 180;
      const left = Math.min(window.innerWidth - mw - 8, Math.max(8, e.clientX));
      const top = e.clientY + mh + 8 > window.innerHeight ? Math.max(8, e.clientY - mh) : e.clientY;
      rowMenu.style.left = `${left}px`;
      rowMenu.style.top = `${top}px`;
    });

    const qcModal = document.getElementById("quick-call-modal");
    const qcForm = document.getElementById("quick-call-form");
    const closeQcModal = () => qcModal && qcModal.classList.add("hidden");
    const openQuickCallModal = (lead) => {
      if (!qcModal || !lead) return;
      document.getElementById("quick-call-title").textContent = `Log Call · ${lead.brand_name}`;
      document.getElementById("quick-call-lead-id").value = lead.id;
      document.getElementById("quick-call-status").value = lead.status === "To Call" ? "Follow-up" : lead.status;
      document.getElementById("quick-call-fu").value = isoToDmy(lead.follow_up_date || localIsoDate(3));
      document.getElementById("quick-call-note").value = "";
      qcModal.classList.remove("hidden");
      document.getElementById("quick-call-note").focus();
    };
    const closeQcBtn = document.getElementById("close-quick-call-btn");
    const cancelQcBtn = document.getElementById("cancel-quick-call-btn");
    if (closeQcBtn) closeQcBtn.addEventListener("click", closeQcModal);
    if (cancelQcBtn) cancelQcBtn.addEventListener("click", closeQcModal);
    if (qcModal) {
      qcModal.addEventListener("click", (e) => {
        const chip = e.target.closest(".qc-fu-chip");
        if (!chip) return;
        const d = chip.getAttribute("data-days");
        document.getElementById("quick-call-fu").value = d === "clear" ? "" : isoToDmy(localIsoDate(Number(d)));
      });
    }
    if (qcForm) {
      qcForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const id = document.getElementById("quick-call-lead-id").value;
        const lead = (currentLeadsDash && currentLeadsDash.leads || []).find((x) => x.id === id);
        if (!lead) return;
        const noteText = document.getElementById("quick-call-note").value.trim();
        const todayStr = localIsoDate(0);
        const newNotes = noteText
          ? (lead.notes ? `${lead.notes}\n[${todayStr}] ${noteText}` : `[${todayStr}] ${noteText}`)
          : lead.notes;
        const qcStatus = document.getElementById("quick-call-status").value;
        postAction({
          action: "lead_update",
          id,
          status: qcStatus,
          date_contacted: todayStr,
          follow_up_date: dmyToIso(document.getElementById("quick-call-fu").value),
          notes: newNotes,
          log_touch: true,
          touch_summary: noteText ? `${qcStatus}: ${noteText}` : `Call logged · ${qcStatus}`,
        });
        closeQcModal();
      });
    }

    if (rowMenu) {
      rowMenu.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-row-act]");
        if (!btn || !rowMenuLeadId || !currentLeadsDash) return;
        const act = btn.getAttribute("data-row-act");
        const lead = (currentLeadsDash.leads || []).find((x) => x.id === rowMenuLeadId);
        rowMenu.classList.add("hidden");
        if (!lead) return;
        if (act === "history") {
          openLeadModal(lead);
          setTimeout(() => {
            const sec = document.getElementById("lead-activity-section");
            if (sec && !sec.classList.contains("hidden")) {
              sec.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          }, 80);
        } else if (act === "log_call") {
          openQuickCallModal(lead);
        } else if (act === "edit") {
          openLeadModal(lead);
        } else if (act === "called") {
          postAction({ action: "lead_update", id: lead.id, status: "Called", date_contacted: localIsoDate(0), log_touch: true, touch_summary: "Marked Called Today" });
        } else if (act === "fu3") {
          postAction({ action: "lead_update", id: lead.id, status: "Follow-up", follow_up_date: localIsoDate(3) });
        } else if (act === "duplicate") {
          postAction({ ...lead, action: "lead_add", brand_name: `${lead.brand_name} (Copy)` });
        } else if (act === "insert_below") {
          postAction({ action: "lead_add", brand_name: "New Lead", insert_after_id: lead.id });
        } else if (act === "delete") {
          postAction({ action: "lead_delete", id: lead.id });
        }
      });

      document.addEventListener("mousedown", (e) => {
        if (!rowMenu.classList.contains("hidden") && !e.target.closest("#sheet-row-menu") && !e.target.closest("[data-card-menu-id]")) {
          rowMenu.classList.add("hidden");
          rowMenuLeadId = null;
        }
      });
    }

    // Keyboard-first CRM sheet navigation (ArrowUp / ArrowDown / Enter)
    const sheetBody = document.getElementById("leads-table-body");
    if (sheetBody) {
      sheetBody.addEventListener("keydown", (e) => {
        const inp = e.target;
        if (!inp || !inp.classList || !inp.classList.contains("sheet-cell-input")) return;
        const isTextarea = inp.tagName === "TEXTAREA";
        if (e.key === "Enter" && isTextarea && e.shiftKey) return;
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && !(e.key === "Enter" && !isTextarea)) return;
        const td = inp.closest("td");
        const tr = td && td.parentElement;
        if (!tr) return;
        const colIdx = Array.from(tr.children).indexOf(td);
        const targetTr = (e.key === "ArrowUp") ? tr.previousElementSibling : tr.nextElementSibling;
        if (!targetTr || !targetTr.children[colIdx]) return;
        const nextInp = targetTr.children[colIdx].querySelector("input, select, textarea, button");
        if (nextInp) {
          e.preventDefault();
          nextInp.focus();
          if (typeof nextInp.select === "function" && nextInp.tagName === "INPUT") nextInp.select();
        }
      });
    }
    // Density Toggle (Compact / Comfortable) + Resizable Columns
    const DENSITY_KEY = "northstar_sheet_density";
    const densityBtn = document.getElementById("leads-density-btn");
    const sheetViewEl = document.getElementById("leads-view-sheet");
    const applyDensity = (isCompact) => {
      if (sheetViewEl) sheetViewEl.classList.toggle("sheet-compact", isCompact);
      if (densityBtn) densityBtn.classList.toggle("active", isCompact);
      const tb = document.getElementById("leads-table-body");
      if (tb && tb._renderWindow) tb._renderWindow(true);
    };
    try {
      applyDensity(localStorage.getItem(DENSITY_KEY) === "compact");
    } catch (_e) {}
    if (densityBtn && sheetViewEl) {
      densityBtn.addEventListener("click", () => {
        const nextCompact = !sheetViewEl.classList.contains("sheet-compact");
        try { localStorage.setItem(DENSITY_KEY, nextCompact ? "compact" : "comfortable"); } catch (_e) {}
        applyDensity(nextCompact);
      });
    }

    const COL_W_KEY = "northstar_sheet_col_widths";
    const sheetTable = document.querySelector("#leads-view-sheet .leads-table");
    if (sheetTable) {
      let savedWidths = {};
      try { savedWidths = JSON.parse(localStorage.getItem(COL_W_KEY) || "{}") || {}; } catch (_e) { savedWidths = {}; }
      const ths = Array.from(sheetTable.querySelectorAll("thead th"));
      const applyColWidth = (idx, w) => {
        const th = ths[idx];
        if (!th || w < 50) return;
        if (idx === 1) {
          sheetTable.style.setProperty("--brand-col-w", `${w}px`);
        } else {
          th.style.width = `${w}px`;
          th.style.minWidth = `${w}px`;
        }
      };
      Object.entries(savedWidths).forEach(([k, v]) => applyColWidth(Number(k), Number(v)));

      ths.forEach((th, idx) => {
        if (idx === 0) return;
        const handle = document.createElement("div");
        handle.className = "col-resize-handle";
        handle.title = "Drag to resize · Double-click to auto-fit / reset";
        handle.addEventListener("dblclick", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (savedWidths[idx]) {
            delete savedWidths[idx];
            if (idx === 1) {
              sheetTable.style.removeProperty("--brand-col-w");
            } else {
              th.style.width = "";
              th.style.minWidth = "";
            }
          } else {
            const canvas = handle._meas || (handle._meas = document.createElement("canvas"));
            const ctx = canvas.getContext("2d");
            ctx.font = "600 13px sans-serif";
            let maxW = ctx.measureText((th.textContent || "").trim()).width + 28;
            sheetTable.querySelectorAll(`tbody tr:not(.sheet-spacer-row) td:nth-child(${idx + 1})`).forEach((td) => {
              const txt = (td.innerText || td.textContent || "").split("\n")[0].trim();
              if (!txt || txt === "—") return;
              const extra = idx === 1 ? 64 : 26;
              const w = ctx.measureText(txt).width + extra;
              if (w > maxW) maxW = w;
            });
            const fitW = Math.max(68, Math.min(420, Math.round(maxW)));
            applyColWidth(idx, fitW);
            savedWidths[idx] = fitW;
          }
          window._sheetJustResized = true;
          setTimeout(() => { window._sheetJustResized = false; }, 120);
          try { localStorage.setItem(COL_W_KEY, JSON.stringify(savedWidths)); } catch (_e) {}
        });
        handle.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const startX = ev.clientX;
          const startW = th.getBoundingClientRect().width;
          handle.classList.add("resizing");
          const onMove = (mv) => {
            const nextW = Math.max(54, Math.min(480, Math.round(startW + (mv.clientX - startX))));
            applyColWidth(idx, nextW);
            savedWidths[idx] = nextW;
          };
          const onUp = () => {
            handle.classList.remove("resizing");
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mouseup", onUp);
            window._sheetJustResized = true;
            setTimeout(() => { window._sheetJustResized = false; }, 120);
            try { localStorage.setItem(COL_W_KEY, JSON.stringify(savedWidths)); } catch (_e) {}
          };
          document.addEventListener("mousemove", onMove);
          document.addEventListener("mouseup", onUp);
        });
        th.appendChild(handle);
      });
    }
  }

  // Ctrl+K Command Palette
  const cmdModal = document.getElementById("cmd-palette-modal");
  const cmdInput = document.getElementById("cmd-palette-input");
  const cmdListEl = document.getElementById("cmd-palette-list");
  let cmdItems = [];
  let cmdSelIdx = 0;

  function buildCommandItems(query) {
    const q = String(query || "").trim().toLowerCase();
    const base = [
      { kind: "Page", title: "Leads CRM", meta: "Dashboard", run: () => switchPage("leads") },
      { kind: "Page", title: "Goal Countdown", meta: "Dashboard", run: () => switchPage("countdown") },
      { kind: "Page", title: "Habit Tracker", meta: "Dashboard", run: () => switchPage("habits") },
      { kind: "Page", title: "Net Worth", meta: "Dashboard", run: () => switchPage("networth") },
      { kind: "Page", title: "Focus Timer", meta: "Dashboard", run: () => switchPage("focus") },
      { kind: "Action", title: "Add New Lead", meta: "CRM", run: () => { switchPage("leads"); openLeadModal(null); } },
      { kind: "Action", title: "Toggle Floating Add Lead Widget", meta: "Ctrl+Shift+L", run: () => postAction({ action: "toggle_lead_widget" }) },
      { kind: "Action", title: "Open Weekly Founder Review", meta: "Recap", run: () => { if (els.openRecapBtn) els.openRecapBtn.click(); } },
      { kind: "Action", title: "Export Leads CSV", meta: "CRM", run: () => postAction({ action: "lead_export_csv" }) },
    ];
    const leadItems = (currentLeadsDash && currentLeadsDash.leads ? currentLeadsDash.leads : []).map((l) => ({
      kind: "Lead",
      title: l.brand_name,
      meta: `${l.status || "To Call"}${l.niche ? " · " + l.niche : ""}`,
      searchBlob: `${l.brand_name} ${l.contact_name || ""} ${l.niche || ""} ${l.contact_info || ""} ${l.website_url || ""}`.toLowerCase(),
      run: () => { switchPage("leads"); openLeadModal(l); },
    }));
    const all = [...base, ...leadItems];
    if (!q) return all.slice(0, 14);
    return all.filter((it) => (it.searchBlob || `${it.kind} ${it.title} ${it.meta}`.toLowerCase()).includes(q)).slice(0, 20);
  }

  function renderCmdPalette() {
    if (!cmdListEl) return;
    cmdItems = buildCommandItems(cmdInput ? cmdInput.value : "");
    if (cmdSelIdx >= cmdItems.length) cmdSelIdx = Math.max(0, cmdItems.length - 1);
    if (!cmdItems.length) {
      cmdListEl.innerHTML = `<div style="padding:14px; text-align:center; color:var(--text-muted); font-size:0.8rem;">No matching commands or leads.</div>`;
      return;
    }
    cmdListEl.innerHTML = cmdItems.map((it, idx) => `
      <button type="button" class="cmd-palette-item ${idx === cmdSelIdx ? "selected" : ""}" data-cmd-idx="${idx}">
        <span class="cmd-palette-item-left">
          <span class="cmd-palette-kind">${escapeHtml(it.kind)}</span>
          <span class="cmd-palette-title">${escapeHtml(it.title)}</span>
        </span>
        <span class="cmd-palette-meta">${escapeHtml(it.meta)}</span>
      </button>`).join("");
  }

  function openCmdPalette() {
    if (!cmdModal || !cmdInput) return;
    cmdSelIdx = 0;
    cmdInput.value = "";
    cmdModal.classList.remove("hidden");
    renderCmdPalette();
    cmdInput.focus();
  }

  function closeCmdPalette() {
    if (cmdModal) cmdModal.classList.add("hidden");
  }

  if (cmdInput) {
    cmdInput.addEventListener("input", () => {
      cmdSelIdx = 0;
      renderCmdPalette();
    });
    cmdInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (cmdItems.length) cmdSelIdx = (cmdSelIdx + 1) % cmdItems.length;
        renderCmdPalette();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (cmdItems.length) cmdSelIdx = (cmdSelIdx - 1 + cmdItems.length) % cmdItems.length;
        renderCmdPalette();
      } else if (e.key === "Enter") {
        e.preventDefault();
        const item = cmdItems[cmdSelIdx];
        closeCmdPalette();
        if (item) item.run();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeCmdPalette();
      }
    });
  }

  if (cmdListEl) {
    cmdListEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cmd-idx]");
      if (!btn) return;
      const item = cmdItems[Number(btn.getAttribute("data-cmd-idx"))];
      closeCmdPalette();
      if (item) item.run();
    });
  }

  if (cmdModal) {
    cmdModal.addEventListener("mousedown", (e) => {
      if (e.target === cmdModal) closeCmdPalette();
    });
  }

  // Inline Expandable Notes / Problem Popover
  const expandPop = document.getElementById("sheet-expand-popover");
  const expandTitle = document.getElementById("sheet-expand-title");
  const expandTa = document.getElementById("sheet-expand-textarea");
  const expandSaveBtn = document.getElementById("sheet-expand-save-btn");
  const expandCopyBtn = document.getElementById("sheet-expand-copy-btn");
  const expandCloseBtn = document.getElementById("sheet-expand-close-btn");
  let expandCtx = null;

  function openSheetExpandPopover(anchorEl, lead, field) {
    if (!expandPop || !expandTa || !expandTitle) return;
    expandCtx = { id: lead.id, field, orig: String(lead[field] || "") };
    const label = field === "problem_found" ? "Problem Found" : field === "contact_info" ? "Contact Info" : "Notes";
    expandTitle.textContent = `${lead.brand_name} · ${label}`;
    expandTa.value = expandCtx.orig;
    expandPop.classList.remove("hidden");
    const r = anchorEl.getBoundingClientRect();
    const popW = 340;
    const popH = 220;
    const left = Math.min(window.innerWidth - popW - 12, Math.max(10, r.right - popW));
    const top = r.bottom + popH + 12 > window.innerHeight ? Math.max(10, r.top - popH - 6) : r.bottom + 6;
    expandPop.style.left = `${left}px`;
    expandPop.style.top = `${top}px`;
    expandTa.focus();
  }

  function closeSheetExpandPopover(save) {
    if (!expandPop || expandPop.classList.contains("hidden")) return;
    if (save && expandCtx && expandTa) {
      const val = expandTa.value.trim();
      if (val !== expandCtx.orig.trim()) {
        postAction({ action: "lead_update", id: expandCtx.id, [expandCtx.field]: val });
      }
    }
    expandPop.classList.add("hidden");
    expandCtx = null;
  }

  if (expandSaveBtn) expandSaveBtn.addEventListener("click", () => closeSheetExpandPopover(true));
  if (expandCloseBtn) expandCloseBtn.addEventListener("click", () => closeSheetExpandPopover(false));
  if (expandCopyBtn && expandTa) {
    expandCopyBtn.addEventListener("click", () => {
      copyTextToClipboard(expandTa.value);
      expandCopyBtn.textContent = "Copied";
      setTimeout(() => { expandCopyBtn.textContent = "Copy"; }, 1200);
    });
  }
  if (expandTa) {
    expandTa.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        closeSheetExpandPopover(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeSheetExpandPopover(false);
      }
    });
  }
  document.addEventListener("mousedown", (e) => {
    if (expandPop && !expandPop.classList.contains("hidden") && !e.target.closest("#sheet-expand-popover") && !e.target.closest("[data-expand-lead]")) {
      closeSheetExpandPopover(true);
    }
  });

  if (els.leadsFloatBtn) {
    els.leadsFloatBtn.addEventListener("click", () => {
      postAction({ action: "toggle_lead_widget" });
    });
  }

  if (els.leadsExportBtn) {
    els.leadsExportBtn.addEventListener("click", () => {
      if (!currentLeadsDash || !currentLeadsDash.leads) return;
      const exportList = getFilteredLeads();
      if (!window.confirm(`Download CSV of ${exportList.length} CRM leads?`)) return;
      const cols = ["brand_name", "contact_name", "website_url", "niche", "channel", "contact_info", "country", "date_contacted", "problem_found", "status", "touch_count", "follow_up_date", "deal_value", "last_outcome", "notes"];
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csv = [cols.join(","), ...exportList.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = exportList.length < currentLeadsDash.leads.length ? "leads_crm_filtered.csv" : "leads_crm.csv";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // Focus Timer Controller
  const focusTimer = {
    mode: "stopwatch",
    running: false,
    elapsed: 0,
    targetSecs: 25 * 60,
    intervalId: null,
  };

  function formatHms(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
  }

  function updateFocusClockUI() {
    if (!els.focusClockDisplay) return;
    const shown = focusTimer.mode === "timer"
      ? Math.max(0, focusTimer.targetSecs - focusTimer.elapsed)
      : focusTimer.elapsed;
    els.focusClockDisplay.textContent = formatHms(shown);
    els.focusStartBtn.textContent = focusTimer.running ? "Pause" : (focusTimer.elapsed > 0 ? "Resume" : "Start");
    els.focusFinishBtn.disabled = focusTimer.elapsed < 1;

    if (els.focusStatusPill) {
      const status = focusTimer.running ? "FOCUSING" : (focusTimer.elapsed > 0 ? "PAUSED" : "READY");
      els.focusStatusPill.textContent = status;
      els.focusStatusPill.classList.toggle("active", focusTimer.running);
    }

    if (els.pageFocus) {
      els.pageFocus.classList.toggle("is-focusing", focusTimer.running);
    }

    if (els.focusRingProgress) {
      const circ = 1231.50;
      const frac = focusTimer.mode === "timer"
        ? Math.min(1, focusTimer.elapsed / Math.max(1, focusTimer.targetSecs))
        : (focusTimer.elapsed % 3600) / 3600;
      els.focusRingProgress.style.strokeDashoffset = String(circ * (1 - frac));
    }
  }

  function stopFocusInterval() {
    if (focusTimer.intervalId !== null) {
      clearInterval(focusTimer.intervalId);
      focusTimer.intervalId = null;
    }
    focusTimer.running = false;
  }

  function logCurrentFocusSession() {
    if (focusTimer.elapsed < 1) return;
    const dur = focusTimer.elapsed;
    stopFocusInterval();
    focusTimer.elapsed = 0;
    updateFocusClockUI();
    postAction({
      action: "focus_log_session",
      task_name: (els.focusTaskInput && els.focusTaskInput.value.trim()) || "Focused Work",
      category: (els.focusCategorySelect && els.focusCategorySelect.value) || "Work",
      mode: focusTimer.mode,
      duration_seconds: dur,
    });
  }

  if (els.focusStartBtn) {
    els.focusStartBtn.addEventListener("click", () => {
      if (focusTimer.running) {
        stopFocusInterval();
        updateFocusClockUI();
      } else {
        focusTimer.running = true;
        focusTimer.intervalId = setInterval(() => {
          focusTimer.elapsed += 1;
          if (focusTimer.mode === "timer" && focusTimer.elapsed >= focusTimer.targetSecs) {
            logCurrentFocusSession();
            return;
          }
          updateFocusClockUI();
        }, 1000);
        updateFocusClockUI();
      }
    });

    els.focusFinishBtn.addEventListener("click", logCurrentFocusSession);

    els.focusResetBtn.addEventListener("click", () => {
      stopFocusInterval();
      focusTimer.elapsed = 0;
      updateFocusClockUI();
    });

    els.focusModeStopwatch.addEventListener("click", () => {
      stopFocusInterval();
      focusTimer.mode = "stopwatch";
      focusTimer.elapsed = 0;
      els.focusModeStopwatch.classList.add("active");
      els.focusModeTimer.classList.remove("active");
      updateFocusClockUI();
    });

    els.focusModeTimer.addEventListener("click", () => {
      stopFocusInterval();
      focusTimer.mode = "timer";
      focusTimer.elapsed = 0;
      els.focusModeTimer.classList.add("active");
      els.focusModeStopwatch.classList.remove("active");
      updateFocusClockUI();
    });

    if (els.focusQuickChips) {
      els.focusQuickChips.addEventListener("click", (e) => {
        const chip = e.target.closest(".focus-quick-chip");
        if (!chip) return;
        stopFocusInterval();
        focusTimer.mode = "timer";
        focusTimer.elapsed = 0;
        focusTimer.targetSecs = Number(chip.getAttribute("data-mins") || 25) * 60;
        if (els.focusTaskInput) els.focusTaskInput.value = chip.getAttribute("data-task") || "";
        if (els.focusCategorySelect) els.focusCategorySelect.value = chip.getAttribute("data-cat") || "Work";
        els.focusModeTimer.classList.add("active");
        els.focusModeStopwatch.classList.remove("active");
        focusTimer.running = true;
        focusTimer.intervalId = setInterval(() => {
          focusTimer.elapsed += 1;
          if (focusTimer.elapsed >= focusTimer.targetSecs) {
            logCurrentFocusSession();
            return;
          }
          updateFocusClockUI();
        }, 1000);
        updateFocusClockUI();
      });
    }

    els.focusPresetsRow.addEventListener("click", (e) => {
      const btn = e.target.closest(".focus-preset-btn");
      if (!btn) return;
      stopFocusInterval();
      focusTimer.mode = "timer";
      focusTimer.elapsed = 0;
      focusTimer.targetSecs = Number(btn.getAttribute("data-mins") || 25) * 60;
      els.focusModeTimer.classList.add("active");
      els.focusModeStopwatch.classList.remove("active");
      els.focusPresetsRow.querySelectorAll(".focus-preset-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      updateFocusClockUI();
    });

    const customMinsInput = document.getElementById("focus-custom-mins");
    const customSetBtn = document.getElementById("focus-custom-set-btn");
    const applyCustomMins = () => {
      const mins = parseInt((customMinsInput && customMinsInput.value) || "", 10);
      if (Number.isNaN(mins) || mins < 1 || mins > 360) return;
      stopFocusInterval();
      focusTimer.mode = "timer";
      focusTimer.elapsed = 0;
      focusTimer.targetSecs = mins * 60;
      els.focusModeTimer.classList.add("active");
      els.focusModeStopwatch.classList.remove("active");
      els.focusPresetsRow.querySelectorAll(".focus-preset-btn").forEach((b) => b.classList.remove("active"));
      updateFocusClockUI();
    };
    if (customSetBtn) customSetBtn.addEventListener("click", applyCustomMins);
    if (customMinsInput) {
      customMinsInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          applyCustomMins();
        }
      });
    }

    els.focusSessionsList.addEventListener("click", (e) => {
      const del = e.target.closest("[data-focus-delete]");
      if (!del) return;
      postAction({ action: "focus_delete_session", id: del.getAttribute("data-focus-delete") });
    });

    if (els.focusSetGoalBtn) {
      const modal = document.getElementById("focus-goal-modal");
      const input = document.getElementById("focus-goal-input");
      const closeBtn = document.getElementById("close-focus-goal-modal-btn");
      const cancelBtn = document.getElementById("cancel-focus-goal-btn");
      const saveBtn = document.getElementById("save-focus-goal-btn");
      const closeModal = () => modal && modal.classList.add("hidden");

      const syncFgPresets = () => {
        const cur = parseInt((input && input.value) || "0", 10);
        document.querySelectorAll("[data-fg-preset]").forEach((b) => {
          b.classList.toggle("active", Number(b.getAttribute("data-fg-preset")) === cur);
        });
      };
      els.focusSetGoalBtn.addEventListener("click", () => {
        if (!modal) return;
        const curGoal = currentGoalState && currentGoalState.focus ? Number(currentGoalState.focus.daily_goal_minutes || 120) : 120;
        if (input) input.value = String(curGoal);
        syncFgPresets();
        modal.classList.remove("hidden");
        if (input) {
          input.focus();
          input.select();
        }
      });
      if (input) input.addEventListener("input", syncFgPresets);
      document.querySelectorAll("[data-fg-preset]").forEach((b) => {
        b.addEventListener("click", () => {
          if (input) input.value = b.getAttribute("data-fg-preset") || "120";
          syncFgPresets();
        });
      });
      if (closeBtn) closeBtn.addEventListener("click", closeModal);
      if (cancelBtn) cancelBtn.addEventListener("click", closeModal);
      if (modal) modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
      if (saveBtn) {
        saveBtn.addEventListener("click", () => {
          const mins = parseInt((input && input.value) || "120", 10);
          if (!Number.isNaN(mins) && mins >= 5) {
            postAction({ action: "focus_set_goal", daily_goal_minutes: mins });
            closeModal();
          }
        });
      }
    }
  }
  const habitAddModal = document.getElementById("habit-add-modal");
  const closeHabitAddBtn = document.getElementById("close-habit-add-modal-btn");
  const cancelHabitAddBtn = document.getElementById("cancel-habit-add-btn");
  const closeHabitAddModal = () => habitAddModal && habitAddModal.classList.add("hidden");

  els.focusAddHabitBtn.addEventListener("click", () => {
    if (habitAddModal) habitAddModal.classList.remove("hidden");
    els.habitNameInput.focus();
  });
  if (closeHabitAddBtn) closeHabitAddBtn.addEventListener("click", closeHabitAddModal);
  if (cancelHabitAddBtn) cancelHabitAddBtn.addEventListener("click", closeHabitAddModal);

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

  const habitCatFilters = document.getElementById("habits-cat-filters");
  if (habitCatFilters) {
    habitCatFilters.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-habit-cat]");
      if (!btn) return;
      activeHabitCategory = btn.getAttribute("data-habit-cat") || "All";
      if (currentHabitsDash) renderHabits(currentHabitsDash);
    });
  }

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
    if (els.habitNameInput.value.trim()) {
      closeHabitAddModal();
    }
  });

  function handleHabitClick(event) {
    const freezeBtn = event.target.closest("[data-habit-freeze]");
    if (freezeBtn && currentHabitsDash) {
      postAction({
        action: "habit_toggle_excuse",
        id: freezeBtn.getAttribute("data-habit-freeze"),
        date: freezeBtn.getAttribute("data-habit-date") || currentHabitsDash.today_str,
      });
      return;
    }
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
    const moveBtn = event.target.closest("[data-habit-move]");
    if (moveBtn) {
      postAction({
        action: "habit_move",
        id: moveBtn.getAttribute("data-habit-move"),
        direction: moveBtn.getAttribute("data-dir"),
      });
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
  els.habitsMatrixWrap.addEventListener("contextmenu", (event) => {
    const btn = event.target.closest("[data-habit-toggle]");
    if (!btn) return;
    event.preventDefault();
    postAction({
      action: "habit_toggle_excuse",
      id: btn.getAttribute("data-habit-toggle"),
      date: btn.getAttribute("data-habit-date"),
    });
  });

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

    if (calFreezeMode) {
      postAction({ action: "habit_toggle_excuse", id: habit.id, date: iso });
      return;
    }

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
      scheduleToastHide(els.recapFeedback, false);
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
    scheduleToastHide(els.nwInlineFeedback, isError);
  }

  const NW_EDIT_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  const NW_DEL_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  function fmtNwShortDate(iso) {
    const s = String(iso || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const [y, m, d] = s.split("-");
    const mon = months[Math.max(0, Math.min(11, parseInt(m, 10) - 1))];
    const curY = String(new Date().getFullYear());
    return y === curY ? `${mon} ${parseInt(d, 10)}` : `${mon} ${parseInt(d, 10)}, ${y}`;
  }

  function disarmNwDelete() {
    armedNwDeleteKey = null;
    if (armedNwDeleteTimer) {
      clearTimeout(armedNwDeleteTimer);
      armedNwDeleteTimer = null;
    }
    document.querySelectorAll("[data-nw-delete]").forEach((btn) => {
      btn.classList.remove("armed");
      btn.innerHTML = NW_DEL_SVG;
    });
    document.querySelectorAll("[data-nw-undo-snap]").forEach((btn) => {
      btn.classList.remove("armed");
      btn.textContent = "Undo";
    });
  }

  function renderNetWorthChart(snapshots) {
    if (!snapshots || snapshots.length === 0) {
      els.nwChartWrap.innerHTML =
        '<div class="empty-state">No monthly snapshots yet. Record your first snapshot above to plot wealth over time.</div>';
      return;
    }

    const width = 560;
    const height = 160;
    const padL = 54;
    const padR = 16;
    const padT = 22;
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
    const midVal = minVal + span / 2;
    const yFor = (val) => padT + ((maxVal - val) / span) * plotH;
    const xFor = (idx) =>
      snapshots.length === 1 ? padL + plotW / 2 : padL + (idx / (snapshots.length - 1)) * plotW;

    const yZero = yFor(0);
    const yMid = yFor(midVal);
    const formatCompactTick = (val) => {
      const sign = val < 0 ? "-" : "";
      const abs = Math.abs(val);
      if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
      if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs % 1000 === 0 ? 0 : 1)}K`;
      return `${sign}$${Math.round(abs)}`;
    };

    const pointsFor = (key) => snapshots.map((s, i) => `${xFor(i).toFixed(1)},${yFor(s[key]).toFixed(1)}`).join(" ");
    const nwAreaPath = (() => {
      if (snapshots.length < 2) return "";
      const firstX = xFor(0).toFixed(1);
      const lastX = xFor(snapshots.length - 1).toFixed(1);
      const baseY = yZero.toFixed(1);
      const pts = snapshots.map((s, i) => `L${xFor(i).toFixed(1)},${yFor(s.net_worth).toFixed(1)}`).join(" ");
      return `M${firstX},${baseY} ${pts} L${lastX},${baseY} Z`;
    })();

    const seriesDots = (key, color, r = 3.5) =>
      snapshots
        .map(
          (s, i) => `
          <circle cx="${xFor(i).toFixed(1)}" cy="${yFor(s[key]).toFixed(1)}" r="${r}" fill="${color}" stroke="#141412" stroke-width="1.6">
            <title>${escapeHtml(s.month_label)}: Net Worth ${escapeHtml(s.formatted_net_worth)} (Assets ${escapeHtml(s.formatted_assets)} · Liabilities ${escapeHtml(s.formatted_liabilities)})</title>
          </circle>`
        )
        .join("");

    const singleSnapGuide = (() => {
      if (snapshots.length !== 1) return "";
      const s = snapshots[0];
      const cx = xFor(0).toFixed(1);
      const cy = yFor(s.net_worth).toFixed(1);
      return `
        <line x1="${cx}" y1="${padT}" x2="${cx}" y2="${padT + plotH}" stroke="rgba(226,180,104,0.18)" stroke-dasharray="3 3" />
        <line x1="${padL}" y1="${cy}" x2="${width - padR}" y2="${cy}" stroke="rgba(226,180,104,0.22)" stroke-dasharray="4 4" />
        <circle cx="${cx}" cy="${cy}" r="9" fill="rgba(226,180,104,0.14)" />
        <text x="${cx}" y="${Math.max(12, Number(cy) - 13).toFixed(1)}" text-anchor="middle" fill="#e2b468" font-size="10.5" font-weight="700">${escapeHtml(s.formatted_net_worth)}</text>`;
    })();

    const xLabels = snapshots
      .map((s, i) => {
        if (snapshots.length > 8 && i % 2 === 1 && i !== snapshots.length - 1) return "";
        return `<text x="${xFor(i).toFixed(1)}" y="${height - 6}" text-anchor="middle" fill="#8a867c" font-size="10">${escapeHtml(s.month_label)}</text>`;
      })
      .join("");

    const lineMarkup = (key, color, dash, widthPx) =>
      snapshots.length >= 2
        ? `<polyline fill="none" stroke="${color}" stroke-width="${widthPx}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linecap="round" stroke-linejoin="round" points="${pointsFor(key)}" />`
        : "";

    const countLbl = `${snapshots.length} ${snapshots.length === 1 ? "snapshot" : "snapshots"}`;
    const trendHint = snapshots.length === 1
      ? `<div class="nw-chart-hint">Record next month's snapshot to plot your trend line</div>`
      : "";

    els.nwChartWrap.innerHTML = `
      <div class="nw-chart-top">
        <span class="nw-chart-count">${escapeHtml(countLbl)}</span>
        <div class="nw-chart-legend">
          <span class="nw-legend-item"><span class="nw-legend-dot" style="background:#e2b468"></span>Net Worth</span>
          <span class="nw-legend-item"><span class="nw-legend-dot" style="background:#34d399"></span>Assets</span>
          <span class="nw-legend-item"><span class="nw-legend-dot" style="background:#f87171"></span>Liabilities</span>
        </div>
      </div>
      <svg class="nw-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="nwGoldArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#e2b468" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#e2b468" stop-opacity="0" />
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" stroke="rgba(255,255,255,0.06)" />
        <line x1="${padL}" y1="${yMid.toFixed(1)}" x2="${width - padR}" y2="${yMid.toFixed(1)}" stroke="rgba(255,255,255,0.045)" stroke-dasharray="2 4" />
        <line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${width - padR}" y2="${yZero.toFixed(1)}" stroke="rgba(255,255,255,0.14)" stroke-dasharray="3 3" />
        ${minVal < 0 ? `<line x1="${padL}" y1="${(padT + plotH).toFixed(1)}" x2="${width - padR}" y2="${(padT + plotH).toFixed(1)}" stroke="rgba(255,255,255,0.06)" />` : ""}
        <text x="${padL - 10}" y="${padT + 3}" text-anchor="end" fill="#6e6c66" font-size="9.5">${escapeHtml(formatCompactTick(maxVal))}</text>
        <text x="${padL - 10}" y="${(yMid + 3).toFixed(1)}" text-anchor="end" fill="#6e6c66" font-size="9.5">${escapeHtml(formatCompactTick(midVal))}</text>
        <text x="${padL - 10}" y="${(yZero + 3).toFixed(1)}" text-anchor="end" fill="#6e6c66" font-size="9.5">$0</text>
        ${minVal < 0 ? `<text x="${padL - 10}" y="${(padT + plotH + 3).toFixed(1)}" text-anchor="end" fill="#f87171" font-size="9.5">${escapeHtml(formatCompactTick(minVal))}</text>` : ""}
        ${nwAreaPath ? `<path d="${nwAreaPath}" fill="url(#nwGoldArea)" />` : ""}
        ${singleSnapGuide}
        ${lineMarkup("total_assets", "#34d399", "4 4", 1.5)}
        ${lineMarkup("total_liabilities", "#f87171", "4 4", 1.5)}
        ${lineMarkup("net_worth", "#e2b468", "", 2.25)}
        ${seriesDots("total_assets", "#34d399", 3)}
        ${seriesDots("total_liabilities", "#f87171", 3)}
        ${seriesDots("net_worth", "#e2b468", 4.5)}
        ${xLabels}
      </svg>
      ${trendHint}`;
  }

  function renderCategoryBars(el, rows, isLiability) {
    if (!rows || rows.length === 0) {
      el.innerHTML = `<div class="nw-cat-empty">${isLiability ? "None recorded" : "None recorded"}</div>`;
      return;
    }
    el.innerHTML = rows
      .map(
        (r) => `
          <div class="nw-cat-row">
            <div class="nw-cat-head">
              <span class="nw-cat-name">${escapeHtml(r.category)}<span class="nw-cat-count">${r.count}</span></span>
              <span class="nw-cat-val">${escapeHtml(r.formatted_total)}<span class="nw-cat-pct">${Math.round(r.share_pct)}%</span></span>
            </div>
            <div class="nw-cat-track">
              <div class="nw-cat-fill ${isLiability ? "liability" : "asset"}" style="width:${Math.min(100, Math.max(2, r.share_pct))}%"></div>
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
    els.ringPct.textContent = `${nwPct.toFixed(1)}%`;
    els.ringFill.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - nw.clamped_fraction));

    els.amountMade.classList.toggle("negative", nw.is_negative);
    animateMoneyCounter(nw.net_worth, nw.formatted_net_worth);
    els.amountTargetLine.textContent = `of ${nw.formatted_target} net worth target`;
    renderPowerCells(nw.clamped_fraction);

    const fmtWhole = (str) => String(str || "").replace(/\.\d+/, "");
    els.kpiRemaining.textContent = fmtWhole(nw.formatted_remaining);
    els.kpiDay.textContent = fmtWhole(nw.formatted_per_day);
    els.kpiWeek.textContent = fmtWhole(nw.formatted_per_week);
    els.kpiMonth.textContent = fmtWhole(nw.formatted_per_month);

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
    els.nwGoalRemaining.textContent = `${nw.formatted_remaining} left`;
    const nwProjEl = document.getElementById("nw-goal-projected");
    if (nwProjEl) {
      nwProjEl.textContent = String(nw.projected_label || "").replace(/^Projected:\s*Need\s+/i, "Proj: ");
    }
    els.nwGoalPace.textContent = `${String(nw.formatted_per_month || "").replace(/\.\d+/, "")}/mo`;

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
    els.nwSnapshotBtn.disabled = false;
    if (els.nwHeaderSnapshotBtn) els.nwHeaderSnapshotBtn.disabled = false;
    els.nwSnapshotBtn.textContent = nw.has_current_month_snapshot ? "Update Snapshot" : "+ Record Snapshot";
    if (els.nwHeaderSnapshotBtn) els.nwHeaderSnapshotBtn.textContent = nw.has_current_month_snapshot ? "Update Snapshot" : "Record Snapshot";
    renderNetWorthChart(nw.snapshots);

    const snapsDesc = nw.snapshots_newest_first || [];
    if (snapsDesc.length === 0) {
      els.nwSnapshotList.innerHTML =
        '<div class="nw-ledger-empty">Snapshots are immutable monthly checkpoints. Record one above.</div>';
    } else {
      els.nwSnapshotList.innerHTML = snapsDesc
        .map(
          (s) => `
            <div class="nw-snapshot-row">
              <div class="nw-snap-left">
                <div class="nw-snap-month">${escapeHtml(s.month_label)}</div>
                <div class="nw-snap-date">${escapeHtml(fmtNwShortDate(s.snapshot_date))}</div>
              </div>
              <div class="nw-snap-breakdown">
                <span class="nw-snap-a">Assets ${escapeHtml(s.formatted_assets)}</span>
                <span class="nw-snap-sep">·</span>
                <span class="nw-snap-l">Debt ${escapeHtml(s.formatted_liabilities)}</span>
              </div>
              <div class="nw-snap-right-wrap">
                <div class="nw-snap-right">
                  <div class="nw-snap-worth ${s.net_worth < 0 ? "negative" : ""}">${escapeHtml(s.formatted_net_worth)}</div>
                  <div class="nw-snap-delta">${escapeHtml(s.delta_formatted)}${s.delta_pct_label !== "—" ? ` (${escapeHtml(s.delta_pct_label)})` : ""}</div>
                </div>
                <button type="button" class="nw-snap-undo" data-nw-undo-snap="${escapeHtml(s.month_key)}" title="Undo this month's snapshot">Undo</button>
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
        '<div class="nw-ledger-empty">No assets yet. Add cash, bank balances, stocks, or equity.</div>';
    } else {
      els.nwAssetsList.innerHTML = nw.assets
        .map((a) => {
          const metaParts = [a.category, a.description, fmtNwShortDate(a.updated_at)].filter(Boolean);
          return `
            <div class="nw-item-row">
              <span class="nw-item-dot asset" aria-hidden="true"></span>
              <div class="nw-item-main">
                <div class="nw-item-name">${escapeHtml(a.name)}</div>
                <div class="nw-item-meta">${escapeHtml(metaParts.join(" · "))}</div>
              </div>
              <span class="nw-item-val asset">${escapeHtml(a.formatted_value)}</span>
              <div class="nw-item-actions">
                <button type="button" class="nw-icon-btn" title="Edit" aria-label="Edit ${escapeHtml(a.name)}" data-nw-edit-kind="asset" data-nw-edit-id="${escapeHtml(a.id)}">${NW_EDIT_SVG}</button>
                <button type="button" class="nw-icon-btn danger" title="Delete" aria-label="Delete ${escapeHtml(a.name)}" data-nw-delete="asset:${escapeHtml(a.id)}">${NW_DEL_SVG}</button>
              </div>
            </div>`;
        })
        .join("");
    }

    els.nwLiabilitiesTotalBadge.textContent = nw.formatted_total_liabilities;
    if (!nw.liabilities || nw.liabilities.length === 0) {
      els.nwLiabilitiesList.innerHTML =
        '<div class="nw-ledger-empty">No liabilities recorded.</div>';
    } else {
      els.nwLiabilitiesList.innerHTML = nw.liabilities
        .map((d) => {
          const metaParts = [d.category, d.description, fmtNwShortDate(d.updated_at)].filter(Boolean);
          return `
            <div class="nw-item-row">
              <span class="nw-item-dot liability" aria-hidden="true"></span>
              <div class="nw-item-main">
                <div class="nw-item-name">${escapeHtml(d.name)}</div>
                <div class="nw-item-meta">${escapeHtml(metaParts.join(" · "))}</div>
              </div>
              <span class="nw-item-val liability">${escapeHtml(d.formatted_amount)}</span>
              <div class="nw-item-actions">
                <button type="button" class="nw-icon-btn" title="Edit" aria-label="Edit ${escapeHtml(d.name)}" data-nw-edit-kind="liability" data-nw-edit-id="${escapeHtml(d.id)}">${NW_EDIT_SVG}</button>
                <button type="button" class="nw-icon-btn danger" title="Delete" aria-label="Delete ${escapeHtml(d.name)}" data-nw-delete="liability:${escapeHtml(d.id)}">${NW_DEL_SVG}</button>
              </div>
            </div>`;
        })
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
  els.nwSnapshotBtn.addEventListener("click", () => {
    const overwrite = Boolean(currentNetWorthDash && currentNetWorthDash.has_current_month_snapshot);
    postAction({ action: "nw_create_snapshot", overwrite });
  });
  if (els.nwHeaderSnapshotBtn) els.nwHeaderSnapshotBtn.addEventListener("click", () => {
    const overwrite = Boolean(currentNetWorthDash && currentNetWorthDash.has_current_month_snapshot);
    postAction({ action: "nw_create_snapshot", overwrite });
  });
  const nwGoalEditBtn = document.getElementById("nw-goal-edit-btn");
  const nwGoalEditRow = document.getElementById("nw-goal-edit-row");
  const nwGoalInput = document.getElementById("nw-goal-input");
  const nwGoalSaveBtn = document.getElementById("nw-goal-save-btn");
  const nwGoalCancelBtn = document.getElementById("nw-goal-cancel-btn");
  const nwGoalModal = document.getElementById("nw-goal-modal");
  const nwGoalModalInput = document.getElementById("nw-goal-modal-input");
  const closeNwGoalModal = () => nwGoalModal && nwGoalModal.classList.add("hidden");
  const fmtNwGoalNum = (raw) => {
    const d = String(raw || "").replace(/[^\d]/g, "");
    return d ? Number(d).toLocaleString("en-US") : "";
  };
  const syncNwGoalPresets = () => {
    const raw = nwGoalModalInput ? nwGoalModalInput.value.replace(/[^\d]/g, "") : "";
    document.querySelectorAll("[data-nwg-preset]").forEach((b) => {
      const pv = b.getAttribute("data-nwg-preset") || "";
      b.classList.toggle("active", raw === pv);
    });
  };
  if (nwGoalEditBtn && nwGoalModal && nwGoalModalInput) {
    nwGoalEditBtn.addEventListener("click", () => {
      if (nwGoalEditRow) nwGoalEditRow.classList.add("hidden");
      const cur = (currentNetWorthDash && Number(currentNetWorthDash.custom_goal_target || 0)) || 0;
      nwGoalModalInput.value = cur > 0 ? Math.round(cur).toLocaleString("en-US") : "";
      syncNwGoalPresets();
      nwGoalModal.classList.remove("hidden");
      setTimeout(() => { nwGoalModalInput.focus(); nwGoalModalInput.select(); }, 30);
    });
  }
  if (nwGoalModalInput) {
    nwGoalModalInput.addEventListener("input", () => {
      const fmt = fmtNwGoalNum(nwGoalModalInput.value);
      if (nwGoalModalInput.value !== fmt) nwGoalModalInput.value = fmt;
      syncNwGoalPresets();
    });
    nwGoalModalInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        postAction({ action: "nw_set_goal", goal_target: nwGoalModalInput.value.replace(/[^\d]/g, "") });
        closeNwGoalModal();
      } else if (e.key === "Escape") {
        closeNwGoalModal();
      }
    });
  }
  document.querySelectorAll("[data-nwg-preset]").forEach((b) => {
    b.addEventListener("click", () => {
      const pv = b.getAttribute("data-nwg-preset") || "";
      if (nwGoalModalInput) nwGoalModalInput.value = pv ? Number(pv).toLocaleString("en-US") : "";
      syncNwGoalPresets();
    });
  });
  document.getElementById("close-nw-goal-modal-btn")?.addEventListener("click", closeNwGoalModal);
  document.getElementById("cancel-nw-goal-modal-btn")?.addEventListener("click", closeNwGoalModal);
  document.getElementById("save-nw-goal-modal-btn")?.addEventListener("click", () => {
    postAction({ action: "nw_set_goal", goal_target: (nwGoalModalInput ? nwGoalModalInput.value : "").replace(/[^\d]/g, "") });
    closeNwGoalModal();
  });
  nwGoalModal?.addEventListener("click", (e) => { if (e.target === nwGoalModal) closeNwGoalModal(); });
  els.nwReminderSnapBtn.addEventListener("click", () => postAction({ action: "nw_create_snapshot" }));
  els.nwAssetsList.addEventListener("click", handleNwListClick);
  els.nwLiabilitiesList.addEventListener("click", handleNwListClick);
  els.nwSnapshotList.addEventListener("click", (event) => {
    const undoBtn = event.target.closest("[data-nw-undo-snap]");
    if (!undoBtn) return;
    const monthKey = undoBtn.getAttribute("data-nw-undo-snap");
    const armKey = `snap:${monthKey}`;
    if (armedNwDeleteKey !== armKey) {
      disarmNwDelete();
      armedNwDeleteKey = armKey;
      undoBtn.classList.add("armed");
      undoBtn.textContent = "Confirm?";
      armedNwDeleteTimer = setTimeout(disarmNwDelete, 3500);
      return;
    }
    disarmNwDelete();
    postAction({ action: "nw_delete_snapshot", month_key: monthKey });
  });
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
  // Modern Dark/Gold Custom Date Picker Popover for <input type="date"> and Card Date/FU badges
  const datePopover = document.getElementById("app-date-popover");
  let activeDateInput = null;
  let activeCardDatePick = null;
  let pickerYear = new Date().getFullYear();
  let pickerMonth = new Date().getMonth();

  function renderDatePopover() {
    if (!datePopover || (!activeDateInput && !activeCardDatePick)) return;
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const todayIso = localIsoDate(0);
    const selectedIso = activeCardDatePick ? (activeCardDatePick.valueIso || "") : dmyToIso(activeDateInput.value || "");
    const isFollowUp = Boolean(
      (activeCardDatePick && activeCardDatePick.field === "follow_up_date") ||
      (activeDateInput && (String(activeDateInput.id || "").toLowerCase().includes("followup") || (activeDateInput.dataset && activeDateInput.dataset.roField === "follow_up_date")))
    );
    const firstDay = new Date(pickerYear, pickerMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(pickerYear, pickerMonth + 1, 0).getDate();

    let cells = "";
    for (let i = 0; i < startOffset; i += 1) {
      cells += '<span class="dp-empty"></span>';
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${pickerYear}-${String(pickerMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const cls = ["dp-day", iso === todayIso ? "today" : "", iso === selectedIso ? "selected" : ""].filter(Boolean).join(" ");
      cells += `<button type="button" class="${cls}" data-dp-date="${iso}">${d}</button>`;
    }

    const buildDesktopTimePickerHtml = (hhmm) => {
      const raw = String(hhmm || "").trim().slice(0, 5);
      const m = raw.match(/^(\d{1,2}):(\d{2})$/);
      const hasTime = Boolean(m);
      const h24 = m ? Number(m[1]) : 11;
      const min = m ? Number(m[2]) : 0;
      const ampm = hasTime ? (h24 >= 12 ? "PM" : "AM") : "";
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      const readout = hasTime ? formatTime12h(raw) : "No time set";
      const presets = [
        { lbl: "10 AM", val: "10:00" },
        { lbl: "12 PM", val: "12:00" },
        { lbl: "2 PM", val: "14:00" },
        { lbl: "4 PM", val: "16:00" },
        { lbl: "6 PM", val: "18:00" },
      ];
      return `
      <div class="dp-time-box">
        <div class="dp-time-head">
          <span class="dp-time-lbl">Call Time</span>
          <span class="dp-time-readout">${escapeHtml(readout)}</span>
        </div>
        <div class="dp-time-presets">
          ${presets.map((p) => `<button type="button" class="dp-time-preset ${raw === p.val ? "active" : ""}" data-dp-time-preset="${p.val}">${p.lbl}</button>`).join("")}
        </div>
        <div class="dp-time-controls">
          <div class="dp-time-group">
            <button type="button" class="dp-time-step" data-dp-tstep="h-1">−</button>
            <span class="dp-time-num">${hasTime ? String(h12).padStart(2, "0") : "--"}</span>
            <button type="button" class="dp-time-step" data-dp-tstep="h+1">+</button>
          </div>
          <span style="color:var(--text-muted); font-weight:700;">:</span>
          <div class="dp-time-group">
            <button type="button" class="dp-time-step" data-dp-tstep="m-5">−</button>
            <span class="dp-time-num">${hasTime ? String(min).padStart(2, "0") : "--"}</span>
            <button type="button" class="dp-time-step" data-dp-tstep="m+5">+</button>
          </div>
          <div class="dp-time-ampm">
            <button type="button" class="dp-time-ap ${ampm === "AM" ? "active" : ""}" data-dp-ap="AM">AM</button>
            <button type="button" class="dp-time-ap ${ampm === "PM" ? "active" : ""}" data-dp-ap="PM">PM</button>
          </div>
        </div>
        <div class="dp-time-actions">
          ${hasTime ? `<button type="button" class="btn-mini" data-dp-action="clear-time" style="padding:2px 7px; font-size:0.68rem;">Clear Time</button>` : ""}
          <button type="button" class="btn-mini active" data-dp-action="save-time" style="padding:2px 9px; font-size:0.68rem;">Save Time</button>
        </div>
      </div>`;
    };
    datePopover.innerHTML = `
      <div class="dp-header">
        <button type="button" class="dp-nav" data-dp-nav="-1">‹</button>
        <span class="dp-title">${months[pickerMonth]} ${pickerYear}</span>
        <button type="button" class="dp-nav" data-dp-nav="1">›</button>
      </div>
      <div class="dp-weekdays"><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span><span>Su</span></div>
      <div class="dp-grid">${cells}</div>
      ${activeCardDatePick && activeCardDatePick.showTime ? buildDesktopTimePickerHtml(activeCardDatePick.timeValue) : ""}
      <div class="dp-footer">
        ${isFollowUp ? "<span></span>" : `<button type="button" class="btn-mini" data-dp-action="today">Today</button>`}
        <button type="button" class="btn-mini" data-dp-action="clear">Clear</button>
      </div>`;
  }

  function positionDatePopover(anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    const popW = 248;
    const popH = datePopover.offsetHeight || 270;
    const left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.left));
    const top = rect.bottom + popH + 8 > window.innerHeight ? Math.max(12, rect.top - popH - 6) : rect.bottom + 6;
    datePopover.style.left = `${left}px`;
    datePopover.style.top = `${top}px`;
  }

  function openDatePopover(inputEl) {
    if (!datePopover) return;
    activeCardDatePick = null;
    activeDateInput = inputEl;
    const parts = dmyToIso(inputEl.value || "").split("-").map(Number);
    if (parts.length === 3 && parts[0] > 1900) {
      pickerYear = parts[0];
      pickerMonth = parts[1] - 1;
    } else {
      const now = new Date();
      pickerYear = now.getFullYear();
      pickerMonth = now.getMonth();
    }
    renderDatePopover();
    datePopover.classList.remove("hidden");
    positionDatePopover(inputEl);
  }

  function openCardDatePopover(anchorEl, lead, field) {
    if (!datePopover || !anchorEl || !lead) return;
    if (!datePopover.classList.contains("hidden") && activeCardDatePick && activeCardDatePick.anchorEl === anchorEl) {
      datePopover.classList.add("hidden");
      activeCardDatePick = null;
      return;
    }
    activeDateInput = null;
    const curIso = dmyToIso(lead[field] || "");
    activeCardDatePick = {
      leadId: lead.id,
      field,
      anchorEl,
      valueIso: curIso,
      showTime: field === "follow_up_date",
      timeValue: field === "follow_up_date" ? String(lead.follow_up_time || "").trim().slice(0, 5) : "",
    };
    const parts = curIso.split("-").map(Number);
    if (parts.length === 3 && parts[0] > 1900) {
      pickerYear = parts[0];
      pickerMonth = parts[1] - 1;
    } else {
      const now = new Date();
      pickerYear = now.getFullYear();
      pickerMonth = now.getMonth();
    }
    renderDatePopover();
    datePopover.classList.remove("hidden");
    positionDatePopover(anchorEl);
  }

  document.addEventListener("click", (e) => {
    const dateInp = e.target.closest('input[type="date"], .app-date-input');
    if (dateInp) {
      e.preventDefault();
    }
  });

  (() => {
    const dcModal = document.getElementById("desktop-contact-modal");
    const dcListEl = document.getElementById("dc-modal-list");
    const dcInputEl = document.getElementById("dc-modal-input");
    const dcTitleEl = document.getElementById("dc-modal-title");
    let dcLeadId = null;
    let dcLeadCountry = "";
    let dcEntries = [];
    let dcWaDigitsSet = new Set();

    const dcWaIcon = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.264 8.264 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24 2.2 0 4.27.86 5.82 2.42a8.183 8.183 0 0 1 2.41 5.83c.02 4.54-3.68 8.23-8.22 8.23Z"/></svg>`;
    const getDcWaMap = () => {
      try { return JSON.parse(localStorage.getItem("northstar_wa_numbers_v1") || "{}") || {}; } catch (_e) { return {}; }
    };
    const setDcWaDigitsForLead = (leadId, digitsArr) => {
      if (!leadId) return;
      const map = getDcWaMap();
      map[leadId] = digitsArr;
      try { localStorage.setItem("northstar_wa_numbers_v1", JSON.stringify(map)); } catch (_e) {}
    };
    const getDcLeadWaDigitsSet = (leadId) => {
      const map = getDcWaMap();
      if (!leadId || !Object.prototype.hasOwnProperty.call(map, leadId)) return null;
      return new Set(Array.isArray(map[leadId]) ? map[leadId] : []);
    };
    const dcHasWaChannel = (lead) => {
      if (!lead) return false;
      const arr = Array.isArray(lead.channels) && lead.channels.length
        ? lead.channels
        : String(lead.channel || "").split(",");
      return arr.some((c) => String(c || "").trim().toLowerCase().includes("whatsapp"));
    };
    const dcPhoneToWaDigits = (rawPhone, country) => {
      const s = String(rawPhone || "").trim();
      const digits = s.replace(/\D+/g, "");
      if (digits.length < 7) return "";
      if (s.startsWith("+") || digits.length >= 11) return digits;
      const c = String(country || "").trim().toLowerCase();
      if (c === "india" && digits.length === 10) return `91${digits}`;
      if ((c === "usa" || c === "us" || c === "united states" || c === "canada") && digits.length === 10) return `1${digits}`;
      if ((c === "uk" || c === "united kingdom") && digits.length === 10) return `44${digits}`;
      if (c === "australia" && digits.length === 9) return `61${digits}`;
      return digits;
    };

    const isDcPhoneEntry = (entry) => {
      const s = String(entry || "").trim();
      if (!s || /@/.test(s) || /https?:\/\/|instagram|facebook|linkedin|wa\.me|tiktok|youtube|twitter|x\.com/i.test(s)) return false;
      return s.replace(/\D+/g, "").length >= 7;
    };

    const cleanDcEntry = (raw) => String(raw || "").trim().replace(/^https?:\/\//i, "").trim();

    const detectDcChannels = (infoText) => {
      const info = String(infoText || "");
      const found = new Set();
      const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const urlRe = /(?:https?:\/\/|www\.|(?:instagram|instagr|facebook|fb|tiktok|linkedin|discord|twitter|youtube|telegram|wa)\.(?:com|am|me|gg|be)\/|t\.me\/|x\.com\/|youtu\.be\/)[^\s,;]+/gi;
      if (emailRe.test(info)) found.add("Cold Email");
      (info.match(urlRe) || []).forEach((rawU) => {
        const u = rawU.toLowerCase();
        if (u.includes("instagram.com") || u.includes("instagr.am")) found.add("Instagram DM");
        else if (u.includes("linkedin.com")) found.add("LinkedIn");
        else if (u.includes("wa.me/") || u.includes("whatsapp.com")) found.add("WhatsApp");
        else if (u.includes("tiktok.com")) found.add("TikTok");
        else if (u.includes("facebook.com") || u.includes("fb.com")) found.add("Facebook");
      });
      const stripped = info.replace(emailRe, " ").replace(urlRe, " ");
      const phones = stripped.match(/\+?\d[\d\s\-().]{6,}\d/g) || [];
      if (phones.some((p) => p.replace(/\D/g, "").length >= 7)) found.add("Cold Call");
      return found;
    };

    const syncDcChannels = (prevInfo, nextInfo, currentChannels) => {
      const prevSet = detectDcChannels(prevInfo);
      const nextSet = detectDcChannels(nextInfo);
      const base = Array.isArray(currentChannels) && currentChannels.length
        ? currentChannels.map((c) => String(c || "").trim()).filter(Boolean)
        : [];
      const hasPhoneNow = nextSet.has("Cold Call");
      let next = base.filter((ch) => {
        if (!prevSet.has(ch) || nextSet.has(ch)) return true;
        if (ch === "WhatsApp" && hasPhoneNow) return true;
        return false;
      });
      nextSet.forEach((ch) => {
        if (!next.includes(ch)) next.push(ch);
      });
      return next.length ? next : ["Cold Call"];
    };

    const renderDcList = () => {
      if (!dcListEl) return;
      if (!dcEntries.length) {
        dcListEl.innerHTML = `<div style="font-size:0.78rem; color:var(--text-muted); text-align:center; padding:8px;">No contact info yet. Add one below.</div>`;
        return;
      }
      dcListEl.innerHTML = dcEntries.map((entry, i) => {
        const isPh = isDcPhoneEntry(entry);
        const waDigits = isPh ? dcPhoneToWaDigits(entry, dcLeadCountry) : "";
        const waOn = Boolean(waDigits && dcWaDigitsSet.has(waDigits));
        const waBtn = waDigits
          ? `<button type="button" class="dc-edit-wa ${waOn ? "is-on" : ""}" data-dc-wa-digits="${escapeHtml(waDigits)}" title="${waOn ? "Disable WhatsApp link for this number" : "Enable WhatsApp link for this number"}" aria-pressed="${waOn ? "true" : "false"}">${dcWaIcon}</button>`
          : "";
        return `
        <div class="dc-edit-row" draggable="true" data-dc-idx="${i}" style="display:flex; align-items:center; gap:8px;">
          <span class="dc-drag-handle" title="Drag to reorder" aria-label="Drag to reorder" style="cursor:grab; color:rgba(255,255,255,0.34); display:inline-flex; align-items:center; justify-content:center; width:18px; height:24px; flex-shrink:0; border-radius:5px;"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></span>
          <span class="dc-edit-val" style="flex:1; min-width:0;">${escapeHtml(entry)}</span>
          <div class="dc-edit-actions">
            ${waBtn}
            <button type="button" class="dc-edit-del" data-dc-del-idx="${i}" title="Remove">×</button>
          </div>
        </div>`;
      }).join("");
    };

    const addDcEntry = () => {
      if (!dcInputEl) return;
      const cleaned = cleanDcEntry(dcInputEl.value);
      if (!cleaned) return;
      cleaned.split(/\r?\n/).map(cleanDcEntry).filter(Boolean).forEach((line) => {
        if (!dcEntries.some((x) => x.toLowerCase() === line.toLowerCase())) dcEntries.push(line);
      });
      dcInputEl.value = "";
      renderDcList();
    };

    const closeDcModal = () => {
      if (dcModal) dcModal.classList.add("hidden");
      dcLeadId = null;
      dcLeadCountry = "";
      dcEntries = [];
      dcWaDigitsSet = new Set();
    };

    window._openDesktopContactModal = (lead) => {
      if (!lead || !dcModal) return;
      dcLeadId = lead.id;
      dcLeadCountry = String(lead.country || "").trim();
      dcEntries = String(lead.contact_info || "").split(/\r?\n/).map(cleanDcEntry).filter(Boolean);
      const savedWa = getDcLeadWaDigitsSet(lead.id);
      if (savedWa !== null) {
        dcWaDigitsSet = new Set(savedWa);
      } else if (dcHasWaChannel(lead)) {
        dcWaDigitsSet = new Set();
        dcEntries.forEach((en) => {
          if (isDcPhoneEntry(en)) {
            const d = dcPhoneToWaDigits(en, dcLeadCountry);
            if (d) dcWaDigitsSet.add(d);
          }
        });
      } else {
        dcWaDigitsSet = new Set();
      }
      if (dcTitleEl) dcTitleEl.textContent = `Contact Info · ${lead.brand_name || "Lead"}`;
      if (dcInputEl) dcInputEl.value = "";
      renderDcList();
      dcModal.classList.remove("hidden");
      setTimeout(() => dcInputEl && dcInputEl.focus(), 40);
    };

    if (dcModal && !dcModal.dataset.bound) {
      dcModal.dataset.bound = "1";
      let dcDragFrom = -1;
      dcListEl.addEventListener("dragstart", (ev) => {
        const row = ev.target.closest("[data-dc-idx]");
        if (!row) return;
        dcDragFrom = Number(row.getAttribute("data-dc-idx"));
        row.style.opacity = "0.45";
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = "move";
          ev.dataTransfer.setData("text/plain", String(dcDragFrom));
        }
      });
      dcListEl.addEventListener("dragend", () => {
        dcDragFrom = -1;
        dcListEl.querySelectorAll("[data-dc-idx]").forEach((r) => {
          r.style.opacity = "";
          r.style.boxShadow = "";
        });
      });
      dcListEl.addEventListener("dragover", (ev) => {
        const row = ev.target.closest("[data-dc-idx]");
        if (!row || dcDragFrom < 0) return;
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
        dcListEl.querySelectorAll("[data-dc-idx]").forEach((r) => { r.style.boxShadow = ""; });
        const rect = row.getBoundingClientRect();
        const after = (ev.clientY - rect.top) > rect.height / 2;
        row.style.boxShadow = after ? "0 2px 0 0 #f5f4f0" : "0 -2px 0 0 #f5f4f0";
      });
      dcListEl.addEventListener("drop", (ev) => {
        const row = ev.target.closest("[data-dc-idx]");
        if (!row || dcDragFrom < 0) return;
        ev.preventDefault();
        const targetIdx = Number(row.getAttribute("data-dc-idx"));
        const rect = row.getBoundingClientRect();
        const after = (ev.clientY - rect.top) > rect.height / 2;
        let insertAt = targetIdx + (after ? 1 : 0);
        if (dcDragFrom < insertAt) insertAt -= 1;
        if (insertAt !== dcDragFrom && insertAt >= 0 && insertAt < dcEntries.length) {
          const [moved] = dcEntries.splice(dcDragFrom, 1);
          dcEntries.splice(insertAt, 0, moved);
          renderDcList();
        }
        dcDragFrom = -1;
      });
      dcListEl.addEventListener("click", (ev) => {
        const waToggle = ev.target.closest("[data-dc-wa-digits]");
        if (waToggle) {
          const digits = waToggle.getAttribute("data-dc-wa-digits");
          if (digits) {
            if (dcWaDigitsSet.has(digits)) dcWaDigitsSet.delete(digits);
            else dcWaDigitsSet.add(digits);
            renderDcList();
          }
          return;
        }
        const del = ev.target.closest("[data-dc-del-idx]");
        if (!del) return;
        const i = Number(del.getAttribute("data-dc-del-idx"));
        if (Number.isInteger(i) && i >= 0 && i < dcEntries.length) {
          const removed = dcEntries[i];
          if (isDcPhoneEntry(removed)) {
            const rd = dcPhoneToWaDigits(removed, dcLeadCountry);
            if (rd) dcWaDigitsSet.delete(rd);
          }
          dcEntries.splice(i, 1);
          renderDcList();
        }
      });
      document.getElementById("dc-modal-add-btn").addEventListener("click", () => {
        addDcEntry();
        if (dcInputEl) dcInputEl.focus();
      });
      dcInputEl.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          addDcEntry();
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          closeDcModal();
        }
      });
      dcInputEl.addEventListener("paste", (ev) => {
        const pasted = (ev.clipboardData || window.clipboardData)?.getData("text") || "";
        if (/^https?:\/\//i.test(pasted.trim())) {
          ev.preventDefault();
          const cleaned = cleanDcEntry(pasted);
          const s = dcInputEl.selectionStart || 0;
          const eIdx = dcInputEl.selectionEnd || 0;
          dcInputEl.value = dcInputEl.value.slice(0, s) + cleaned + dcInputEl.value.slice(eIdx);
        }
      });
      document.getElementById("dc-modal-close").addEventListener("click", closeDcModal);
      document.getElementById("dc-modal-cancel").addEventListener("click", closeDcModal);
      dcModal.addEventListener("click", (ev) => {
        if (ev.target === dcModal) closeDcModal();
      });
      document.getElementById("dc-modal-save").addEventListener("click", () => {
        if (!dcLeadId || !currentLeadsDash) return;
        addDcEntry();
        const lead = (currentLeadsDash.leads || []).find((x) => x.id === dcLeadId);
        const lid = dcLeadId;
        const nextInfo = dcEntries.join("\n");
        const nextWaDigits = Array.from(dcWaDigitsSet);
        closeDcModal();
        if (!lead) return;
        setDcWaDigitsForLead(lid, nextWaDigits);
        const prevInfo = String(lead.contact_info || "");
        const prevChannels = Array.isArray(lead.channels) && lead.channels.length
          ? lead.channels.map((c) => String(c || "").trim()).filter(Boolean)
          : String(lead.channel || "Cold Call").split(",").map((s) => s.trim()).filter(Boolean);
        let nextChannels = syncDcChannels(prevInfo, nextInfo, prevChannels);
        if (nextWaDigits.length > 0 && !nextChannels.includes("WhatsApp")) {
          nextChannels.push("WhatsApp");
        } else if (nextWaDigits.length === 0 && !/wa\.me\/|whatsapp\.com/i.test(nextInfo)) {
          nextChannels = nextChannels.filter((c) => c !== "WhatsApp");
          if (!nextChannels.length) nextChannels = ["Cold Call"];
        }
        postAction({
          action: "lead_update",
          id: lid,
          contact_info: nextInfo,
          channels: nextChannels,
          channel: nextChannels.join(", "),
        });
      });
    }

    if (!window._dcClickBound) {
      window._dcClickBound = true;
      document.addEventListener("click", (ev) => {
        const dcBtn = ev.target.closest("[data-dc-edit-id]");
        if (dcBtn && currentLeadsDash) {
          ev.stopPropagation();
          const lead = (currentLeadsDash.leads || []).find((x) => x.id === dcBtn.getAttribute("data-dc-edit-id"));
          if (lead && typeof window._openDesktopContactModal === "function") {
            window._openDesktopContactModal(lead);
          }
        }
      });
    }
  })();

  document.addEventListener("mousedown", (e) => {
    const cardStBtn = e.target.closest("[data-card-status-id]");
    if (cardStBtn && currentLeadsDash) {
      e.preventDefault();
      e.stopPropagation();
      const lid = cardStBtn.getAttribute("data-card-status-id");
      const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
      const pop = document.getElementById("app-status-popover");
      if (!lead || !pop) return;
      if (!pop.classList.contains("hidden") && pop.dataset.cardLeadId === lid) {
        pop.classList.add("hidden");
        delete pop.dataset.cardLeadId;
        return;
      }
      pop.dataset.cardLeadId = lid;
      const curSt = lead.status || "To Call";
      pop.innerHTML = ["To Call", "Called", "Didn't Connect", "Follow-up", "Replied", "Booked", "Won", "Lost"].map((s) => {
        const on = curSt === s;
        return `<button type="button" class="sp-option ${on ? "active" : ""}" data-st="${escapeHtml(s)}" data-card-st-pick="${escapeHtml(s)}"><span>${escapeHtml(s)}</span><span class="sp-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
      pop.classList.remove("hidden");
      const r = cardStBtn.getBoundingClientRect();
      pop.style.minWidth = `${Math.max(150, r.width)}px`;
      const popH = pop.offsetHeight || 260;
      const top = r.bottom + popH + 8 > window.innerHeight ? Math.max(10, r.top - popH - 4) : r.bottom + 4;
      const left = Math.min(window.innerWidth - 170, Math.max(8, r.right - 150));
      pop.style.top = `${top}px`;
      pop.style.left = `${left}px`;
      return;
    }
    const cardStPick = e.target.closest("[data-card-st-pick]");
    if (cardStPick && currentLeadsDash) {
      const pop = document.getElementById("app-status-popover");
      const lid = pop ? pop.dataset.cardLeadId : "";
      const nextSt = cardStPick.getAttribute("data-card-st-pick") || "To Call";
      if (pop) {
        pop.classList.add("hidden");
        delete pop.dataset.cardLeadId;
      }
      if (lid) {
        postAction({ action: "lead_update", id: lid, status: nextSt });
      }
      return;
    }
    const cardTouchBtn = e.target.closest("[data-card-touch-id]");
    if (cardTouchBtn && currentLeadsDash) {
      e.preventDefault();
      e.stopPropagation();
      const lid = cardTouchBtn.getAttribute("data-card-touch-id");
      const lead = (currentLeadsDash.leads || []).find((x) => x.id === lid);
      const pop = document.getElementById("app-select-popover");
      if (!lead || !pop) return;
      if (!pop.classList.contains("hidden") && pop.dataset.touchLeadId === lid) {
        pop.classList.add("hidden");
        delete pop.dataset.touchLeadId;
        return;
      }
      pop.dataset.touchLeadId = lid;
      const curT = Number(lead.touch_count || 0);
      pop.innerHTML = [0, 1, 2, 3, 4].map((n) => {
        const on = curT === n;
        const lbl = n === 1 ? "1 Touch" : `${n} Touches`;
        return `<button type="button" class="sp-option ${on ? "active" : ""}" data-card-touch-pick="${n}"><span>${lbl}</span><span class="sp-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
      pop.classList.remove("hidden");
      const r = cardTouchBtn.getBoundingClientRect();
      pop.style.minWidth = "132px";
      const popH = pop.offsetHeight || 170;
      const top = r.bottom + popH + 8 > window.innerHeight ? Math.max(10, r.top - popH - 4) : r.bottom + 4;
      const left = Math.min(window.innerWidth - 142, Math.max(8, r.left));
      pop.style.top = `${top}px`;
      pop.style.left = `${left}px`;
      return;
    }
    const cardTouchPick = e.target.closest("[data-card-touch-pick]");
    if (cardTouchPick && currentLeadsDash) {
      const pop = document.getElementById("app-select-popover");
      const lid = pop ? pop.dataset.touchLeadId : "";
      const nextT = Number(cardTouchPick.getAttribute("data-card-touch-pick") || 0);
      if (pop) {
        pop.classList.add("hidden");
        delete pop.dataset.touchLeadId;
      }
      if (lid) {
        postAction({ action: "lead_update", id: lid, touch_count: nextT });
      }
      return;
    }
    const fuBtn = e.target.closest("[data-card-fu-id]");
    if (fuBtn && currentLeadsDash) {
      e.preventDefault();
      const lead = (currentLeadsDash.leads || []).find((x) => x.id === fuBtn.getAttribute("data-card-fu-id"));
      if (lead) openCardDatePopover(fuBtn, lead, "follow_up_date");
      return;
    }
    const dcBtn = e.target.closest("[data-card-dc-id]");
    if (dcBtn && currentLeadsDash) {
      e.preventDefault();
      const lead = (currentLeadsDash.leads || []).find((x) => x.id === dcBtn.getAttribute("data-card-dc-id"));
      if (lead) openCardDatePopover(dcBtn, lead, "date_contacted");
      return;
    }
    const dateInp = e.target.closest('input[type="date"], .app-date-input');
    if (dateInp) {
      e.preventDefault();
      if (datePopover && !datePopover.classList.contains("hidden") && activeDateInput === dateInp) {
        datePopover.classList.add("hidden");
        activeDateInput = null;
      } else {
        openDatePopover(dateInp);
      }
      return;
    }
    if (datePopover && !datePopover.classList.contains("hidden") && !e.target.closest("#app-date-popover") && !e.target.closest("#desktop-bulk-date") && !e.target.closest("#desktop-bulk-fu")) {
      datePopover.classList.add("hidden");
      activeDateInput = null;
      activeCardDatePick = null;
    }
  });

  if (datePopover) {
    datePopover.addEventListener("click", (e) => {
      const nav = e.target.closest("[data-dp-nav]");
      if (nav) {
        pickerMonth += Number(nav.getAttribute("data-dp-nav"));
        if (pickerMonth < 0) { pickerMonth = 11; pickerYear -= 1; }
        if (pickerMonth > 11) { pickerMonth = 0; pickerYear += 1; }
        renderDatePopover();
        return;
      }
      const presetBtn = e.target.closest("[data-dp-time-preset]");
      if (presetBtn && activeCardDatePick) {
        activeCardDatePick.timeValue = presetBtn.getAttribute("data-dp-time-preset") || "";
        renderDatePopover();
        return;
      }
      const stepBtn = e.target.closest("[data-dp-tstep]");
      if (stepBtn && activeCardDatePick) {
        const cur = String(activeCardDatePick.timeValue || "11:00").match(/^(\d{1,2}):(\d{2})$/);
        let h24 = cur ? Number(cur[1]) : 11;
        let min = cur ? Number(cur[2]) : 0;
        const cmd = stepBtn.getAttribute("data-dp-tstep");
        if (cmd === "h+1") h24 = (h24 + 1) % 24;
        else if (cmd === "h-1") h24 = (h24 + 23) % 24;
        else if (cmd === "m+5") min = (Math.floor(min / 5) * 5 + 5) % 60;
        else if (cmd === "m-5") min = (Math.floor(min / 5) * 5 + 55) % 60;
        activeCardDatePick.timeValue = `${String(h24).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
        renderDatePopover();
        return;
      }
      const apBtn = e.target.closest("[data-dp-ap]");
      if (apBtn && activeCardDatePick) {
        const cur = String(activeCardDatePick.timeValue || "11:00").match(/^(\d{1,2}):(\d{2})$/);
        let h24 = cur ? Number(cur[1]) : 11;
        const min = cur ? Number(cur[2]) : 0;
        const want = apBtn.getAttribute("data-dp-ap");
        if (want === "PM" && h24 < 12) h24 += 12;
        if (want === "AM" && h24 >= 12) h24 -= 12;
        activeCardDatePick.timeValue = `${String(h24).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
        renderDatePopover();
        return;
      }
      const dayBtn = e.target.closest("[data-dp-date]");
      if (dayBtn && (activeDateInput || activeCardDatePick)) {
        const pickedIso = dayBtn.getAttribute("data-dp-date");
        if (activeCardDatePick) {
          const { leadId, field, onPick, showTime, timeValue } = activeCardDatePick;
          const tVal = timeValue || "";
          datePopover.classList.add("hidden");
          activeCardDatePick = null;
          if (typeof onPick === "function") {
            onPick(pickedIso);
            return;
          }
          const patch = { action: "lead_update", id: leadId, [field]: pickedIso };
          if (showTime) patch.follow_up_time = tVal;
          postAction(patch);
          return;
        }
        activeDateInput.value = activeDateInput.classList.contains("app-date-input") ? isoToDmy(pickedIso) : pickedIso;
        activeDateInput.dispatchEvent(new Event("change", { bubbles: true }));
        datePopover.classList.add("hidden");
        activeDateInput = null;
        return;
      }
      const act = e.target.closest("[data-dp-action]");
      if (act && (activeDateInput || activeCardDatePick)) {
        const type = act.getAttribute("data-dp-action");
        if (type === "clear-time" && activeCardDatePick) {
          activeCardDatePick.timeValue = "";
          renderDatePopover();
          return;
        }
        if (type === "save-time" && activeCardDatePick) {
          const { leadId, field, valueIso, timeValue } = activeCardDatePick;
          const tVal = timeValue || "";
          const dVal = dmyToIso(valueIso || "") || localIsoDate(0);
          datePopover.classList.add("hidden");
          activeCardDatePick = null;
          postAction({ action: "lead_update", id: leadId, [field]: dVal, follow_up_time: tVal });
          return;
        }
        const val = type === "today" ? localIsoDate(0) : "";
        if (activeCardDatePick) {
          const { leadId, field, onPick, showTime } = activeCardDatePick;
          datePopover.classList.add("hidden");
          activeCardDatePick = null;
          if (typeof onPick === "function") {
            onPick(val);
            return;
          }
          const patch = { action: "lead_update", id: leadId, [field]: val };
          if (showTime && !val) patch.follow_up_time = "";
          postAction(patch);
          return;
        }
        activeDateInput.value = (val && activeDateInput.classList.contains("app-date-input")) ? isoToDmy(val) : val;
        activeDateInput.dispatchEvent(new Event("change", { bubbles: true }));
        datePopover.classList.add("hidden");
        activeDateInput = null;
      }
    });
  }
  // Modern Dark/Gold Custom Select Popover for <select> and Sheet/Card Status
  const selectPopover = document.getElementById("app-select-popover");
  let activeSelectEl = null;
  let activeLeadStatusPick = null;
  let activeLeadTouchPick = null;

  function openLeadTouchPopover(anchorEl, lead) {
    if (!selectPopover || !anchorEl || !lead) return;
    if (!selectPopover.classList.contains("hidden") && activeLeadTouchPick && activeLeadTouchPick.anchorEl === anchorEl) {
      selectPopover.classList.add("hidden");
      activeLeadTouchPick = null;
      return;
    }
    activeSelectEl = null;
    activeLeadStatusPick = null;
    activeLeadTouchPick = { leadId: lead.id, anchorEl };
    const cur = Math.min(4, Math.max(0, Number(lead.touch_count || 0)));
    selectPopover.innerHTML = [0, 1, 2, 3, 4].map((n) => {
      const activeCls = n === cur ? "active" : "";
      return `<button type="button" class="sp-option ${activeCls}" data-sp-val="${n}">${n === cur ? "✓ " : "  "}${n} ${n === 1 ? "touch" : "touches"}</button>`;
    }).join("");
    selectPopover.classList.remove("hidden");
    const rect = anchorEl.getBoundingClientRect();
    const popW = Math.max(rect.width, 132);
    selectPopover.style.minWidth = `${popW}px`;
    const popH = selectPopover.offsetHeight || 180;
    const left = Math.min(window.innerWidth - popW - 10, Math.max(10, rect.left));
    const top = rect.bottom + popH + 8 > window.innerHeight ? Math.max(10, rect.top - popH - 4) : rect.bottom + 4;
    selectPopover.style.left = `${left}px`;
    selectPopover.style.top = `${top}px`;
  }

  function openLeadStatusPopover(anchorEl, lead) {
    if (!selectPopover || !anchorEl || !lead) return;
    if (!selectPopover.classList.contains("hidden") && activeLeadStatusPick && activeLeadStatusPick.anchorEl === anchorEl) {
      selectPopover.classList.add("hidden");
      activeLeadStatusPick = null;
      return;
    }
    activeSelectEl = null;
    activeLeadTouchPick = null;
    activeLeadStatusPick = { leadId: lead.id, anchorEl };
    const statuses = ["To Call", "Called", "Didn't Connect", "Follow-up", "Replied", "Booked", "Won", "Lost"];
    const cur = lead.status || "To Call";
    selectPopover.innerHTML = statuses.map((s) => {
      const activeCls = s === cur ? "active" : "";
      return `<button type="button" class="sp-option ${activeCls}" data-sp-val="${escapeHtml(s)}" data-sp-status="${escapeHtml(s)}">${s === cur ? "✓ " : "  "}${escapeHtml(s)}</button>`;
    }).join("");
    selectPopover.classList.remove("hidden");
    const rect = anchorEl.getBoundingClientRect();
    const popW = Math.max(rect.width, 152);
    selectPopover.style.minWidth = `${popW}px`;
    const popH = selectPopover.offsetHeight || 240;
    const left = Math.min(window.innerWidth - popW - 10, Math.max(10, rect.left));
    const top = rect.bottom + popH + 8 > window.innerHeight ? Math.max(10, rect.top - popH - 4) : rect.bottom + 4;
    selectPopover.style.left = `${left}px`;
    selectPopover.style.top = `${top}px`;
  }

  function openSelectPopover(sel) {
    if (!selectPopover) return;
    activeLeadStatusPick = null;
    activeSelectEl = sel;
    const opts = Array.from(sel.options || []);
    selectPopover.innerHTML = opts.map((opt) => {
      const activeCls = opt.value === sel.value ? "active" : "";
      const label = opt.textContent || "—";
      return `<button type="button" class="sp-option ${activeCls}" data-sp-val="${escapeHtml(opt.value)}">${escapeHtml(label)}</button>`;
    }).join("");
    selectPopover.classList.remove("hidden");
    const rect = sel.getBoundingClientRect();
    const popW = Math.max(rect.width, 148);
    selectPopover.style.minWidth = `${popW}px`;
    const popH = selectPopover.offsetHeight || 200;
    const left = Math.min(window.innerWidth - popW - 10, Math.max(10, rect.left));
    const top = rect.bottom + popH + 8 > window.innerHeight ? Math.max(10, rect.top - popH - 4) : rect.bottom + 4;
    selectPopover.style.left = `${left}px`;
    selectPopover.style.top = `${top}px`;
  }

  document.addEventListener("mousedown", (e) => {
    const sel = e.target.closest("select");
    if (sel) {
      e.preventDefault();
      if (selectPopover && !selectPopover.classList.contains("hidden") && activeSelectEl === sel) {
        selectPopover.classList.add("hidden");
        activeSelectEl = null;
      } else {
        openSelectPopover(sel);
      }
      return;
    }
    if (
      selectPopover &&
      !selectPopover.classList.contains("hidden") &&
      !e.target.closest("#app-select-popover") &&
      !e.target.closest('[data-ro-edit="status"]') &&
      !e.target.closest("[data-card-touch-id]") &&
      !e.target.closest("#desktop-bulk-status")
    ) {
      selectPopover.classList.add("hidden");
      delete selectPopover.dataset.touchLeadId;
      const bStatusBtn = document.getElementById("desktop-bulk-status");
      if (bStatusBtn) bStatusBtn.setAttribute("aria-expanded", "false");
      activeSelectEl = null;
      activeLeadStatusPick = null;
      activeLeadTouchPick = null;
    }
  });

  document.addEventListener("click", (e) => {
    const sel = e.target.closest("select");
    if (sel) e.preventDefault();
  });

  if (selectPopover) {
    selectPopover.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-sp-val]");
      if (!btn) return;
      const val = btn.getAttribute("data-sp-val") || "";
      if (activeLeadTouchPick) {
        const lid = activeLeadTouchPick.leadId;
        selectPopover.classList.add("hidden");
        activeLeadTouchPick = null;
        postAction({ action: "lead_update", id: lid, touch_count: Math.min(4, Math.max(0, Number(val || 0))) });
        return;
      }
      if (activeLeadStatusPick) {
        const { leadId, onPick } = activeLeadStatusPick;
        selectPopover.classList.add("hidden");
        activeLeadStatusPick = null;
        if (typeof onPick === "function") {
          onPick(val);
          return;
        }
        postAction({ action: "lead_update", id: leadId, status: val });
        return;
      }
      if (!activeSelectEl) return;
      activeSelectEl.value = val;
      activeSelectEl.dispatchEvent(new Event("change", { bubbles: true }));
      selectPopover.classList.add("hidden");
      activeSelectEl = null;
    });
  }
  // Multi-select Channels Popover for Sheet View
  const chPopover = document.getElementById("app-channels-popover");
  let activeChLeadId = null;
  const allSheetChannels = ["Cold Call", "Instagram DM", "Cold Email", "LinkedIn", "WhatsApp", "TikTok", "Facebook", "Other"];

  function renderChannelsPopover() {
    if (!chPopover || !activeChLeadId) return;
    let cur = ["Cold Call"];
    if (activeChLeadId === "__modal__") {
      cur = leadModalChannels;
    } else if (currentLeadsDash) {
      const lead = (currentLeadsDash.leads || []).find((x) => x.id === activeChLeadId);
      if (!lead) return;
      cur = Array.isArray(lead.channels) && lead.channels.length ? lead.channels : [lead.channel];
    }
    chPopover.innerHTML = allSheetChannels.map((c) => {
      const on = cur.includes(c);
      return `<button type="button" class="sp-option ${on ? "active" : ""}" data-ch-opt="${escapeHtml(c)}"><span class="lm-ch-opt-lbl">${on ? "✓" : '<span style="display:inline-block;width:10px;"></span>'}${DESKTOP_CHANNEL_ICONS[c] || ""}<span>${escapeHtml(c)}</span></span></button>`;
    }).join("");
  }

  document.addEventListener("mousedown", (e) => {
    const modalChBtn = e.target.closest("#lead-modal-channel-btn");
    if (modalChBtn && chPopover) {
      e.preventDefault();
      if (!chPopover.classList.contains("hidden") && activeChLeadId === "__modal__") {
        chPopover.classList.add("hidden");
        activeChLeadId = null;
        return;
      }
      activeChLeadId = "__modal__";
      renderChannelsPopover();
      chPopover.classList.remove("hidden");
      const r = modalChBtn.getBoundingClientRect();
      chPopover.style.top = `${Math.min(window.innerHeight - 240, r.bottom + 4)}px`;
      chPopover.style.left = `${Math.min(window.innerWidth - 190, Math.max(8, r.left))}px`;
      chPopover.style.minWidth = `${Math.max(170, r.width)}px`;
      return;
    }
    const chBtn = e.target.closest("[data-lead-ch-id]");
    if (chBtn && chPopover) {
      e.preventDefault();
      const lid = chBtn.getAttribute("data-lead-ch-id");
      if (!chPopover.classList.contains("hidden") && activeChLeadId === lid) {
        chPopover.classList.add("hidden");
        activeChLeadId = null;
        return;
      }
      activeChLeadId = lid;
      renderChannelsPopover();
      chPopover.classList.remove("hidden");
      const rect = chBtn.getBoundingClientRect();
      chPopover.style.minWidth = `${Math.max(rect.width, 155)}px`;
      const popH = chPopover.offsetHeight || 220;
      const left = Math.min(window.innerWidth - 170, Math.max(10, rect.left));
      const top = rect.bottom + popH + 8 > window.innerHeight ? Math.max(10, rect.top - popH - 4) : rect.bottom + 4;
      chPopover.style.left = `${left}px`;
      chPopover.style.top = `${top}px`;
      return;
    }
    if (chPopover && !chPopover.classList.contains("hidden") && !e.target.closest("#app-channels-popover")) {
      chPopover.classList.add("hidden");
      activeChLeadId = null;
    }
    const nichePopover = document.getElementById("app-niche-popover");
    const nicheDropBtn = e.target.closest("#lead-niche-dropdown-btn");
    if (nicheDropBtn && nichePopover) {
      e.preventDefault();
      if (!nichePopover.classList.contains("hidden")) {
        nichePopover.classList.add("hidden");
        return;
      }
      const presetNiches = ["Skincare", "Apparel", "Face & Body Care", "Beauty", "Supplements", "Beverages", "Food", "Clothing Accessories", "Candy & Sweets", "Perfumes & Fragrances"];
      const nCounts = new Map();
      const nCasings = new Map();
      const allLeads = (currentLeadsDash && Array.isArray(currentLeadsDash.leads)) ? currentLeadsDash.leads : [];
      for (const l of allLeads) {
        const raw = String((l && l.niche) || "").trim();
        if (!raw) continue;
        const key = raw.toLowerCase();
        nCounts.set(key, (nCounts.get(key) || 0) + 1);
        if (!nCasings.has(key)) nCasings.set(key, new Map());
        const cm = nCasings.get(key);
        cm.set(raw, (cm.get(raw) || 0) + 1);
      }
      const niches = [...nCounts.entries()]
        .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
        .map(([key]) => [...nCasings.get(key).entries()].sort((a, b) => b[1] - a[1])[0][0]);
      const seenNiches = new Set(niches.map((n) => n.toLowerCase()));
      for (const p of presetNiches) {
        const pk = p.toLowerCase();
        if (!seenNiches.has(pk)) {
          seenNiches.add(pk);
          niches.push(p);
        }
      }
      const curVal = ((document.getElementById("lead-niche-input") || {}).value || "").trim().toLowerCase();
      nichePopover.innerHTML = niches.map((n) => {
        const on = curVal === n.toLowerCase();
        return `<button type="button" class="sp-option ${on ? "active" : ""}" data-niche-opt="${escapeHtml(n)}">${on ? "✓ " : "  "}${escapeHtml(n)}</button>`;
      }).join("");
      nichePopover.classList.remove("hidden");
      const inputEl = document.getElementById("lead-niche-input");
      const anchor = (inputEl ? inputEl.getBoundingClientRect() : nicheDropBtn.getBoundingClientRect());
      const btnRect = nicheDropBtn.getBoundingClientRect();
      nichePopover.style.minWidth = `${Math.max(190, btnRect.right - anchor.left)}px`;
      const popH = nichePopover.offsetHeight || 260;
      const top = btnRect.bottom + popH + 8 > window.innerHeight ? Math.max(10, btnRect.top - popH - 4) : btnRect.bottom + 4;
      const left = Math.min(window.innerWidth - 210, Math.max(8, anchor.left));
      nichePopover.style.top = `${top}px`;
      nichePopover.style.left = `${left}px`;
      return;
    }
    if (nichePopover && !nichePopover.classList.contains("hidden") && !e.target.closest("#app-niche-popover")) {
      nichePopover.classList.add("hidden");
    }
  });

  const nichePopoverEl = document.getElementById("app-niche-popover");
  if (nichePopoverEl) {
    nichePopoverEl.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-niche-opt]");
      if (!opt) return;
      const inp = document.getElementById("lead-niche-input");
      if (inp) inp.value = opt.getAttribute("data-niche-opt") || "";
      nichePopoverEl.classList.add("hidden");
    });
  }

  if (chPopover) {
    chPopover.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-ch-opt]");
      if (!opt || !activeChLeadId) return;
      const val = opt.getAttribute("data-ch-opt");
      if (activeChLeadId === "__modal__") {
        const idx = leadModalChannels.indexOf(val);
        if (idx >= 0) {
          if (leadModalChannels.length > 1) leadModalChannels.splice(idx, 1);
        } else {
          leadModalChannels.push(val);
        }
        updateModalChannelBtn();
        renderChannelsPopover();
        return;
      }
      if (!currentLeadsDash) return;
      const lead = (currentLeadsDash.leads || []).find((x) => x.id === activeChLeadId);
      if (!lead) return;
      const cur = Array.isArray(lead.channels) && lead.channels.length ? [...lead.channels] : [lead.channel];
      const idx = cur.indexOf(val);
      if (idx >= 0) {
        if (cur.length > 1) cur.splice(idx, 1);
      } else {
        cur.push(val);
      }
      lead.channels = cur;
      lead.channel = cur.join(", ");
      renderChannelsPopover();
      postAction({ action: "lead_update", id: lead.id, channels: cur, channel: cur.join(", ") });
    });
  }

  // --- Habit Calendar Freeze Mode ---
  var calFreezeMode = false;
  const calFreezeModeBtn = document.getElementById("cal-freeze-mode-btn");
  if (calFreezeModeBtn) {
    calFreezeModeBtn.addEventListener("click", () => {
      calFreezeMode = !calFreezeMode;
      calFreezeModeBtn.classList.toggle("active", calFreezeMode);
      if (els.calModeHint) {
        els.calModeHint.textContent = calFreezeMode
          ? "Freeze Mode ON — click any past or today date to freeze / unfreeze without breaking streak."
          : "Click any date up to today to mark done or undo.";
      }
    });
  }

  // --- Desktop Focus Quick Starts Modal ---
  var currentFocusQuickStarts = [
    { label: "Outreach", cat: "Outreach", min: 30 },
    { label: "Deep Work", cat: "Work", min: 45 },
    { label: "Design", cat: "Design", min: 60 },
  ];
  let focusQsEditIdx = -1;
  const focusQsModal = document.getElementById("focus-qs-modal");
  const focusQsListEl = document.getElementById("focus-qs-modal-list");
  const focusQsFormLbl = document.getElementById("focus-qs-form-lbl");
  const focusQsLabelEl = document.getElementById("focus-qs-label");
  const focusQsCatEl = document.getElementById("focus-qs-cat");
  const focusQsMinsEl = document.getElementById("focus-qs-mins");
  const focusQsSaveBtn = document.getElementById("focus-qs-save-btn");
  function resetFocusQsForm() {
    focusQsEditIdx = -1;
    if (focusQsFormLbl) focusQsFormLbl.textContent = "ADD PRESET";
    if (focusQsSaveBtn) focusQsSaveBtn.textContent = "Add";
    if (focusQsLabelEl) focusQsLabelEl.value = "";
    if (focusQsCatEl) focusQsCatEl.value = "Work";
    if (focusQsMinsEl) focusQsMinsEl.value = "30";
  }
  function renderFocusQsModalList() {
    if (!focusQsListEl) return;
    focusQsListEl.innerHTML = currentFocusQuickStarts
      .map(
        (q, i) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; border-radius:8px; background:var(--bg-inset); border:1px solid var(--border-hairline);">
            <div style="min-width:0; flex:1; cursor:pointer;" data-fqs-edit="${i}">
              <div style="font-size:0.84rem; font-weight:600; color:var(--text-primary);">${escapeHtml(q.label || "")}</div>
              <div style="font-size:0.7rem; color:var(--text-muted);">${escapeHtml(q.cat || "Work")} · ${Number(q.min || 25)}m</div>
            </div>
            <button type="button" class="nw-icon-btn danger" data-fqs-del="${i}" title="Delete preset">×</button>
          </div>`
      )
      .join("");
  }
  document.getElementById("focus-qs-edit-btn")?.addEventListener("click", () => {
    resetFocusQsForm();
    renderFocusQsModalList();
    focusQsModal?.classList.remove("hidden");
  });
  document.getElementById("focus-qs-close-btn")?.addEventListener("click", () => focusQsModal?.classList.add("hidden"));
  document.getElementById("focus-qs-clear-btn")?.addEventListener("click", resetFocusQsForm);
  focusQsModal?.addEventListener("click", (e) => {
    if (e.target === focusQsModal) { focusQsModal.classList.add("hidden"); return; }
    const ed = e.target.closest("[data-fqs-edit]");
    if (ed) {
      const idx = Number(ed.getAttribute("data-fqs-edit"));
      const q = currentFocusQuickStarts[idx];
      if (!q) return;
      focusQsEditIdx = idx;
      if (focusQsFormLbl) focusQsFormLbl.textContent = "EDIT PRESET";
      if (focusQsSaveBtn) focusQsSaveBtn.textContent = "Update";
      if (focusQsLabelEl) focusQsLabelEl.value = q.label || "";
      if (focusQsCatEl) focusQsCatEl.value = q.cat || "Work";
      if (focusQsMinsEl) focusQsMinsEl.value = String(q.min || 25);
      return;
    }
    const dl = e.target.closest("[data-fqs-del]");
    if (dl) {
      const idx = Number(dl.getAttribute("data-fqs-del"));
      if (currentFocusQuickStarts.length <= 1) return;
      currentFocusQuickStarts.splice(idx, 1);
      renderFocusQsModalList();
      postAction({ action: "focus_set_quick_starts", quick_starts: currentFocusQuickStarts });
    }
  });
  focusQsSaveBtn?.addEventListener("click", () => {
    const label = String((focusQsLabelEl && focusQsLabelEl.value) || "").trim();
    const cat = String((focusQsCatEl && focusQsCatEl.value) || "Work");
    const min = Math.max(1, Math.min(360, Math.round(Number((focusQsMinsEl && focusQsMinsEl.value) || 25))));
    if (!label) return;
    const item = { label, cat, min };
    if (focusQsEditIdx >= 0 && focusQsEditIdx < currentFocusQuickStarts.length) {
      currentFocusQuickStarts[focusQsEditIdx] = item;
    } else {
      currentFocusQuickStarts.push(item);
    }
    resetFocusQsForm();
    renderFocusQsModalList();
    postAction({ action: "focus_set_quick_starts", quick_starts: currentFocusQuickStarts });
  });

  // Desktop Call Script Modal (synced via Supabase northstar_state module: "scripts")
  let dScriptTab = "gatekeeper";
  let dScriptPick = -1;
  let dScriptEditIdx = -1;
  let dScriptData = null;

  function dScriptFallback() {
    return {
      gatekeeper: [
        { id: "gk0", title: "Opener", body: "Hi, quick question — I was looking at {brand}'s store ({niche}) and noticed {problem}. Who handles email marketing or retention there?" },
        { id: "gk2", title: '"What is this regarding?"', body: "Just calling about a quick email capture gap I spotted on {brand} — {problem}. Is the founder or marketing lead around?" },
        { id: "gk3", title: '"Send an email"', body: "Happy to! What's the best email to reach them directly so it doesn't sit in the general inbox?" },
      ],
      decision: [
        { id: "dm0", title: "Opener", body: "Hey {contact}, calling about {brand}. I was checking your {niche} store and noticed {problem} — mind if I take 20 seconds?" },
        { id: "dm1", title: '"Not interested"', body: "Totally fair — before I let you go, are you already happy with what % of {brand}'s revenue comes from email right now?" },
        { id: "dm2", title: '"Send me an email"', body: "I'll keep it to 3 lines. Should I focus on {problem}, welcome flow, or abandoned cart?" },
        { id: "dm3", title: '"We do it in-house"', body: "Nice, most brands we help do too. I just noticed {problem} on {brand} — mind if I send a 60-sec walkthrough?" },
        { id: "dm4", title: '"Too busy right now"', body: "Got it, I'll be out of your hair in 10 seconds. Better to try you Thursday afternoon or Friday morning?" },
      ],
    };
  }

  function getDesktopScriptData() {
    if (dScriptData && Array.isArray(dScriptData.gatekeeper) && Array.isArray(dScriptData.decision)) {
      return dScriptData;
    }
    const fromState = currentGoalState && currentGoalState.scripts;
    if (fromState && Array.isArray(fromState.gatekeeper) && Array.isArray(fromState.decision)) {
      dScriptData = JSON.parse(JSON.stringify(fromState));
      return dScriptData;
    }
    dScriptData = dScriptFallback();
    return dScriptData;
  }

  function getDesktopScriptLeads() {
    return (currentLeadsDash && Array.isArray(currentLeadsDash.leads)) ? currentLeadsDash.leads : [];
  }

  function applyDesktopScriptVars(text, lead) {
    const brand = (lead && String(lead.brand_name || "").trim()) || "your brand";
    const cRaw = lead ? String(lead.contact_name || "").trim() : "";
    const contact = cRaw ? cRaw.split(/[,/]/)[0].trim().split(/\s+/)[0] : "there";
    const niche = (lead && String(lead.niche || "").trim()) || "your";
    const problem = (lead && String(lead.problem_found || "").trim()) || "a quick gap on your signup flow";
    return String(text || "")
      .replace(/\{brand\}/gi, brand)
      .replace(/\{contact\}/gi, contact)
      .replace(/\{niche\}/gi, niche)
      .replace(/\{problem\}/gi, problem);
  }

  function escScriptHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function renderDesktopScriptModal() {
    const listEl = document.getElementById("desktop-script-list");
    const quickEl = document.getElementById("desktop-script-quick-tabs");
    const selEl = document.getElementById("desktop-script-lead-sel");
    if (!listEl) return;

    const leads = getDesktopScriptLeads();
    if (selEl) {
      const prev = selEl.value;
      selEl.innerHTML = `<option value="">Generic (no lead selected)</option>` +
        leads.map((l) => `<option value="${escScriptHtml(l.id)}">${escScriptHtml(l.brand_name || "Untitled")}${l.niche ? ` · ${escScriptHtml(l.niche)}` : ""}</option>`).join("");
      if (prev && leads.some((l) => l.id === prev)) selEl.value = prev;
    }
    const activeLead = (selEl && selEl.value) ? leads.find((l) => l.id === selEl.value) : null;

    document.querySelectorAll(".desktop-sc-tab").forEach((b) => {
      const on = b.getAttribute("data-dsc-tab") === dScriptTab;
      b.classList.toggle("btn-primary", on);
      b.classList.toggle("btn-secondary", !on);
    });

    const data = getDesktopScriptData();
    const list = data[dScriptTab] || [];
    if (dScriptPick >= list.length) dScriptPick = -1;

    if (quickEl) {
      const shortLbl = (t) => String(t || "Card").replace(/^["“”]+|["“”]+$/g, "").trim();
      quickEl.innerHTML =
        `<button type="button" class="btn ${dScriptPick === -1 ? "btn-primary" : "btn-secondary"}" data-dsc-pick="-1" style="padding:4px 10px; font-size:12px; border-radius:999px;">All</button>` +
        list.map((item, idx) => `<button type="button" class="btn ${dScriptPick === idx ? "btn-primary" : "btn-secondary"}" data-dsc-pick="${idx}" style="padding:4px 10px; font-size:12px; border-radius:999px;">${escScriptHtml(shortLbl(item.title))}</button>`).join("");
    }

    const viewIndices = dScriptPick >= 0 && list[dScriptPick] ? [dScriptPick] : list.map((_, i) => i);
    listEl.innerHTML = viewIndices.map((idx) => {
      const item = list[idx];
      if (idx === dScriptEditIdx) {
        return `
          <div style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.12); border-radius:11px; padding:11px; display:flex; flex-direction:column; gap:7px;" data-dsc-inline="${idx}">
            <div style="font-size:11px; color:rgba(255,255,255,0.5);">Tags: <code>{brand}</code> <code>{contact}</code> <code>{niche}</code> <code>{problem}</code></div>
            <input type="text" class="text-input" data-dsc-field="title" value="${escScriptHtml(item.title || "")}" placeholder="Opener / objection title..." />
            <textarea class="text-input" data-dsc-field="body" rows="3" style="resize:vertical; line-height:1.4;" placeholder="Write your line...">${escScriptHtml(item.body || "")}</textarea>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <button type="button" class="btn btn-secondary" data-dsc-del="${idx}" style="padding:5px 10px; font-size:12px; color:#f87171;">Delete</button>
              <div style="display:flex; gap:6px;">
                <button type="button" class="btn btn-secondary" data-dsc-cancel="1" style="padding:5px 11px; font-size:12px;">Cancel</button>
                <button type="button" class="btn btn-primary" data-dsc-save="${idx}" style="padding:5px 13px; font-size:12px;">Save</button>
              </div>
            </div>
          </div>`;
      }
      return `
        <div data-dsc-edit="${idx}" role="button" tabindex="0" style="background:rgba(255,255,255,0.035); border:1px solid rgba(255,255,255,0.09); border-radius:11px; padding:11px 13px; display:flex; flex-direction:column; gap:5px; cursor:pointer;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:11.5px; font-weight:800; color:rgba(255,255,255,0.55); text-transform:uppercase; letter-spacing:0.04em;">${escScriptHtml(applyDesktopScriptVars(item.title || "Untitled", activeLead))}</span>
            <span style="font-size:11px; color:rgba(255,255,255,0.4);">✎</span>
          </div>
          <div style="font-size:13.5px; line-height:1.48; color:#f5f4f0; white-space:pre-wrap;">${escScriptHtml(applyDesktopScriptVars(item.body || "", activeLead))}</div>
        </div>`;
    }).join("");
  }

  function saveDesktopScriptData() {
    const data = getDesktopScriptData();
    postAction({ action: "save_scripts", scripts: data });
  }

  const dScriptModal = document.getElementById("desktop-script-modal");
  window.openDesktopScriptForLead = (leadId) => {
    if (!dScriptModal) return;
    dScriptData = null;
    dScriptEditIdx = -1;
    dScriptPick = -1;
    renderDesktopScriptModal();
    const selEl = document.getElementById("desktop-script-lead-sel");
    if (selEl && leadId) {
      selEl.value = leadId;
      renderDesktopScriptModal();
    }
    dScriptModal.classList.remove("hidden");
  };
  if (els.leadsScriptBtn && dScriptModal) {
    els.leadsScriptBtn.addEventListener("click", () => {
      window.openDesktopScriptForLead(desktopFocusLeadId || "");
    });
  }

  // Desktop Call Sprint Setup + Scorecard
  let dSprintMin = 45;
  let dSprintTick = null;
  let dLastSprint = null;
  window._dSprint = (() => {
    try {
      const s = JSON.parse(localStorage.getItem("northstar_dsprint_v1") || "null");
      if (s && s.active && Number(s.endMs) > Date.now()) return s;
    } catch (_e) {}
    return null;
  })();
  function saveDesktopSprint() {
    try {
      if (window._dSprint) localStorage.setItem("northstar_dsprint_v1", JSON.stringify(window._dSprint));
      else localStorage.removeItem("northstar_dsprint_v1");
    } catch (_e) {}
  }
  function startDesktopSprintTick() {
    if (dSprintTick) clearInterval(dSprintTick);
    if (!window._dSprint || !window._dSprint.active) return;
    dSprintTick = setInterval(() => {
      if (!window._dSprint || !window._dSprint.active) {
        clearInterval(dSprintTick);
        dSprintTick = null;
        return;
      }
      const rem = window._dSprint.endMs - Date.now();
      if (rem <= 0) {
        window.endDesktopSprint();
        return;
      }
      const sec = Math.max(0, Math.floor(rem / 1000));
      const cl = document.getElementById("dfocus-sprint-clock");
      if (cl) cl.textContent = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
    }, 1000);
  }
  window.endDesktopSprint = () => {
    if (dSprintTick) { clearInterval(dSprintTick); dSprintTick = null; }
    if (!window._dSprint) return;
    const s = window._dSprint;
    const elapsedMin = Math.max(1, Math.round((Math.min(Date.now(), s.endMs) - s.startMs) / 60000));
    const pace = Math.round((s.dials / Math.max(1, elapsedMin)) * 60);
    dLastSprint = { ...s, elapsedMin, pace };
    window._dSprint = null;
    saveDesktopSprint();
    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    setT("dss-dur", `${elapsedMin}m`);
    setT("dss-dials", s.dials);
    setT("dss-connects", s.connects);
    setT("dss-fu", s.followups);
    setT("dss-booked", s.booked);
    setT("dss-pace", `Pace: ${pace} dials/hr`);
    document.getElementById("desktop-sprint-score-modal")?.classList.remove("hidden");
    renderLeads(currentLeadsDash);
  };
  document.querySelectorAll("[data-dsprint-min]").forEach((b) => {
    b.addEventListener("click", () => {
      dSprintMin = Number(b.getAttribute("data-dsprint-min") || 45);
      document.querySelectorAll("[data-dsprint-min]").forEach((x) => {
        x.classList.toggle("btn-primary", x === b);
        x.classList.toggle("btn-secondary", x !== b);
      });
    });
  });
  document.getElementById("dsprint-setup-close")?.addEventListener("click", () => document.getElementById("desktop-sprint-setup-modal")?.classList.add("hidden"));
  document.getElementById("dsprint-setup-cancel")?.addEventListener("click", () => document.getElementById("desktop-sprint-setup-modal")?.classList.add("hidden"));
  document.getElementById("dsprint-setup-start")?.addEventListener("click", () => {
    const now = Date.now();
    window._dSprint = { active: true, startMs: now, endMs: now + dSprintMin * 60000, dials: 0, connects: 0, followups: 0, booked: 0 };
    saveDesktopSprint();
    document.getElementById("desktop-sprint-setup-modal")?.classList.add("hidden");
    startDesktopSprintTick();
    renderLeads(currentLeadsDash);
  });
  document.getElementById("dss-close")?.addEventListener("click", () => document.getElementById("desktop-sprint-score-modal")?.classList.add("hidden"));
  document.getElementById("dss-log")?.addEventListener("click", () => {
    if (!dLastSprint) return;
    const sp = dLastSprint;
    dLastSprint = null;
    document.getElementById("desktop-sprint-score-modal")?.classList.add("hidden");
    postAction({
      action: "focus_log_session",
      duration_seconds: Math.round(sp.elapsedMin * 60),
      task_name: `Call Sprint (${sp.dials} dials, ${sp.booked} booked)`,
      category: "Outreach",
      mode: "timer",
    });
  });
  // Edit Goal target date human display (e.g. Wednesday, September 1, 2027) + inline calendar with quick presets
  (() => {
    const egInp = document.getElementById("edit-date");
    const egBtn = document.getElementById("edit-date-display");
    const egTxt = document.getElementById("edit-date-display-text");
    const egPanel = document.getElementById("edit-date-cal-panel");
    const egTitle = document.getElementById("eg-cal-title");
    const egGrid = document.getElementById("eg-cal-grid");
    let viewY = new Date().getFullYear();
    let viewM = new Date().getMonth();

    const fmtFullDate = (iso) => {
      if (!iso) return "Select target date";
      const [y, m, d] = iso.split("-").map(Number);
      if (!y || !m || !d) return "Select target date";
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    };
    const syncEgDisplay = () => {
      if (egTxt && egInp) egTxt.textContent = fmtFullDate(egInp.value);
    };
    const renderEgCal = () => {
      if (!egTitle || !egGrid) return;
      const monthName = new Date(viewY, viewM, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
      egTitle.textContent = monthName;
      const curIso = egInp ? egInp.value : "";
      const firstDow = new Date(viewY, viewM, 1).getDay();
      const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
      const dows = ["S", "M", "T", "W", "T", "F", "S"];
      let html = dows.map((d) => `<span style="font-size:10.5px; color:var(--text-muted); font-weight:700; padding:3px 0;">${d}</span>`).join("");
      for (let i = 0; i < firstDow; i++) html += `<span></span>`;
      for (let day = 1; day <= daysInMonth; day++) {
        const iso = `${viewY}-${String(viewM + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const active = iso === curIso;
        html += `<button type="button" data-eg-day="${iso}" style="height:28px; border-radius:7px; border:1px solid ${active ? "#ffffff" : "transparent"}; background:${active ? "#ffffff" : "transparent"}; color:${active ? "#000000" : "#f5f4f0"}; font-size:12px; font-weight:${active ? "700" : "500"}; cursor:pointer;">${day}</button>`;
      }
      egGrid.innerHTML = html;
    };
    if (egBtn && egPanel) {
      egBtn.addEventListener("click", () => {
        const opening = egPanel.classList.contains("hidden");
        if (opening) {
          if (egInp && egInp.value) {
            const [y, m] = egInp.value.split("-").map(Number);
            if (y && m) { viewY = y; viewM = m - 1; }
          }
          renderEgCal();
        }
        egPanel.classList.toggle("hidden", !opening);
      });
    }
    document.getElementById("eg-cal-prev")?.addEventListener("click", () => {
      viewM -= 1;
      if (viewM < 0) { viewM = 11; viewY -= 1; }
      renderEgCal();
    });
    document.getElementById("eg-cal-next")?.addEventListener("click", () => {
      viewM += 1;
      if (viewM > 11) { viewM = 0; viewY += 1; }
      renderEgCal();
    });
    egGrid?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-eg-day]");
      if (!b || !egInp) return;
      egInp.value = b.getAttribute("data-eg-day") || "";
      syncEgDisplay();
      egPanel?.classList.add("hidden");
    });
    document.querySelectorAll("[data-eg-q]").forEach((b) => {
      b.addEventListener("click", () => {
        if (!egInp) return;
        const q = b.getAttribute("data-eg-q");
        const now = new Date();
        const target = q === "eoy"
          ? new Date(now.getFullYear(), 11, 31)
          : new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(q || 30));
        egInp.value = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
        viewY = target.getFullYear();
        viewM = target.getMonth();
        syncEgDisplay();
        renderEgCal();
        egPanel?.classList.add("hidden");
      });
    });
    const openEditGoalBtn = document.getElementById("edit-goal-btn");
    if (openEditGoalBtn) openEditGoalBtn.addEventListener("click", () => {
      egPanel?.classList.add("hidden");
      setTimeout(syncEgDisplay, 25);
    });
    document.addEventListener("click", (e) => {
      if (egPanel && !egPanel.classList.contains("hidden") && !e.target.closest("#edit-date-cal-panel") && !e.target.closest("#edit-date-display")) {
        egPanel.classList.add("hidden");
      }
    });
  })();

  if (window._dSprint && window._dSprint.active) startDesktopSprintTick();
  document.getElementById("desktop-script-close")?.addEventListener("click", () => {
    dScriptModal?.classList.add("hidden");
  });
  dScriptModal?.addEventListener("click", (e) => {
    if (e.target === dScriptModal) dScriptModal.classList.add("hidden");
  });
  document.getElementById("desktop-script-lead-sel")?.addEventListener("change", () => {
    renderDesktopScriptModal();
  });
  document.querySelectorAll(".desktop-sc-tab").forEach((b) => {
    b.addEventListener("click", () => {
      dScriptTab = b.getAttribute("data-dsc-tab") || "gatekeeper";
      dScriptPick = -1;
      dScriptEditIdx = -1;
      renderDesktopScriptModal();
    });
  });
  document.getElementById("desktop-script-quick-tabs")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-dsc-pick]");
    if (!b) return;
    dScriptPick = Number(b.getAttribute("data-dsc-pick"));
    dScriptEditIdx = -1;
    renderDesktopScriptModal();
  });
  document.getElementById("desktop-script-list")?.addEventListener("click", (e) => {
    if (e.target.closest("[data-dsc-cancel]")) {
      dScriptEditIdx = -1;
      renderDesktopScriptModal();
      return;
    }
    const delBtn = e.target.closest("[data-dsc-del]");
    if (delBtn) {
      const idx = Number(delBtn.getAttribute("data-dsc-del"));
      const data = getDesktopScriptData();
      data[dScriptTab].splice(idx, 1);
      dScriptEditIdx = -1;
      dScriptPick = -1;
      saveDesktopScriptData();
      renderDesktopScriptModal();
      return;
    }
    const saveBtn = e.target.closest("[data-dsc-save]");
    if (saveBtn) {
      const idx = Number(saveBtn.getAttribute("data-dsc-save"));
      const card = saveBtn.closest("[data-dsc-inline]");
      const t = card?.querySelector('[data-dsc-field="title"]');
      const b = card?.querySelector('[data-dsc-field="body"]');
      const data = getDesktopScriptData();
      if (data[dScriptTab][idx]) {
        if (t) data[dScriptTab][idx].title = t.value;
        if (b) data[dScriptTab][idx].body = b.value;
        saveDesktopScriptData();
      }
      dScriptEditIdx = -1;
      renderDesktopScriptModal();
      return;
    }
    const editCard = e.target.closest("[data-dsc-edit]");
    if (editCard) {
      dScriptEditIdx = Number(editCard.getAttribute("data-dsc-edit"));
      renderDesktopScriptModal();
      const ta = document.querySelector(`[data-dsc-inline="${dScriptEditIdx}"] [data-dsc-field="body"]`);
      if (ta) {
        ta.focus();
        try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (_e) {}
      }
    }
  });
  document.getElementById("desktop-script-add")?.addEventListener("click", () => {
    const data = getDesktopScriptData();
    data[dScriptTab].push({ id: `sc_${Date.now()}`, title: "", body: "" });
    dScriptPick = -1;
    dScriptEditIdx = data[dScriptTab].length - 1;
    saveDesktopScriptData();
    renderDesktopScriptModal();
    const inp = document.querySelector(`[data-dsc-inline="${dScriptEditIdx}"] [data-dsc-field="title"]`);
    if (inp) inp.focus();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && dScriptModal && !dScriptModal.classList.contains("hidden")) {
      dScriptModal.classList.add("hidden");
    }
  });
})();
