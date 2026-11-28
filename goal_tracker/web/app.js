(function () {
  const RING_CIRCUMFERENCE = 2 * Math.PI * 50;
  let currentGoalState = null;

  const els = {
    goalTitle: document.getElementById("goal-title"),
    goalSubtitle: document.getElementById("goal-subtitle"),
    statusPill: document.getElementById("status-pill"),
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
    barFill: document.getElementById("bar-fill"),
    kpiRemaining: document.getElementById("kpi-remaining"),
    kpiDay: document.getElementById("kpi-day"),
    kpiWeek: document.getElementById("kpi-week"),
    kpiMonth: document.getElementById("kpi-month"),
    incomeForm: document.getElementById("income-form"),
    amountInput: document.getElementById("amount-input"),
    noteInput: document.getElementById("note-input"),
    setTotalBtn: document.getElementById("set-total-btn"),
    feedbackBanner: document.getElementById("feedback-banner"),
    logCount: document.getElementById("log-count"),
    logList: document.getElementById("log-list"),
    editModal: document.getElementById("edit-modal"),
    openEditBtn: document.getElementById("open-edit-btn"),
    closeModalBtn: document.getElementById("close-modal-btn"),
    cancelModalBtn: document.getElementById("cancel-modal-btn"),
    editGoalForm: document.getElementById("edit-goal-form"),
    editTitle: document.getElementById("edit-title"),
    editAmount: document.getElementById("edit-amount"),
    editDate: document.getElementById("edit-date"),
    modalError: document.getElementById("modal-error"),
  };

  function postAction(payload) {
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.app) {
      window.webkit.messageHandlers.app.postMessage(JSON.stringify(payload));
    }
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

  function renderEntries(entries) {
    const count = entries.length;
    els.logCount.textContent = `${count} update${count === 1 ? "" : "s"}`;

    if (count === 0) {
      els.logList.innerHTML = `
        <div class="empty-state">
          No updates yet. Enter an amount above and click <strong>+ Add Income</strong> to record your first milestone.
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
              <button class="delete-entry-btn" type="button" data-delete-id="${escapeHtml(entry.id)}" title="Remove entry">×</button>
            </div>
          </div>`;
      })
      .join("");
  }

  window.renderAppState = function (payload) {
    currentGoalState = payload;

    els.goalTitle.textContent = payload.title;
    els.goalSubtitle.textContent = payload.target_subtitle;
    els.targetDateBadge.textContent = payload.target_date_badge;

    els.statusPill.textContent = payload.status_label;
    els.statusPill.className = `status-pill status-${payload.status_kind}`;
    els.pulseDot.className = payload.countdown.is_expired ? "pulse-dot stopped" : "pulse-dot";

    els.cdDays.textContent = String(payload.countdown.days).padStart(2, "0");
    els.cdHours.textContent = String(payload.countdown.hours).padStart(2, "0");
    els.cdMinutes.textContent = String(payload.countdown.minutes).padStart(2, "0");
    els.cdSeconds.textContent = String(payload.countdown.seconds).padStart(2, "0");
    els.cdSummary.textContent = payload.countdown.summary_text;

    const pct = payload.metrics.percentage;
    const clampedPct = Math.min(100, Math.max(0, payload.metrics.clamped_fraction * 100));
    els.percentChip.textContent = `${pct.toFixed(1)}%`;
    els.ringPct.textContent = `${Math.round(pct)}%`;
    els.ringFill.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - payload.metrics.clamped_fraction));
    els.barFill.style.width = `${clampedPct.toFixed(2)}%`;

    els.amountMade.textContent = payload.metrics.formatted_current;
    els.amountTargetLine.textContent = `of ${payload.metrics.formatted_target} target`;
    els.kpiRemaining.textContent = payload.metrics.formatted_remaining;
    els.kpiDay.textContent = payload.metrics.formatted_per_day;
    els.kpiWeek.textContent = payload.metrics.formatted_per_week;
    els.kpiMonth.textContent = payload.metrics.formatted_per_month;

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

  // Event listeners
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
  });
})();
