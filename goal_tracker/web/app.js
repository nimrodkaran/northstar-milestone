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
    headerCountdownStats: document.getElementById("header-countdown-stats"),
    navCountdownBtn: document.getElementById("nav-countdown-btn"),
    navHabitsBtn: document.getElementById("nav-habits-btn"),
    navHabitsBadge: document.getElementById("nav-habits-badge"),
    pageCountdown: document.getElementById("page-countdown"),
    pageHabits: document.getElementById("page-habits"),
    focusAddHabitBtn: document.getElementById("focus-add-habit-btn"),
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
    corrScopeChip: document.getElementById("corr-scope-chip"),
    corrHeadline: document.getElementById("corr-headline"),
    corrDetail: document.getElementById("corr-detail"),
    corrHighAvg: document.getElementById("corr-high-avg"),
    corrLowAvg: document.getElementById("corr-low-avg"),
    corrWeeksList: document.getElementById("corr-weeks-list"),
    habitRevenueCheck: document.getElementById("habit-revenue-check"),
    habitEditRevenueCheck: document.getElementById("habit-edit-revenue-check"),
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
    statusPill: document.getElementById("status-pill"),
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
      els.amountMade.textContent =
        t === 1 ? formattedFallback : `$${Math.round(val).toLocaleString("en-US")}`;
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
    activePage = page === "habits" ? "habits" : "countdown";
    const isHabits = activePage === "habits";

    els.navCountdownBtn.classList.toggle("active", !isHabits);
    els.navHabitsBtn.classList.toggle("active", isHabits);
    els.pageCountdown.classList.toggle("hidden", isHabits);
    els.pageHabits.classList.toggle("hidden", !isHabits);

    els.headerCountdownMeta.classList.toggle("hidden", isHabits);
    els.headerHabitsMeta.classList.toggle("hidden", !isHabits);
    els.headerCountdownStats.classList.toggle("hidden", isHabits);
    els.openEditBtn.classList.toggle("hidden", isHabits);
    els.focusAddHabitBtn.classList.toggle("hidden", !isHabits);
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
                        ${h.revenue_linked ? '<span class="habit-tag rev-tag">$1M Linked</span>' : ""}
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

  function renderCorrelation(corr) {
    if (!corr) return;
    els.corrScopeChip.textContent = corr.scope_label;
    els.corrHeadline.textContent = corr.headline;
    els.corrDetail.textContent = corr.detail;
    els.corrHighAvg.textContent = corr.formatted_high_avg;
    els.corrLowAvg.textContent = corr.formatted_low_avg;

    if (!corr.recent_weeks || corr.recent_weeks.length === 0) {
      els.corrWeeksList.innerHTML = "";
      return;
    }

    els.corrWeeksList.innerHTML = corr.recent_weeks
      .map(
        (w) => `
      <div class="corr-week-row">
        <span class="corr-week-lbl">${escapeHtml(w.label)}</span>
        <div class="corr-bar-track"><div class="corr-bar-fill ${w.is_high ? "high" : ""}" style="width:${Math.min(100, Math.max(0, w.habit_pct))}%"></div></div>
        <span class="corr-week-pct">${Math.round(w.habit_pct)}%</span>
        <span class="corr-week-inc">${escapeHtml(w.formatted_income)}</span>
      </div>`
      )
      .join("");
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
    els.habitEditRevenueCheck.checked = Boolean(habit.revenue_linked);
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

    els.statusPill.textContent = payload.status_label;
    els.statusPill.className = `status-pill status-${payload.status_kind}`;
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

    const pct = payload.metrics.percentage;
    els.percentChip.textContent = `${pct.toFixed(1)}%`;
    els.ringPct.textContent = `${Math.round(pct)}%`;
    els.ringFill.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - payload.metrics.clamped_fraction));

    animateMoneyCounter(payload.metrics.current_total, payload.metrics.formatted_current);
    els.amountTargetLine.textContent = `of ${payload.metrics.formatted_target} target`;
    renderPowerCells(payload.metrics.clamped_fraction);

    els.kpiRemaining.textContent = payload.metrics.formatted_remaining;
    els.kpiDay.textContent = payload.metrics.formatted_per_day;
    els.kpiWeek.textContent = payload.metrics.formatted_per_week;
    els.kpiMonth.textContent = payload.metrics.formatted_per_month;

    els.monthQuotaPct.textContent = `${payload.metrics.month_pct.toFixed(1)}%`;
    els.monthEarnedVal.textContent = payload.metrics.formatted_month_earned;
    els.monthQuotaVal.textContent = `/ ${payload.metrics.formatted_month_quota}`;
    els.monthQuotaFill.style.width = `${Math.min(100, Math.max(0, payload.metrics.month_pct))}%`;

    const projStatus = payload.metrics.projection_status || "none";
    const statusLabels = { ahead: "On pace", behind: "Needs lift", reached: "Complete", none: "No pace" };
    els.projStatusTag.textContent = statusLabels[projStatus] || "No pace";
    els.projStatusTag.className = `trajectory-badge ${projStatus}`;
    els.projDateVal.textContent = payload.metrics.projected_date_label;
    els.projSubtext.textContent = payload.metrics.projected_subtext;

    renderBadges(gam.badges);
    renderEntries(payload.entries);
    renderRoadmap(payload.roadmap);
    renderRecap();
    renderHabits(payload.habits);
    renderCorrelation(payload.habit_correlation);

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
          els.habitRevenueCheck.checked = false;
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
    }
    if (event.altKey && event.key === "1") {
      event.preventDefault();
      switchPage("countdown");
    }
    if (event.altKey && event.key === "2") {
      event.preventDefault();
      switchPage("habits");
    }
  });

  els.navCountdownBtn.addEventListener("click", () => switchPage("countdown"));
  els.navHabitsBtn.addEventListener("click", () => switchPage("habits"));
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
      revenue_linked: els.habitRevenueCheck.checked,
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
      revenue_linked: els.habitEditRevenueCheck.checked,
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
})();
