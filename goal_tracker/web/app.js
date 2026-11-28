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

  const SOUND_ON_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
  const SOUND_OFF_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

  let currentGoalState = null;
  let displayedMoney = null;
  let soundEnabled = true;
  let audioCtx = null;
  let toastTimer = null;
  let lastEntriesSignature = null;
  let lastBadgesSignature = null;
  let lastRankColor = null;
  let targetEpochMs = null;
  let wasExpired = false;
  let lastClock = { d: "", h: "", m: "", s: "" };
  let clearConfirmTimer = null;
  let clearConfirmArmed = false;

  const els = {
    goalTitle: document.getElementById("goal-title"),
    goalSubtitle: document.getElementById("goal-subtitle"),
    rankLevel: document.getElementById("rank-level"),
    rankPill: document.getElementById("rank-pill"),
    rankXpFill: document.getElementById("rank-xp-fill"),
    rankNextLabel: document.getElementById("rank-next-label"),
    streakCount: document.getElementById("streak-count"),
    comboCount: document.getElementById("combo-count"),
    soundToggleBtn: document.getElementById("sound-toggle-btn"),
    soundIcon: document.getElementById("sound-icon"),
    soundLabel: document.getElementById("sound-label"),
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

    els.streakCount.textContent = `${gam.streak_days}d streak`;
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

    renderBadges(gam.badges);
    renderEntries(payload.entries);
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

    if (result.ok) {
      if (result.clear_inputs) {
        els.amountInput.value = "";
        els.noteInput.value = "";
      }
      showFeedback(result.message, false);

      if (result.celebrate) {
        spawnXpFloat(result.delta_formatted);
        const big = Boolean(result.leveled_up || (result.unlocked_badges && result.unlocked_badges.length > 0));
        launchConfetti(big);
        playKaching(big);
      }

      if (result.leveled_up) {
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

  els.soundToggleBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    els.soundIcon.innerHTML = soundEnabled ? SOUND_ON_SVG : SOUND_OFF_SVG;
    els.soundLabel.textContent = soundEnabled ? "Audio On" : "Muted";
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
    if (event.key === "Escape" && !els.editModal.classList.contains("hidden")) {
      closeModal();
    }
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
