(function () {
  const RING_CIRCUMFERENCE = 2 * Math.PI * 50;
  const BADGE_ICONS = {
    first_dollar: "⚔️",
    five_fig: "💎",
    combo_3: "⚡",
    pct_10: "🚀",
    pct_25: "🛡️",
    pct_50: "🔥",
    pct_75: "👑",
    pct_100: "🏆",
  };

  let currentGoalState = null;
  let displayedMoney = null;
  let soundEnabled = true;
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

  function playSfx(kind) {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = kind === "levelup" ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880.0];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === "levelup" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.075);
        gain.gain.setValueAtTime(0.08, now + idx * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.075);
        osc.stop(now + idx * 0.075 + 0.26);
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
    const colors = ["#34d399", "#22d3ee", "#fde047", "#a855f7", "#fb923c"];
    const count = bigBurst ? 110 : 50;
    const rect = els.addIncomeBtn.getBoundingClientRect();
    const originX = bigBurst ? canvas.width * 0.5 : rect.left + rect.width * 0.5;
    const originY = bigBurst ? canvas.height * 0.35 : rect.top;

    const particles = Array.from({ length: count }, () => ({
      x: originX,
      y: originY,
      vx: (Math.random() - 0.5) * (bigBurst ? 16 : 11),
      vy: (Math.random() - 1.15) * (bigBurst ? 15 : 11),
      size: 5 + Math.random() * 6,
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
        p.vy += 0.35;
        p.alpha -= 0.015;
        p.rot += 0.1;
        if (p.alpha > 0.02) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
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
    el.textContent = `${text} XP!`;
    el.style.left = `${rect.left + rect.width / 2}px`;
    el.style.top = `${rect.top - 10}px`;
    els.xpFloatLayer.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }

  function showCelebration(title, sub) {
    els.celebrationTitle.textContent = title;
    els.celebrationSub.textContent = sub;
    els.celebrationToast.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.celebrationToast.classList.add("hidden");
    }, 3600);
  }

  function animateMoneyCounter(targetVal, formattedFallback) {
    if (displayedMoney === null || displayedMoney === targetVal) {
      displayedMoney = targetVal;
      els.amountMade.textContent = formattedFallback;
      return;
    }
    const startVal = displayedMoney;
    const startTime = performance.now();
    const duration = 520;
    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = startVal + (targetVal - startVal) * eased;
      els.amountMade.textContent =
        val % 1 === 0 || t === 1
          ? t === 1
            ? formattedFallback
            : `$${Math.round(val).toLocaleString("en-US")}`
          : `$${Math.round(val).toLocaleString("en-US")}`;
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
    els.badgesCount.textContent = `${unlockedCount} / ${badges.length} Unlocked`;
    els.badgesGrid.innerHTML = badges
      .map(
        (b) => `
      <div class="badge-card ${b.unlocked ? "unlocked" : ""}" title="${escapeHtml(b.description)}">
        <div class="badge-icon">${BADGE_ICONS[b.id] || "★"}</div>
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
          No loot logged yet. Drop your first income above to earn XP and unlock <strong>First Blood</strong>.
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
    els.rankPill.textContent = gam.rank_name.toUpperCase();
    els.rankXpFill.style.width = `${(gam.rank_progress_fraction * 100).toFixed(1)}%`;
    els.rankNextLabel.textContent = gam.next_rank_name
      ? `Next: ${gam.next_rank_name} (${gam.formatted_to_next} away)`
      : "MAX RANK UNLOCKED!";

    els.streakCount.textContent = `${gam.streak_days}d Streak`;
    els.comboCount.textContent = `${gam.total_logs} Log${gam.total_logs === 1 ? "" : "s"}`;

    els.statusPill.textContent = payload.status_label;
    els.statusPill.className = `status-pill status-${payload.status_kind}`;
    els.pulseDot.className = payload.countdown.is_expired ? "pulse-dot stopped" : "pulse-dot";

    const delta = gam.pace_delta_pct;
    els.paceBattleChip.textContent =
      delta >= 0 ? `YOU VS CLOCK: +${delta.toFixed(1)}% AHEAD` : `YOU VS CLOCK: ${delta.toFixed(1)}% BEHIND`;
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
    els.amountTargetLine.textContent = `of ${payload.metrics.formatted_target} boss target`;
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
        playSfx(big ? "levelup" : "coin");
      }

      if (result.leveled_up) {
        showCelebration(`RANK UP • LEVEL ${result.new_level}`, `Promoted to ${result.new_rank}!`);
      } else if (result.unlocked_badges && result.unlocked_badges.length > 0) {
        showCelebration("TROPHY UNLOCKED!", result.unlocked_badges.join(" • "));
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
    els.soundIcon.textContent = soundEnabled ? "🔊" : "🔇";
    els.soundLabel.textContent = soundEnabled ? "SFX On" : "Muted";
  });

  els.incomeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    hideFeedback();
    postAction({
      action: "add_income",
      amount: els.amountInput.value,
      note: els.noteInput.value,
    });
  });

  els.setTotalBtn.addEventListener("click", () => {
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
