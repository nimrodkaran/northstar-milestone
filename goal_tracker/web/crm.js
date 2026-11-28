(function () {
  let crmDash = null;
  let activeSubTab = "overview";
  let pipelineViewMode = "kanban"; // "kanban" or "table"
  let editingProspectId = null;
  let detailProspectId = null;
  let wonProspectId = null;
  let selectedIds = new Set();
  let lastCsvPreview = null;
  let armedDeleteId = null;
  let armedDeleteTimer = null;

  // Client-side filter/sort state for All Prospects
  const filters = {
    search: "",
    country: "",
    industry: "",
    stage: "",
    channel: "",
    priority: "",
    status: "",
    followup: "",
    dateAdded: "",
    sort: "newest",
  };

  const $ = (id) => document.getElementById(id);

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function post(payload) {
    if (window.postBridgeAction) window.postBridgeAction(payload);
  }

  function showFeedback(msg, isError) {
    const el = $("crm-inline-feedback");
    if (!el) return;
    if (!msg) {
      el.className = "feedback hidden";
      return;
    }
    el.textContent = msg;
    el.className = `feedback ${isError ? "feedback-error" : "feedback-ok"}`;
  }

  function fillSelect(sel, options, selected, includeAllLabel = "") {
    if (!sel) return;
    const items = includeAllLabel ? [`<option value="">${esc(includeAllLabel)}</option>`] : [];
    (options || []).forEach((opt) => {
      items.push(`<option value="${esc(opt)}" ${opt === selected ? "selected" : ""}>${esc(opt)}</option>`);
    });
    sel.innerHTML = items.join("");
  }

  function getFilteredProspects() {
    if (!crmDash) return [];
    const q = filters.search.trim().toLowerCase();
    const today = crmDash.today_str;
    let list = (crmDash.prospects || []).filter((p) => {
      if (q) {
        const hay = `${p.company_name} ${p.contact_name} ${p.email} ${p.website_url} ${p.country} ${p.industry} ${(p.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.country && (p.country || "").toLowerCase() !== filters.country.toLowerCase()) return false;
      if (filters.industry && (p.industry || "").toLowerCase() !== filters.industry.toLowerCase()) return false;
      if (filters.stage && p.pipeline_stage !== filters.stage) return false;
      if (filters.channel && p.assigned_channel !== filters.channel && p.prospect_source !== filters.channel) return false;
      if (filters.priority && p.priority !== filters.priority) return false;
      if (filters.status && p.lead_status !== filters.status) return false;
      if (filters.dateAdded && p.date_added !== filters.dateAdded) return false;
      if (filters.followup) {
        if (filters.followup === "overdue" && !(p.next_followup_date && p.next_followup_date < today)) return false;
        if (filters.followup === "due_today" && p.next_followup_date !== today) return false;
        if (filters.followup === "upcoming" && !(p.next_followup_date && p.next_followup_date > today)) return false;
        if (filters.followup === "none" && p.next_followup_date) return false;
      }
      return true;
    });

    const prioRank = { High: 0, Medium: 1, Low: 2 };
    list = list.slice();
    if (filters.sort === "oldest") {
      list.sort((a, b) => (a.date_added || "").localeCompare(b.date_added || ""));
    } else if (filters.sort === "priority") {
      list.sort((a, b) => (prioRank[a.priority] ?? 9) - (prioRank[b.priority] ?? 9));
    } else if (filters.sort === "followup") {
      list.sort((a, b) => (a.next_followup_date || "9999-99-99").localeCompare(b.next_followup_date || "9999-99-99"));
    } else {
      list.sort((a, b) => (b.date_added || "").localeCompare(a.date_added || ""));
    }
    return list;
  }

  function renderSvgBarChart(rows, labelKey, valKey, color = "#e2b468", suffix = "") {
    if (!rows || rows.length === 0) return '<div class="empty-state">No data in this range yet.</div>';
    const w = 520;
    const h = 150;
    const padL = 34;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(1, ...rows.map((r) => Number(r[valKey] || 0)));
    const barW = Math.max(10, Math.min(34, plotW / rows.length - 6));

    const bars = rows
      .map((r, i) => {
        const val = Number(r[valKey] || 0);
        const bh = (val / maxV) * plotH;
        const x = padL + (i + 0.5) * (plotW / rows.length) - barW / 2;
        const y = padT + plotH - bh;
        return `
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${color}">
            <title>${esc(r[labelKey])}: ${val}${suffix}</title>
          </rect>
          <text x="${(x + barW / 2).toFixed(1)}" y="${h - 7}" text-anchor="middle" fill="#8a867c" font-size="9" font-family="monospace">${esc(String(r[labelKey]).slice(0, 7))}</text>`;
      })
      .join("");

    return `
      <svg class="nw-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="rgba(255,255,255,0.12)" />
        <text x="${padL - 5}" y="${padT + 6}" text-anchor="end" fill="#8a867c" font-size="9" font-family="monospace">${maxV}${suffix}</text>
        <text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" fill="#8a867c" font-size="9" font-family="monospace">0</text>
        ${bars}
      </svg>`;
  }

  function renderSvgDualLineChart(rows, keyA, keyB, labelA, labelB, colorA = "#e2b468", colorB = "#34d399") {
    if (!rows || rows.length === 0) return '<div class="empty-state">No trend data yet.</div>';
    const w = 520;
    const h = 150;
    const padL = 34;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(1, ...rows.flatMap((r) => [Number(r[keyA] || 0), Number(r[keyB] || 0)]));
    const xFor = (i) => (rows.length === 1 ? padL + plotW / 2 : padL + (i / (rows.length - 1)) * plotW);
    const yFor = (v) => padT + ((maxV - v) / maxV) * plotH;
    const pts = (k) => rows.map((r, i) => `${xFor(i).toFixed(1)},${yFor(Number(r[k] || 0)).toFixed(1)}`).join(" ");
    const xLbls = rows
      .map((r, i) => (rows.length > 8 && i % 2 === 1 ? "" : `<text x="${xFor(i).toFixed(1)}" y="${h - 7}" text-anchor="middle" fill="#8a867c" font-size="9" font-family="monospace">${esc(r.label)}</text>`))
      .join("");

    return `
      <svg class="nw-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="rgba(255,255,255,0.12)" />
        <text x="${padL - 5}" y="${padT + 6}" text-anchor="end" fill="#8a867c" font-size="9" font-family="monospace">${maxV}</text>
        <text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" fill="#8a867c" font-size="9" font-family="monospace">0</text>
        ${rows.length >= 2 ? `<polyline fill="none" stroke="${colorA}" stroke-width="2.2" points="${pts(keyA)}" />` : ""}
        ${rows.length >= 2 ? `<polyline fill="none" stroke="${colorB}" stroke-width="2.2" points="${pts(keyB)}" />` : ""}
        ${xLbls}
      </svg>
      <div class="nw-chart-legend">
        <span class="nw-legend-item"><span class="nw-legend-dot" style="background:${colorA}"></span>${esc(labelA)}</span>
        <span class="nw-legend-item"><span class="nw-legend-dot" style="background:${colorB}"></span>${esc(labelB)}</span>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Tab Renderers (All 10 Requested Sections)
  // ---------------------------------------------------------------------------

  function renderOverviewTab() {
    const k = crmDash.kpis;
    const rem = crmDash.followups.reminders;
    const daily = crmDash.daily_execution;
    const maxStageCount = Math.max(1, ...(crmDash.funnel_stages || []).map((s) => s.count));

    const rangePills = [
      ["today", "Today"],
      ["last_7", "Last 7 Days"],
      ["last_30", "Last 30 Days"],
      ["this_month", "This Month"],
      ["last_month", "Last Month"],
      ["all_time", "All Time"],
      ["custom", "Custom"],
    ]
      .map(
        ([key, lbl]) =>
          `<button type="button" class="crm-pill-btn ${crmDash.date_range === key ? "active" : ""}" data-crm-range="${key}">${lbl}</button>`
      )
      .join("");

    const reminderAlerts = [];
    if (rem.overdue_count > 0) reminderAlerts.push(`<span class="pill-tag warn">${rem.overdue_count} Overdue Follow-ups</span>`);
    if (rem.due_today_count > 0) reminderAlerts.push(`<span class="pill-tag">${rem.due_today_count} Due Today</span>`);
    if (rem.upcoming_calls.length > 0) reminderAlerts.push(`<span class="pill-tag">${rem.upcoming_calls.length} Scheduled Calls</span>`);
    if (rem.closing_soon.length > 0) reminderAlerts.push(`<span class="pill-tag">${rem.closing_soon.length} Closing Within 7d</span>`);
    if (rem.stale_count > 0) reminderAlerts.push(`<span class="pill-tag warn">${rem.stale_count} Stale Prospects (${crmDash.daily_targets.stale_days}d+ idle)</span>`);

    return `
      <section class="card">
        <div class="crm-filter-bar">
          <div class="crm-pill-group">${rangePills}</div>
          ${
            crmDash.date_range === "custom"
              ? `<div class="crm-pill-group">
                   <input id="crm-custom-start" type="date" value="${esc(crmDash.custom_start)}" />
                   <input id="crm-custom-end" type="date" value="${esc(crmDash.custom_end)}" />
                   <button id="crm-apply-custom-btn" type="button" class="btn-mini">Apply</button>
                 </div>`
              : `<span class="pill-tag">${esc(crmDash.range_label)}</span>`
          }
        </div>
        ${reminderAlerts.length > 0 ? `<div class="crm-pill-group" style="margin-top:10px">${reminderAlerts.join("")} <button type="button" class="btn-subtle" data-crm-goto="followups">Open Follow-ups →</button></div>` : ""}
      </section>

      <section class="crm-kpi-grid">
        <div class="kpi-tile"><div class="kpi-label">TOTAL PROSPECTS</div><div class="kpi-value">${k.total_prospects}</div></div>
        <div class="kpi-tile"><div class="kpi-label">QUALIFIED</div><div class="kpi-value">${k.qualified_prospects}</div></div>
        <div class="kpi-tile"><div class="kpi-label">CONTACTED</div><div class="kpi-value">${k.prospects_contacted}</div></div>
        <div class="kpi-tile"><div class="kpi-label">TOTAL REPLIES</div><div class="kpi-value">${k.total_replies}</div></div>
        <div class="kpi-tile"><div class="kpi-label">POSITIVE REPLIES</div><div class="kpi-value">${k.positive_replies}</div></div>
        <div class="kpi-tile"><div class="kpi-label">CALLS BOOKED</div><div class="kpi-value">${k.calls_booked}</div></div>
        <div class="kpi-tile"><div class="kpi-label">PROPOSALS SENT</div><div class="kpi-value">${k.proposals_sent}</div></div>
        <div class="kpi-tile"><div class="kpi-label">CLIENTS WON</div><div class="kpi-value" style="color:var(--sage)">${k.clients_won}</div></div>
        <div class="kpi-tile"><div class="kpi-label">CLIENTS LOST</div><div class="kpi-value" style="color:#fca5a5">${k.clients_lost}</div></div>
        <div class="kpi-tile"><div class="kpi-label">PAYING / PILOT</div><div class="kpi-value">${k.paying_clients} / ${k.free_pilot_clients}</div></div>
        <div class="kpi-tile"><div class="kpi-label">POTENTIAL VALUE</div><div class="kpi-value">${esc(k.formatted_potential_value)}</div></div>
        <div class="kpi-tile"><div class="kpi-label">CLOSED VALUE</div><div class="kpi-value" style="color:var(--sage)">${esc(k.formatted_closed_value)}</div></div>
      </section>

      <section class="card">
        <div class="panel-header">
          <span class="eyebrow">DAILY EXECUTION (${esc(daily.date)})</span>
          <div class="crm-pill-group">
            <span class="pill-tag">${daily.overall_pct.toFixed(0)}% avg</span>
            <button type="button" class="btn-mini" data-crm-comm="1">+1 Community</button>
          </div>
        </div>
        <div class="crm-exec-grid">
          ${daily.rows
            .map(
              (r) => `
                <div class="crm-exec-card">
                  <div class="crm-exec-top">
                    <span>${esc(r.label)}</span>
                    <span class="crm-exec-nums">${r.actual} / ${r.target}</span>
                  </div>
                  <div class="trajectory-bar-track">
                    <div class="trajectory-bar-fill" style="width:${r.pct}%; background:${r.pct >= 100 ? "var(--sage)" : "var(--gold)"}"></div>
                  </div>
                  <div class="nw-item-meta">${r.remaining} remaining · ${r.pct.toFixed(0)}%${r.manual ? " (manual)" : " (auto)"}</div>
                </div>`
            )
            .join("")}
        </div>
      </section>

      <section class="crm-two-col">
        <article class="card">
          <div class="panel-header">
            <span class="eyebrow">SALES FUNNEL (CLICK STAGE TO FILTER)</span>
            <span class="pill-tag">13 Stages</span>
          </div>
          <div class="crm-funnel-list">
            ${(crmDash.funnel_stages || [])
              .map((s) => {
                const barW = maxStageCount > 0 ? Math.max(s.count > 0 ? 4 : 0, (s.count / maxStageCount) * 100) : 0;
                const fill = s.stage === "Won" ? "var(--sage)" : s.is_terminal ? "#fca5a5" : "var(--gold)";
                return `
                  <button type="button" class="crm-funnel-row" data-crm-funnel-stage="${esc(s.stage)}">
                    <span class="crm-funnel-name">${esc(s.stage)}</span>
                    <div class="trajectory-bar-track"><div class="trajectory-bar-fill" style="width:${barW}%;background:${fill}"></div></div>
                    <span class="crm-funnel-val">${s.count} (${s.pct_of_total.toFixed(0)}%)</span>
                  </button>`;
              })
              .join("")}
          </div>
        </article>

        <article class="card">
          <div class="panel-header">
            <span class="eyebrow">FUNNEL HEALTH &amp; BOTTLENECKS</span>
            <span class="pill-tag">Diagnostic</span>
          </div>
          <div class="crm-bottleneck-list">
            ${(crmDash.bottlenecks || [])
              .map(
                (b) => `
                  <div class="crm-bn-card ${esc(b.severity)}">
                    <div class="crm-bn-head">
                      <span>${esc(b.title)}</span>
                      <span class="crm-bn-metric">${esc(b.metric)}</span>
                    </div>
                    <div class="crm-bn-desc">${esc(b.diagnosis)}</div>
                  </div>`
              )
              .join("")}
          </div>
        </article>
      </section>
    `;
  }

  function renderProspectsTab() {
    const filtered = getFilteredProspects();
    const countries = [...new Set((crmDash.prospects || []).map((p) => p.country).filter(Boolean))].sort();
    const industries = [...new Set((crmDash.prospects || []).map((p) => p.industry).filter(Boolean))].sort();

    return `
      <section class="card">
        <div class="crm-filter-bar" style="gap:8px">
          <input id="crm-search-input" type="text" placeholder="Search brand, contact, email, domain, tag…" value="${esc(filters.search)}" style="min-width:220px;flex:1" />
          <select id="crm-flt-stage" class="crm-select"></select>
          <select id="crm-flt-channel" class="crm-select"></select>
          <select id="crm-flt-priority" class="crm-select"></select>
          <select id="crm-flt-status" class="crm-select"></select>
          <select id="crm-flt-country" class="crm-select"></select>
          <select id="crm-flt-industry" class="crm-select"></select>
          <select id="crm-flt-followup" class="crm-select">
            <option value="">All Follow-ups</option>
            <option value="overdue" ${filters.followup === "overdue" ? "selected" : ""}>Overdue</option>
            <option value="due_today" ${filters.followup === "due_today" ? "selected" : ""}>Due Today</option>
            <option value="upcoming" ${filters.followup === "upcoming" ? "selected" : ""}>Upcoming</option>
            <option value="none" ${filters.followup === "none" ? "selected" : ""}>None Scheduled</option>
          </select>
          <select id="crm-flt-sort" class="crm-select">
            <option value="newest" ${filters.sort === "newest" ? "selected" : ""}>Sort: Newest</option>
            <option value="oldest" ${filters.sort === "oldest" ? "selected" : ""}>Sort: Oldest</option>
            <option value="priority" ${filters.sort === "priority" ? "selected" : ""}>Sort: Highest Priority</option>
            <option value="followup" ${filters.sort === "followup" ? "selected" : ""}>Sort: Next Follow-up</option>
          </select>
          <button id="crm-clear-filters-btn" type="button" class="btn-subtle">Reset</button>
          <button id="crm-export-csv-btn" type="button" class="btn btn-secondary">Export Filtered CSV</button>
        </div>

        ${
          selectedIds.size > 0
            ? `<div class="crm-filter-bar" style="margin-top:10px;padding:8px 10px;border-radius:8px;background:var(--gold-soft);border:1px solid var(--gold-border)">
                 <span><strong>${selectedIds.size}</strong> selected</span>
                 <div class="crm-pill-group">
                   <select id="crm-bulk-stage" class="crm-select"></select>
                   <button id="crm-bulk-stage-btn" type="button" class="btn-mini">Move Stage</button>
                   <button id="crm-bulk-del-btn" type="button" class="delete-entry-btn">Delete Selected</button>
                 </div>
               </div>`
            : ""
        }
      </section>

      <section class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th><input id="crm-select-all" type="checkbox" ${filtered.length > 0 && filtered.every((p) => selectedIds.has(p.id)) ? "checked" : ""} /></th>
              <th>Brand</th>
              <th>Contact</th>
              <th>Country / Niche</th>
              <th>Stage</th>
              <th>Channel</th>
              <th>Priority</th>
              <th>Est. Value</th>
              <th>Follow-up</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? '<tr><td colspan="10"><div class="empty-state">No prospects match current filters. Click "+ Add Prospect" or "CSV Import" above.</div></td></tr>'
                : filtered
                    .map(
                      (p) => `
                        <tr>
                          <td><input type="checkbox" data-crm-sel="${esc(p.id)}" ${selectedIds.has(p.id) ? "checked" : ""} /></td>
                          <td>
                            <button type="button" class="btn-subtle" data-crm-open="${esc(p.id)}" style="font-weight:700;padding:2px 6px">${esc(p.company_name)}</button>
                            <div class="nw-item-meta">${esc(p.website_url || p.ecommerce_platform)}</div>
                          </td>
                          <td>${esc(p.contact_name || "—")}<div class="nw-item-meta">${esc(p.email || p.instagram || "")}</div></td>
                          <td>${esc(p.country || "—")}<div class="nw-item-meta">${esc(p.industry || "—")}</div></td>
                          <td><span class="pill-tag">${esc(p.pipeline_stage)}</span></td>
                          <td>${esc(p.assigned_channel)}</td>
                          <td class="crm-priority-${esc(p.priority)}">${esc(p.priority)}</td>
                          <td style="font-family:var(--font-mono)">${esc(p.formatted_deal_value)}</td>
                          <td style="font-family:var(--font-mono)">${esc(p.next_followup_date || "—")}</td>
                          <td>
                            <div class="crm-pill-group">
                              <button type="button" class="btn-mini" data-crm-edit="${esc(p.id)}">Edit</button>
                              ${p.pipeline_stage !== "Won" ? `<button type="button" class="btn-mini" data-crm-won="${esc(p.id)}">Won</button>` : ""}
                              <button type="button" class="delete-entry-btn" data-crm-del="${esc(p.id)}">${armedDeleteId === p.id ? "Confirm?" : "Del"}</button>
                            </div>
                          </td>
                        </tr>`
                    )
                    .join("")
            }
          </tbody>
        </table>
      </section>
    `;
  }

  function renderPipelineTab() {
    const prospects = crmDash.prospects || [];
    const headerBar = `
      <div class="crm-filter-bar">
        <span class="pill-tag">${prospects.length} prospects across ${crmDash.stages.length} stages</span>
        <div class="crm-pill-group">
          <button type="button" class="crm-pill-btn ${pipelineViewMode === "kanban" ? "active" : ""}" data-crm-pview="kanban">Kanban Board</button>
          <button type="button" class="crm-pill-btn ${pipelineViewMode === "table" ? "active" : ""}" data-crm-pview="table">Compact Table</button>
        </div>
      </div>`;

    if (pipelineViewMode === "table") {
      return (
        headerBar +
        `<div class="crm-table-wrap"><table class="crm-table">
          <thead><tr><th>Brand</th><th>Stage</th><th>Move To</th><th>Channel</th><th>Priority</th><th>Deal Value</th><th>Follow-up</th></tr></thead>
          <tbody>
            ${prospects
              .map(
                (p) => `<tr>
                  <td><button type="button" class="btn-subtle" data-crm-open="${esc(p.id)}">${esc(p.company_name)}</button></td>
                  <td><span class="pill-tag">${esc(p.pipeline_stage)}</span></td>
                  <td><select class="crm-select" data-crm-stage-move="${esc(p.id)}">${crmDash.stages.map((st) => `<option value="${esc(st)}" ${st === p.pipeline_stage ? "selected" : ""}>${esc(st)}</option>`).join("")}</select></td>
                  <td>${esc(p.assigned_channel)}</td>
                  <td class="crm-priority-${esc(p.priority)}">${esc(p.priority)}</td>
                  <td style="font-family:var(--font-mono)">${esc(p.formatted_deal_value)}</td>
                  <td style="font-family:var(--font-mono)">${esc(p.next_followup_date || "—")}</td>
                </tr>`
              )
              .join("")}
          </tbody></table></div>`
      );
    }

    return (
      headerBar +
      `<div class="crm-kanban-wrap">
        ${crmDash.stages
          .map((stage) => {
            const items = prospects.filter((p) => p.pipeline_stage === stage);
            return `
              <div class="crm-kanban-col" data-crm-drop-stage="${esc(stage)}">
                <div class="crm-kanban-head">
                  <span>${esc(stage)}</span>
                  <span class="pill-tag">${items.length}</span>
                </div>
                <div class="crm-kanban-cards">
                  ${items
                    .map(
                      (p) => `
                        <div class="crm-kcard" draggable="true" data-crm-drag-id="${esc(p.id)}" data-crm-open="${esc(p.id)}">
                          <div class="crm-kcard-title">${esc(p.company_name)}</div>
                          <div class="crm-kcard-meta">${esc(p.country || "Global")} · ${esc(p.industry || "DTC")} · ${esc(p.assigned_channel)}</div>
                          <div class="crm-kcard-foot">
                            <span class="crm-priority-${esc(p.priority)}">${esc(p.priority)}</span>
                            <span>${esc(p.formatted_deal_value)}</span>
                          </div>
                          <div class="nw-item-meta">Last: ${esc(p.date_last_contacted || "—")} · Next: ${esc(p.next_followup_date || "—")}</div>
                        </div>`
                    )
                    .join("")}
                </div>
              </div>`;
          })
          .join("")}
      </div>`
    );
  }

  function renderFollowupsTab() {
    const fu = crmDash.followups;
    const renderGroup = (title, items, cls) => `
      <section class="card crm-fu-section">
        <div class="panel-header">
          <span class="eyebrow">${esc(title)}</span>
          <span class="pill-tag ${cls === "overdue" ? "warn" : ""}">${items.length}</span>
        </div>
        ${
          items.length === 0
            ? '<div class="empty-state">No follow-ups in this bucket.</div>'
            : items
                .map(
                  (f) => `
                    <div class="crm-fu-card ${cls}">
                      <div>
                        <div style="font-weight:700">${esc(f.company_name)} <span class="pill-tag">${esc(f.pipeline_stage)}</span></div>
                        <div class="nw-item-meta">${esc(f.contact_name)} · ${esc(f.channel)} · Due: ${esc(f.followup_date)} · Last: ${esc(f.last_interaction)}</div>
                        <div class="nw-item-desc">Next: ${esc(f.next_action)}${f.notes ? ` — ${esc(f.notes)}` : ""}</div>
                      </div>
                      <div class="crm-fu-actions">
                        <input type="date" class="crm-select" data-crm-fu-nextdate="${esc(f.prospect_id)}" title="Optional next follow-up date" />
                        <button type="button" class="btn btn-primary" style="height:30px;font-size:0.74rem" data-crm-fu-done="${esc(f.prospect_id)}">Mark Completed</button>
                        <button type="button" class="btn-mini" data-crm-fu-resched="${esc(f.prospect_id)}">Reschedule</button>
                        <button type="button" class="btn-mini" data-crm-open="${esc(f.prospect_id)}">Open Profile</button>
                      </div>
                    </div>`
                )
                .join("")
        }
      </section>`;

    return (
      renderGroup("OVERDUE FOLLOW-UPS", fu.overdue, "overdue") +
      renderGroup("DUE TODAY", fu.due_today, "due-today") +
      renderGroup("UPCOMING FOLLOW-UPS", fu.upcoming, "")
    );
  }

  function renderActivityTab() {
    const prospects = crmDash.prospects || [];
    const acts = crmDash.activities || [];
    return `
      <section class="card">
        <div class="panel-header">
          <span class="eyebrow">RECORD OUTREACH ACTIVITY</span>
          <span class="pill-tag">Immutable History</span>
        </div>
        <form id="crm-quick-act-form" class="crm-form-grid" novalidate>
          <div class="field-group">
            <label for="crm-act-prospect">Prospect *</label>
            <input id="crm-act-prospect" type="text" list="crm-act-prospect-list" placeholder="${prospects.length ? "Type or pick a prospect…" : "Add a prospect first (+ Add Prospect)"}" autocomplete="off" />
            <datalist id="crm-act-prospect-list">
              ${prospects.map((p) => `<option value="${esc(p.company_name)}">${esc(p.pipeline_stage)}</option>`).join("")}
            </datalist>
          </div>
          <div class="field-group">
            <label for="crm-act-type">Activity Type</label>
            <select id="crm-act-type" class="crm-select">${crmDash.activity_types.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")}</select>
          </div>
          <div class="field-group">
            <label for="crm-act-channel">Channel</label>
            <select id="crm-act-channel" class="crm-select">${crmDash.channels.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>
          </div>
          <div class="field-group">
            <label for="crm-act-outcome">Outcome</label>
            <select id="crm-act-outcome" class="crm-select">${crmDash.outcomes.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("")}</select>
          </div>
          <div class="field-group"><label for="crm-act-nextact">Next Action</label><input id="crm-act-nextact" type="text" placeholder="e.g. Send follow-up #2" /></div>
          <div class="field-group"><label for="crm-act-nextdate">Next Follow-up Date</label><input id="crm-act-nextdate" type="date" /></div>
          <div class="field-group">
            <label for="crm-act-newstage">Update Stage (optional)</label>
            <select id="crm-act-newstage" class="crm-select"><option value="">Keep current stage</option>${crmDash.stages.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}</select>
          </div>
          <div class="field-group"><label for="crm-act-notes">Message / Conversation Notes</label><input id="crm-act-notes" type="text" placeholder="Summary of DM / email / call…" /></div>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end">
            <button type="submit" class="btn btn-primary" ${prospects.length === 0 ? "disabled" : ""}>Log Activity</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="panel-header">
          <span class="eyebrow">CHRONOLOGICAL OUTREACH TIMELINE</span>
          <span class="pill-tag">${acts.length} recorded</span>
        </div>
        ${
          acts.length === 0
            ? '<div class="empty-state">No outreach activities logged yet.</div>'
            : `<div class="crm-bottleneck-list">${acts
                .slice(0, 80)
                .map(
                  (a) => `
                    <div class="crm-timeline-item">
                      <div class="crm-bn-head">
                        <span>${esc(a.company_name)} · ${esc(a.activity_type)} (${esc(a.channel)})</span>
                        <span class="nw-item-meta">${esc(a.timestamp.replace("T", " ").slice(0, 16))} · ${esc(a.outcome)}</span>
                      </div>
                      ${a.notes ? `<div class="nw-item-desc">${esc(a.notes)}</div>` : ""}
                      ${a.next_action || a.next_followup_date ? `<div class="nw-item-meta">Next: ${esc(a.next_action || "Follow up")} ${a.next_followup_date ? `on ${esc(a.next_followup_date)}` : ""}</div>` : ""}
                    </div>`
                )
                .join("")}</div>`
        }
      </section>
    `;
  }

  function renderAnalyticsTab() {
    const rates = Object.values(crmDash.rates || {});
    const trends = crmDash.trends || [];
    const gran = crmDash.trend_granularity || "weekly";

    return `
      <section class="card">
        <div class="crm-filter-bar">
          <span class="eyebrow">UNIQUE-PROSPECT CONVERSION RATES (NO DOUBLE COUNTING)</span>
          <div class="crm-pill-group">
            ${["daily", "weekly", "monthly"].map((g) => `<button type="button" class="crm-pill-btn ${gran === g ? "active" : ""}" data-crm-gran="${g}">${g[0].toUpperCase() + g.slice(1)}</button>`).join("")}
          </div>
        </div>
        <div class="crm-kpi-grid" style="margin-top:10px">
          ${rates
            .map(
              (r) => `
                <div class="kpi-tile">
                  <div class="kpi-label">${esc(r.label)}</div>
                  <div class="kpi-value">${r.rate === null ? "N/A" : `${r.rate.toFixed(1)}%`}</div>
                  <div class="nw-item-meta">${r.num} / ${r.den} · ${esc(r.formula)}</div>
                </div>`
            )
            .join("")}
        </div>
      </section>

      <section class="crm-two-col">
        <article class="card"><div class="panel-header"><span class="eyebrow">OUTREACH VOLUME &amp; REPLIES</span></div>${renderSvgDualLineChart(trends, "outreach_volume", "replies", "Outreach Activities", "Unique Replies")}</article>
        <article class="card"><div class="panel-header"><span class="eyebrow">NEW PROSPECTS VS CONTACTED</span></div>${renderSvgDualLineChart(trends, "new_prospects", "contacted", "New Prospects", "Unique Contacted", "#a3a19a", "#e2b468")}</article>
        <article class="card"><div class="panel-header"><span class="eyebrow">POSITIVE REPLY RATE (%)</span></div>${renderSvgBarChart(trends, "label", "positive_rate", "#34d399", "%")}</article>
        <article class="card"><div class="panel-header"><span class="eyebrow">CLIENTS ACQUIRED OVER TIME</span></div>${renderSvgBarChart(trends, "label", "clients_won", "#e2b468")}</article>
      </section>
    `;
  }

  function renderChannelsTab() {
    const rows = crmDash.channels_performance || [];
    const activeRows = rows.filter((r) => r.discovered > 0 || r.activities > 0 || r.clients_acquired > 0);
    return `
      <section class="card">
        <div class="panel-header">
          <span class="eyebrow">CHANNEL COMPARISON (UNIQUE PROSPECTS &amp; REVENUE)</span>
          <span class="pill-tag">12 Channels</span>
        </div>
        ${renderSvgBarChart(activeRows, "channel", "replies", "#e2b468")}
      </section>
      <section class="crm-table-wrap">
        <table class="crm-table">
          <thead>
            <tr>
              <th>Channel</th><th>Discovered</th><th>Contacted</th><th>Activities</th><th>Replies</th><th>Pos. Replies</th><th>Calls</th><th>Proposals</th><th>Clients</th><th>Revenue</th><th>Reply %</th><th>Conv %</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `<tr>
                  <td><strong>${esc(r.channel)}</strong></td>
                  <td>${r.discovered}</td><td>${r.contacted}</td><td>${r.activities}</td>
                  <td>${r.replies}</td><td>${r.positive_replies}</td><td>${r.calls_booked}</td>
                  <td>${r.proposals_sent}</td><td style="color:var(--sage);font-weight:700">${r.clients_acquired}</td>
                  <td style="font-family:var(--font-mono)">${esc(r.formatted_revenue)}</td>
                  <td>${r.reply_rate === null ? "—" : `${r.reply_rate.toFixed(1)}%`}</td>
                  <td>${r.conversion_rate === null ? "—" : `${r.conversion_rate.toFixed(1)}%`}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </section>
    `;
  }

  function renderClientsTab() {
    const won = crmDash.won_clients || [];
    const k = crmDash.kpis;
    return `
      <section class="crm-kpi-grid">
        <div class="kpi-tile"><div class="kpi-label">TOTAL CLIENTS WON</div><div class="kpi-value" style="color:var(--sage)">${k.clients_won}</div></div>
        <div class="kpi-tile"><div class="kpi-label">PAYING CLIENTS</div><div class="kpi-value">${k.paying_clients}</div></div>
        <div class="kpi-tile"><div class="kpi-label">FREE PILOTS</div><div class="kpi-value">${k.free_pilot_clients}</div></div>
        <div class="kpi-tile"><div class="kpi-label">TOTAL CLOSED VALUE</div><div class="kpi-value" style="color:var(--sage)">${esc(k.formatted_closed_value)}</div></div>
      </section>
      <section class="crm-table-wrap">
        <table class="crm-table">
          <thead><tr><th>Client / Brand</th><th>Type</th><th>Service Purchased</th><th>Setup Fee</th><th>Monthly Retainer</th><th>Agreed Value</th><th>Date Won</th><th>Testimonial / Case Study</th></tr></thead>
          <tbody>
            ${
              won.length === 0
                ? '<tr><td colspan="8"><div class="empty-state">No won clients yet. Mark a prospect as Won from All Prospects or their Profile to record deal details.</div></td></tr>'
                : won
                    .map((p) => {
                      const d = p.deal || {};
                      return `<tr>
                        <td><button type="button" class="btn-subtle" data-crm-open="${esc(p.id)}"><strong>${esc(p.company_name)}</strong></button></td>
                        <td><span class="pill-tag">${esc(d.client_type || "Paying")}</span></td>
                        <td>${esc(d.service_purchased || p.potential_service_type || "—")}</td>
                        <td style="font-family:var(--font-mono)">$${Number(d.setup_fee || 0).toLocaleString()}</td>
                        <td style="font-family:var(--font-mono)">$${Number(d.monthly_retainer || 0).toLocaleString()}/mo</td>
                        <td style="font-family:var(--font-mono);color:var(--sage)">$${Number(d.actual_deal_value || p.estimated_deal_value || 0).toLocaleString()}</td>
                        <td>${esc(d.date_won || "—")}</td>
                        <td>${esc(d.testimonial_status || "Pending")} / ${esc(d.case_study_status || "Pending")}</td>
                      </tr>`;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </section>
    `;
  }

  function renderReportsTab() {
    const rep = crmDash.weekly_report;
    const c = rep.current;
    const p = rep.previous;
    const rows = [
      ["New Prospects Added", c.new_prospects, p.new_prospects],
      ["Prospects Qualified", c.qualified, p.qualified],
      ["First Outreach Sent", c.first_outreach, p.first_outreach],
      ["Follow-ups Completed", c.followups, p.followups],
      ["Total Outreach Activities", c.total_outreach, p.total_outreach],
      ["Replies Received", c.replies, p.replies],
      ["Positive Replies", c.positive_replies, p.positive_replies],
      ["Calls Booked", c.calls_booked, p.calls_booked],
      ["Calls Completed", c.calls_completed, p.calls_completed],
      ["Proposals Sent", c.proposals_sent, p.proposals_sent],
      ["Clients Won", c.clients_won, p.clients_won],
      ["Clients Lost", c.clients_lost, p.clients_lost],
    ];
    return `
      <section class="card">
        <div class="crm-filter-bar">
          <div class="crm-pill-group">
            <button type="button" class="btn btn-secondary" data-crm-repweek="${rep.week_offset - 1}">‹ Prev Week</button>
            <strong style="padding:0 8px">${esc(rep.week_label)}</strong>
            <button type="button" class="btn btn-secondary" data-crm-repweek="${rep.week_offset + 1}">Next Week ›</button>
          </div>
          <span class="pill-tag">Closed Revenue: ${esc(c.formatted_closed_revenue)}</span>
        </div>
        <div class="crm-kpi-grid" style="margin-top:12px">
          <div class="kpi-tile"><div class="kpi-label">BEST CHANNEL</div><div class="kpi-value" style="font-size:0.95rem">${esc(rep.best_channel)}</div></div>
          <div class="kpi-tile"><div class="kpi-label">OVERDUE FOLLOW-UPS</div><div class="kpi-value">${rep.overdue_followups}</div></div>
          <div class="kpi-tile"><div class="kpi-label">IMPROVED VS LAST WK</div><div class="nw-item-desc">${rep.improved.length ? esc(rep.improved.join(", ")) : "No gains yet"}</div></div>
          <div class="kpi-tile"><div class="kpi-label">DECLINED VS LAST WK</div><div class="nw-item-desc">${rep.declined.length ? esc(rep.declined.join(", ")) : "None"}</div></div>
        </div>
        ${rep.biggest_bottleneck ? `<div class="crm-bn-card warn" style="margin-top:10px"><div class="crm-bn-head"><span>Bottleneck: ${esc(rep.biggest_bottleneck.title)}</span><span class="crm-bn-metric">${esc(rep.biggest_bottleneck.metric)}</span></div><div class="crm-bn-desc">Next Week Priority: ${esc(rep.next_week_priority)}</div></div>` : ""}
      </section>
      <section class="crm-table-wrap">
        <table class="crm-table">
          <thead><tr><th>Weekly Metric (Mon–Sun)</th><th>This Week</th><th>Previous Week</th><th>Change</th></tr></thead>
          <tbody>
            ${rows
              .map(([lbl, cv, pv]) => {
                const diff = cv - pv;
                return `<tr><td>${esc(lbl)}</td><td><strong>${cv}</strong></td><td>${pv}</td><td style="color:${diff > 0 ? "var(--sage)" : diff < 0 ? "#fca5a5" : "var(--text-muted)"}">${diff > 0 ? `+${diff}` : diff}</td></tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </section>
    `;
  }

  function renderSettingsTab() {
    const t = crmDash.daily_targets;
    return `
      <section class="card">
        <div class="panel-header">
          <span class="eyebrow">DAILY EXECUTION TARGETS &amp; REMINDER THRESHOLDS</span>
          <span class="pill-tag">Editable Defaults</span>
        </div>
        <form id="crm-targets-form" class="crm-form-grid" novalidate>
          <div class="field-group"><label for="crm-t-prospects">Daily New Prospects Researched</label><input id="crm-t-prospects" type="number" min="1" value="${t.prospects_researched}" /></div>
          <div class="field-group"><label for="crm-t-outreach">Daily First Outreach Messages</label><input id="crm-t-outreach" type="number" min="1" value="${t.first_outreach}" /></div>
          <div class="field-group"><label for="crm-t-followups">Daily Follow-ups Completed</label><input id="crm-t-followups" type="number" min="1" value="${t.followups_completed}" /></div>
          <div class="field-group"><label for="crm-t-calls">Daily Sales Calls Target</label><input id="crm-t-calls" type="number" min="1" value="${t.calls_completed}" /></div>
          <div class="field-group"><label for="crm-t-proposals">Daily Proposals Target</label><input id="crm-t-proposals" type="number" min="1" value="${t.proposals_sent}" /></div>
          <div class="field-group"><label for="crm-t-community">Daily Community Contributions</label><input id="crm-t-community" type="number" min="1" value="${t.community_contributions}" /></div>
          <div class="field-group"><label for="crm-t-stale">Stale Prospect Alert (Days Idle)</label><input id="crm-t-stale" type="number" min="1" value="${t.stale_days}" /></div>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end">
            <button type="submit" class="btn btn-primary">Save Targets</button>
          </div>
        </form>
      </section>
    `;
  }

  function renderActiveTab() {
    const container = $("crm-tab-content");
    if (!container || !crmDash) return;
    if (activeSubTab === "overview") container.innerHTML = renderOverviewTab();
    else if (activeSubTab === "prospects") {
      container.innerHTML = renderProspectsTab();
      fillSelect($("crm-flt-stage"), crmDash.stages, filters.stage, "All Stages");
      fillSelect($("crm-flt-channel"), crmDash.channels, filters.channel, "All Channels");
      fillSelect($("crm-flt-priority"), crmDash.priorities, filters.priority, "All Priorities");
      fillSelect($("crm-flt-status"), crmDash.lead_statuses, filters.status, "All Statuses");
      const countries = [...new Set((crmDash.prospects || []).map((p) => p.country).filter(Boolean))].sort();
      const industries = [...new Set((crmDash.prospects || []).map((p) => p.industry).filter(Boolean))].sort();
      fillSelect($("crm-flt-country"), countries, filters.country, "All Countries");
      fillSelect($("crm-flt-industry"), industries, filters.industry, "All Industries");
      if ($("crm-bulk-stage")) fillSelect($("crm-bulk-stage"), crmDash.stages, crmDash.stages[0]);
    } else if (activeSubTab === "pipeline") container.innerHTML = renderPipelineTab();
    else if (activeSubTab === "followups") container.innerHTML = renderFollowupsTab();
    else if (activeSubTab === "activity") container.innerHTML = renderActivityTab();
    else if (activeSubTab === "analytics") container.innerHTML = renderAnalyticsTab();
    else if (activeSubTab === "channels") container.innerHTML = renderChannelsTab();
    else if (activeSubTab === "clients") container.innerHTML = renderClientsTab();
    else if (activeSubTab === "reports") container.innerHTML = renderReportsTab();
    else if (activeSubTab === "settings") container.innerHTML = renderSettingsTab();
  }

  // ---------------------------------------------------------------------------
  // Modals: Add/Edit Prospect, Profile Detail, Mark Won, CSV Import
  // ---------------------------------------------------------------------------

  function openProspectModal(prospectId = null) {
    if (!crmDash) return;
    editingProspectId = prospectId;
    const p = prospectId ? (crmDash.prospects || []).find((x) => x.id === prospectId) : null;
    $("crm-pmodal-title").textContent = p ? `Edit ${p.company_name}` : "Add Prospect";
    $("crm-pmodal-error").className = "feedback feedback-error hidden";

    fillSelect($("crm-f-source"), crmDash.channels, p ? p.prospect_source : "Instagram");
    fillSelect($("crm-f-stage"), crmDash.stages, p ? p.pipeline_stage : "New prospect");
    fillSelect($("crm-f-priority"), crmDash.priorities, p ? p.priority : "Medium");
    fillSelect($("crm-f-status"), crmDash.lead_statuses, p ? p.lead_status : "Active");
    fillSelect($("crm-f-channel"), crmDash.channels, p ? p.assigned_channel : "Instagram");

    $("crm-f-company").value = p ? p.company_name : "";
    $("crm-f-website").value = p ? p.website_url : "";
    $("crm-f-contact").value = p ? p.contact_name : "";
    $("crm-f-role").value = p ? p.contact_role : "";
    $("crm-f-email").value = p ? p.email : "";
    $("crm-f-phone").value = p ? p.phone : "";
    $("crm-f-ig").value = p ? p.instagram : "";
    $("crm-f-li").value = p ? p.linkedin : "";
    $("crm-f-tt").value = p ? p.tiktok : "";
    $("crm-f-other-soc").value = p ? p.other_socials : "";
    $("crm-f-country").value = p ? p.country : "";
    $("crm-f-city").value = p ? p.city : "";
    $("crm-f-industry").value = p ? p.industry : "";
    $("crm-f-ecom").value = p ? p.ecommerce_platform : "Shopify";
    $("crm-f-date-added").value = p ? p.date_added : crmDash.today_str;
    $("crm-f-size").value = p ? p.business_size : "";
    $("crm-f-rev").value = p ? p.monthly_revenue_range : "";
    $("crm-f-products").value = p && p.product_count !== null ? String(p.product_count) : "";
    $("crm-f-email-plat").value = p ? p.email_platform : "";
    $("crm-f-opp").value = p ? p.main_opportunity : "";
    $("crm-f-qnotes").value = p ? p.qualification_notes : "";
    $("crm-f-klaviyo").checked = Boolean(p && p.uses_klaviyo);
    $("crm-f-signup").checked = Boolean(p && p.has_signup_form);
    $("crm-f-welcome").checked = Boolean(p && p.has_welcome_flow);
    $("crm-f-cart").checked = Boolean(p && p.has_abandoned_cart_flow);
    $("crm-f-campaigns").checked = Boolean(p && p.sends_regular_campaigns);
    $("crm-f-sms").checked = Boolean(p && p.uses_sms_marketing);
    $("crm-f-dealval").value = p && p.estimated_deal_value ? String(p.estimated_deal_value) : "";
    $("crm-f-mrr").value = p && p.expected_mrr ? String(p.expected_mrr) : "";
    $("crm-f-service").value = p ? p.potential_service_type : "";
    $("crm-f-prob").value = p && p.probability ? String(p.probability) : "";
    $("crm-f-closing").value = p ? p.expected_closing_date : "";
    $("crm-f-followup").value = p ? p.next_followup_date : "";
    $("crm-f-nextact").value = p ? p.next_action : "";
    $("crm-f-tags").value = p && p.tags ? p.tags.join(", ") : "";
    $("crm-f-notes").value = p ? p.notes : "";

    $("crm-prospect-modal").classList.remove("hidden");
    $("crm-f-company").focus();
  }

  function renderDetailModal() {
    if (!crmDash || !detailProspectId) return;
    const p = (crmDash.prospects || []).find((x) => x.id === detailProspectId);
    if (!p) {
      $("crm-detail-modal").classList.add("hidden");
      detailProspectId = null;
      return;
    }
    const acts = (crmDash.activities || []).filter((a) => a.prospect_id === p.id);
    $("crm-detail-title").textContent = p.company_name;
    $("crm-detail-sub").textContent = `${p.pipeline_stage} · ${p.priority} Priority · ${p.lead_status} · Added ${p.date_added}`;
    $("crm-detail-body").innerHTML = `
      <div class="crm-filter-bar">
        <div class="crm-pill-group">
          <select id="crm-det-stage" class="crm-select">${crmDash.stages.map((s) => `<option value="${esc(s)}" ${s === p.pipeline_stage ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
          <button id="crm-det-stage-btn" type="button" class="btn btn-secondary" style="height:33px">Update Stage</button>
          <button id="crm-det-edit-btn" type="button" class="btn btn-secondary" style="height:33px">Edit Full Profile</button>
          ${p.pipeline_stage !== "Won" ? `<button id="crm-det-won-btn" type="button" class="btn btn-primary" style="height:33px">Mark Won</button>` : ""}
        </div>
      </div>

      <div class="crm-two-col">
        <div class="card">
          <div class="crm-form-section-title">Overview &amp; Qualification</div>
          <div class="nw-item-desc">Contact: ${esc(p.contact_name || "—")} (${esc(p.contact_role || "—")})</div>
          <div class="nw-item-desc">Email: ${esc(p.email || "—")} · Phone: ${esc(p.phone || "—")}</div>
          <div class="nw-item-desc">Web: ${esc(p.website_url || "—")} · Platform: ${esc(p.ecommerce_platform || "—")}</div>
          <div class="nw-item-desc">Location: ${esc(p.city || "")} ${esc(p.country || "—")} · Niche: ${esc(p.industry || "—")}</div>
          <div class="nw-item-desc">Klaviyo: ${p.uses_klaviyo ? "Yes" : "No/Unknown"} · Welcome Flow: ${p.has_welcome_flow ? "Yes" : "No"} · Cart Flow: ${p.has_abandoned_cart_flow ? "Yes" : "No"} · SMS: ${p.uses_sms_marketing ? "Yes" : "No"}</div>
          <div class="nw-item-desc">Opportunity: ${esc(p.main_opportunity || "—")}</div>
          <div class="nw-item-meta">Tags: ${esc((p.tags || []).join(", ") || "None")}</div>
        </div>
        <div class="card">
          <div class="crm-form-section-title">Pipeline, Follow-up &amp; Notes</div>
          <div class="nw-item-desc">Est. Deal: ${esc(p.formatted_deal_value)} · Expected MRR: ${esc(p.formatted_mrr)} · Prob: ${p.probability}%</div>
          <div class="nw-item-desc">Source: ${esc(p.prospect_source)} · Channel: ${esc(p.assigned_channel)}</div>
          <div class="nw-item-desc">Last Contacted: ${esc(p.date_last_contacted || "Never")} · Next Follow-up: ${esc(p.next_followup_date || "None")}</div>
          <div class="nw-item-desc">Next Action: ${esc(p.next_action || "—")}</div>
          <div class="nw-item-desc" style="margin-top:6px">Notes: ${esc(p.notes || "—")}</div>
          ${p.deal ? `<div class="nw-item-meta" style="margin-top:6px;color:var(--sage)">Deal (${esc(p.deal.client_type)}): ${esc(p.deal.service_purchased)} · Agreed $${p.deal.actual_deal_value} · Retainer $${p.deal.monthly_retainer}/mo</div>` : ""}
        </div>
      </div>

      <div class="card">
        <div class="crm-form-section-title">Log Interaction to Timeline</div>
        <form id="crm-det-act-form" class="crm-form-grid" style="margin-top:6px" novalidate>
          <select id="crm-det-act-type" class="crm-select">${crmDash.activity_types.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")}</select>
          <select id="crm-det-act-outcome" class="crm-select">${crmDash.outcomes.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("")}</select>
          <input id="crm-det-act-notes" type="text" placeholder="Conversation / message summary…" />
          <input id="crm-det-act-nextdate" type="date" />
          <input id="crm-det-act-nextact" type="text" placeholder="Next action…" />
          <button type="submit" class="btn btn-primary" style="height:35px">Add to Timeline</button>
        </form>
      </div>

      <div class="card">
        <div class="crm-form-section-title">Activity Timeline (${acts.length}) &amp; Stage History (${(p.stage_history || []).length})</div>
        <div class="crm-bottleneck-list" style="margin-top:6px">
          ${acts.length === 0 ? '<div class="empty-state">No activities recorded yet.</div>' : acts.map((a) => `<div class="crm-timeline-item"><div class="crm-bn-head"><span>${esc(a.activity_type)} (${esc(a.channel)})</span><span class="nw-item-meta">${esc(a.timestamp.replace("T", " ").slice(0, 16))} · ${esc(a.outcome)}</span></div>${a.notes ? `<div class="nw-item-desc">${esc(a.notes)}</div>` : ""}</div>`).join("")}
          ${(p.stage_history || []).slice().reverse().map((ev) => `<div class="nw-item-meta">Stage: ${esc(ev.from_stage || "New")} → ${esc(ev.to_stage)} (${esc(ev.timestamp.slice(0, 10))}) ${ev.note ? `— ${esc(ev.note)}` : ""}</div>`).join("")}
        </div>
      </div>
    `;
  }

  function openDetailModal(prospectId) {
    detailProspectId = prospectId;
    renderDetailModal();
    $("crm-detail-modal").classList.remove("hidden");
  }

  function openWonModal(prospectId) {
    if (!crmDash) return;
    wonProspectId = prospectId;
    const p = (crmDash.prospects || []).find((x) => x.id === prospectId);
    if (!p) return;
    $("crm-won-sub").textContent = `Recording Won Deal for ${p.company_name}`;
    $("crm-won-error").className = "feedback feedback-error hidden";
    $("crm-w-type").value = "Paying";
    $("crm-w-service").value = p.potential_service_type || "Klaviyo Flows & Campaigns";
    $("crm-w-setup").value = "";
    $("crm-w-mrr").value = p.expected_mrr ? String(p.expected_mrr) : "";
    $("crm-w-duration").value = "3";
    $("crm-w-agreed").value = p.estimated_deal_value ? String(p.estimated_deal_value) : "";
    $("crm-w-expected").value = p.estimated_deal_value ? String(p.estimated_deal_value) : "";
    $("crm-w-datewon").value = crmDash.today_str;
    $("crm-w-startdate").value = crmDash.today_str;
    $("crm-w-testimonial").value = "Pending";
    $("crm-w-casestudy").value = "Pending";
    $("crm-won-modal").classList.remove("hidden");
  }

  window.renderCrmState = function (crm) {
    crmDash = crm;
    const fuCount = crm.followups ? crm.followups.action_needed_count : 0;
    const navBadge = $("nav-crm-badge");
    if (navBadge) {
      navBadge.textContent = String(fuCount);
      navBadge.classList.toggle("hidden", fuCount === 0);
    }
    const tabBadge = $("crm-fu-tab-badge");
    if (tabBadge) {
      tabBadge.textContent = String(fuCount);
      tabBadge.classList.toggle("hidden", fuCount === 0);
    }
    $("crm-header-won").textContent = String(crm.kpis.clients_won);
    $("crm-header-due-pill").textContent = `${fuCount} follow-up${fuCount === 1 ? "" : "s"} due`;
    $("crm-header-sub").textContent = `${crm.kpis.total_prospects} prospects · ${crm.kpis.formatted_closed_value} closed`;

    renderActiveTab();
    if (detailProspectId && !$("crm-detail-modal").classList.contains("hidden")) {
      renderDetailModal();
    }
  };

  window.handleCrmActionResult = function (result) {
    if (result.scope === "crm_nav") return;
    if (result.scope === "crm_modal") {
      if (result.ok) {
        $("crm-prospect-modal").classList.add("hidden");
        showFeedback(result.message, false);
      } else {
        const err = $("crm-pmodal-error");
        err.textContent = result.message;
        err.className = "feedback feedback-error";
      }
      return;
    }
    if (result.scope === "crm_won_modal") {
      if (result.ok) {
        $("crm-won-modal").classList.add("hidden");
        showFeedback(result.message, false);
        if (window.showAppCelebration) window.showAppCelebration("CLIENT ACQUIRED", result.message);
      } else {
        const err = $("crm-won-error");
        err.textContent = result.message;
        err.className = "feedback feedback-error";
      }
      return;
    }
    if (result.scope === "crm_csv_preview") {
      lastCsvPreview = result.preview;
      const area = $("crm-csv-preview-area");
      const pv = result.preview;
      const validCnt = pv.valid_rows.length;
      const dupCnt = pv.duplicate_rows.length;
      const failCnt = pv.failed_rows.length;
      area.innerHTML = `
        <div class="crm-bn-card ok" style="margin-top:8px">
          <div class="crm-bn-head"><span>Preview Ready</span><span>${validCnt} valid · ${dupCnt} duplicates · ${failCnt} failed</span></div>
          ${dupCnt ? `<div class="nw-item-meta">Duplicates: ${pv.duplicate_rows.map((d) => `Row ${d.row_num} (${esc(d.reason)})`).join(", ")}</div>` : ""}
          ${failCnt ? `<div class="nw-item-meta" style="color:#fca5a5">Failed: ${pv.failed_rows.map((f) => `Row ${f.row_num}: ${esc(f.reason)}`).join("; ")}</div>` : ""}
          ${dupCnt ? `<label class="crm-check-pill" style="margin-top:6px"><input id="crm-csv-allow-dup" type="checkbox" /> Also import flagged duplicates</label>` : ""}
        </div>`;
      $("crm-csv-import-btn").classList.toggle("hidden", validCnt + dupCnt === 0);
      return;
    }
    if (result.scope === "crm_csv_export") {
      const blob = new Blob([result.csv_text || ""], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `prospects-${crmDash ? crmDash.today_str : "export"}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showFeedback(result.message, false);
      return;
    }
    if (result.scope === "crm_csv") {
      const fb = $("crm-csv-feedback");
      fb.textContent = result.message;
      fb.className = `feedback ${result.ok ? "feedback-ok" : "feedback-error"}`;
      if (result.ok) {
        $("crm-csv-import-btn").classList.add("hidden");
        showFeedback(result.message, false);
      }
      return;
    }
    showFeedback(result.message, !result.ok);
  };

  // Event Listeners
  $("crm-subnav").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-crm-tab]");
    if (!btn) return;
    activeSubTab = btn.getAttribute("data-crm-tab");
    $("crm-subnav").querySelectorAll("[data-crm-tab]").forEach((b) => b.classList.toggle("active", b === btn));
    renderActiveTab();
  });

  $("crm-header-add-btn").addEventListener("click", () => openProspectModal(null));
  $("crm-header-csv-btn").addEventListener("click", () => {
    $("crm-csv-feedback").className = "feedback hidden";
    $("crm-csv-preview-area").innerHTML = "";
    $("crm-csv-import-btn").classList.add("hidden");
    $("crm-csv-modal").classList.remove("hidden");
  });

  $("close-crm-pmodal-btn").addEventListener("click", () => $("crm-prospect-modal").classList.add("hidden"));
  $("cancel-crm-pmodal-btn").addEventListener("click", () => $("crm-prospect-modal").classList.add("hidden"));
  $("close-crm-detail-btn").addEventListener("click", () => $("crm-detail-modal").classList.add("hidden"));
  $("close-crm-won-btn").addEventListener("click", () => $("crm-won-modal").classList.add("hidden"));
  $("cancel-crm-won-btn").addEventListener("click", () => $("crm-won-modal").classList.add("hidden"));
  $("close-crm-csv-btn").addEventListener("click", () => $("crm-csv-modal").classList.add("hidden"));
  $("cancel-crm-csv-btn").addEventListener("click", () => $("crm-csv-modal").classList.add("hidden"));

  $("crm-prospect-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = {
      company_name: $("crm-f-company").value,
      website_url: $("crm-f-website").value,
      contact_name: $("crm-f-contact").value,
      contact_role: $("crm-f-role").value,
      email: $("crm-f-email").value,
      phone: $("crm-f-phone").value,
      instagram: $("crm-f-ig").value,
      linkedin: $("crm-f-li").value,
      tiktok: $("crm-f-tt").value,
      other_socials: $("crm-f-other-soc").value,
      country: $("crm-f-country").value,
      city: $("crm-f-city").value,
      industry: $("crm-f-industry").value,
      ecommerce_platform: $("crm-f-ecom").value,
      prospect_source: $("crm-f-source").value,
      date_added: $("crm-f-date-added").value,
      business_size: $("crm-f-size").value,
      monthly_revenue_range: $("crm-f-rev").value,
      product_count: $("crm-f-products").value,
      email_platform: $("crm-f-email-plat").value,
      main_opportunity: $("crm-f-opp").value,
      qualification_notes: $("crm-f-qnotes").value,
      uses_klaviyo: $("crm-f-klaviyo").checked,
      has_signup_form: $("crm-f-signup").checked,
      has_welcome_flow: $("crm-f-welcome").checked,
      has_abandoned_cart_flow: $("crm-f-cart").checked,
      sends_regular_campaigns: $("crm-f-campaigns").checked,
      uses_sms_marketing: $("crm-f-sms").checked,
      pipeline_stage: $("crm-f-stage").value,
      priority: $("crm-f-priority").value,
      lead_status: $("crm-f-status").value,
      assigned_channel: $("crm-f-channel").value,
      estimated_deal_value: $("crm-f-dealval").value,
      expected_mrr: $("crm-f-mrr").value,
      potential_service_type: $("crm-f-service").value,
      probability: $("crm-f-prob").value,
      expected_closing_date: $("crm-f-closing").value,
      next_followup_date: $("crm-f-followup").value,
      next_action: $("crm-f-nextact").value,
      tags: $("crm-f-tags").value,
      notes: $("crm-f-notes").value,
    };
    if (editingProspectId) {
      post({ action: "crm_update_prospect", id: editingProspectId, scope: "crm_modal", data });
    } else {
      post({ action: "crm_add_prospect", scope: "crm_modal", data });
    }
  });

  $("crm-won-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!wonProspectId) return;
    post({
      action: "crm_mark_won",
      id: wonProspectId,
      deal: {
        client_type: $("crm-w-type").value,
        service_purchased: $("crm-w-service").value,
        setup_fee: $("crm-w-setup").value,
        monthly_retainer: $("crm-w-mrr").value,
        contract_duration_months: $("crm-w-duration").value,
        actual_deal_value: $("crm-w-agreed").value,
        expected_revenue: $("crm-w-expected").value,
        date_won: $("crm-w-datewon").value,
        start_date: $("crm-w-startdate").value,
        testimonial_status: $("crm-w-testimonial").value,
        case_study_status: $("crm-w-casestudy").value,
      },
    });
  });

  $("crm-csv-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      $("crm-csv-text").value = String(reader.result || "");
    };
    reader.readAsText(file);
  });
  $("crm-csv-preview-btn").addEventListener("click", () => {
    post({ action: "crm_preview_csv", csv_text: $("crm-csv-text").value });
  });
  $("crm-csv-import-btn").addEventListener("click", () => {
    if (!lastCsvPreview) return;
    const allowDup = Boolean($("crm-csv-allow-dup") && $("crm-csv-allow-dup").checked);
    const rows = allowDup
      ? [...lastCsvPreview.valid_rows, ...lastCsvPreview.duplicate_rows]
      : lastCsvPreview.valid_rows;
    post({ action: "crm_commit_csv", rows, allow_duplicate: allowDup });
  });

  // Delegated events inside #crm-tab-content and #crm-detail-body
  const tabContent = $("crm-tab-content");
  tabContent.addEventListener("click", (e) => {
    const rangeBtn = e.target.closest("[data-crm-range]");
    if (rangeBtn) return post({ action: "crm_set_filters", date_range: rangeBtn.getAttribute("data-crm-range") });
    if (e.target.id === "crm-apply-custom-btn") {
      return post({ action: "crm_set_filters", date_range: "custom", custom_start: $("crm-custom-start").value, custom_end: $("crm-custom-end").value });
    }
    const gotoBtn = e.target.closest("[data-crm-goto]");
    if (gotoBtn) {
      activeSubTab = gotoBtn.getAttribute("data-crm-goto");
      $("crm-subnav").querySelectorAll("[data-crm-tab]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-crm-tab") === activeSubTab));
      return renderActiveTab();
    }
    const funnelBtn = e.target.closest("[data-crm-funnel-stage]");
    if (funnelBtn) {
      filters.stage = funnelBtn.getAttribute("data-crm-funnel-stage");
      activeSubTab = "prospects";
      $("crm-subnav").querySelectorAll("[data-crm-tab]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-crm-tab") === "prospects"));
      return renderActiveTab();
    }
    const commBtn = e.target.closest("[data-crm-comm]");
    if (commBtn) return post({ action: "crm_log_community", delta: Number(commBtn.getAttribute("data-crm-comm")) });
    const openBtn = e.target.closest("[data-crm-open]");
    if (openBtn) return openDetailModal(openBtn.getAttribute("data-crm-open"));
    const editBtn = e.target.closest("[data-crm-edit]");
    if (editBtn) return openProspectModal(editBtn.getAttribute("data-crm-edit"));
    const wonBtn = e.target.closest("[data-crm-won]");
    if (wonBtn) return openWonModal(wonBtn.getAttribute("data-crm-won"));
    const delBtn = e.target.closest("[data-crm-del]");
    if (delBtn) {
      const pid = delBtn.getAttribute("data-crm-del");
      if (armedDeleteId !== pid) {
        armedDeleteId = pid;
        delBtn.classList.add("armed");
        delBtn.textContent = "Confirm?";
        clearTimeout(armedDeleteTimer);
        armedDeleteTimer = setTimeout(() => { armedDeleteId = null; renderActiveTab(); }, 3500);
        return;
      }
      armedDeleteId = null;
      return post({ action: "crm_delete_prospect", id: pid });
    }
    const pviewBtn = e.target.closest("[data-crm-pview]");
    if (pviewBtn) {
      pipelineViewMode = pviewBtn.getAttribute("data-crm-pview");
      return renderActiveTab();
    }
    const fuDoneBtn = e.target.closest("[data-crm-fu-done]");
    if (fuDoneBtn) {
      const pid = fuDoneBtn.getAttribute("data-crm-fu-done");
      const nextInp = tabContent.querySelector(`[data-crm-fu-nextdate="${pid}"]`);
      return post({ action: "crm_complete_followup", prospect_id: pid, next_followup_date: nextInp ? nextInp.value : "" });
    }
    const fuReschedBtn = e.target.closest("[data-crm-fu-resched]");
    if (fuReschedBtn) {
      const pid = fuReschedBtn.getAttribute("data-crm-fu-resched");
      const nextInp = tabContent.querySelector(`[data-crm-fu-nextdate="${pid}"]`);
      return post({ action: "crm_reschedule_followup", prospect_id: pid, next_followup_date: nextInp ? nextInp.value : "" });
    }
    const granBtn = e.target.closest("[data-crm-gran]");
    if (granBtn) return post({ action: "crm_set_filters", trend_granularity: granBtn.getAttribute("data-crm-gran") });
    const repBtn = e.target.closest("[data-crm-repweek]");
    if (repBtn) return post({ action: "crm_set_filters", report_week_offset: Number(repBtn.getAttribute("data-crm-repweek")) });

    if (e.target.id === "crm-clear-filters-btn") {
      Object.assign(filters, { search: "", country: "", industry: "", stage: "", channel: "", priority: "", status: "", followup: "", dateAdded: "", sort: "newest" });
      return renderActiveTab();
    }
    if (e.target.id === "crm-export-csv-btn") {
      const ids = getFilteredProspects().map((p) => p.id);
      return post({ action: "crm_export_csv", ids });
    }
    if (e.target.id === "crm-bulk-stage-btn") {
      return post({ action: "crm_bulk_action", ids: [...selectedIds], bulk_op: "stage", value: $("crm-bulk-stage").value });
    }
    if (e.target.id === "crm-bulk-del-btn") {
      const ids = [...selectedIds];
      selectedIds.clear();
      return post({ action: "crm_bulk_action", ids, bulk_op: "delete" });
    }
  });

  tabContent.addEventListener("input", (e) => {
    if (e.target.id === "crm-search-input") {
      filters.search = e.target.value;
      renderActiveTab();
      const inp = $("crm-search-input");
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  });

  tabContent.addEventListener("change", (e) => {
    const id = e.target.id;
    if (id === "crm-flt-stage") { filters.stage = e.target.value; return renderActiveTab(); }
    if (id === "crm-flt-channel") { filters.channel = e.target.value; return renderActiveTab(); }
    if (id === "crm-flt-priority") { filters.priority = e.target.value; return renderActiveTab(); }
    if (id === "crm-flt-status") { filters.status = e.target.value; return renderActiveTab(); }
    if (id === "crm-flt-country") { filters.country = e.target.value; return renderActiveTab(); }
    if (id === "crm-flt-industry") { filters.industry = e.target.value; return renderActiveTab(); }
    if (id === "crm-flt-followup") { filters.followup = e.target.value; return renderActiveTab(); }
    if (id === "crm-flt-sort") { filters.sort = e.target.value; return renderActiveTab(); }
    if (id === "crm-select-all") {
      getFilteredProspects().forEach((p) => (e.target.checked ? selectedIds.add(p.id) : selectedIds.delete(p.id)));
      return renderActiveTab();
    }
    const selBox = e.target.closest("[data-crm-sel]");
    if (selBox) {
      const pid = selBox.getAttribute("data-crm-sel");
      if (selBox.checked) selectedIds.add(pid); else selectedIds.delete(pid);
      return renderActiveTab();
    }
    const stageMove = e.target.closest("[data-crm-stage-move]");
    if (stageMove) {
      return post({ action: "crm_change_stage", id: stageMove.getAttribute("data-crm-stage-move"), stage: stageMove.value });
    }
  });

  tabContent.addEventListener("submit", (e) => {
    if (e.target.id === "crm-quick-act-form") {
      e.preventDefault();
      const typed = ($("crm-act-prospect").value || "").trim().toLowerCase();
      const match = (crmDash && crmDash.prospects ? crmDash.prospects : []).find(
        (p) => p.company_name.trim().toLowerCase() === typed
      );
      if (!match) {
        showFeedback("Please pick an existing prospect from the list (or click + Add Prospect first).", true);
        return;
      }
      return post({
        action: "crm_log_activity",
        prospect_id: match.id,
        activity_type: $("crm-act-type").value,
        channel: $("crm-act-channel").value,
        outcome: $("crm-act-outcome").value,
        next_action: $("crm-act-nextact").value,
        next_followup_date: $("crm-act-nextdate").value,
        new_stage: $("crm-act-newstage").value,
        notes: $("crm-act-notes").value,
      });
    }
    if (e.target.id === "crm-targets-form") {
      e.preventDefault();
      return post({
        action: "crm_update_targets",
        targets: {
          prospects_researched: $("crm-t-prospects").value,
          first_outreach: $("crm-t-outreach").value,
          followups_completed: $("crm-t-followups").value,
          calls_completed: $("crm-t-calls").value,
          proposals_sent: $("crm-t-proposals").value,
          community_contributions: $("crm-t-community").value,
          stale_days: $("crm-t-stale").value,
        },
      });
    }
  });

  // Kanban drag & drop
  tabContent.addEventListener("dragstart", (e) => {
    const card = e.target.closest("[data-crm-drag-id]");
    if (!card) return;
    e.dataTransfer.setData("text/plain", card.getAttribute("data-crm-drag-id"));
  });
  tabContent.addEventListener("dragover", (e) => {
    const col = e.target.closest("[data-crm-drop-stage]");
    if (!col) return;
    e.preventDefault();
    col.classList.add("drag-over");
  });
  tabContent.addEventListener("dragleave", (e) => {
    const col = e.target.closest("[data-crm-drop-stage]");
    if (col) col.classList.remove("drag-over");
  });
  tabContent.addEventListener("drop", (e) => {
    const col = e.target.closest("[data-crm-drop-stage]");
    if (!col) return;
    e.preventDefault();
    col.classList.remove("drag-over");
    const pid = e.dataTransfer.getData("text/plain");
    const stage = col.getAttribute("data-crm-drop-stage");
    if (pid && stage) post({ action: "crm_change_stage", id: pid, stage });
  });

  // Detail modal interactions
  $("crm-detail-body").addEventListener("click", (e) => {
    if (e.target.id === "crm-det-stage-btn" && detailProspectId) {
      post({ action: "crm_change_stage", id: detailProspectId, stage: $("crm-det-stage").value });
    } else if (e.target.id === "crm-det-edit-btn" && detailProspectId) {
      $("crm-detail-modal").classList.add("hidden");
      openProspectModal(detailProspectId);
    } else if (e.target.id === "crm-det-won-btn" && detailProspectId) {
      $("crm-detail-modal").classList.add("hidden");
      openWonModal(detailProspectId);
    }
  });
  $("crm-detail-body").addEventListener("submit", (e) => {
    if (e.target.id === "crm-det-act-form" && detailProspectId) {
      e.preventDefault();
      post({
        action: "crm_log_activity",
        prospect_id: detailProspectId,
        activity_type: $("crm-det-act-type").value,
        outcome: $("crm-det-act-outcome").value,
        notes: $("crm-det-act-notes").value,
        next_followup_date: $("crm-det-act-nextdate").value,
        next_action: $("crm-det-act-nextact").value,
      });
    }
  });
})();
