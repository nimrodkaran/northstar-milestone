    const SB_URL = "https://avyvdcggmhumnxxkhlla.supabase.co";
    const SB_DEFAULT_KEY = "sb_publishable_re0Ykm9V43Sy8pMXNlTpqw_Zl3xng9w";
    const SB_KEY_STORAGE = "northstar_sb_key_v1";
    const SB_SESSION_STORAGE = "northstar_sb_session_v1";
    const isNativeCapacitor = Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    const isHostedRemote = isNativeCapacitor || (location.port !== "8765" && !["localhost", "127.0.0.1"].includes(location.hostname));

    function getSbKey() {
      return (localStorage.getItem(SB_KEY_STORAGE) || "").trim() || SB_DEFAULT_KEY;
    }
    function getSbSession() {
      try {
        const raw = localStorage.getItem(SB_SESSION_STORAGE);
        const s = raw ? JSON.parse(raw) : null;
        return (s && typeof s === "object") ? s : null;
      } catch (_e) {
        return null;
      }
    }
    function saveSbSession(s) {
      try {
        if (s && s.access_token) localStorage.setItem(SB_SESSION_STORAGE, JSON.stringify(s));
        else localStorage.removeItem(SB_SESSION_STORAGE);
      } catch (_e) {}
    }
    function clearSbSession() {
      try { localStorage.removeItem(SB_SESSION_STORAGE); } catch (_e) {}
    }
    async function sbTokenRequest(grantType, body) {
      const key = getSbKey();
      if (!key) return null;
      const res = await fetch(`${SB_URL}/auth/v1/token?grant_type=${encodeURIComponent(grantType)}`, {
        method: "POST",
        headers: { "apikey": key, "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return { _error: res.status };
      const data = await res.json();
      if (!data || !data.access_token) return null;
      const expIn = Number(data.expires_in || 3600);
      return {
        access_token: String(data.access_token),
        refresh_token: String(data.refresh_token || ""),
        expires_at: Math.floor(Date.now() / 1000) + expIn,
        email: String((data.user && data.user.email) || body.email || ""),
      };
    }
    async function ensureSbToken(forceRefresh = false) {
      const key = getSbKey();
      if (!key) return "";
      const s = getSbSession();
      const now = Math.floor(Date.now() / 1000);
      if (s && !forceRefresh && s.access_token && Number(s.expires_at || 0) > now + 60) {
        return s.access_token;
      }
      if (s && s.refresh_token) {
        const refreshed = await sbTokenRequest("refresh_token", { refresh_token: s.refresh_token });
        if (refreshed && refreshed.access_token) {
          saveSbSession(refreshed);
          return refreshed.access_token;
        }
        if (refreshed && refreshed._error === 400) clearSbSession();
      }
      return (s && s.access_token && !forceRefresh) ? s.access_token : "";
    }
    function apiUrl(path) {
      return path;
    }
    function showAuthGate(hintMsg = "") {
      const gate = document.getElementById("auth-gate");
      const errEl = document.getElementById("auth-gate-err");
      const emailEl = document.getElementById("auth-gate-email");
      const pwEl = document.getElementById("auth-gate-password");
      if (!gate) return;
      const s = getSbSession();
      if (emailEl && !emailEl.value && s && s.email) emailEl.value = s.email;
      if (pwEl) pwEl.value = "";
      if (errEl) errEl.textContent = hintMsg || "";
      gate.classList.remove("hidden");
      document.body.style.overflow = "hidden";
    }
    function hideAuthGate() {
      const gate = document.getElementById("auth-gate");
      if (!gate) return;
      gate.classList.add("hidden");
      document.body.style.overflow = "";
    }
    const VAPID_PUBLIC_KEY = "BM-sNAwQtDygGm3BYdOjyT9cIRBAiqB_lnUGPdy-HezscjTq6svmVpXob9qTD59BekUBiocVA1k18L_9z6V8uqg";

    function urlBase64ToUint8Array(base64String) {
      const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
      const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
      const rawData = atob(base64);
      const output = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; i += 1) output[i] = rawData.charCodeAt(i);
      return output;
    }

    const NATIVE_NOTIF_PREF_KEY = "northstar_native_notifs_enabled_v1";
    function getNativeLocalNotifs() {
      return (isNativeCapacitor && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) || null;
    }
    function isNativeNotifsEnabled() {
      try { return localStorage.getItem(NATIVE_NOTIF_PREF_KEY) !== "0"; } catch (_e) { return true; }
    }
    function setNativeNotifsEnabled(on) {
      try { localStorage.setItem(NATIVE_NOTIF_PREF_KEY, on ? "1" : "0"); } catch (_e) {}
    }
    function strToNotifId(str) {
      let h = 0;
      const s = String(str || "");
      for (let i = 0; i < s.length; i += 1) {
        h = ((h << 5) - h + s.charCodeAt(i)) | 0;
      }
      return Math.abs(h % 2000000000) + 100;
    }
    async function syncNativeCallbackNotifications() {
      const ln = getNativeLocalNotifs();
      if (!ln) return;
      try {
        const perm = await ln.checkPermissions();
        if (perm.display !== "granted" || !isNativeNotifsEnabled()) return;
        const pending = await ln.getPending();
        if (pending && Array.isArray(pending.notifications) && pending.notifications.length) {
          const toCancel = pending.notifications
            .filter((n) => n.id !== 99999)
            .map((n) => ({ id: n.id }));
          if (toCancel.length) await ln.cancel({ notifications: toCancel });
        }
        const nowMs = Date.now();
        const items = [];
        (dashData.leads || []).forEach((l) => {
          if (!l || l.status === "Won" || l.status === "Lost") return;
          const fu = dmyToIso(l.follow_up_date || "");
          const ft = String(l.follow_up_time || "").trim().slice(0, 5);
          if (!fu || !ft) return;
          const parts = fu.split("-").map(Number);
          const tm = ft.match(/^(\d{1,2}):(\d{2})$/);
          if (parts.length !== 3 || !tm) return;
          const dt = new Date(parts[0], parts[1] - 1, parts[2], Number(tm[1]), Number(tm[2]), 0, 0);
          if (dt.getTime() <= nowMs + 5000) return;
          items.push({
            id: strToNotifId(l.id + "|" + fu + "|" + ft),
            title: `Call Back: ${l.brand_name || "Lead"}`,
            body: `Scheduled for ${formatTime12h(ft)} · Tap to open Northstar CRM`,
            schedule: { at: dt, allowWhileIdle: true },
            sound: undefined,
            extra: { leadId: l.id },
          });
        });
        if (items.length) {
          await ln.schedule({ notifications: items.slice(0, 40) });
        }
      } catch (_e) {}
    }

    async function refreshPushStatusUI() {
      const badge = document.getElementById("push-status-badge");
      const toggleBtn = document.getElementById("btn-push-toggle");
      const testBtn = document.getElementById("btn-push-test");
      const msgEl = document.getElementById("push-status-msg");
      if (!badge || !toggleBtn) return;

      const ln = getNativeLocalNotifs();
      if (ln) {
        try {
          const perm = await ln.checkPermissions();
          if (perm.display === "denied") {
            badge.textContent = "Blocked";
            badge.style.color = "#fca5a5";
            toggleBtn.disabled = true;
            toggleBtn.textContent = "Blocked in App Settings";
            if (testBtn) testBtn.classList.add("hidden");
            if (msgEl) msgEl.textContent = "Enable Notifications for Northstar CRM in Android Settings.";
            return;
          }
          toggleBtn.disabled = false;
          if (perm.display === "granted" && isNativeNotifsEnabled()) {
            badge.textContent = "Active";
            badge.style.color = "var(--sage)";
            toggleBtn.textContent = "Disable Notifications";
            toggleBtn.classList.remove("active");
            if (testBtn) testBtn.classList.remove("hidden");
            if (msgEl && !msgEl.dataset.sticky) msgEl.textContent = "Native exact-time call-back alarms are active on this phone.";
          } else {
            badge.textContent = "Off";
            badge.style.color = "var(--muted)";
            toggleBtn.textContent = "Enable Notifications";
            toggleBtn.classList.add("active");
            if (testBtn) testBtn.classList.add("hidden");
            if (msgEl && !msgEl.dataset.sticky) msgEl.textContent = "Tap Enable to get exact-time alarms even when the app is closed.";
          }
        } catch (_e) {
          badge.textContent = "Off";
          badge.style.color = "var(--muted)";
        }
        return;
      }

      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        badge.textContent = "Unsupported";
        badge.style.color = "var(--muted)";
        toggleBtn.disabled = true;
        toggleBtn.textContent = "Not Supported Here";
        if (testBtn) testBtn.classList.add("hidden");
        if (msgEl) msgEl.textContent = "Install this app to your Home Screen to enable push notifications.";
        return;
      }
      if (Notification.permission === "denied") {
        badge.textContent = "Blocked";
        badge.style.color = "#fca5a5";
        toggleBtn.disabled = true;
        toggleBtn.textContent = "Blocked in Browser";
        if (testBtn) testBtn.classList.add("hidden");
        if (msgEl) msgEl.textContent = "Enable notifications for this site in your phone/browser settings.";
        return;
      }
      toggleBtn.disabled = false;
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          badge.textContent = "Active";
          badge.style.color = "var(--sage)";
          toggleBtn.textContent = "Disable Notifications";
          toggleBtn.classList.remove("active");
          if (testBtn) testBtn.classList.remove("hidden");
          if (msgEl && !msgEl.dataset.sticky) msgEl.textContent = "Background push is active on this device.";
        } else {
          badge.textContent = "Off";
          badge.style.color = "var(--muted)";
          toggleBtn.textContent = "Enable Notifications";
          toggleBtn.classList.add("active");
          if (testBtn) testBtn.classList.add("hidden");
        }
      } catch (_e) {
        badge.textContent = "Off";
        badge.style.color = "var(--muted)";
      }
    }

    async function subscribePushOnDevice() {
      const msgEl = document.getElementById("push-status-msg");
      const ln = getNativeLocalNotifs();
      if (ln) {
        if (msgEl) { msgEl.dataset.sticky = "1"; msgEl.textContent = "Requesting permission..."; msgEl.style.color = "var(--muted)"; }
        try {
          const perm = await ln.requestPermissions();
          if (perm.display !== "granted") {
            if (msgEl) { msgEl.textContent = "Permission denied."; msgEl.style.color = "#fca5a5"; }
            await refreshPushStatusUI();
            return;
          }
          setNativeNotifsEnabled(true);
          await syncNativeCallbackNotifications();
          if (msgEl) { msgEl.textContent = "Native call-back notifications enabled!"; msgEl.style.color = "var(--sage)"; }
        } catch (_e) {
          if (msgEl) { msgEl.textContent = "Could not enable native notifications."; msgEl.style.color = "#fca5a5"; }
        }
        await refreshPushStatusUI();
        return;
      }
      if (!getSbSession()) {
        if (msgEl) { msgEl.textContent = "Sign in first to enable notifications."; msgEl.style.color = "#fca5a5"; }
        return;
      }
      if (msgEl) { msgEl.dataset.sticky = "1"; msgEl.textContent = "Requesting permission..."; msgEl.style.color = "var(--muted)"; }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        if (msgEl) { msgEl.textContent = "Permission denied."; msgEl.style.color = "#fca5a5"; }
        await refreshPushStatusUI();
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
      }
      const json = sub.toJSON();
      const row = {
        endpoint: json.endpoint,
        p256dh: (json.keys && json.keys.p256dh) || "",
        auth: (json.keys && json.keys.auth) || "",
        device_label: (navigator.userAgent || "").slice(0, 80),
        updated_at: new Date().toISOString(),
      };
      const res = await sbFetch(`${SB_URL}/rest/v1/push_subscriptions?on_conflict=endpoint`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Prefer": "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(row),
      });
      if (!res.ok) {
        if (msgEl) {
          msgEl.textContent = `Could not save subscription (${res.status}). Run the push SQL in Supabase first.`;
          msgEl.style.color = "#fca5a5";
        }
        await refreshPushStatusUI();
        return;
      }
      if (msgEl) {
        msgEl.textContent = "Notifications enabled on this device!";
        msgEl.style.color = "var(--sage)";
      }
      await refreshPushStatusUI();
    }

    async function unsubscribePushOnDevice() {
      const msgEl = document.getElementById("push-status-msg");
      const ln = getNativeLocalNotifs();
      if (ln) {
        setNativeNotifsEnabled(false);
        try {
          const pending = await ln.getPending();
          if (pending && Array.isArray(pending.notifications) && pending.notifications.length) {
            await ln.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
          }
        } catch (_e) {}
        if (msgEl) { msgEl.dataset.sticky = "1"; msgEl.textContent = "Notifications disabled."; msgEl.style.color = "var(--muted)"; }
        await refreshPushStatusUI();
        return;
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const ep = sub.endpoint;
          await sub.unsubscribe();
          if (getSbSession()) {
            await sbFetch(`${SB_URL}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(ep)}`, {
              method: "DELETE",
            });
          }
        }
        if (msgEl) { msgEl.dataset.sticky = "1"; msgEl.textContent = "Notifications disabled."; msgEl.style.color = "var(--muted)"; }
      } catch (_e) {
        if (msgEl) { msgEl.textContent = "Could not disable notifications."; msgEl.style.color = "#fca5a5"; }
      }
      await refreshPushStatusUI();
    }

    async function sendTestPush() {
      const msgEl = document.getElementById("push-status-msg");
      const testBtn = document.getElementById("btn-push-test");
      const ln = getNativeLocalNotifs();
      if (ln) {
        if (testBtn) testBtn.disabled = true;
        if (msgEl) { msgEl.dataset.sticky = "1"; msgEl.textContent = "Scheduling test alert (2s)..."; msgEl.style.color = "var(--muted)"; }
        try {
          await ln.schedule({
            notifications: [{
              id: 99999,
              title: "Northstar CRM",
              body: "Native Android notifications are working!",
              schedule: { at: new Date(Date.now() + 2000), allowWhileIdle: true },
            }],
          });
          if (msgEl) { msgEl.textContent = "Test notification sent! Check your notification shade."; msgEl.style.color = "var(--sage)"; }
        } catch (_e) {
          if (msgEl) { msgEl.textContent = "Could not schedule test notification."; msgEl.style.color = "#fca5a5"; }
        } finally {
          if (testBtn) testBtn.disabled = false;
        }
        return;
      }
      if (testBtn) testBtn.disabled = true;
      if (msgEl) { msgEl.dataset.sticky = "1"; msgEl.textContent = "Sending test notification..."; msgEl.style.color = "var(--muted)"; }
      try {
        const res = await sbFetch(`${SB_URL}/functions/v1/send-push`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "test", title: "Northstar CRM", body: "Background push notifications are working!" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const detail = data.error || data.message || data.msg || "";
          if (msgEl) {
            msgEl.textContent = detail ? `Test failed (${res.status}): ${detail}` : `Test failed (${res.status}).`;
            msgEl.style.color = "#fca5a5";
          }
        } else {
          if (msgEl) {
            msgEl.textContent = `Sent to ${data.sent || 0} device(s)!`;
            msgEl.style.color = "var(--sage)";
          }
        }
      } catch (_e) {
        if (msgEl) { msgEl.textContent = "Network error sending test."; msgEl.style.color = "#fca5a5"; }
      } finally {
        if (testBtn) testBtn.disabled = false;
      }
    }

    const DEFAULT_VIEW_KEY = "northstar_default_view_v1";
    function getDefaultViewPref() {
      try { return localStorage.getItem(DEFAULT_VIEW_KEY) || "last"; } catch (_e) { return "last"; }
    }
    function refreshDefaultViewUI() {
      const cur = getDefaultViewPref();
      document.querySelectorAll("[data-def-view]").forEach((btn) => {
        const active = btn.getAttribute("data-def-view") === cur;
        btn.classList.toggle("is-active", active);
        btn.style.borderColor = active ? "var(--gold-border)" : "transparent";
        btn.style.background = active ? "var(--gold-soft)" : "transparent";
        btn.style.color = active ? "var(--gold)" : "var(--muted)";
      });
    }
    const defViewWrap = document.getElementById("settings-default-view");
    if (defViewWrap) {
      defViewWrap.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-def-view]");
        if (!btn) return;
        const val = btn.getAttribute("data-def-view") || "last";
        try { localStorage.setItem(DEFAULT_VIEW_KEY, val); } catch (_e) {}
        refreshDefaultViewUI();
        showGlobalToast(`Default view: ${btn.textContent}`, false);
      });
    }
    const backupJsonBtn = document.getElementById("btn-settings-backup-json");
    if (backupJsonBtn) {
      backupJsonBtn.addEventListener("click", () => {
        try {
          const leads = Array.isArray(dashData && dashData.leads) ? dashData.leads : [];
          let waPrefs = {};
          try { waPrefs = JSON.parse(localStorage.getItem("northstar_wa_numbers_v1") || "{}") || {}; } catch (_e) {}
          const payload = {
            app: "Northstar CRM",
            version: "v262",
            exported_at: new Date().toISOString(),
            lead_count: leads.length,
            leads,
            os_state: (typeof osState === "object" && osState) ? osState : {},
            preferences: {
              default_view: (typeof getDefaultViewPref === "function") ? getDefaultViewPref() : "last",
              wa_number_map: waPrefs,
            },
          };
          const jsonStr = JSON.stringify(payload, null, 2);
          const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
          const d = new Date();
          const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          const fname = `northstar-crm-backup-${stamp}.json`;
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = fname;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
          showGlobalToast(`Backed up ${leads.length} leads (${fname})`, false);
        } catch (_err) {
          showGlobalToast("Could not export backup.", false);
        }
      });
    }
    const clearCacheBtn = document.getElementById("btn-settings-clear-cache");
    if (clearCacheBtn) {
      clearCacheBtn.addEventListener("click", async () => {
        clearCacheBtn.disabled = true;
        clearCacheBtn.textContent = "Clearing cache...";
        try {
          if ("caches" in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
          if ("serviceWorker" in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.update()));
          }
        } catch (_e) {}
        try { localStorage.setItem("northstar_return_settings_once_v1", "1"); } catch (_e) {}
        location.reload();
      });
    }

    let lastNonSettingsTab = "list";
    function refreshSettingsPageUI(hintMsg = "") {
      const emailEl = document.getElementById("cloud-auth-email");
      const emailDisp = document.getElementById("cloud-auth-email-display");
      const lastSyncEl = document.getElementById("settings-last-synced");
      const pwEl = document.getElementById("cloud-auth-password");
      const msgEl = document.getElementById("cloud-auth-msg");
      const badgeEl = document.getElementById("cloud-auth-badge");
      const signedInPanel = document.getElementById("cloud-signedin-panel");
      const signInForm = document.getElementById("cloud-signin-form");
      const s = getSbSession();
      const signedIn = Boolean(s && s.access_token);
      document.documentElement.classList.remove("boot-signedin");
      if (signedInPanel) signedInPanel.classList.toggle("hidden", !signedIn);
      if (signInForm) signInForm.classList.toggle("hidden", signedIn);
      if (emailDisp) emailDisp.textContent = (s && s.email) || "";
      if (lastSyncEl) {
        if (typeof lastSyncedAt !== "undefined" && lastSyncedAt) {
          const tStr = new Date(lastSyncedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
          lastSyncEl.textContent = `Last synced at ${tStr}`;
        } else {
          lastSyncEl.textContent = "Not synced yet in this session";
        }
      }
      refreshDefaultViewUI();
      if (emailEl) emailEl.value = (s && s.email) || "";
      if (pwEl) pwEl.value = "";
      if (msgEl) {
        msgEl.textContent = hintMsg || "";
        msgEl.style.color = hintMsg ? "#fbbf24" : "var(--muted)";
      }
      if (badgeEl) {
        badgeEl.textContent = signedIn ? "Signed in" : "Not signed in";
        badgeEl.style.color = signedIn ? "var(--sage)" : "var(--muted)";
      }
      const pMsg = document.getElementById("push-status-msg");
      if (pMsg) { delete pMsg.dataset.sticky; pMsg.textContent = ""; }
      refreshPushStatusUI();
    }
    function openCloudAuthModal(hintMsg = "") {
      if (isHostedRemote && !getSbSession()) {
        showAuthGate(hintMsg);
        return;
      }
      if (typeof currentMobileTab !== "undefined" && currentMobileTab && currentMobileTab !== "settings") {
        lastNonSettingsTab = currentMobileTab;
      }
      refreshSettingsPageUI(hintMsg);
      if (typeof switchMobileTab === "function") switchMobileTab("settings");
    }
    function promptCloudKey() {
      if (typeof currentMobileTab !== "undefined" && currentMobileTab === "settings") {
        switchMobileTab(lastNonSettingsTab || "list");
        return;
      }
      openCloudAuthModal();
    }
    const authGateForm = document.getElementById("auth-gate-form");
    if (authGateForm) {
      const pwToggle = document.getElementById("auth-gate-pw-toggle");
      const pwInput = document.getElementById("auth-gate-password");
      if (pwToggle && pwInput) {
        pwToggle.addEventListener("click", () => {
          const showing = pwInput.type === "text";
          pwInput.type = showing ? "password" : "text";
          pwToggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
          pwToggle.setAttribute("title", showing ? "Show password" : "Hide password");
        });
      }
      authGateForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = (document.getElementById("auth-gate-email").value || "").trim();
        const password = document.getElementById("auth-gate-password").value || "";
        const errEl = document.getElementById("auth-gate-err");
        const subBtn = document.getElementById("auth-gate-submit");
        if (!email || !password) {
          errEl.textContent = "Please enter both email and password.";
          return;
        }
        errEl.textContent = "";
        subBtn.disabled = true;
        subBtn.textContent = "Signing in...";
        try {
          const sess = await sbTokenRequest("password", { email, password });
          if (!sess || !sess.access_token) {
            errEl.textContent = "Invalid email or password.";
            return;
          }
          saveSbSession(sess);
          document.getElementById("cloud-setup-banner").classList.add("hidden");
          hideAuthGate();
          showGlobalToast(`Signed in as ${sess.email}`, false);
          await fetchLeads(true);
          if (rtSocket) { try { rtSocket.close(); } catch (_e) {} rtSocket = null; }
          connectRealtime();
        } catch (_err) {
          errEl.textContent = "Network error. Please try again.";
        } finally {
          subBtn.disabled = false;
          subBtn.textContent = "Sign In";
        }
      });
    }
    const settingsBackBtn = document.getElementById("btn-cloud-cancel");
    if (settingsBackBtn) {
      settingsBackBtn.addEventListener("click", () => {
        if (typeof switchMobileTab === "function") switchMobileTab(lastNonSettingsTab || "list");
      });
    }
    const syncNowSettingsBtn = document.getElementById("btn-settings-sync-now");
    if (syncNowSettingsBtn) {
      syncNowSettingsBtn.addEventListener("click", async () => {
        syncNowSettingsBtn.disabled = true;
        syncNowSettingsBtn.textContent = "Syncing…";
        try {
          if (getOfflineQueue().length) await syncOfflineQueue(false);
          await fetchLeads(true);
          if (typeof pullOsState === "function") await pullOsState(true);
          lastSyncedAt = Date.now();
          updateSyncLabel();
          showGlobalToast("All dashboards synced", false);
        } catch (_e) {
          showGlobalToast("Sync failed — check connection", false);
        } finally {
          syncNowSettingsBtn.disabled = false;
          syncNowSettingsBtn.textContent = "Sync All";
        }
      });
    }
    const pushToggleBtn = document.getElementById("btn-push-toggle");
    if (pushToggleBtn) {
      pushToggleBtn.addEventListener("click", async () => {
        const ln = getNativeLocalNotifs();
        if (ln) {
          if (isNativeNotifsEnabled()) {
            const perm = await ln.checkPermissions();
            if (perm.display === "granted") {
              await unsubscribePushOnDevice();
              return;
            }
          }
          await subscribePushOnDevice();
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) await unsubscribePushOnDevice();
        else await subscribePushOnDevice();
      });
    }
    const pushTestBtn = document.getElementById("btn-push-test");
    if (pushTestBtn) {
      pushTestBtn.addEventListener("click", sendTestPush);
    }
    const signOutBtn = document.getElementById("btn-cloud-signout");
    if (signOutBtn) {
      signOutBtn.addEventListener("click", () => {
        clearSbSession();
        if (rtSocket) { try { rtSocket.close(); } catch (_e) {} rtSocket = null; }
        if (isHostedRemote) showAuthGate("Signed out.");
        else refreshSettingsPageUI("Signed out. Sign in to sync again.");
      });
    }
    const signInSettingsBtn = document.getElementById("btn-cloud-signin");
    if (signInSettingsBtn) {
      signInSettingsBtn.addEventListener("click", async () => {
        const email = (document.getElementById("cloud-auth-email").value || "").trim();
        const password = document.getElementById("cloud-auth-password").value || "";
        const msgEl = document.getElementById("cloud-auth-msg");
        if (!email || !password) {
          msgEl.textContent = "Please enter both email and password.";
          msgEl.style.color = "#fca5a5";
          return;
        }
        msgEl.textContent = "Signing in...";
        msgEl.style.color = "var(--muted)";
        try {
          const sess = await sbTokenRequest("password", { email, password });
          if (!sess || !sess.access_token) {
            msgEl.textContent = "Sign-in failed. Check your email and password.";
            msgEl.style.color = "#fca5a5";
            return;
          }
          saveSbSession(sess);
          document.getElementById("cloud-setup-banner").classList.add("hidden");
          hideAuthGate();
          refreshSettingsPageUI();
          showGlobalToast(`Signed in as ${sess.email}`, false);
          await fetchLeads(true);
          if (rtSocket) { try { rtSocket.close(); } catch (_e) {} rtSocket = null; }
          connectRealtime();
        } catch (_err) {
          msgEl.textContent = "Network error while signing in.";
          msgEl.style.color = "#fca5a5";
        }
      });
    }
    if (isHostedRemote) {
      const srvBtn = document.getElementById("btn-server-url");
      srvBtn.classList.remove("hidden");
      srvBtn.addEventListener("click", promptCloudKey);
      document.getElementById("btn-connect-cloud").addEventListener("click", promptCloudKey);
      if (!getSbSession()) {
        showAuthGate();
      }
    }

    function esc(s) {
      return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    const SOCIAL_ICONS = {
      ig: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#ns-ig-g)"/><rect x="5.5" y="5.5" width="13" height="13" rx="3.8" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" stroke-width="1.9"/><circle cx="16.1" cy="7.9" r="1.05" fill="#fff"/></svg>',
      wa: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#25D366"/><path fill="#fff" d="M12 5.2a6.6 6.6 0 0 0-5.7 9.9l-.8 3 3.1-.8A6.6 6.6 0 1 0 12 5.2zm3.7 9.3c-.2.5-.9.9-1.3 1-.3.1-.8.1-1.3-.1a10.4 10.4 0 0 1-1.2-.4c-2.1-.9-3.4-3-3.5-3.1-.1-.1-.9-1.1-.9-2.2s.6-1.6.8-1.8c.2-.2.4-.3.6-.3h.4c.1 0 .3 0 .4.3l.6 1.4c.1.1.1.2 0 .4-.1.1-.1.2-.2.3l-.3.3c-.1.1-.2.2-.1.4.1.2.6 1 1.3 1.6.9.8 1.6 1.1 1.9 1.2.2.1.3.1.4-.1l.6-.7c.1-.2.3-.2.5-.1l1.4.7c.2.1.3.2.3.3.1.1.1.6-.1 1z"/></svg>',
      fb: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#1877F2"/><path fill="#fff" d="M15.4 12.8l.4-2.7h-2.6V8.4c0-.7.4-1.4 1.5-1.4h1.2V4.7s-1.1-.2-2.1-.2c-2.1 0-3.5 1.3-3.5 3.6v2H8v2.7h2.3v6.5h2.9v-6.5h2.2z"/></svg>',
      li: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#0A66C2"/><circle cx="7.4" cy="7.6" r="1.45" fill="#fff"/><rect x="6.15" y="10.1" width="2.5" height="7.7" rx="0.4" fill="#fff"/><path fill="#fff" d="M10.4 10.1h2.4v1.1h.04c.33-.63 1.15-1.3 2.38-1.3 2.54 0 3.01 1.67 3.01 3.85v4.05h-2.51v-3.59c0-.86-.02-1.96-1.2-1.96-1.2 0-1.38.94-1.38 1.9v3.65H10.4v-7.7z"/></svg>',
      tt: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#010101"/><path fill="#25F4EE" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z" transform="translate(-0.55 -0.4)"/><path fill="#FE2C55" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z" transform="translate(0.55 0.45)"/><path fill="#fff" d="M14.1 6.2v7.6a2.35 2.35 0 1 1-1.65-2.24V9.4a4.5 4.5 0 1 0 3.8 4.44V9.9a5.2 5.2 0 0 0 3.05.98V8.7a3.08 3.08 0 0 1-3.05-2.5H14.1z"/></svg>',
      dc: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#5865F2"/><path fill="#fff" d="M17.35 8.05a11.8 11.8 0 0 0-2.96-.92.05.05 0 0 0-.05.02c-.13.23-.27.53-.37.76a10.9 10.9 0 0 0-3.28 0 7.7 7.7 0 0 0-.38-.76.05.05 0 0 0-.05-.02c-1.02.18-2.01.49-2.96.92a.04.04 0 0 0-.02.02c-1.88 2.81-2.4 5.55-2.14 8.26a.05.05 0 0 0 .02.03 11.9 11.9 0 0 0 3.63 1.83.05.05 0 0 0 .05-.02c.28-.38.53-.79.74-1.22a.05.05 0 0 0-.03-.07 7.8 7.8 0 0 1-1.12-.53.05.05 0 0 1 0-.08l.22-.17a.05.05 0 0 1 .05-.01c2.35 1.07 4.9 1.07 7.22 0a.05.05 0 0 1 .05.01l.22.17a.05.05 0 0 1 0 .08c-.36.21-.73.39-1.12.53a.05.05 0 0 0-.03.07c.22.43.47.84.74 1.22a.05.05 0 0 0 .05.02 11.85 11.85 0 0 0 3.63-1.83.05.05 0 0 0 .02-.03c.3-3.13-.51-5.84-2.14-8.26a.04.04 0 0 0-.02-.02zM9.8 14.66c-.71 0-1.3-.65-1.3-1.45s.58-1.45 1.3-1.45c.72 0 1.31.66 1.3 1.45 0 .8-.58 1.45-1.3 1.45zm4.8 0c-.71 0-1.3-.65-1.3-1.45s.58-1.45 1.3-1.45c.72 0 1.31.66 1.3 1.45 0 .8-.58 1.45-1.3 1.45z"/></svg>',
      x: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#111110"/><path fill="#fff" d="M15.86 6h2.17l-4.74 5.42L18.88 18h-4.36l-3.42-4.46L7.2 18H5.03l5.07-5.8L4.75 6h4.47l3.09 4.08L15.86 6zm-.76 10.67h1.2L8.56 7.26H7.27l7.83 9.41z"/></svg>',
      yt: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#FF0000"/><polygon points="10.2 8.7 16.2 12 10.2 15.3" fill="#fff"/></svg>',
      tg: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#229ED9"/><path fill="#fff" d="M17.3 7.6 15.5 16.1c-.14.6-.5.75-1.01.47l-2.79-2.06-1.35 1.3c-.15.15-.27.27-.56.27l.2-2.83 5.16-4.66c.22-.2-.05-.31-.35-.11L8.4 12.5 5.66 11.64c-.6-.19-.61-.6.13-.88l10.68-4.12c.5-.18.93.12.83.96z"/></svg>',
      pin: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#E60023"/><path fill="#fff" d="M12.1 6.2c-3.2 0-4.9 2.2-4.9 4.5 0 1.1.6 2.4 1.6 2.8.15.06.23 0 .26-.13l.26-1.04c.03-.1.01-.18-.07-.28-.33-.4-.6-.98-.6-1.7 0-1.7 1.3-3.2 3.3-3.2 1.8 0 2.9 1.1 2.9 2.7 0 2-.9 3.6-2.2 3.6-.7 0-1.25-.58-1.08-1.3.2-.86.6-1.78.6-2.4 0-.55-.3-1.01-.91-1.01-.72 0-1.3.75-1.3 1.75 0 .64.22 1.07.22 1.07s-.72 3.07-.86 3.63c-.22.92-.13 2.13-.04 2.9.01.07.1.09.14.03.06-.08.8-1.15 1.05-2.06.07-.26.38-1.48.38-1.48.2.38.78.7 1.4.7 1.85 0 3.1-1.7 3.1-3.9 0-1.95-1.6-3.7-3.95-3.7z"/></svg>',
      threads: '<svg class="social-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#141412"/><path fill="#fff" d="M12.2 6.8c2.6 0 4.2 1.4 4.7 3.6l-1.35.35c-.35-1.5-1.4-2.6-3.35-2.6-2.3 0-3.7 1.65-3.7 3.85s1.4 3.85 3.7 3.85c1.5 0 2.55-.65 3.1-1.75.4-.8.45-1.7-.05-2.35-.4-.5-1.05-.8-1.95-.85-.55 1.5-1.65 2.3-2.95 2.2-.95-.08-1.65-.7-1.6-1.6.06-.95.95-1.55 2.15-1.55.55 0 1.05.08 1.5.23-.05-.55-.3-.9-.85-1-.5-.1-1.05.05-1.45.4l-.85-.95c.6-.55 1.5-.85 2.5-.75 1.25.12 2.05.9 2.15 2.15.65.18 1.15.5 1.5.95.8 1.02.75 2.48.18 3.6-.75 1.5-2.25 2.45-4.3 2.45-3.15 0-5.1-2.2-5.1-5.2s1.95-5.2 5.1-5.2zm-.9 5.3c-.7 0-1.15.25-1.18.62-.03.32.25.56.68.6.65.05 1.25-.42 1.52-1.14-.32-.06-.67-.08-1.02-.08z"/></svg>',
      gmail: '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285f4" d="M2 7.5V19a1.5 1.5 0 0 0 1.5 1.5H7V11L2 7.5z"/><path fill="#34a853" d="M22 7.5V19a1.5 1.5 0 0 1-1.5 1.5H17V11l5-3.5z"/><path fill="#fbbc04" d="M17 11V5.5l2.2-1.65A1.75 1.75 0 0 1 22 5.25V7.5L17 11z"/><path fill="#ea4335" d="M7 11V5.5L12 9.25 17 5.5V11l-5 3.75L7 11z"/><path fill="#c5221f" d="M2 5.25a1.75 1.75 0 0 1 2.8-1.4L7 5.5V11L2 7.5V5.25z"/></svg>',
      call: '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.58.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.58 1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>',
      other: '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>',
      cal: '<svg class="social-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>',
      fu: '<svg class="social-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
      user: '<svg class="social-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>',
    };

    const CHANNEL_ICON_MAP = {
      "Cold Call": SOCIAL_ICONS.call,
      "Instagram DM": SOCIAL_ICONS.ig,
      "Cold Email": SOCIAL_ICONS.gmail,
      "LinkedIn": SOCIAL_ICONS.li,
      "WhatsApp": SOCIAL_ICONS.wa,
      "TikTok": SOCIAL_ICONS.tt,
      "Facebook": SOCIAL_ICONS.fb,
      "X": SOCIAL_ICONS.x,
      "Other": SOCIAL_ICONS.other,
    };

    function channelDisplayName(ch) {
      return ch === "Instagram DM" ? "Instagram" : String(ch || "");
    }

    function channelLabelHtml(ch) {
      const icon = CHANNEL_ICON_MAP[ch] || "";
      return `<span class="ch-opt-lbl">${icon}<span>${esc(channelDisplayName(ch))}</span></span>`;
    }

    function formatChannelsSubHtml(lead) {
      const chList = Array.isArray(lead.channels) && lead.channels.length
        ? lead.channels
        : String(lead.channel || "Cold Call").split(",").map((s) => s.trim()).filter(Boolean);
      return chList.map((c) => channelLabelHtml(c)).join(`<span style="opacity:0.45;">, </span>`);
    }

    const CHANNELS = ["Cold Call", "Instagram DM", "Cold Email", "LinkedIn", "WhatsApp", "TikTok", "Facebook", "X", "Other"];
    const PRIMARY_PROBLEMS = [
      { short: "No popup", full: "No signup popup" },
      { short: "No incentive", full: "No incentive" },
      { short: "No footer", full: "No footer form" },
      { short: "No welcome", full: "No welcome flow" },
    ];
    const EXTRA_PROBLEMS = [
      "Landed in spam",
      "Double opt-in",
      "Weak abandoned cart",
      "No SMS",
    ];
    const NOTE_PRESETS = [
      "Left voicemail",
      "Gatekeeper",
      "Sent email",
      "Sent DM",
      "Requested deck",
      "Busy — call later",
    ];
    let selectedChannels = ["Cold Call"];
    let dashData = { leads: [] };
    let listStatusFilter = "";
    let listChannelFilter = "";
    let listNicheFilter = "";
    let listSortMode = "sheet";
    let selectMode = false;
    const selectedLeadIds = new Set();
    const tabScrollY = { add: 0, list: 0, analytics: 0 };
    let currentMobileTab = "add";
    const scrollTopBtnEl = document.getElementById("btn-scroll-top");
    let editingLeadId = null;
    let editReturnTab = null;
    let editReturnScrollY = 0;

    const todayIso = () => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const addDaysIso = (days) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    function isoToDmyShort(iso) {
      const full = isoToDmy(iso);
      const m = String(full || "").match(/^(\d{2}-\d{2}-)\d{2}(\d{2})$/);
      return m ? `${m[1]}${m[2]}` : full;
    }

    function isoToDmy(iso) {
      if (!iso) return "";
      const s = String(iso).trim();
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
      return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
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
    function countLeadsAddedOnDate(iso) {
      const list = (typeof dashData !== "undefined" && dashData && Array.isArray(dashData.leads)) ? dashData.leads : [];
      if (!iso || !list.length) return 0;
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        if (isLeadAddedToday(list[i], iso)) n++;
      }
      return n;
    }
    function isLeadProspectingHabit(h) {
      return Boolean(h && h.habit_type === "count" && /lead\s*prospect|prospecting|leads?\s*added/i.test(String(h.name || "")));
    }
    let _leadProspectSyncBusy = false;
    function syncLeadProspectingHabit(pushRemote = true) {
      if (_leadProspectSyncBusy) return false;
      const list = osState && osState.habits && Array.isArray(osState.habits.habits) ? osState.habits.habits : null;
      if (!list || !list.length) return false;
      const today = (dashData && dashData.today_str) || todayIso();
      const addedToday = countLeadsAddedOnDate(today);
      let changed = false;
      for (const h of list) {
        if (!isLeadProspectingHabit(h)) continue;
        h.daily_counts = h.daily_counts && typeof h.daily_counts === "object" ? h.daily_counts : {};
        if (Number(h.daily_counts[today] || 0) !== addedToday) {
          h.daily_counts[today] = addedToday;
          changed = true;
        }
      }
      if (changed && pushRemote && typeof pushOsModule === "function") {
        _leadProspectSyncBusy = true;
        pushOsModule("habits", osState.habits).catch(() => {}).finally(() => { _leadProspectSyncBusy = false; });
      }
      return changed;
    }
    document.getElementById("f-date").value = todayIso();

    function cleanDomain(raw) {
      const s = String(raw || "").trim();
      if (!s) return "";
      try {
        const u = new URL(s.startsWith("http") ? s : "https://" + s);
        return u.hostname.replace(/^www\./i, "");
      } catch (_e) {
        return s;
      }
    }

    function syncUrlOpenBtn() {
      const btn = document.getElementById("btn-open-url");
      const urlEl = document.getElementById("f-url");
      if (!btn || !urlEl) return;
      const val = String(urlEl.value || "").trim();
      btn.classList.toggle("hidden", !val || !val.includes("."));
    }

    let lastUrlHostForAutofill = "";

    function applyCleanUrl(raw) {
      const urlEl = document.getElementById("f-url");
      const clean = cleanDomain(raw !== undefined ? raw : urlEl.value);
      urlEl.value = clean;
      syncUrlOpenBtn();
      const brandEl = document.getElementById("f-brand");
      const nicheEl = document.getElementById("f-niche");
      if (!editingLeadId && clean && clean.includes(".")) {
        const cleanKey = clean.toLowerCase();
        if (cleanKey !== lastUrlHostForAutofill) {
          lastUrlHostForAutofill = cleanKey;
          const slugTitle = clean.split(".")[0].replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
          if (brandEl) {
            brandEl.value = slugTitle;
            brandEl.dataset.autoBrand = slugTitle;
          }
          if (nicheEl) {
            nicheEl.value = "";
            if (typeof renderNicheMenu === "function") renderNicheMenu();
          }
          renderContactSuggestions(null);
        }
      } else if (brandEl && !brandEl.value.trim() && clean) {
        brandEl.value = clean.split(".")[0].replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      }
      checkDuplicate();
      schedulePhoneNicheDetect();
    }

    async function readClipboardText() {
      try {
        const capClip = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Clipboard;
        if (capClip && typeof capClip.read === "function") {
          const res = await capClip.read();
          if (res && typeof res.value === "string" && res.value.trim()) return res.value;
        }
      } catch (_e) {}
      try {
        if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
          const txt = await navigator.clipboard.readText();
          if (txt && txt.trim()) return txt;
        }
      } catch (_e) {}
      return "";
    }

    document.getElementById("btn-open-url")?.addEventListener("click", () => {
      const urlEl = document.getElementById("f-url");
      const raw = String((urlEl && urlEl.value) || "").trim();
      if (!raw || !raw.includes(".")) {
        showToast("Enter a website URL first", true);
        return;
      }
      const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      window.open(target, "_blank", "noopener,noreferrer");
    });

    document.getElementById("btn-paste-url").addEventListener("click", async () => {
      const urlEl = document.getElementById("f-url");
      const clip = await readClipboardText();
      if (clip && clip.trim()) {
        applyCleanUrl(clip);
        return;
      }
      urlEl.focus();
      try {
        if (document.execCommand && document.execCommand("paste") && urlEl.value.trim()) {
          applyCleanUrl(urlEl.value);
          return;
        }
      } catch (_e) {}
      if (urlEl.value.trim()) {
        applyCleanUrl(urlEl.value);
      } else {
        showToast("Tap & paste into Website URL — it auto-cleans.", true);
      }
    });

    document.getElementById("f-url").addEventListener("input", () => {
      syncUrlOpenBtn();
    });
    document.getElementById("f-url").addEventListener("paste", () => {
      setTimeout(() => applyCleanUrl(), 0);
    });
    document.getElementById("f-url").addEventListener("blur", () => {
      const urlEl = document.getElementById("f-url");
      if (urlEl.value.trim()) applyCleanUrl(urlEl.value);
      syncUrlOpenBtn();
    });
    syncUrlOpenBtn();

    const STATUSES = ["To Call", "Called", "Didn't Connect", "Follow-up", "Replied", "Booked", "Won", "Lost"];
    const NICHE_PRESETS = ["Skincare", "Apparel", "Face & Body Care", "Beauty", "Supplements", "Beverages", "Food", "Clothing Accessories", "Candy & Sweets", "Perfumes & Fragrances"];

    function updateMoreSummary() {
      const el = document.getElementById("more-summary-text");
      if (!el) return;
      const fu = document.getElementById("f-followup").value;
      const ft = (document.getElementById("f-followup-time") || {}).value || "";
      const dv = Number(String(document.getElementById("f-deal-value").value || "").replace(/,/g, "")) || 0;
      const notes = (document.getElementById("f-notes").value || "").trim();
      const parts = [];
      if (fu) parts.push(`FU: ${isoToDmyShort(fu)}${ft ? ` · ${formatTime12h(ft)}` : ""}`);
      if (dv > 0) parts.push(`$${Math.round(dv).toLocaleString()}`);
      if (notes) parts.push("Has notes");
      el.textContent = parts.length ? `Follow-up, Deal & Notes (${parts.join(" · ")})` : "Follow-up, Deal & Notes";
    }

    const stripLinkProtocols = (s) => String(s || "").replace(/https?:\/\//gi, "");

    function autoResizeTextarea(id, minH, maxH) {
      const el = document.getElementById(id);
      if (!el) return;
      el.style.height = `${minH}px`;
      const sh = el.scrollHeight;
      if (sh > minH) el.style.height = `${Math.min(maxH, sh)}px`;
    }

    function autoResizeInfo() {
      autoResizeTextarea("f-info", 35, 150);
    }

    function autoResizeAddTextareas() {
      autoResizeTextarea("f-info", 35, 150);
      autoResizeTextarea("f-problem", 48, 160);
      autoResizeTextarea("f-notes", 48, 160);
    }

    document.getElementById("btn-paste-info")?.addEventListener("click", async () => {
      const infoEl = document.getElementById("f-info");
      const clip = await readClipboardText();
      if (clip && clip.trim()) {
        const cleaned = stripLinkProtocols(clip.trim());
        const cur = infoEl.value.trim();
        if (cur && !cur.includes(cleaned)) {
          infoEl.value = `${cur}\n${cleaned}`;
        } else {
          infoEl.value = cleaned;
        }
        infoEl.dispatchEvent(new Event("input"));
        return;
      }
      infoEl.focus();
      try {
        if (document.execCommand && document.execCommand("paste") && infoEl.value.trim()) {
          infoEl.dispatchEvent(new Event("input"));
          return;
        }
      } catch (_e) {}
      showToast("Tap & paste into Contact Info — channel auto-detects.", true);
    });

    const channelBtnEl = document.getElementById("btn-channel");
    const channelMenuEl = document.getElementById("channel-menu");
    const statusBtnEl = document.getElementById("btn-status");
    const statusMenuEl = document.getElementById("status-menu");
    const nicheBtnEl = document.getElementById("btn-niche");
    const nicheMenuEl = document.getElementById("niche-menu");

    function closeFormDropdowns() {
      [
        [channelMenuEl, channelBtnEl],
        [statusMenuEl, statusBtnEl],
        [nicheMenuEl, nicheBtnEl],
        [document.getElementById("sort-leads-menu"), document.getElementById("btn-toggle-filters")],
        [document.getElementById("extra-prob-menu"), document.getElementById("btn-extra-prob")],
      ].forEach(([menu, btn]) => {
        if (menu) menu.classList.add("hidden");
        if (btn) btn.setAttribute("aria-expanded", "false");
      });
      closeDatePopover();
      closeSheetChannelMenu();
      closeCardStatusMenu();
    }

    function fitDropdownMenu(menu, anchor) {
      if (!menu || !anchor) return;
      menu.style.left = "";
      menu.style.right = "";
      menu.style.top = "";
      menu.style.bottom = "";
      const pad = 10;
      let r = menu.getBoundingClientRect();
      if (r.right > window.innerWidth - pad) {
        menu.style.left = "auto";
        menu.style.right = "0px";
        r = menu.getBoundingClientRect();
      }
      if (r.left < pad) {
        menu.style.right = "auto";
        menu.style.left = `${pad - anchor.getBoundingClientRect().left}px`;
        r = menu.getBoundingClientRect();
      }
      if (menu.classList.contains("dropdown-menu-up") && r.top < 64) {
        menu.style.bottom = "auto";
        menu.style.top = "calc(100% + 6px)";
      } else if (!menu.classList.contains("dropdown-menu-up") && r.bottom > window.innerHeight - 62) {
        menu.style.top = "auto";
        menu.style.bottom = "calc(100% + 6px)";
      }
    }

    function renderStatusDropdown(val) {
      const st = STATUSES.includes(val) ? val : "To Call";
      document.getElementById("f-status").value = st;
      document.getElementById("btn-status-label").textContent = st;
      statusBtnEl.setAttribute("data-status", st);
      statusMenuEl.innerHTML = STATUSES.map((s) => {
        const on = s === st;
        return `<button type="button" class="dropdown-opt ${on ? "active" : ""}" data-st="${esc(s)}"><span>${esc(s)}</span><span class="dropdown-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
    }
    renderStatusDropdown("To Call");

    statusBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = statusMenuEl.classList.contains("hidden");
      closeFormDropdowns();
      if (willOpen) {
        statusMenuEl.classList.remove("hidden");
        statusBtnEl.setAttribute("aria-expanded", "true");
        fitDropdownMenu(statusMenuEl, statusBtnEl);
      }
    });

    statusMenuEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const b = e.target.closest("[data-st]");
      if (!b) return;
      renderStatusDropdown(b.getAttribute("data-st"));
      closeFormDropdowns();
    });

    function getLearnedNiches() {
      const counts = new Map();
      const casings = new Map();
      const leads = (typeof dashData !== "undefined" && dashData && Array.isArray(dashData.leads)) ? dashData.leads : [];
      for (const l of leads) {
        const raw = String((l && l.niche) || "").trim();
        if (!raw) continue;
        const key = raw.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
        if (!casings.has(key)) casings.set(key, new Map());
        const cm = casings.get(key);
        cm.set(raw, (cm.get(raw) || 0) + 1);
      }
      const learned = [...counts.entries()]
        .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
        .map(([key]) => {
          const cm = casings.get(key);
          return [...cm.entries()].sort((a, b) => b[1] - a[1])[0][0];
        });
      const seen = new Set(learned.map((n) => n.toLowerCase()));
      for (const p of NICHE_PRESETS) {
        const pk = p.toLowerCase();
        if (!seen.has(pk)) {
          seen.add(pk);
          learned.push(p);
        }
      }
      return learned;
    }

    const NICHE_KEYWORDS = {
      "Skincare": ["skincare", "skin care", "serum", "moisturizer", "moisturiser", "cleanser", "sunscreen", "retinol", "niacinamide", "acne", "spf", "toner", "derma", "glow", "face wash", "sheet mask", "anti-aging", "hyaluronic", "exfoliant"],
      "Face & Body Care": ["body care", "bodycare", "body wash", "body lotion", "body butter", "body cream", "body oil", "body mist", "body loving", "bodyloving", "body love", "shower gel", "body scrub", "hand cream", "deodorant", "bath & body", "bath and body", "personal care", "grooming", "face & body", "face and body", "hair care", "haircare", "shampoo", "conditioner", "hair oil", "soap", "hygiene"],
      "Beauty": ["beauty", "makeup", "cosmetics", "lipstick", "foundation", "mascara", "concealer", "blush", "eyeshadow", "nail polish", "lip gloss", "lash", "brow", "glam", "skin tint"],
      "Apparel": ["apparel", "clothing", "fashion", "streetwear", "menswear", "womenswear", "t-shirt", "tshirt", "hoodie", "jacket", "denim", "jeans", "dress", "kurta", "saree", "ethnic", "activewear", "athleisure", "sportswear", "outerwear", "knitwear", "linen", "wardrobe", "garment", "jogger", "trouser", "legging", "footwear", "sneaker", "shoes", "shirt", "wear"],
      "Clothing Accessories": ["accessories", "jewellery", "jewelry", "watches", "belt", "wallet", "sunglass", "eyewear", "handbag", "tote", "backpack", "bracelet", "necklace", "earring", "socks", "scarf"],
      "Supplements": ["supplement", "protein", "whey", "creatine", "vitamin", "multivitamin", "nutra", "nutraceutical", "wellness", "collagen", "probiotic", "electrolyte", "ashwagandha", "biotin", "omega", "pre-workout", "capsule", "ayurved", "immunity", "nutrition", "herbal"],
      "Beverages": ["beverage", "coffee", "tea", "matcha", "chai", "brew", "roaster", "espresso", "soda", "juice", "kombucha", "hydration", "sparkling", "energy drink", "drink", "cold brew", "cocoa"],
      "Candy & Sweets": ["candy", "sweets", "chocolate", "confection", "mithai", "gummy", "gummies", "toffee", "caramel", "fudge", "dessert", "cookie", "brownie", "truffle", "cacao"],
      "Food": ["food", "snack", "granola", "oats", "cereal", "spice", "sauce", "pickle", "honey", "peanut butter", "nut butter", "pasta", "noodle", "chips", "makhana", "cracker", "bakery", "pantry", "dry fruit", "ghee", "condiment", "organic food"],
      "Perfumes & Fragrances": ["perfume", "fragrance", "scent", "cologne", "eau de parfum", "edp", "attar", "oud", "body mist", "diffuser", "aroma", "parfum"],
    };
    const NICHE_STOP_WORDS = new Set(["www", "com", "in", "co", "io", "ai", "life", "shop", "store", "online", "official", "india", "the", "and", "for", "with", "from", "your", "our", "get", "try", "my", "by", "club", "house", "brand", "labs", "lab", "net", "org", "xyz", "me", "us", "uk", "global", "direct", "home", "page"]);
    const _phoneNicheMetaCache = new Map();
    let _phoneNicheTimer = 0;

    function extractHostTokens(rawUrl) {
      const cleaned = cleanDomain(rawUrl || "").toLowerCase();
      return cleaned.replace(/[^a-z0-9]+/g, " ").trim();
    }

    function matchNicheFromText(rawUrl, title, description, allowedList) {
      const canonical = new Map();
      for (const n of allowedList || []) {
        const s = String(n || "").trim();
        if (s && !canonical.has(s.toLowerCase())) canonical.set(s.toLowerCase(), s);
      }
      if (!canonical.size) return "";
      const domainTxt = extractHostTokens(rawUrl);
      const titleTxt = String(title || "").toLowerCase();
      const descTxt = String(description || "").toLowerCase();
      const scores = new Map();
      const add = (k, pts) => { if (canonical.has(k)) scores.set(k, (scores.get(k) || 0) + pts); };
      const kwMatch = (txt, kw) => {
        if (!txt) return false;
        const escKw = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = (kw.includes(" ") || kw.length <= 3) ? new RegExp(`\\b${escKw}\\b`) : new RegExp(escKw);
        return re.test(txt);
      };
      for (const [presetName, kws] of Object.entries(NICHE_KEYWORDS)) {
        const nk = presetName.toLowerCase();
        if (!canonical.has(nk)) continue;
        for (const kw of kws) {
          if (kwMatch(domainTxt, kw)) add(nk, 3);
          if (kwMatch(titleTxt, kw)) add(nk, 3);
          if (kwMatch(descTxt, kw)) add(nk, 2);
        }
      }
      const presetKeySet = new Set(Object.keys(NICHE_KEYWORDS).map((k) => k.toLowerCase()));
      for (const nk of canonical.keys()) {
        if (presetKeySet.has(nk) || nk.length < 4) continue;
        if (domainTxt.includes(nk)) add(nk, 3);
        if (titleTxt.includes(nk)) add(nk, 3);
        if (descTxt.includes(nk)) add(nk, 2);
      }
      const leads = (typeof dashData !== "undefined" && dashData && Array.isArray(dashData.leads)) ? dashData.leads : [];
      if (leads.length && domainTxt) {
        const toks = new Set(domainTxt.split(/\s+/).filter((t) => t.length >= 4 && !NICHE_STOP_WORDS.has(t)));
        if (toks.size) {
          for (const l of leads) {
            const ln = String((l && l.niche) || "").trim().toLowerCase();
            if (!canonical.has(ln)) continue;
            const lToks = extractHostTokens((l && l.website_url) || "").split(/\s+/);
            if (lToks.some((t) => toks.has(t))) add(ln, 2);
          }
        }
      }
      let bestK = "";
      let bestScore = 0;
      for (const [k, sc] of scores.entries()) {
        if (sc > bestScore) { bestScore = sc; bestK = k; }
      }
      return bestScore >= 2 ? (canonical.get(bestK) || "") : "";
    }

    let _currentContactSuggestions = [];

    function getContactChipData(kind, val) {
      const v = String(val || "").trim();
      if (kind === "phone") return { icon: SOCIAL_ICONS.call, label: v };
      if (kind === "email") return { icon: SOCIAL_ICONS.gmail, label: v };
      const low = v.toLowerCase();
      if (low.startsWith("instagram.com/")) return { icon: SOCIAL_ICONS.ig, label: `@${v.split("/")[1] || ""}` };
      if (low.startsWith("facebook.com/")) return { icon: SOCIAL_ICONS.fb, label: v.split("/")[1] || v };
      if (low.startsWith("linkedin.com/")) return { icon: SOCIAL_ICONS.li, label: v.split("/").slice(1).join("/") || v };
      if (low.startsWith("youtube.com/")) return { icon: SOCIAL_ICONS.yt, label: v.split("/").slice(1).join("/") || v };
      if (low.startsWith("x.com/") || low.startsWith("twitter.com/")) return { icon: SOCIAL_ICONS.x, label: `@${v.split("/")[1] || ""}` };
      if (low.startsWith("wa.me/")) return { icon: SOCIAL_ICONS.wa, label: `+${v.split("/")[1] || ""}` };
      if (low.startsWith("tiktok.com/")) return { icon: SOCIAL_ICONS.tt, label: v.split("/")[1] || v };
      if (low.startsWith("discord.gg/") || low.startsWith("discord.com/")) return { icon: SOCIAL_ICONS.dc, label: v.split("/").slice(1).join("/") || "Discord" };
      if (low.startsWith("t.me/") || low.startsWith("telegram.me/")) return { icon: SOCIAL_ICONS.tg, label: `@${v.split("/")[1] || ""}` };
      if (low.startsWith("pinterest.com/")) return { icon: SOCIAL_ICONS.pin, label: v.split("/")[1] || v };
      if (low.startsWith("threads.net/")) return { icon: SOCIAL_ICONS.threads, label: v.split("/")[1] || v };
      return { icon: SOCIAL_ICONS.other, label: v };
    }

    function syncContactSuggestionStates() {
      const wrap = document.getElementById("f-contact-chips");
      const infoEl = document.getElementById("f-info");
      if (!wrap || !infoEl) return;
      const curLow = String(infoEl.value || "").toLowerCase();
      wrap.querySelectorAll(".contact-suggest-chip").forEach((btn) => {
        const raw = String(btn.getAttribute("data-contact-val") || "").toLowerCase();
        const digits = raw.replace(/\D/g, "");
        const hit = raw && (curLow.includes(raw) || (digits.length >= 10 && curLow.replace(/\D/g, "").includes(digits.slice(-10))));
        btn.classList.toggle("active", Boolean(hit));
      });
    }

    function renderContactSuggestions(contacts) {
      const wrap = document.getElementById("f-contact-chips");
      if (!wrap) return;
      const list = [];
      if (contacts && typeof contacts === "object") {
        (Array.isArray(contacts.phones) ? contacts.phones : []).forEach((v) => list.push({ kind: "phone", val: v }));
        (Array.isArray(contacts.emails) ? contacts.emails : []).forEach((v) => list.push({ kind: "email", val: v }));
        (Array.isArray(contacts.socials) ? contacts.socials : []).forEach((v) => list.push({ kind: "social", val: v }));
      }
      _currentContactSuggestions = list;
      if (!list.length) {
        wrap.innerHTML = "";
        wrap.classList.add("hidden");
        return;
      }
      wrap.innerHTML = list.map((it) => {
        const chip = getContactChipData(it.kind, it.val);
        return `<button type="button" class="contact-suggest-chip" data-contact-val="${esc(it.val)}" title="${esc(it.val)}">${chip.icon}<span>${esc(chip.label)}</span></button>`;
      }).join("");
      wrap.classList.remove("hidden");
      syncContactSuggestionStates();
    }

    document.getElementById("f-contact-chips")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-contact-val]");
      if (!btn) return;
      const val = String(btn.getAttribute("data-contact-val") || "").trim();
      const infoEl = document.getElementById("f-info");
      if (!val || !infoEl) return;
      const curParts = String(infoEl.value || "").split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      const valLow = val.toLowerCase();
      const valDigits = val.replace(/\D/g, "");
      const existingIdx = curParts.findIndex((p) => {
        const pl = p.toLowerCase();
        const pd = p.replace(/\D/g, "");
        return pl === valLow || (valDigits.length >= 10 && pd.length >= 10 && pd.slice(-10) === valDigits.slice(-10));
      });
      if (existingIdx >= 0) {
        curParts.splice(existingIdx, 1);
      } else {
        curParts.push(val);
      }
      infoEl.value = curParts.join(", ");
      infoEl.dispatchEvent(new Event("input", { bubbles: true }));
      checkDuplicate();
    });
    document.getElementById("f-info")?.addEventListener("input", syncContactSuggestionStates);

    function extractPhoneBrandFromMeta(rawUrl, siteName, title) {
      let hostSlug = "";
      try {
        hostSlug = (cleanDomain(rawUrl || "").toLowerCase().split(".")[0] || "").replace(/[^a-z0-9]/g, "");
      } catch (_e) {}
      const bad = new Set(["home", "homepage", "home page", "welcome", "index", "store", "shop", "online store", "just a moment", "attention required", "access denied", "403 forbidden", "404 not found", "loading", "coming soon"]);
      const isDomainLike = (s) => /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(String(s || "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, ""));
      const cleanCand = (raw) => {
        let s = String(raw || "").trim();
        if (!s) return "";
        s = s.replace(/^(welcome to|official site of|official store of|official website of)\s+/i, "").trim();
        s = s.split(/\s*(?:\||–|—|·|•|::|\s+-\s+|\s*:\s+)/)[0].trim();
        s = s.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
        if (!s || s.length < 2 || s.length > 48 || bad.has(s.toLowerCase()) || isDomainLike(s)) return "";
        if (s === s.toLowerCase() && /[a-z]/.test(s)) {
          s = s.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
        }
        return s;
      };
      const matches = (cand) => {
        if (!hostSlug) return true;
        const cSlug = cand.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!cSlug) return false;
        if (cSlug === hostSlug || cSlug.includes(hostSlug) || hostSlug.includes(cSlug)) return true;
        const firstWord = (cand.toLowerCase().split(/\s+/)[0] || "").replace(/[^a-z0-9]/g, "");
        return firstWord.length >= 3 && hostSlug.includes(firstWord);
      };
      const sn = cleanCand(siteName);
      if (sn && matches(sn)) return sn;
      const ti = cleanCand(title);
      if (ti && matches(ti)) return ti;
      return "";
    }

    function schedulePhoneNicheDetect() {
      const urlEl = document.getElementById("f-url");
      const nicheEl = document.getElementById("f-niche");
      const brandEl = document.getElementById("f-brand");
      if (!urlEl || !nicheEl) return;
      if (editingLeadId) return;
      const rawUrl = urlEl.value.trim();
      if (!rawUrl || !rawUrl.includes(".")) return;
      const allowed = getLearnedNiches();
      const instantHost = cleanDomain(rawUrl).toLowerCase();
      if (instantHost && instantHost !== lastUrlHostForAutofill) {
        lastUrlHostForAutofill = instantHost;
        if (brandEl) {
          const slugTitle = instantHost.split(".")[0].replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
          brandEl.value = slugTitle;
          brandEl.dataset.autoBrand = slugTitle;
        }
        nicheEl.value = "";
      }
      if (!nicheEl.value.trim()) {
        const instant = matchNicheFromText(rawUrl, "", "", allowed);
        if (instant) {
          nicheEl.value = instant;
          if (typeof renderNicheMenu === "function") renderNicheMenu();
        }
      }
      if (_phoneNicheTimer) clearTimeout(_phoneNicheTimer);
      _phoneNicheTimer = setTimeout(async () => {
        const targetUrl = urlEl.value.trim();
        if (!targetUrl || !targetUrl.includes(".") || editingLeadId) return;
        const host = cleanDomain(targetUrl).toLowerCase();
        const slugGuess = (host.split(".")[0] || "").replace(/-/g, " ").toLowerCase();
        const needBrand = Boolean(brandEl);
        const needNiche = true;
        if (!needBrand && !needNiche) return;
        let meta = _phoneNicheMetaCache.get(host);
        if (!meta && typeof SB_URL === "string" && SB_URL) {
          try {
            const ctrl = new AbortController();
            const to = setTimeout(() => ctrl.abort(), 5000);
            const headers = { "Content-Type": "application/json" };
            if (typeof SB_KEY === "string" && SB_KEY) headers["apikey"] = SB_KEY;
            const resp = await fetch(`${SB_URL}/functions/v1/detect-niche`, {
              method: "POST",
              headers,
              signal: ctrl.signal,
              body: JSON.stringify({ url: targetUrl }),
            });
            clearTimeout(to);
            if (resp.ok) {
              const data = await resp.json().catch(() => ({}));
              meta = {
                title: String(data.title || ""),
                description: String(data.description || ""),
                site_name: String(data.site_name || ""),
                brand: String(data.brand || ""),
                has_footer_form: (data.has_footer_form === true || data.has_footer_form === false) ? data.has_footer_form : null,
                esp: String(data.esp || ""),
                platform: String(data.platform || ""),
                contacts: data.contacts && typeof data.contacts === "object" ? data.contacts : null,
              };
              if (meta.title || meta.description || meta.site_name || meta.brand || meta.has_footer_form !== null || meta.esp || meta.platform || meta.contacts) _phoneNicheMetaCache.set(host, meta);
            }
          } catch (_e) {}
        }
        if (meta && urlEl.value.trim() === targetUrl) {
          const found = matchNicheFromText(targetUrl, meta.title, meta.description, getLearnedNiches());
          if (found) {
            nicheEl.value = found;
            if (typeof renderNicheMenu === "function") renderNicheMenu();
          }
          if (brandEl) {
            const rawMetaBrand = String(meta.brand || "").trim();
            const safeMetaBrand = rawMetaBrand && !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(rawMetaBrand.replace(/^https?:\/\//i, "").replace(/\/.*$/, "")) ? rawMetaBrand : "";
            const foundBrand = safeMetaBrand || extractPhoneBrandFromMeta(targetUrl, meta.site_name, meta.title);
            if (foundBrand) {
              const displayBrand = (foundBrand === foundBrand.toLowerCase() && /[a-z]/.test(foundBrand))
                ? foundBrand.replace(/\b[a-z]/g, (ch) => ch.toUpperCase())
                : foundBrand;
              brandEl.value = displayBrand;
              brandEl.dataset.autoBrand = displayBrand;
            }
          }
          const auditHintEl = document.getElementById("f-audit-hint");
          const hintPills = [];
          if (meta.platform) {
            hintPills.push(`<span class="f-audit-pill">Platform: ${esc(meta.platform)}</span>`);
          }
          if (meta.has_footer_form === false) {
            const probInp = document.getElementById("f-problem");
            const curParts = probInp ? probInp.value.split(",").map((s) => s.trim()).filter(Boolean) : [];
            if (probInp && !curParts.some((x) => /footer/i.test(x))) {
              toggleProblemValue("No footer form");
            }
            hintPills.push(`<span class="f-audit-pill is-warn">No footer form detected</span>`);
          } else if (meta.has_footer_form === true) {
            hintPills.push(`<span class="f-audit-pill">Footer form found</span>`);
          }
          if (meta.esp) {
            const POPUP_TOOLS = new Set(["Alia", "Amped", "Privy", "Justuno", "Wisepops", "OptiMonk", "Sleeknote", "OptinMonster", "Poptin", "Shopify Forms", "Recart", "BDOW (Sumo)", "Popupsmart", "Popconvert", "Wheelio", "Spin-a-Sale", "MailMunch", "ConvertBox", "Hello Bar", "Adoric", "Leadpages", "Thrive Leads"]);
            const WA_TOOLS = new Set(["BiteSpeed", "LimeChat", "Interakt", "Wati", "Bik", "QuickReply", "AiSensy", "Spur", "Zoko", "DelightChat", "DoubleTick", "Contlo", "Gupshup", "Shiprocket Engage"]);
            const CHECKOUT_TOOLS = new Set(["GoKwik"]);
            const espList = [], popupList = [], waList = [], checkoutList = [];
            String(meta.esp).split(",").map((s) => s.trim()).filter(Boolean).forEach((tool) => {
              if (POPUP_TOOLS.has(tool)) popupList.push(tool);
              else if (WA_TOOLS.has(tool)) waList.push(tool);
              else if (CHECKOUT_TOOLS.has(tool)) checkoutList.push(tool);
              else espList.push(tool);
            });
            if (espList.length) hintPills.push(`<span class="f-audit-pill">ESP: ${esc(espList.join(", "))}</span>`);
            if (popupList.length) hintPills.push(`<span class="f-audit-pill">Popup: ${esc(popupList.join(", "))}</span>`);
            if (waList.length) hintPills.push(`<span class="f-audit-pill">WA: ${esc(waList.join(", "))}</span>`);
            if (checkoutList.length) hintPills.push(`<span class="f-audit-pill">Checkout: ${esc(checkoutList.join(", "))}</span>`);
          }
          if (auditHintEl) {
            auditHintEl.innerHTML = hintPills.join("");
            auditHintEl.classList.toggle("hidden", hintPills.length === 0);
          }
          renderContactSuggestions(meta.contacts || null);
        }
      }, 450);
    }

    document.getElementById("f-url")?.addEventListener("input", schedulePhoneNicheDetect);

    function renderNicheMenu() {
      const cur = (document.getElementById("f-niche").value || "").trim().toLowerCase();
      const list = getLearnedNiches();
      nicheMenuEl.innerHTML = list.map((n) => {
        const on = n.toLowerCase() === cur;
        return `<button type="button" class="dropdown-opt ${on ? "active" : ""}" data-niche="${esc(n)}"><span>${esc(n)}</span><span class="dropdown-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
    }
    renderNicheMenu();

    nicheBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = nicheMenuEl.classList.contains("hidden");
      closeFormDropdowns();
      if (willOpen) {
        renderNicheMenu();
        nicheMenuEl.classList.remove("hidden");
        nicheBtnEl.setAttribute("aria-expanded", "true");
        fitDropdownMenu(nicheMenuEl, nicheBtnEl);
      }
    });

    nicheMenuEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const b = e.target.closest("[data-niche]");
      if (!b) return;
      document.getElementById("f-niche").value = b.getAttribute("data-niche");
      renderNicheMenu();
      closeFormDropdowns();
    });

    document.getElementById("f-niche").addEventListener("input", renderNicheMenu);

    function renderChannels() {
      const lbl = document.getElementById("btn-channel-label");
      const activeList = CHANNELS.filter((c) => selectedChannels.includes(c));
      if (!activeList.length) lbl.textContent = "Channel";
      else if (activeList.length === 1) lbl.innerHTML = channelLabelHtml(activeList[0]);
      else lbl.innerHTML = `<span class="ch-opt-lbl">${activeList.slice(0, 3).map((c) => CHANNEL_ICON_MAP[c] || "").join("")}<span>${activeList.length} Channels</span></span>`;
      channelMenuEl.innerHTML = CHANNELS.map((c) => {
        const on = activeList.includes(c);
        return `<button type="button" class="dropdown-opt ${on ? "active" : ""}" data-ch="${esc(c)}">${channelLabelHtml(c)}<span class="dropdown-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
    }
    renderChannels();

    channelBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = channelMenuEl.classList.contains("hidden");
      closeFormDropdowns();
      if (willOpen) {
        channelMenuEl.classList.remove("hidden");
        channelBtnEl.setAttribute("aria-expanded", "true");
        fitDropdownMenu(channelMenuEl, channelBtnEl);
      }
    });

    channelMenuEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const b = e.target.closest("[data-ch]");
      if (!b) return;
      const c = b.getAttribute("data-ch");
      const i = selectedChannels.indexOf(c);
      if (i >= 0) selectedChannels.splice(i, 1);
      else selectedChannels.push(c);
      renderChannels();
    });

    document.getElementById("f-info").addEventListener("input", (e) => {
      autoResizeInfo();
      let text = e.target.value || "";
      if (/https?:\/\//i.test(text)) {
        const cleaned = stripLinkProtocols(text);
        const pos = e.target.selectionStart;
        const removed = text.length - cleaned.length;
        e.target.value = cleaned;
        if (typeof pos === "number") {
          const nextPos = Math.max(0, pos - removed);
          try { e.target.setSelectionRange(nextPos, nextPos); } catch (_e) {}
        }
        text = cleaned;
      }
      const found = [];
      const stripped = text
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, " ")
        .replace(/(?:https?:\/\/|www\.|(?:instagram|instagr|facebook|fb|tiktok|linkedin|wa|youtube|youtu|x|twitter|discord|t|pinterest|threads)\.(?:com|am|me|be|gg|net)\/?)[^\s,;]+/gi, " ");
      if (/\d[\d\s\-().]{5,}\d/.test(stripped) || stripped.replace(/\D+/g, "").length >= 7) found.push("Cold Call");
      if (/(?:instagram\.com|instagr\.am)/i.test(text)) found.push("Instagram DM");
      if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text)) found.push("Cold Email");
      if (/linkedin\.com/i.test(text)) found.push("LinkedIn");
      if (/wa\.me|whatsapp/i.test(text)) found.push("WhatsApp");
      if (/tiktok\.com/i.test(text)) found.push("TikTok");
      if (/facebook\.com|fb\.com/i.test(text)) found.push("Facebook");
      if (/(?:^|[\s,/])(?:x\.com|twitter\.com)(?:\/|$|\s)/i.test(text)) found.push("X");
      const rawParts = text.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      const hasOther = rawParts.some((part) => {
        if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(part)) return false;
        if (/(?:instagram\.com|instagr\.am|linkedin\.com|wa\.me|whatsapp|tiktok\.com|facebook\.com|fb\.com|x\.com|twitter\.com)/i.test(part)) return false;
        const pStripped = part.replace(/(?:https?:\/\/|www\.|(?:youtube|youtu|discord|t|telegram|pinterest|threads)\.(?:com|me|be|gg|net)\/?)[^\s,;]+/gi, " ");
        if (/\d[\d\s\-().]{5,}\d/.test(pStripped) || pStripped.replace(/\D+/g, "").length >= 7) return false;
        return true;
      });
      if (hasOther) found.push("Other");
      if (found.length) {
        selectedChannels = found;
        renderChannels();
      }
    });

    function problemOrderRank(text) {
      const s = String(text || "").toLowerCase();
      if (/pop[\s-]?up/.test(s)) return 0;
      if (/incentive/.test(s)) return 1;
      if (/footer/.test(s)) return 2;
      if (/spam/.test(s)) return 3;
      if (/double[\s-]?opt/.test(s)) return 4;
      if (/welcome/.test(s)) return 5;
      return 100;
    }

    function toggleProblemValue(val) {
      const inp = document.getElementById("f-problem");
      const parts = inp.value.split(",").map((s) => s.trim()).filter(Boolean);
      const idx = parts.findIndex((x) => x.toLowerCase() === val.toLowerCase());
      if (idx >= 0) parts.splice(idx, 1);
      else parts.push(val);
      parts.sort((a, b) => problemOrderRank(a) - problemOrderRank(b));
      inp.value = parts.join(", ");
      syncProblemChips();
    }

    const probChipsBox = document.getElementById("f-prob-chips");
    probChipsBox.innerHTML =
      PRIMARY_PROBLEMS.map((p) => `<button type="button" class="prob-chip" data-prob="${p.full}" title="${p.full}">${p.short}</button>`).join("") +
      `<div class="dropdown-wrap">` +
        `<button id="btn-extra-prob" type="button" class="prob-chip" aria-expanded="false">+${EXTRA_PROBLEMS.length} ▾</button>` +
        `<div id="extra-prob-menu" class="dropdown-menu dropdown-menu-up hidden">` +
          EXTRA_PROBLEMS.map((p) => `<button type="button" class="dropdown-opt" data-extra-prob="${p}"><span>${p}</span><span class="dropdown-check"></span></button>`).join("") +
        `</div>` +
      `</div>`;

    probChipsBox.addEventListener("click", (e) => {
      const extraBtn = e.target.closest("#btn-extra-prob");
      if (extraBtn) {
        e.stopPropagation();
        const extraMenu = document.getElementById("extra-prob-menu");
        const willOpen = extraMenu.classList.contains("hidden");
        closeFormDropdowns();
        if (willOpen) {
          extraMenu.classList.remove("hidden");
          extraBtn.setAttribute("aria-expanded", "true");
          fitDropdownMenu(extraMenu, extraBtn);
        }
        return;
      }
      const extraOpt = e.target.closest("[data-extra-prob]");
      if (extraOpt) {
        e.stopPropagation();
        toggleProblemValue(extraOpt.getAttribute("data-extra-prob"));
        return;
      }
      const b = e.target.closest("[data-prob]");
      if (!b) return;
      toggleProblemValue(b.getAttribute("data-prob"));
    });

    document.getElementById("f-problem").addEventListener("input", syncProblemChips);
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#q-search") && !e.target.closest("#q-search-results")) {
        const qr = document.getElementById("q-search-results");
        if (qr) qr.classList.add("hidden");
      }
      if (!e.target.closest(".dropdown-wrap") && !e.target.closest("[data-card-ch-id]")) closeFormDropdowns();
      if (!e.target.closest("#app-date-popover") && !e.target.closest("#btn-f-date") && !e.target.closest("#btn-f-followup") && !e.target.closest('[data-cell-field="date_contacted"]') && !e.target.closest('[data-cell-field="follow_up_date"]') && !e.target.closest("[data-card-fu-id]") && !e.target.closest("[data-card-dc-id]")) {
        closeDatePopover();
      }
      if (!e.target.closest("#sheet-channel-menu") && !e.target.closest('[data-cell-field="channel"]') && !e.target.closest("[data-card-ch-id]")) {
        closeSheetChannelMenu();
      }
      if (!e.target.closest("#card-status-menu") && !e.target.closest("[data-card-status-id]")) {
        closeCardStatusMenu();
      }
      if (!e.target.closest("#card-touch-menu") && !e.target.closest("[data-card-touch-id]")) {
        closeCardTouchMenu();
      }
    });

    function showToast(msg, ok) {
      const t = document.getElementById("add-toast");
      t.textContent = msg;
      t.className = `toast ${ok ? "ok" : "err"}`;
      setTimeout(() => t.classList.add("hidden"), 2600);
    }

    const CACHE_DASH_KEY = "northstar_mobile_cached_dash_v1";

    function updateHeaderStats() {
      const leads = dashData.leads || [];
      const today = dashData.today_str || todayIso();
      const addedToday = leads.filter((l) => isLeadAddedToday(l, today)).length;
      const toCallTotal = leads.filter((l) => l.status === "To Call").length;
      const toCallToday = leads.filter((l) => {
        const dcIso = dmyToIso(l.date_contacted || "");
        return l.status === "To Call" && (dcIso === today || (!dcIso && isLeadAddedToday(l, today)));
      }).length;
      const addedBtn = document.getElementById("hdr-added-today");
      if (addedBtn) addedBtn.textContent = `+${addedToday} Today`;
      document.getElementById("hdr-stats").textContent = `Call: ${toCallToday}/${toCallTotal}`;
      if (typeof syncLeadProspectingHabit === "function") syncLeadProspectingHabit(true);
    }

    let pendingListRenderAfterEdit = false;

    function isEditingLeadInline() {
      if (document.querySelector('[data-editing="1"], .card-inline-textarea, .sheet-cell-ta, .sheet-num-input')) return true;
      const active = document.activeElement;
      return Boolean(
        active &&
        active.closest &&
        active.closest("#lead-list, #lead-sheet, #lead-focus") &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT" || active.isContentEditable)
      );
    }

    function persistCachedDash(patchedLeadId = null) {
      try { localStorage.setItem(CACHE_DASH_KEY, JSON.stringify(dashData)); } catch (_e) {}
      updateHeaderStats();
      if (currentMobileTab === "list") {
        renderKpis();
        if (isEditingLeadInline()) {
          pendingListRenderAfterEdit = true;
        } else {
          pendingListRenderAfterEdit = false;
          if (!patchedLeadId || typeof patchLeadCardInPlace !== "function" || !patchLeadCardInPlace(patchedLeadId)) {
            renderList();
          }
        }
      } else {
        pendingListRenderAfterEdit = true;
      }
      if (currentMobileTab === "analytics") {
        renderAnalytics();
      }
    }

    function loadCachedDash() {
      try {
        const raw = localStorage.getItem(CACHE_DASH_KEY);
        if (!raw) return;
        dashData = JSON.parse(raw);
        updateHeaderStats();
        renderKpis();
        if (currentMobileTab === "list") renderList();
        else pendingListRenderAfterEdit = true;
        if (currentMobileTab === "analytics") renderAnalytics();
      } catch (_e) {}
    }

    const DB_COLS = [
      "id", "brand_name", "contact_name", "website_url", "niche", "channel", "channels",
      "contact_info", "country", "date_contacted", "problem_found", "status",
      "follow_up_date", "follow_up_time", "deal_value", "last_outcome", "notes", "pinned",
      "touch_count", "activity_log", "sort_order", "created_at", "updated_at",
    ];

    function formatTime12h(hhmm) {
      const m = String(hhmm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return "";
      const h = Math.max(0, Math.min(23, Number(m[1])));
      return `${String(h).padStart(2, "0")}:${m[2]}`;
    }

    function genLeadId() {
      if (window.crypto && crypto.randomUUID) {
        return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
      }
      return (Date.now().toString(16) + Math.random().toString(16).slice(2)).slice(0, 12);
    }

    function computeSortOrder(afterId) {
      const leads = dashData.leads || [];
      if (afterId) {
        const idx = leads.findIndex((l) => l.id === afterId);
        if (idx >= 0) {
          const prevOrd = Number(leads[idx].sort_order || idx + 1);
          if (idx + 1 < leads.length) {
            const nextOrd = Number(leads[idx + 1].sort_order || idx + 2);
            return (prevOrd + nextOrd) / 2;
          }
          return prevOrd + 1;
        }
      }
      const maxOrd = leads.reduce((m, l, i) => Math.max(m, Number(l.sort_order || i + 1)), 0);
      return Math.max(maxOrd, leads.length) + 1;
    }

    function toDbRow(lead) {
      const row = {};
      DB_COLS.forEach((c) => {
        if (lead[c] !== undefined) row[c] = lead[c];
      });
      return row;
    }

    function sbHeaders(extra = {}, tokenOverride = "") {
      const key = getSbKey();
      const s = getSbSession();
      const bearer = tokenOverride || (s && s.access_token) || key;
      return {
        "apikey": key,
        "Authorization": `Bearer ${bearer}`,
        "Accept": "application/json",
        ...extra,
      };
    }

    async function sbFetch(url, options = {}) {
      const tok = await ensureSbToken(false);
      const res = await fetch(url, {
        ...options,
        headers: sbHeaders(options.headers || {}, tok),
      });
      if (res.status === 401 && getSbSession()) {
        const refreshed = await ensureSbToken(true);
        if (refreshed) {
          return fetch(url, {
            ...options,
            headers: sbHeaders(options.headers || {}, refreshed),
          });
        }
      }
      return res;
    }

    let lastSyncedAt = 0;
    let syncStateKind = "idle";
    const OS_PENDING_KEY = "northstar_os_pending_mods_v1";
    function getPendingOsMods() {
      try {
        const raw = JSON.parse(localStorage.getItem(OS_PENDING_KEY) || "[]");
        return Array.isArray(raw) ? raw : [];
      } catch (_e) { return []; }
    }
    function setPendingOsMods(list) {
      const uniq = [...new Set((Array.isArray(list) ? list : []).filter(Boolean))];
      try { localStorage.setItem(OS_PENDING_KEY, JSON.stringify(uniq)); } catch (_e) {}
      return uniq;
    }
    function markOsPending(mod, pending) {
      const cur = new Set(getPendingOsMods());
      if (pending) cur.add(mod);
      else cur.delete(mod);
      setPendingOsMods([...cur]);
      updateSyncLabel();
    }

    function updateSyncLabel() {
      const btn = document.getElementById("btn-sync-status");
      const lbl = document.getElementById("sync-label");
      const dot = document.getElementById("sync-dot");
      if (!lbl || !dot) return;
      const pendCount = getPendingOsMods().length;
      if (syncStateKind === "busy") {
        if (btn) btn.classList.add("hidden");
        dot.className = "sync-dot busy";
        lbl.textContent = "";
        return;
      }
      if (syncStateKind === "off") {
        if (btn) btn.classList.remove("hidden");
        dot.className = pendCount ? "sync-dot pending" : "sync-dot off";
        lbl.textContent = pendCount ? `Offline · ${pendCount} pending` : "Offline · Tap to retry";
        return;
      }
      if (pendCount > 0) {
        if (btn) btn.classList.remove("hidden");
        dot.className = "sync-dot pending";
        lbl.textContent = `${pendCount} pending · Tap to sync`;
        return;
      }
      if (!lastSyncedAt) {
        if (btn) btn.classList.add("hidden");
        dot.className = "sync-dot";
        lbl.textContent = "";
        return;
      }
      if (btn) btn.classList.add("hidden");
      dot.className = "sync-dot live";
      lbl.textContent = "";
    }
    window.addEventListener("online", () => {
      syncStateKind = "idle";
      updateSyncLabel();
      if (typeof flushPendingOsMods === "function") flushPendingOsMods();
    });
    window.addEventListener("offline", () => {
      syncStateKind = "off";
      updateSyncLabel();
    });

    document.getElementById("btn-sync-status").addEventListener("click", async () => {
      const osTabLabels = {
        goal: "Goal",
        habits: "Habits",
        networth: "Net Worth",
        focus: "Focus",
      };
      const osLbl = osTabLabels[currentMobileTab];
      if (osLbl) {
        const lblEl = document.getElementById("sync-label");
        if (lblEl) lblEl.textContent = "Syncing…";
        try {
          if (typeof flushPendingOsMods === "function") await flushPendingOsMods();
          if (typeof pullOsState === "function") await pullOsState(true);
          lastSyncedAt = Date.now();
          updateSyncLabel();
          showGlobalToast(`${osLbl} synced`, false);
        } catch (_e) {
          showGlobalToast(`Couldn't sync ${osLbl}`, true);
        }
        return;
      }
      if (getOfflineQueue().length) await syncOfflineQueue(false);
      await fetchLeads(true);
      if (typeof pullOsState === "function") pullOsState(false);
    });
    setInterval(updateSyncLabel, 5000);

    let lastSbWatermark = "";
    let lastSbFullPullAt = 0;

    function updateSbWatermark(rows) {
      let best = lastSbWatermark;
      (rows || []).forEach((r) => {
        const ts = String((r && r.updated_at) || "").trim();
        if (ts && ts > best) best = ts;
      });
      lastSbWatermark = best;
    }

    async function fetchCloudLeads(showFeedback = false) {
      if (!getSbKey()) return false;
      syncStateKind = "busy";
      updateSyncLabel();
      const nowMs = Date.now();
      const hasLocal = Array.isArray(dashData.leads) && dashData.leads.length > 0;
      const doDelta = !showFeedback && hasLocal && Boolean(lastSbWatermark) && (nowMs - lastSbFullPullAt) < 900000;
      const queryUrl = doDelta
        ? `${SB_URL}/rest/v1/leads?select=*&updated_at=gt.${encodeURIComponent(lastSbWatermark)}&order=updated_at.asc`
        : `${SB_URL}/rest/v1/leads?select=*&order=sort_order.asc,created_at.asc`;
      const res = await sbFetch(queryUrl);
      if (res && !res.ok) {
        syncStateKind = "off";
        updateSyncLabel();
        if (res.status === 401 && isHostedRemote) {
          if (showFeedback) openCloudAuthModal("Session expired or RLS enabled. Please sign in.");
        } else if (showFeedback) {
          showGlobalToast(`Supabase sync failed (${res.status}). Check key/login.`, false);
          showGlobalToast(`Sync failed (${res.status})`, false);
        }
        return false;
      }
      const rows = await res.json();
      if (Array.isArray(rows)) {
        if (doDelta) {
          if (rows.length > 0) {
            updateSbWatermark(rows);
            const byId = new Map((dashData.leads || []).map((l) => [l.id, l]));
            rows.forEach((r) => { if (r && r.id) byId.set(r.id, r); });
            const merged = [...byId.values()].sort((a, b) => {
              const sa = Number(a.sort_order || 0);
              const sb = Number(b.sort_order || 0);
              if (sa !== sb) return sa - sb;
              return String(a.created_at || "").localeCompare(String(b.created_at || ""));
            });
            dashData = { leads: merged, today_str: todayIso() };
            persistCachedDash();
          }
        } else {
          lastSbFullPullAt = nowMs;
          updateSbWatermark(rows);
          dashData = { leads: rows, today_str: todayIso() };
          persistCachedDash();
        }
        lastSyncedAt = Date.now();
        syncStateKind = "live";
        updateSyncLabel();
        if (showFeedback) {
          showGlobalToast(`Synced ${rows.length} leads!`, true);
          showGlobalToast(`Synced ${rows.length} leads`, false);
        }
      }
      return true;
    }

    async function sbUpsertLead(lead) {
      if (!getSbKey()) return false;
      const res = await sbFetch(`${SB_URL}/rest/v1/leads?on_conflict=id`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Prefer": "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(toDbRow(lead)),
      });
      return res.ok;
    }

    async function sbPatchLead(id, fields) {
      if (!getSbKey()) return false;
      const patch = {};
      DB_COLS.forEach((c) => {
        if (c !== "id" && fields[c] !== undefined) patch[c] = fields[c];
      });
      const res = await sbFetch(`${SB_URL}/rest/v1/leads?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Prefer": "return=minimal",
        },
        body: JSON.stringify(patch),
      });
      return res.ok;
    }

    async function sbDeleteLead(id) {
      if (!getSbKey()) return false;
      const res = await sbFetch(`${SB_URL}/rest/v1/leads?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      return res.ok;
    }

    async function pushCloudAction(endpoint, body, appliedLead) {
      try {
        if (endpoint === "/api/leads/delete") {
          return await sbDeleteLead(body.id);
        }
        if (endpoint === "/api/leads") {
          return await sbUpsertLead(appliedLead || body);
        }
        return await sbPatchLead(body.id, appliedLead || body);
      } catch (_e) {
        return false;
      }
    }

    async function fetchLeads(showFeedback = false) {
      try {
        if (isHostedRemote) {
          await fetchCloudLeads(showFeedback);
          return;
        }
        syncStateKind = "busy";
        updateSyncLabel();
        const res = await fetch(apiUrl("/api/leads"));
        if (!res.ok) {
          syncStateKind = "off";
          updateSyncLabel();
          return;
        }
        dashData = await res.json();
        persistCachedDash();
        lastSyncedAt = Date.now();
        syncStateKind = "live";
        updateSyncLabel();
        if (showFeedback) showGlobalToast(`Synced ${(dashData.leads || []).length} leads!`, true);
      } catch (err) {
        syncStateKind = "off";
        updateSyncLabel();
        if (showFeedback) showGlobalToast("Sync error: " + (err && err.message ? err.message : "offline"), false);
      }
    }

    function syncProblemChips() {
      const parts = (document.getElementById("f-problem").value || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      document.querySelectorAll("#f-prob-chips [data-prob]").forEach((c) => {
        const val = (c.getAttribute("data-prob") || "").toLowerCase();
        c.classList.toggle("active", parts.includes(val));
      });
      let extraCount = 0;
      document.querySelectorAll("#extra-prob-menu [data-extra-prob]").forEach((opt) => {
        const val = (opt.getAttribute("data-extra-prob") || "").toLowerCase();
        const active = parts.includes(val);
        if (active) extraCount += 1;
        opt.classList.toggle("active", active);
        const chk = opt.querySelector(".dropdown-check");
        if (chk) chk.textContent = active ? "✓" : "";
      });
      const extraBtn = document.getElementById("btn-extra-prob");
      if (extraBtn) {
        extraBtn.textContent = extraCount ? `${extraCount}/${EXTRA_PROBLEMS.length} ▾` : `+${EXTRA_PROBLEMS.length} ▾`;
        extraBtn.classList.toggle("active", extraCount > 0);
      }
    }

    function cancelEdit() {
      editingLeadId = null;
      editReturnTab = null;
      editReturnScrollY = 0;
      lastUrlHostForAutofill = "";
      document.getElementById("add-form").reset();
      renderStatusDropdown("To Call");
      renderNicheMenu();
      document.getElementById("f-date").value = todayIso();
      document.getElementById("f-followup").value = "";
      if (document.getElementById("f-followup-time")) document.getElementById("f-followup-time").value = "";
      autoResizeAddTextareas();
      selectedChannels = ["Cold Call"];
      renderChannels();
      closeFormDropdowns();
      syncDateChips();
      syncProblemChips();
      syncUrlOpenBtn();
      renderContactSuggestions(null);
      clearTimeout(_phoneNicheTimer);
      const auditHintEl = document.getElementById("f-audit-hint");
      if (auditHintEl) {
        auditHintEl.innerHTML = "";
        auditHintEl.classList.add("hidden");
      }
      const brandEl = document.getElementById("f-brand");
      if (brandEl) delete brandEl.dataset.autoBrand;
      updateMoreSummary();
      document.getElementById("more-fields").open = false;
      document.getElementById("edit-banner").classList.add("hidden");
      document.getElementById("dup-banner").classList.add("hidden");
      document.getElementById("btn-submit").textContent = "Save Lead";
      document.getElementById("tab-add").innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Add</span>';
    }

    document.getElementById("btn-clear").addEventListener("click", cancelEdit);

    const OFFLINE_KEY = "northstar_mobile_offline_queue_v1";
    let matchedDupLead = null;

    function getOfflineQueue() {
      try {
        const raw = localStorage.getItem(OFFLINE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (_e) {
        return [];
      }
    }

    function saveOfflineQueue(items) {
      try {
        localStorage.setItem(OFFLINE_KEY, JSON.stringify(items));
      } catch (_e) {}
      renderOfflineBanner();
    }

    function renderOfflineBanner() {
      const q = getOfflineQueue();
      const banner = document.getElementById("offline-banner");
      if (!q.length) {
        banner.classList.add("hidden");
        return;
      }
      document.getElementById("offline-banner-text").textContent = `${q.length} offline change${q.length === 1 ? "" : "s"} pending sync`;
      banner.classList.remove("hidden");
    }

    function applyLocalMutation(endpoint, body) {
      if (!Array.isArray(dashData.leads)) dashData.leads = [];
      const nowIso = new Date().toISOString();
      if (endpoint === "/api/leads/delete") {
        dashData.leads = dashData.leads.filter((l) => l.id !== body.id);
        persistCachedDash();
        return null;
      }
      if (endpoint === "/api/leads") {
        const tempId = body.id || body._localId || genLeadId();
        const sortOrd = Number(body.sort_order || computeSortOrder(body.insert_after_id));
        const st = body.status || "To Call";
        const newItem = {
          brand_name: body.brand_name || "",
          contact_name: body.contact_name || "",
          website_url: body.website_url || "",
          niche: body.niche || "",
          channel: body.channel || "Cold Call",
          channels: Array.isArray(body.channels) && body.channels.length ? body.channels : ["Cold Call"],
          contact_info: body.contact_info || "",
          country: body.country || "",
          date_contacted: body.date_contacted || todayIso(),
          problem_found: body.problem_found || "",
          status: st,
          follow_up_date: (st === "Won" || st === "Lost") ? "" : (body.follow_up_date || ""),
          follow_up_time: (st === "Won" || st === "Lost") ? "" : String(body.follow_up_time || "").trim().slice(0, 5),
          deal_value: Number(body.deal_value || 0),
          last_outcome: body.last_outcome || "",
          notes: body.notes || "",
          pinned: Boolean(body.pinned),
          touch_count: Math.min(4, Math.max(0, Number(body.touch_count || (st !== "To Call" ? 1 : 0)))),
          activity_log: [{ at: nowIso, type: "created", status: st, summary: `Added (${st})` }],
          sort_order: sortOrd,
          id: tempId,
          created_at: nowIso,
          updated_at: nowIso,
        };
        const afterIdx = body.insert_after_id ? dashData.leads.findIndex((l) => l.id === body.insert_after_id) : -1;
        if (afterIdx >= 0) dashData.leads.splice(afterIdx + 1, 0, newItem);
        else dashData.leads.push(newItem);
        persistCachedDash();
        return newItem;
      }
      const lead = dashData.leads.find((l) => l.id === body.id);
      if (lead) {
        const prevStatus = lead.status;
        if (body.log_touch) lead.touch_count = Math.min(4, (lead.touch_count || 0) + 1);
        Object.keys(body).forEach((k) => {
          if (k !== "id" && k !== "log_touch" && k !== "touch_summary") {
            lead[k] = k === "touch_count" ? Math.min(4, Math.max(0, Math.round(Number(body[k] || 0)))) : body[k];
          }
        });
        if (lead.status === "Won" || lead.status === "Lost") lead.follow_up_date = "";
        if (body.log_touch || lead.status !== prevStatus) {
          if (!body.log_touch && body.touch_count === undefined && lead.status !== prevStatus && lead.status !== "To Call") {
            lead.touch_count = Math.min(4, (lead.touch_count || 0) + 1);
          }
          const log = Array.isArray(lead.activity_log) ? lead.activity_log.slice() : [];
          log.push({
            at: nowIso,
            type: body.log_touch ? "call" : "status",
            status: lead.status,
            summary: body.touch_summary || `Status → ${lead.status}`,
          });
          lead.activity_log = log.slice(-50);
        }
        lead.updated_at = nowIso;
        if (listViewMode === "focus" && focusShowAll && body.status !== undefined && lead.id === focusLeadId) {
          const { ordered: ordNow, today: todNow } = getOrderedFilteredLeads();
          const qNow = getFocusQueue(ordNow, todNow);
          const newIdxNow = qNow.findIndex((x) => x.id === lead.id);
          if (qNow.length && newIdxNow >= 0 && newIdxNow !== focusLastIdx) {
            const stayIdx = Math.max(0, Math.min(focusLastIdx, qNow.length - 1));
            focusLeadId = qNow[stayIdx].id;
            focusLastIdx = stayIdx;
            focusPinnedActiveId = null;
          }
        }
        const canPatchInPlace = (
          body.pinned === undefined &&
          !(body.status !== undefined && listStatusFilter) &&
          !(body.channel !== undefined && listChannelFilter) &&
          !(body.channels !== undefined && listChannelFilter) &&
          !(body.niche !== undefined && listNicheFilter) &&
          !(qSearchEl && qSearchEl.value.trim())
        );
        persistCachedDash(canPatchInPlace ? lead.id : null);
        return lead;
      }
      return null;
    }

    function enqueueMutation(endpoint, body, alreadyApplied = false) {
      const q = getOfflineQueue();
      if (endpoint === "/api/leads") {
        const created = alreadyApplied ? body : applyLocalMutation(endpoint, body);
        q.push({ _endpoint: "/api/leads", _localId: created.id, _body: created });
      } else {
        if (!alreadyApplied) applyLocalMutation(endpoint, body);
        q.push({ _endpoint: endpoint, _body: body });
      }
      saveOfflineQueue(q);
      return q.length;
    }

    async function syncOfflineQueue(showFeedback = false) {
      const q = getOfflineQueue();
      if (!q.length) return;
      const remaining = [];
      let synced = 0;
      for (const item of q) {
        const endpoint = item._endpoint || "/api/leads";
        const body = item._body || item;
        if (isHostedRemote) {
          const ok = await pushCloudAction(endpoint, body, body);
          if (ok) synced += 1;
          else remaining.push(item);
        } else {
          try {
            const res = await fetch(apiUrl(endpoint), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            });
            if (!res.ok) {
              if (res.status >= 500) remaining.push(item);
            } else {
              synced += 1;
            }
          } catch (_e) {
            remaining.push(item);
          }
        }
      }
      saveOfflineQueue(remaining);
      if (synced > 0) {
        await fetchLeads();
        if (showFeedback) showGlobalToast(`Synced ${synced} offline change${synced === 1 ? "" : "s"}!`, true);
      } else if (showFeedback && remaining.length) {
        showGlobalToast("Still offline — will auto-sync when connected.", false);
      }
    }

    document.getElementById("btn-sync-now").addEventListener("click", () => syncOfflineQueue(true));
    window.addEventListener("online", () => syncOfflineQueue(true));
    setInterval(() => {
      if (getOfflineQueue().length) syncOfflineQueue(false);
    }, 15000);

    function extractPhoneDigits10(raw) {
      const out = new Set();
      const matches = String(raw || "").match(/\+?[\d][\d\s\-()]{7,}\d/g) || [];
      for (const m of matches) {
        const digits = m.replace(/\D/g, "");
        if (digits.length >= 10) out.add(digits.slice(-10));
      }
      return out;
    }

    function findDuplicateLead(brand, url, info) {
      const b = String(brand || "").trim().toLowerCase();
      const u = cleanDomain(url).toLowerCase();
      const phones = extractPhoneDigits10(info);
      for (const lead of dashData.leads || []) {
        if (editingLeadId && lead.id === editingLeadId) continue;
        if (b && String(lead.brand_name || "").trim().toLowerCase() === b) return { lead, reason: "brand" };
        if (u) {
          const lu = cleanDomain(lead.website_url || "").toLowerCase();
          if (lu && lu === u) return { lead, reason: "url" };
        }
        if (phones.size) {
          const leadPhones = extractPhoneDigits10(lead.contact_info || "");
          for (const p of phones) {
            if (leadPhones.has(p)) return { lead, reason: "phone" };
          }
        }
      }
      return null;
    }

    function checkDuplicate() {
      const match = findDuplicateLead(
        document.getElementById("f-brand").value,
        document.getElementById("f-url").value,
        document.getElementById("f-info").value
      );
      const dup = match ? match.lead : null;
      matchedDupLead = dup;
      const banner = document.getElementById("dup-banner");
      if (dup) {
        const reasonTag = match.reason === "phone" ? " · same phone" : (match.reason === "url" ? " · same domain" : "");
        document.getElementById("dup-banner-text").textContent = `Already in CRM: ${dup.brand_name} (${dup.status})${reasonTag}`;
        banner.classList.remove("hidden");
      } else {
        banner.classList.add("hidden");
      }
    }

    document.getElementById("f-brand").addEventListener("input", checkDuplicate);
    document.getElementById("f-url").addEventListener("input", checkDuplicate);
    document.getElementById("f-info").addEventListener("input", checkDuplicate);
    document.getElementById("btn-load-dup").addEventListener("click", () => {
      if (matchedDupLead) loadLeadIntoForm(matchedDupLead);
    });

    function finishFormSubmit(msg, isEdit) {
      const retTab = isEdit ? editReturnTab : null;
      const retY = editReturnScrollY || 0;
      cancelEdit();
      if (retTab) {
        switchMobileTab(retTab);
        if (retTab === "list") renderList();
        requestAnimationFrame(() => window.scrollTo(0, retY));
        showGlobalToast(msg, false);
      } else {
        showToast(msg, true);
      }
    }

    function loadLeadIntoForm(lead) {
      if (!lead) return;
      const fromList = !document.getElementById("view-list").classList.contains("hidden");
      const fromAnalytics = !document.getElementById("view-analytics").classList.contains("hidden");
      editReturnTab = fromList ? "list" : fromAnalytics ? "analytics" : null;
      editReturnScrollY = editReturnTab ? (window.scrollY || 0) : 0;
      editingLeadId = lead.id;
      document.getElementById("f-brand").value = lead.brand_name || "";
      document.getElementById("f-url").value = lead.website_url || "";
      document.getElementById("f-contact").value = lead.contact_name || "";
      document.getElementById("f-niche").value = lead.niche || "";
      renderNicheMenu();
      document.getElementById("f-info").value = lead.contact_info || "";
      autoResizeInfo();
      renderStatusDropdown(lead.status || "To Call");
      document.getElementById("f-date").value = dmyToIso(lead.date_contacted) || todayIso();
      document.getElementById("f-followup").value = dmyToIso(lead.follow_up_date) || "";
      if (document.getElementById("f-followup-time")) document.getElementById("f-followup-time").value = String(lead.follow_up_time || "").trim().slice(0, 5);
      document.getElementById("f-deal-value").value = Number(lead.deal_value || 0) > 0 ? Math.round(Number(lead.deal_value)).toLocaleString("en-US") : "";
      document.getElementById("f-problem").value = lead.problem_found || "";
      document.getElementById("f-notes").value = lead.notes || "";
      const chs = Array.isArray(lead.channels) && lead.channels.length
        ? lead.channels
        : String(lead.channel || "Cold Call").split(",").map((s) => s.trim()).filter(Boolean);
      selectedChannels = chs.length ? chs : ["Cold Call"];
      renderChannels();
      syncDateChips();
      syncProblemChips();
      syncUrlOpenBtn();
      renderContactSuggestions(null);
      clearTimeout(_phoneNicheTimer);
      const auditHintEl = document.getElementById("f-audit-hint");
      if (auditHintEl) {
        auditHintEl.innerHTML = "";
        auditHintEl.classList.add("hidden");
      }
      const brandEl = document.getElementById("f-brand");
      if (brandEl) delete brandEl.dataset.autoBrand;
      updateMoreSummary();
      document.getElementById("more-fields").open = true;
      document.getElementById("edit-banner-text").textContent = `Editing: ${lead.brand_name || "Lead"}`;
      document.getElementById("edit-banner").classList.remove("hidden");
      document.getElementById("dup-banner").classList.add("hidden");
      document.getElementById("btn-submit").textContent = "Update Lead";
      document.getElementById("tab-add").textContent = "Edit Lead";
      document.getElementById("add-edit-search").value = "";
      syncSearchClearBtns();
      document.getElementById("add-edit-results").classList.add("hidden");
      document.getElementById("tab-add").click();
      requestAnimationFrame(autoResizeAddTextareas);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    document.getElementById("btn-cancel-edit").addEventListener("click", cancelEdit);

    function renderQuickSearchHits(rawQuery, boxEl, dataAttr) {
      if (!boxEl) return;
      const q = String(rawQuery || "").trim().toLowerCase();
      if (!q) {
        boxEl.classList.add("hidden");
        boxEl.innerHTML = "";
        return;
      }
      const hits = (dashData.leads || []).filter((l) =>
        [l.brand_name, l.website_url, l.contact_name, l.niche, l.contact_info].some((v) => String(v || "").toLowerCase().includes(q))
      ).slice(0, 10);
      if (!hits.length) {
        boxEl.innerHTML = `<div class="lead-sub" style="padding:6px 8px;">No matching leads</div>`;
      } else {
        boxEl.innerHTML = hits.map((l) => `<button type="button" class="search-hit" ${dataAttr}="${esc(l.id)}"><strong>${esc(l.brand_name)}</strong> <span class="lead-sub">${esc(l.status)} · ${esc(l.niche || l.website_url || "")}</span></button>`).join("");
      }
      boxEl.classList.remove("hidden");
    }

    function syncSearchClearBtns() {
      document.querySelectorAll("[data-clear-search]").forEach((btn) => {
        const inp = document.getElementById(btn.getAttribute("data-clear-search"));
        btn.classList.toggle("hidden", !inp || !inp.value.length);
      });
    }
    document.addEventListener("click", (e) => {
      const clrBtn = e.target.closest("[data-clear-search]");
      if (!clrBtn) return;
      e.stopPropagation();
      const inp = document.getElementById(clrBtn.getAttribute("data-clear-search"));
      if (!inp) return;
      inp.value = "";
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      syncSearchClearBtns();
    });

    document.getElementById("add-edit-search").addEventListener("input", (e) => {
      syncSearchClearBtns();
      renderQuickSearchHits(e.target.value, document.getElementById("add-edit-results"), "data-pick-id");
    });

    document.getElementById("add-edit-results").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick-id]");
      if (!btn) return;
      const id = btn.getAttribute("data-pick-id");
      const lead = (dashData.leads || []).find((l) => l.id === id);
      if (lead) loadLeadIntoForm(lead);
    });

    document.getElementById("add-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const brand = document.getElementById("f-brand").value.trim();
      const url = document.getElementById("f-url").value.trim();
      const info = stripLinkProtocols(document.getElementById("f-info").value).trim();
      const dateC = document.getElementById("f-date").value.trim();
      const problem = document.getElementById("f-problem").value.trim();
      if (!brand || !url || !info || !dateC || !problem) {
        showToast("Please fill all required (*) fields.", false);
        return;
      }
      const isEdit = Boolean(editingLeadId);
      const submitChannels = CHANNELS.filter((c) => selectedChannels.includes(c));
      const finalChannels = submitChannels.length ? submitChannels : ["Cold Call"];
      const payload = {
        ...(isEdit ? { id: editingLeadId } : {}),
        brand_name: brand,
        website_url: url,
        contact_name: document.getElementById("f-contact").value.trim(),
        niche: document.getElementById("f-niche").value.trim(),
        contact_info: info,
        ...((() => {
          const existingLead = isEdit ? (dashData.leads || []).find((x) => x.id === editingLeadId) : null;
          if (existingLead && existingLead.country) return {};
          const inferred = inferCountryFromLead(info, url);
          return inferred ? { country: inferred } : {};
        })()),
        channels: finalChannels,
        channel: finalChannels.join(", "),
        status: document.getElementById("f-status").value,
        date_contacted: dateC,
        follow_up_date: document.getElementById("f-followup").value.trim(),
        follow_up_time: document.getElementById("f-followup").value.trim() ? ((document.getElementById("f-followup-time") || {}).value || "").trim().slice(0, 5) : "",
        deal_value: Math.max(0, Number(String(document.getElementById("f-deal-value").value || "").replace(/,/g, "")) || 0),
        problem_found: problem,
        notes: document.getElementById("f-notes").value.trim(),
      };
      const endpoint = isEdit ? "/api/leads/update" : "/api/leads";
      if (isHostedRemote) {
        const appliedLead = applyLocalMutation(endpoint, payload);
        if (!isEdit && appliedLead) payload.id = appliedLead.id;
        const okPush = await pushCloudAction(endpoint, payload, appliedLead);
        if (okPush) {
          finishFormSubmit(isEdit ? `Updated ${brand}!` : `Saved ${brand}!`, isEdit);
        } else {
          const pendingCount = enqueueMutation(endpoint, appliedLead || payload, true);
          finishFormSubmit(`Offline — saved ${brand} locally (${pendingCount} pending)`, isEdit);
        }
        return;
      }
      const res = await fetch(apiUrl(endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => null);
      if (!res) {
        const pendingCount = enqueueMutation(endpoint, payload);
        finishFormSubmit(`Offline — saved ${brand} locally (${pendingCount} pending)`, isEdit);
        return;
      }
      const out = await res.json();
      if (out.ok) {
        const shouldRedirect = isEdit && Boolean(editReturnTab);
        finishFormSubmit(isEdit ? `Updated ${brand}!` : `Saved ${brand}!`, isEdit);
        fetchLeads();
        if (shouldRedirect) renderList();
      } else {
        showToast(out.message || "Could not save lead.", false);
      }
    });

    const renderQChips = () => {
      if (typeof renderFilterDropdowns === "function") renderFilterDropdowns();
    };
    const qSearchEl = document.getElementById("q-search");
    const qSearchResultsEl = document.getElementById("q-search-results");
    qSearchEl.addEventListener("input", () => {
      syncSearchClearBtns();
      renderQuickSearchHits(qSearchEl.value, qSearchResultsEl, "data-jump-id");
      renderList();
    });
    qSearchEl.addEventListener("focus", () => {
      if ((qSearchEl.value || "").trim()) {
        renderQuickSearchHits(qSearchEl.value, qSearchResultsEl, "data-jump-id");
      }
    });
    qSearchResultsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-jump-id]");
      if (!btn) return;
      const id = btn.getAttribute("data-jump-id");
      const lead = (dashData.leads || []).find((l) => l.id === id);
      qSearchResultsEl.classList.add("hidden");
      if (!lead) return;
      if (listViewMode === "focus") {
        focusShowAll = true;
        focusLeadId = id;
        const jumpSig = [listStatusFilter || "", listNicheFilter || "", listChannelFilter || "", "", "all"].join("|");
        focusLastFilterSig = jumpSig;
        focusStateByFilterSig[jumpSig] = { id, idx: 0 };
        qSearchEl.value = "";
        syncSearchClearBtns();
        renderList();
        return;
      }
      qSearchEl.value = lead.brand_name || "";
      renderList();
      requestAnimationFrame(() => {
        const target = document.querySelector(`#view-list [data-lead-id="${CSS.escape(id)}"]`);
        if (target && target.scrollIntoView) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    });

    function computeKpis() {
      const all = dashData.leads || [];
      const today = dashData.today_str || todayIso();
      const counts = { "To Call": 0, "Called": 0, "Didn't Connect": 0, "Follow-up": 0, "Replied": 0, "Booked": 0, "Won": 0, "Lost": 0 };
      let addedToday = 0;
      let toCallToday = 0;
      let dueToday = 0;
      let overdue = 0;
      let wonVal = 0;
      all.forEach((l) => {
        const st = l.status || "To Call";
        const dcIso = dmyToIso(l.date_contacted || "");
        const fuIso = dmyToIso(l.follow_up_date || "");
        counts[st] = (counts[st] || 0) + 1;
        if (isLeadAddedToday(l, today)) addedToday += 1;
        if (st === "To Call" && (dcIso === today || (!dcIso && isLeadAddedToday(l, today)))) {
          toCallToday += 1;
        }
        if (fuIso && st !== "Won" && st !== "Lost") {
          if (fuIso < today) overdue += 1;
          else if (fuIso === today) dueToday += 1;
        }
        if (st === "Won") wonVal += Number(l.deal_value || 0);
      });
      return { total: all.length, addedToday, counts, toCallToday, dueToday, overdue, wonVal };
    }

    let kpiMoreOpen = false;
    let listFiltersOpen = false;
    const crmDrawerStack = [];
    function syncCrmDrawerStack(key, isOpen) {
      const i = crmDrawerStack.indexOf(key);
      if (i >= 0) crmDrawerStack.splice(i, 1);
      if (isOpen) crmDrawerStack.push(key);
    }
    function popCrmDrawerOnBack() {
      if (currentMobileTab !== "list") return false;
      while (crmDrawerStack.length > 0) {
        const top = crmDrawerStack.pop();
        if (top === "filters" && listFiltersOpen) {
          listFiltersOpen = false;
          const drawer = document.getElementById("list-filters-drawer");
          if (drawer) drawer.classList.add("hidden");
          if (typeof closeFormDropdowns === "function") closeFormDropdowns();
          renderFilterDropdowns();
          return true;
        }
        if (top === "kpi" && kpiMoreOpen) {
          kpiMoreOpen = false;
          renderKpis();
          return true;
        }
      }
      return false;
    }

    function renderKpis() {
      const el = document.getElementById("kpi-strip");
      if (!el) return;
      const k = computeKpis();
      const primary = [
        { key: "", label: "TOTAL LEADS", val: String(k.total), cls: "kpi-pink", color: "#f472b6" },
        { key: "__added_today__", label: "ADDED TODAY", val: `+${k.addedToday}`, cls: "kpi-green", color: "var(--sage)" },
        { key: "To Call", label: "TO CALL", val: `${k.toCallToday}/${k.counts["To Call"]}`, cls: "kpi-muted", color: "var(--text)" },
        { key: "Follow-up", label: "FOLLOW UP", val: `${k.dueToday}/${k.counts["Follow-up"]}`, cls: "kpi-amber", color: "#fbbf24" },
      ];
      const secondary = [
        { key: "__overdue__", label: "Overdue", val: String(k.overdue), cls: "kpi-red", color: "var(--red)" },
        { key: "Didn't Connect", label: "Didn't Connect", val: String(k.counts["Didn't Connect"]), cls: "kpi-muted", color: "var(--muted)" },
        { key: "Replied", label: "Replied", val: String(k.counts.Replied), cls: "kpi-blue", color: "#60a5fa" },
        { key: "Booked", label: "Booked", val: String(k.counts.Booked), cls: "kpi-amber", color: "#f59e0b" },
        { key: "Lost", label: "Lost", val: String(k.counts.Lost), cls: "kpi-red", color: "var(--red)" },
        { key: "Won", label: "Won", val: `${k.counts.Won} ($${Math.round(k.wonVal).toLocaleString()})`, cls: "kpi-green", color: "var(--sage)" },
      ];
      const secActive = secondary.find((it) => it.key === listStatusFilter);
      const summaryTxt = secActive
        ? `${secActive.label}: ${secActive.val}`
        : `All Stats · Overdue: ${k.overdue} · Replied: ${k.counts.Replied} · Booked: ${k.counts.Booked} · Won: ${k.counts.Won} ($${Math.round(k.wonVal).toLocaleString()})`;
      el.innerHTML = `
        <div class="kpi-primary-grid">
          ${primary.map((it) => `
            <button type="button" class="kpi-card ${it.cls} ${listStatusFilter === it.key ? "active" : ""}" data-kpi-filter="${esc(it.key)}">
              <div class="kpi-lbl" style="color:${it.color}; opacity:0.85;">${it.label}</div>
              <div class="kpi-val" style="color:${it.color};">${esc(it.val)}</div>
            </button>`).join("")}
        </div>
        <button type="button" class="kpi-more-btn ${secActive ? "has-active" : ""}" data-kpi-more-toggle="1" aria-expanded="${kpiMoreOpen ? "true" : "false"}">
          <span>${esc(summaryTxt)}</span>
          <span>${kpiMoreOpen ? "▴" : "▾"}</span>
        </button>
        ${kpiMoreOpen ? `<div class="kpi-secondary-grid">
          ${secondary.map((it) => `
            <button type="button" class="kpi-card kpi-card-sm ${it.cls} ${listStatusFilter === it.key ? "active" : ""}" data-kpi-filter="${esc(it.key)}">
              <span class="kpi-lbl" style="color:${it.color}; opacity:0.85;">${it.label}</span>
              <span class="kpi-val" style="color:${it.color};">${esc(it.val)}</span>
            </button>`).join("")}
        </div>` : ""}`;
      renderQChips();
    }

    document.getElementById("kpi-strip").addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-kpi-more-toggle]");
      if (toggleBtn) {
        kpiMoreOpen = !kpiMoreOpen;
        syncCrmDrawerStack("kpi", kpiMoreOpen);
        renderKpis();
        return;
      }
      const btn = e.target.closest("[data-kpi-filter]");
      if (!btn) return;
      const key = btn.getAttribute("data-kpi-filter") || "";
      listStatusFilter = listStatusFilter === key ? "" : key;
      renderKpis();
      renderQChips();
      renderList();
    });

    let anaBreakdownTab = "channels";

    function renderAnalytics() {
      const box = document.getElementById("analytics-body");
      if (!box) return;
      const all = dashData.leads || [];
      const total = all.length;
      const pct = (num, den) => (den > 0 ? `${((num / den) * 100).toFixed(1)}%` : "0.0%");
      const barW = (num, den) => (den > 0 ? Math.min(100, Math.round((num / den) * 100)) : 0);
      const contacted = all.filter((l) => l.status !== "To Call");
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
        { label: "Total Leads", val: total, pctTxt: "100%", w: total > 0 ? 100 : 0, color: "#f472b6", cls: "is-pink" },
        { label: "Contacted", val: contacted.length, pctTxt: pct(contacted.length, total), w: barW(contacted.length, total), color: "#a78bfa", cls: "is-purple" },
        { label: "Replied+", val: repliedPlus.length, pctTxt: pct(repliedPlus.length, contacted.length), w: barW(repliedPlus.length, contacted.length), color: "#60a5fa", cls: "is-blue" },
        { label: "Booked+", val: bookedPlus.length, pctTxt: pct(bookedPlus.length, contacted.length), w: barW(bookedPlus.length, contacted.length), color: "#f59e0b", cls: "is-amber" },
        { label: "Won", val: wonLeads.length, pctTxt: pct(wonLeads.length, contacted.length), w: barW(wonLeads.length, contacted.length), color: "var(--sage)", cls: "is-sage" },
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

      const chRows = buildBreakdown((l) => (Array.isArray(l.channels) && l.channels.length ? l.channels : [l.channel || "Cold Call"]).map(channelDisplayName));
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
        if (!rows.length) return `<div class="lead-sub" style="padding:8px 2px;">No data logged yet.</div>`;
        const maxTot = Math.max(1, ...rows.map((r) => r.total));
        return `<div class="ana-rows">${rows.map((r) => {
          let labelHtml = esc(r.key);
          if (kind === "channels") labelHtml = channelLabelHtml(r.key);
          else if (kind === "markets") {
            const meta = COUNTRY_META_MAP[String(r.key || "").toLowerCase()];
            const flag = (meta && meta.flag) || "🌍";
            labelHtml = `${flag} ${esc(r.key)}`;
          }
          const attr = kind === "channels"
            ? `data-ana-ch="${esc(r.key)}"`
            : (kind === "niches" && r.key !== "Unspecified")
              ? `data-ana-niche="${esc(r.key)}"`
              : "";
          const tag = attr ? "button" : "div";
          const barPct = Math.max(4, Math.round((r.total / maxTot) * 100));
          return `
            <${tag} ${attr ? 'type="button"' : ""} class="ana-row-card ${attr ? "" : "no-click"}" ${attr}>
              <div class="ana-row-top">
                <span class="ana-row-name">${labelHtml}</span>
                <span class="rate-pill">${pct(r.replied, r.contacted)} rep</span>
              </div>
              <div class="ana-row-meta">${r.total} leads · ${r.contacted} sent · ${r.replied} rep+ · ${r.booked} bk+ · ${r.won} won</div>
              <div class="ana-row-bar"><div class="ana-row-bar-fill" style="width:${barPct}%;"></div></div>
            </${tag}>`;
        }).join("")}</div>`;
      };

      const activeRows = anaBreakdownTab === "niches"
        ? renderBreakdownList(nicheRows, "niches")
        : anaBreakdownTab === "problems"
          ? renderBreakdownList(probRows, "problems")
          : anaBreakdownTab === "markets"
            ? renderBreakdownList(marketRows, "markets")
            : renderBreakdownList(chRows, "channels");

      box.innerHTML = `
        <div class="ana-hero-grid">
          <div class="ana-hero-card purple">
            <div class="ana-hero-lbl">Contacted</div>
            <div class="ana-hero-val" style="color:#a78bfa;">${pct(contacted.length, total)}</div>
            <div class="ana-hero-sub">${contacted.length} of ${total} leads</div>
          </div>
          <div class="ana-hero-card blue">
            <div class="ana-hero-lbl">Reply Rate</div>
            <div class="ana-hero-val" style="color:#60a5fa;">${pct(repliedPlus.length, contacted.length)}</div>
            <div class="ana-hero-sub">${repliedPlus.length} replied · ${bookedPlus.length} booked+</div>
          </div>
          <div class="ana-hero-card amber">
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

        <div class="card">
          <div class="sec-head">
            <span>Conversion Funnel</span>
            <span style="color:var(--muted);">${total} leads</span>
          </div>
          <div class="funnel-list">
            ${stages.map((st) => `
              <div class="funnel-row">
                <div class="funnel-top"><span>${st.label}</span><span>${st.val} <span style="color:var(--muted);">(${st.pctTxt})</span></span></div>
                <div class="funnel-track"><div class="funnel-fill ${st.cls || ""}" style="width:${st.w}%; background:${st.color};"></div></div>
              </div>`).join("")}
          </div>
        </div>

        <div class="card">
          <div class="sec-head">
            <span>Touch Depth (0–4)</span>
            <span style="color:var(--muted);">${totalTouches} total</span>
          </div>
          <div class="touch-depth-grid">
            ${touchBuckets.map((b) => `
              <div class="touch-depth-cell">
                <div class="touch-depth-cnt">${b.count}</div>
                <div class="touch-depth-lbl">${b.n}t${b.rep ? ` · ${b.rep}r` : ""}</div>
              </div>`).join("")}
          </div>
        </div>

        <div class="card" style="gap:10px;">
          <div class="sec-head">
            <span>Breakdown</span>
            <span style="color:var(--muted);">Tap channel/niche to filter</span>
          </div>
          <div class="ana-tabs" role="tablist">
            <button type="button" class="ana-tab-btn ${anaBreakdownTab === "channels" ? "active" : ""}" data-ana-tab="channels">Channels</button>
            <button type="button" class="ana-tab-btn ${anaBreakdownTab === "niches" ? "active" : ""}" data-ana-tab="niches">Niches</button>
            <button type="button" class="ana-tab-btn ${anaBreakdownTab === "problems" ? "active" : ""}" data-ana-tab="problems">Problems</button>
            <button type="button" class="ana-tab-btn ${anaBreakdownTab === "markets" ? "active" : ""}" data-ana-tab="markets">Markets</button>
          </div>
          ${activeRows}
        </div>`;
    }

    document.getElementById("analytics-body").addEventListener("click", (e) => {
      const tabBtn = e.target.closest("[data-ana-tab]");
      if (tabBtn) {
        anaBreakdownTab = tabBtn.getAttribute("data-ana-tab") || "channels";
        renderAnalytics();
        return;
      }
      const chBtn = e.target.closest("[data-ana-ch]");
      if (chBtn) {
        listChannelFilter = chBtn.getAttribute("data-ana-ch") || "";
        switchMobileTab("list");
        renderKpis();
        renderFilterDropdowns();
        renderList();
        return;
      }
      const niBtn = e.target.closest("[data-ana-niche]");
      if (niBtn) {
        listNicheFilter = niBtn.getAttribute("data-ana-niche") || "";
        switchMobileTab("list");
        renderKpis();
        renderFilterDropdowns();
        renderList();
      }
    });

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

    function inferCountryFromLead(contactInfo, websiteUrl) {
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
    }

    function getStaleDays(lead, today) {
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
    }

    function formatCountryBadge(country) {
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
    }

    function formatContactNames(raw) {
      const pre = String(raw || "")
        .replace(/([a-z])((?:Dr|Mr|Mrs|Ms|Prof)\.)/g, "$1\n$2")
        .replace(/([a-z]{2,})([A-Z][a-z]{2,})/g, (m, a, b) => (/^(?:mc|mac|de|la|le|van|von)$/i.test(a) ? m : `${a}\n${b}`));
      return pre
        .split(/[\r\n;]+/)
        .map((s) => s.replace(/,+$/, "").trim())
        .filter(Boolean)
        .join(", ");
    }

    function formatSocialBadgeHtml(rawUrl) {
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
        return `${SOCIAL_ICONS.ig}<span>${esc(handle || "Instagram")}</span>`;
      }
      if (/wa\.me|whatsapp/i.test(host) || /wa\.me|whatsapp/i.test(full)) {
        const num = (segs[0] || "").replace(/[^\d+]/g, "");
        return `${SOCIAL_ICONS.wa}<span>${esc(num ? `+${num.replace(/^\+/, "")}` : "WhatsApp")}</span>`;
      }
      if (/linkedin\.com|lnkd\.in/i.test(host) || /linkedin/i.test(full)) {
        const idx = ["in", "company", "school"].includes((segs[0] || "").toLowerCase()) ? 1 : 0;
        const handle = (segs[idx] || "").replace(/^@+/, "");
        return `${SOCIAL_ICONS.li}<span>${esc(handle || "LinkedIn")}</span>`;
      }
      if (/tiktok\.com/i.test(host) || /tiktok/i.test(full)) {
        const handle = (segs[0] || "").replace(/^@+/, "");
        return `${SOCIAL_ICONS.tt}<span>${esc(handle ? `@${handle}` : "TikTok")}</span>`;
      }
      if (/facebook\.com|fb\.com/i.test(host) || /facebook|fb\.com/i.test(full)) {
        const skip = new Set(["profile.php", "pages", "groups", "watch", "share"]);
        const handle = segs[0] && !skip.has(segs[0].toLowerCase()) ? segs[0].replace(/^@+/, "") : "";
        return `${SOCIAL_ICONS.fb}<span>${esc(handle || "Facebook")}</span>`;
      }
      if (/discord\.gg|discord\.com|discordapp\.com/i.test(host) || /discord/i.test(full)) {
        const idx = ["invite", "users", "channels"].includes((segs[0] || "").toLowerCase()) ? 1 : 0;
        const handle = segs[idx] || "";
        return `${SOCIAL_ICONS.dc}<span>${esc(handle || "Discord")}</span>`;
      }
      if (/^(?:mobile\.)?(?:x\.com|twitter\.com)$/i.test(host)) {
        const skip = new Set(["i", "home", "explore", "search", "hashtag", "intent"]);
        const handle = segs[0] && !skip.has(segs[0].toLowerCase()) ? segs[0].replace(/^@+/, "") : "";
        return `${SOCIAL_ICONS.x}<span>${esc(handle ? `@${handle}` : "X")}</span>`;
      }
      if (/youtube\.com|youtu\.be/i.test(host)) {
        const idx = ["c", "channel", "user"].includes((segs[0] || "").toLowerCase()) ? 1 : 0;
        const handle = (segs[idx] || "").replace(/^@+/, "");
        return `${SOCIAL_ICONS.yt}<span>${esc(handle || "YouTube")}</span>`;
      }
      if (/^(?:t\.me|telegram\.me)$/i.test(host)) {
        const handle = (segs[0] || "").replace(/^@+/, "");
        return `${SOCIAL_ICONS.tg}<span>${esc(handle ? `@${handle}` : "Telegram")}</span>`;
      }
      return `🔗 ${esc(host || "Link")}`;
    }

    function hasWhatsAppChannel(lead) {
      if (!lead) return false;
      const arr = Array.isArray(lead.channels) ? lead.channels : [];
      if (arr.some((c) => /whatsapp/i.test(String(c)))) return true;
      return /whatsapp/i.test(String(lead.channel || ""));
    }

    function phoneToWaDigits(rawPhone, country) {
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
    }

    function detectChannelsFromContactInfo(infoText) {
      const info = String(infoText || "");
      const found = new Set();
      const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const urlRe = /(?:https?:\/\/|www\.|(?:instagram|instagr|facebook|fb|tiktok|linkedin|discord|twitter|youtube|telegram|wa)\.(?:com|am|me|gg|be)\/|t\.me\/|x\.com\/|youtu\.be\/)[^\s,;]+/gi;
      if (emailRe.test(info)) found.add("Cold Email");
      const urls = info.match(urlRe) || [];
      urls.forEach((rawU) => {
        const u = rawU.toLowerCase();
        if (u.includes("instagram.com") || u.includes("instagr.am")) found.add("Instagram DM");
        else if (u.includes("linkedin.com")) found.add("LinkedIn");
        else if (u.includes("wa.me/") || u.includes("whatsapp.com")) found.add("WhatsApp");
        else if (u.includes("tiktok.com")) found.add("TikTok");
        else if (u.includes("facebook.com") || u.includes("fb.com")) found.add("Facebook");
      });
      const stripped = info.replace(emailRe, " ").replace(urlRe, " ");
      const phones = stripped.match(/\+?\d[\d\s\-().]{6,}\d/g) || [];
      if (phones.some((p) => p.replace(/\D/g, "").length >= 7)) {
        found.add("Cold Call");
      }
      return found;
    }

    function syncChannelsWithContactInfo(prevInfo, nextInfo, currentChannels) {
      const prevSet = detectChannelsFromContactInfo(prevInfo);
      const nextSet = detectChannelsFromContactInfo(nextInfo);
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
      if (!next.length) next = ["Cold Call"];
      return next;
    }

    const WA_NUMBERS_KEY = "northstar_wa_numbers_v1";
    function getWaNumbersMap() {
      try {
        const raw = localStorage.getItem(WA_NUMBERS_KEY);
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === "object") ? obj : {};
      } catch (_e) {
        return {};
      }
    }
    function getLeadWaDigitsSet(leadId) {
      const map = getWaNumbersMap();
      if (!Object.prototype.hasOwnProperty.call(map, leadId)) return null; // null = not customized (allow all)
      return new Set(Array.isArray(map[leadId]) ? map[leadId] : []);
    }
    function saveLeadWaDigits(leadId, digitsList) {
      const map = getWaNumbersMap();
      map[leadId] = [...new Set((digitsList || []).filter(Boolean))];
      try { localStorage.setItem(WA_NUMBERS_KEY, JSON.stringify(map)); } catch (_e) {}
    }
    function isPhoneEntry(entry) {
      const s = String(entry || "").trim();
      if (!s || /@|https?:|www\.|\.(?:com|in|co|me|net|org|io)/i.test(s)) return false;
      const digits = s.replace(/\D/g, "");
      return digits.length >= 7 && digits.length <= 15 && /^\+?[\d\s\-().]+$/.test(s);
    }

    function buildContactLinks(lead, includeSite = true, showAddBtn = false) {
      const info = String(lead.contact_info || "");
      const links = [];
      const seen = new Set();
      const seenWaDigits = new Set();
      const pushLink = (href, label, external = false, extraCls = "", ariaLbl = "") => {
        if (!href || seen.has(href)) return;
        seen.add(href);
        const attrs = [
          external ? ' target="_blank" rel="noopener noreferrer"' : "",
          ariaLbl ? ` aria-label="${esc(ariaLbl)}" title="${esc(ariaLbl)}"` : "",
        ].join("");
        const cls = extraCls ? `contact-pill ${extraCls}` : "contact-pill";
        links.push(`<a class="${cls}" href="${esc(href)}"${attrs}>${label}</a>`);
      };

      const emails = info.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      emails.forEach((em) => pushLink(`mailto:${em}`, `${SOCIAL_ICONS.gmail}<span>${esc(em)}</span>`));

      const urlRe = /(?:https?:\/\/|www\.|(?:instagram|instagr|facebook|fb|tiktok|linkedin|discord|twitter|youtube|telegram|wa)\.(?:com|am|me|gg|be)\/|t\.me\/|x\.com\/|youtu\.be\/)[^\s,;]+/gi;
      const urls = info.match(urlRe) || [];
      urls.forEach((rawU) => {
        const u = rawU.replace(/[).,;:]+$/, "");
        const full = /^https?:\/\//i.test(u) ? u : `https://${u}`;
        const waM = full.match(/wa\.me\/(\d+)/i);
        if (waM) seenWaDigits.add(waM[1]);
        pushLink(full, formatSocialBadgeHtml(u), true);
      });

      const stripped = info
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, " ")
        .replace(urlRe, " ");
      const phones = stripped.match(/\+?\d[\d\s\-().]{6,}\d/g) || [];
      const waEnabled = hasWhatsAppChannel(lead);
      const allowedWaSet = getLeadWaDigitsSet(lead.id);
      phones.forEach((ph) => {
        const cleanPh = ph.trim();
        const tel = cleanPh.replace(/[^\d+]/g, "");
        if (tel.replace(/\D/g, "").length >= 7) {
          const telHref = `tel:${tel}`;
          const waDigits = waEnabled ? phoneToWaDigits(cleanPh, lead.country) : "";
          const allowThis = waDigits && (allowedWaSet === null ? true : allowedWaSet.has(waDigits)) && !seenWaDigits.has(waDigits);
          if (allowThis && !seen.has(telHref)) {
            seen.add(telHref);
            seenWaDigits.add(waDigits);
            const waHref = `https://wa.me/${waDigits}`;
            seen.add(waHref);
            links.push(`<span class="contact-pair"><a class="contact-pill" href="${esc(telHref)}" aria-label="${esc(`Call ${cleanPh}`)}" title="${esc(`Call ${cleanPh}`)}">${SOCIAL_ICONS.call}<span>${esc(cleanPh)}</span></a><a class="contact-pill contact-pill-icon" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(`WhatsApp ${cleanPh}`)}" title="${esc(`WhatsApp ${cleanPh}`)}">${SOCIAL_ICONS.wa}</a></span>`);
          } else {
            pushLink(telHref, `${SOCIAL_ICONS.call}<span>${esc(cleanPh)}</span>`, false, "", `Call ${cleanPh}`);
          }
        }
      });

      if (includeSite && lead.website_url) {
        const site = String(lead.website_url).trim();
        const href = site.startsWith("http") ? site : `https://${site}`;
        pushLink(href, "🌐 Site", true);
      }
      if (showAddBtn) {
        links.push(`<button type="button" class="contact-pill contact-add-btn" data-edit-contact-id="${esc(lead.id)}" aria-label="Add or remove contact info" title="Add or remove contact info">+</button>`);
      }
      return links.length ? `<div class="contact-links">${links.join("")}</div>` : "";
    }

    const VIEW_MODE_KEY = "northstar_mobile_view_mode_v1";
    const _savedViewMode = localStorage.getItem(VIEW_MODE_KEY);
    let listViewMode = ["sheet", "focus"].includes(_savedViewMode) ? _savedViewMode : "card";
    let sheetLimit = 30;
    let cardLimit = 30;
    let lastCardFilterSig = "";
    let cardSentinelObserver = null;
    let focusShowAll = false;
    let focusLeadId = null;
    let focusLastIdx = 0;
    const focusStateByFilterSig = {};
    let focusLastFilterSig = "";
    let focusPinnedActiveId = null;

    const sortLeadsMenuEl = document.getElementById("sort-leads-menu");
    const SORT_OPTIONS = [
      { key: "sheet", label: "Sheet Order" },
      { key: "added", label: "Order Added" },
      { key: "newest", label: "Newest Added" },
    ];

    function renderEditableCardBox(lead, field, label, boxClass, placeholder) {
      const val = String((lead && lead[field]) || "");
      const hasVal = val.trim().length > 0;
      return `<div class="${boxClass} lead-card-editable ${hasVal ? "" : "is-empty"}" data-card-edit-id="${esc(lead.id)}" data-card-edit-field="${field}" role="button" tabindex="0"><span class="lead-box-lbl"><span>${label}</span><span class="lead-edit-hint" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg></span></span><span class="lead-box-val">${hasVal ? esc(val) : esc(placeholder)}</span></div>`;
    }

    function openInlineCardBoxEditor(boxEl) {
      if (!boxEl || boxEl.dataset.editing === "1") return;
      const lid = boxEl.getAttribute("data-card-edit-id");
      const field = boxEl.getAttribute("data-card-edit-field");
      const lead = (dashData.leads || []).find((l) => l.id === lid);
      if (!lead || !field) return;
      const valEl = boxEl.querySelector(".lead-box-val");
      if (!valEl) return;

      const origRaw = String(lead[field] || "");
      const placeholder = field === "problem_found" ? "Tap to add problem..." : "Tap to add notes...";
      boxEl.dataset.editing = "1";
      boxEl.classList.add("is-editing");

      const wrap = document.createElement("div");
      const ta = document.createElement("textarea");
      ta.className = "card-inline-textarea";
      ta.rows = 2;
      ta.value = origRaw;
      const chipsWrap = document.createElement("div");
      chipsWrap.className = "card-inline-chips";
      const chipDefs = field === "problem_found"
        ? [
            ...PRIMARY_PROBLEMS.map((p) => ({ label: p.short, full: p.full })),
            ...EXTRA_PROBLEMS.map((p) => ({ label: p, full: p })),
          ]
        : NOTE_PRESETS.map((n) => ({ label: n, full: n }));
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
        cb.className = "chip";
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
      cancelBtn.className = "mini-btn";
      cancelBtn.textContent = "Cancel";
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "mini-btn active";
      saveBtn.textContent = "Save";
      actions.append(cancelBtn, saveBtn);
      wrap.append(ta, chipsWrap, actions);

      valEl.replaceWith(wrap);
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);

      let settled = false;
      const finish = async (save) => {
        if (settled) return;
        settled = true;
        const nextVal = ta.value.trim();
        const nextDisplay = save ? nextVal : origRaw;
        const nextSpan = document.createElement("span");
        nextSpan.className = "lead-box-val";
        nextSpan.textContent = nextDisplay || placeholder;
        boxEl.classList.toggle("is-empty", !nextDisplay);
        boxEl.classList.remove("is-editing");
        delete boxEl.dataset.editing;
        wrap.replaceWith(nextSpan);

        if (save && nextVal !== origRaw.trim()) {
          const lbl = field === "problem_found" ? "problem" : "notes";
          pendingListRenderAfterEdit = false;
          await commitWithUndo(lead, { id: lid, [field]: nextVal }, `Updated ${lbl} (${lead.brand_name || "lead"})`);
        } else if (pendingListRenderAfterEdit) {
          pendingListRenderAfterEdit = false;
          renderList();
        }
      };

      const preventBlur = (ev) => ev.preventDefault();
      cancelBtn.addEventListener("mousedown", preventBlur);
      saveBtn.addEventListener("mousedown", preventBlur);
      cancelBtn.addEventListener("click", (ev) => { ev.stopPropagation(); finish(false); });
      saveBtn.addEventListener("click", (ev) => { ev.stopPropagation(); finish(true); });
      ta.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          finish(false);
        } else if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
          ev.preventDefault();
          finish(true);
        }
      });
      ta.addEventListener("blur", () => finish(true));
    }

    function renderFilterDropdowns() {
      if (!SORT_OPTIONS.some((s) => s.key === listSortMode)) listSortMode = "sheet";
      if (sortLeadsMenuEl) {
        sortLeadsMenuEl.innerHTML = SORT_OPTIONS.map((s) => {
          const on = s.key === listSortMode;
          return `<button type="button" class="dropdown-opt ${on ? "active" : ""}" data-fsort="${esc(s.key)}"><span>${esc(s.label)}</span><span class="dropdown-check">${on ? "✓" : ""}</span></button>`;
        }).join("");
      }
      const fBtn = document.getElementById("btn-toggle-filters");
      if (fBtn) {
        const isSorted = listSortMode !== "sheet";
        const isOpen = sortLeadsMenuEl ? !sortLeadsMenuEl.classList.contains("hidden") : false;
        fBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>${isSorted ? `<span style="position:absolute; top:-2px; right:-2px; width:8px; height:8px; border-radius:999px; background:#dc2626; border:1.5px solid var(--surface);"></span>` : ""}`;
        fBtn.classList.toggle("active", isOpen || isSorted);
        fBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
        fBtn.setAttribute("aria-label", isSorted ? `Sort: ${listSortMode}` : "Sort leads");
      }
    }
    renderFilterDropdowns();

    {
      const toggleFiltersBtn = document.getElementById("btn-toggle-filters");
      let lpTimer = null;
      let lpFired = false;
      const cancelLp = () => {
        if (lpTimer) {
          clearTimeout(lpTimer);
          lpTimer = null;
        }
      };
      if (toggleFiltersBtn) {
        toggleFiltersBtn.addEventListener("pointerdown", () => {
          lpFired = false;
          if (listSortMode === "sheet") return;
          cancelLp();
          lpTimer = setTimeout(() => {
            lpTimer = null;
            lpFired = true;
            listSortMode = "sheet";
            closeFormDropdowns();
            renderFilterDropdowns();
            renderList();
            if (navigator.vibrate) try { navigator.vibrate(25); } catch (_e) {}
            showGlobalToast("Reset to Sheet Order");
          }, 480);
        });
        toggleFiltersBtn.addEventListener("pointerup", cancelLp);
        toggleFiltersBtn.addEventListener("pointercancel", cancelLp);
        toggleFiltersBtn.addEventListener("pointerleave", cancelLp);
        toggleFiltersBtn.addEventListener("contextmenu", (e) => {
          if (lpFired || lpTimer) e.preventDefault();
        });
        toggleFiltersBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (lpFired) {
            lpFired = false;
            return;
          }
          if (!sortLeadsMenuEl) return;
          const willOpen = sortLeadsMenuEl.classList.contains("hidden");
          closeFormDropdowns();
          if (willOpen) {
            renderFilterDropdowns();
            sortLeadsMenuEl.classList.remove("hidden");
            toggleFiltersBtn.setAttribute("aria-expanded", "true");
            toggleFiltersBtn.classList.add("active");
            fitDropdownMenu(sortLeadsMenuEl, toggleFiltersBtn);
          } else {
            renderFilterDropdowns();
          }
        });
      }
    }

    if (sortLeadsMenuEl) {
      sortLeadsMenuEl.addEventListener("click", (e) => {
        e.stopPropagation();
        const b = e.target.closest("[data-fsort]");
        if (!b) return;
        listSortMode = b.getAttribute("data-fsort") || "sheet";
        closeFormDropdowns();
        renderFilterDropdowns();
        renderList();
      });
    }

    function syncSheetModeClass() {
      const isSheetActive = currentMobileTab === "list" && listViewMode === "sheet";
      document.body.classList.toggle("sheet-mode-active", isSheetActive);
      if (isSheetActive && (window.scrollY || 0) > 0) {
        window.scrollTo(0, 0);
      }
    }

    function updateViewToggleUI() {
      document.getElementById("btn-mode-card").classList.toggle("active", listViewMode === "card");
      document.getElementById("btn-mode-sheet").classList.toggle("active", listViewMode === "sheet");
      document.getElementById("btn-mode-focus").classList.toggle("active", listViewMode === "focus");
      document.getElementById("lead-list").classList.toggle("hidden", listViewMode !== "card");
      document.getElementById("lead-sheet").classList.toggle("hidden", listViewMode !== "sheet");
      document.getElementById("lead-focus").classList.toggle("hidden", listViewMode !== "focus");
      syncSheetModeClass();
      if (typeof updateScrollTopBtn === "function") updateScrollTopBtn();
    }
    let isApplyingPopState = false;
    let navHistoryReady = false;
    const nativeNavStack = [];
    function pushNavState(tab, mode) {
      if (!navHistoryReady || isApplyingPopState) return;
      if (isNativeCapacitor) {
        const top = nativeNavStack[nativeNavStack.length - 1];
        if (!top || top.tab !== tab || top.mode !== mode) {
          nativeNavStack.push({ tab, mode });
        }
        return;
      }
      try {
        const cur = history.state;
        if (cur && cur.tab === tab && cur.mode === mode) return;
        history.pushState({ tab, mode }, "");
      } catch (_e) {}
    }

    document.getElementById("btn-mode-card").addEventListener("click", () => {
      listViewMode = "card";
      cardLimit = 30;
      localStorage.setItem(VIEW_MODE_KEY, "card");
      updateViewToggleUI();
      renderList();
      pushNavState(currentMobileTab || "list", "card");
    });
    document.getElementById("btn-mode-sheet").addEventListener("click", () => {
      listViewMode = "sheet";
      sheetLimit = 30;
      localStorage.setItem(VIEW_MODE_KEY, "sheet");
      updateViewToggleUI();
      renderList();
      pushNavState(currentMobileTab || "list", "sheet");
    });
    document.getElementById("btn-mode-focus").addEventListener("click", () => {
      listViewMode = "focus";
      localStorage.setItem(VIEW_MODE_KEY, "focus");
      updateViewToggleUI();
      renderList();
      pushNavState(currentMobileTab || "list", "focus");
    });
    updateViewToggleUI();

    function sortFocusQueue(list, useAllOrder = false) {
      const rank = {
        "Booked": 1,
        "Replied": 2,
        "To Call": 3,
        "Follow-up": 4,
        "Called": 5,
        "Didn't Connect": 6,
        "Won": 7,
        "Lost": 8,
      };
      return list.slice().sort((a, b) => {
        const pa = Boolean(a.pinned) ? 0 : 1;
        const pb = Boolean(b.pinned) ? 0 : 1;
        if (pa !== pb) return pa - pb;
        const ra = useAllOrder ? (rank[a.status] || 9) : (rank[a.status] && rank[a.status] <= 4 ? rank[a.status] : 5);
        const rb = useAllOrder ? (rank[b.status] || 9) : (rank[b.status] && rank[b.status] <= 4 ? rank[b.status] : 5);
        return ra - rb;
      });
    }

    function getFocusQueue(allFiltered, today) {
      const qVal = (document.getElementById("q-search")?.value || "").trim();
      if (focusShowAll || qVal || ["Lost", "Didn't Connect", "Replied", "Booked", "Won", "Called"].includes(listStatusFilter)) {
        return sortFocusQueue(allFiltered, focusShowAll);
      }
      const due = allFiltered.filter((l) => {
        if (l.status === "Booked" || l.status === "Replied") {
          const fuIso = dmyToIso(l.follow_up_date || "");
          return !fuIso || fuIso <= today;
        }
        if (l.status === "To Call") {
          const dcIso = dmyToIso(l.date_contacted || "");
          return !dcIso || dcIso <= today;
        }
        const fuIso = dmyToIso(l.follow_up_date || "");
        return Boolean(fuIso && l.status !== "Won" && l.status !== "Lost" && fuIso <= today);
      });
      return sortFocusQueue(due, false);
    }

    function getOrderedFilteredLeads() {
      const q = (document.getElementById("q-search").value || "").trim().toLowerCase();
      const today = dashData.today_str || todayIso();
      const allFiltered = (dashData.leads || []).filter((l) => {
        if (listStatusFilter === "__added_today__") {
          if (!isLeadAddedToday(l, today)) return false;
        } else if (listStatusFilter === "__overdue__") {
          const fuIso = dmyToIso(l.follow_up_date || "");
          if (!fuIso || l.status === "Won" || l.status === "Lost" || fuIso >= today) return false;
        } else if (listStatusFilter === "__no_fu__") {
          const fuIso = dmyToIso(l.follow_up_date || "");
          if (fuIso || !["Called", "Didn't Connect", "Follow-up", "Replied"].includes(l.status)) return false;
        } else if (listStatusFilter && l.status !== listStatusFilter) {
          return false;
        }
        if (listNicheFilter) {
          if (String(l.niche || "").trim().toLowerCase() !== listNicheFilter.toLowerCase()) return false;
        }
        if (listChannelFilter) {
          const chList = Array.isArray(l.channels) && l.channels.length
            ? l.channels
            : String(l.channel || "").split(",").map((s) => s.trim()).filter(Boolean);
          if (!chList.includes(listChannelFilter)) return false;
        }
        if (!q) return true;
        return [l.brand_name, l.website_url, l.contact_name, l.niche, l.contact_info, l.problem_found, l.notes].some((v) => String(v || "").toLowerCase().includes(q));
      });
      let ordered = allFiltered.slice();
      if (listSortMode === "newest" || (listSortMode === "sheet" && listStatusFilter === "__added_today__")) {
        ordered.reverse();
      } else if (listSortMode === "followup") {
        ordered.sort((a, b) => {
          const fa = (a.status === "Won" || a.status === "Lost") ? "" : dmyToIso(a.follow_up_date || "");
          const fb = (b.status === "Won" || b.status === "Lost") ? "" : dmyToIso(b.follow_up_date || "");
          return String(fa || "9999-99-99").localeCompare(String(fb || "9999-99-99"));
        });
      } else if (listSortMode === "touches") {
        ordered.sort((a, b) => Number(b.touch_count || 0) - Number(a.touch_count || 0));
      } else if (listSortMode === "sheet" && listViewMode === "card" && !listStatusFilter) {
        ordered = sortFocusQueue(ordered, true);
      }
      ordered.sort((a, b) => (Boolean(b.pinned) ? 1 : 0) - (Boolean(a.pinned) ? 1 : 0));
      return { ordered, allFiltered, today, q };
    }

    function renderList() {
      const { ordered, allFiltered, today, q } = getOrderedFilteredLeads();
      const leads = ordered;
      const hintEl = document.getElementById("lead-count-hint");
      if (hintEl) hintEl.textContent = `${allFiltered.length}`;
      if (typeof flushPendingNotifLead === "function") flushPendingNotifLead();
      if (currentMobileTab === "lead-detail" && typeof renderLeadDetailPage === "function") renderLeadDetailPage();

      const listEl = document.getElementById("lead-list");
      const sheetEl = document.getElementById("lead-sheet");
      const focusEl = document.getElementById("lead-focus");
      if (!leads.length && listViewMode !== "focus") {
        const empty = `<div class="lead-sub" style="text-align:center; padding:24px;">No matching leads.</div>`;
        listEl.innerHTML = empty;
        sheetEl.innerHTML = empty;
        focusEl.innerHTML = empty;
        return;
      }

      if (listViewMode === "focus") {
        let queue = getFocusQueue(ordered, today);
        const hasFilters = Boolean(listStatusFilter || listNicheFilter || listChannelFilter || q);
        const filterSig = [listStatusFilter || "", listNicheFilter || "", listChannelFilter || "", q || "", focusShowAll ? "all" : "due"].join("|");
        if (filterSig !== focusLastFilterSig) {
          focusLastFilterSig = filterSig;
          focusPinnedActiveId = null;
          const saved = focusStateByFilterSig[filterSig];
          if (saved) {
            focusLeadId = saved.id;
            focusLastIdx = saved.idx;
          } else {
            focusLeadId = null;
            focusLastIdx = 0;
          }
        }
        let isPinnedOutOfQueue = false;
        if (focusPinnedActiveId && !queue.some((x) => x.id === focusPinnedActiveId)) {
          const pinnedObj = (dashData.leads || []).find((x) => x.id === focusPinnedActiveId);
          if (pinnedObj) {
            queue = queue.slice();
            const insIdx = Math.max(0, Math.min(focusLastIdx, queue.length));
            queue.splice(insIdx, 0, pinnedObj);
            focusLeadId = pinnedObj.id;
            isPinnedOutOfQueue = true;
          } else {
            focusPinnedActiveId = null;
          }
        }
        if (!queue.length) {
          focusLeadId = null;
          focusLastIdx = 0;
          focusPinnedActiveId = null;
          focusEl.innerHTML = `
            <div class="focus-wrap">
              <div class="focus-topbar">
                <div style="display:flex; align-items:center; gap:5px; min-width:0;">
                  <span class="stats-pill" style="font-size:0.68rem; padding:4px 7px; white-space:nowrap;">0 / 0</span>
                  <div class="view-toggle" role="group" aria-label="Focus queue scope" style="height:28px; grid-template-columns:repeat(2, 1fr);">
                    <button id="btn-focus-due" type="button" class="${focusShowAll ? "" : "active"}" style="padding:0 8px; font-size:0.68rem;">Due</button>
                    <button id="btn-focus-all" type="button" class="${focusShowAll ? "active" : ""}" style="padding:0 8px; font-size:0.68rem;">All</button>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
                  <button id="btn-focus-script" type="button" class="mini-btn" title="Objection Cheat-Sheet" style="height:30px; padding:0 7px; font-size:0.69rem; white-space:nowrap; display:inline-flex; align-items:center;">Script</button>
                  <button id="btn-focus-sprint" type="button" class="mini-btn ${callSprintState && callSprintState.active ? "active" : ""}" title="Call Sprint Timer & Scorecard" style="height:30px; padding:0 7px; font-size:0.69rem; white-space:nowrap; display:inline-flex; align-items:center;">${callSprintState && callSprintState.active ? "Sprint ●" : "Sprint"}</button>
                  <button id="btn-focus-first" type="button" class="mini-btn" disabled style="opacity:0.4; min-width:30px; height:30px; padding:0; font-size:0.9rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;" title="Jump to first lead" aria-label="Jump to first lead">«</button>
                  <button id="btn-focus-prev" type="button" class="mini-btn" disabled style="opacity:0.4; min-width:30px; height:30px; padding:0; font-size:1rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;" title="Previous lead" aria-label="Previous lead">‹</button>
                  <button id="btn-focus-next" type="button" class="mini-btn" disabled style="opacity:0.4; min-width:30px; height:30px; padding:0; font-size:1rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;" title="Next lead" aria-label="Next lead">›</button>
                </div>
              </div>
              <div class="lead-item" style="padding:26px 18px; text-align:center; align-items:center; gap:10px;">
                ${allFiltered.length || listStatusFilter === "__overdue__"
                  ? `<div style="width:44px; height:44px; border-radius:999px; background:rgba(52,211,153,0.12); border:1px solid rgba(52,211,153,0.28); color:var(--sage); display:flex; align-items:center; justify-content:center;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div>`
                  : `<div style="width:44px; height:44px; border-radius:999px; background:rgba(128,128,120,0.1); border:1px solid var(--border-strong); color:var(--muted); display:flex; align-items:center; justify-content:center;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg></div>`}
                <div style="font-weight:700; font-size:0.98rem;">${allFiltered.length ? "All Caught Up for Today!" : listStatusFilter === "__overdue__" ? "No Overdue Leads!" : listStatusFilter === "__added_today__" ? "No Leads Added Today" : listStatusFilter ? `No ${esc(listStatusFilter)} Leads` : "No Matching Leads"}</div>
                <div class="lead-sub">${allFiltered.length ? "No To Call or Follow-up leads due right now." : "Try another filter or switch back to Total Leads."}</div>
                ${allFiltered.length
                  ? `<button id="btn-focus-browse-all" type="button" class="mini-btn active" style="margin-top:4px; padding:7px 14px;">Browse All ${allFiltered.length} Leads</button>`
                  : listStatusFilter === "__added_today__"
                    ? `<button id="btn-focus-add-lead" type="button" class="mini-btn active" style="margin-top:4px; padding:7px 14px;">+ Add Lead</button>`
                    : ""}
              </div>
            </div>`;
          return;
        }
        let idx = focusLeadId ? queue.findIndex((l) => l.id === focusLeadId) : -1;
        if (idx < 0) idx = Math.max(0, Math.min(focusLastIdx, queue.length - 1));
        const l = queue[idx];
        focusLeadId = l.id;
        focusLastIdx = idx;
        focusPinnedActiveId = l.id;
        if (!isPinnedOutOfQueue) {
          focusStateByFilterSig[filterSig] = { id: l.id, idx };
        }
        const buildFocusCardHtml = (cardLead) => {
          if (!cardLead) return `<div style="min-height:120px;"></div>`;
          const dcIso = dmyToIso(cardLead.date_contacted || "");
          const fuIso = dmyToIso(cardLead.follow_up_date || "");
          const addedToday = isLeadAddedToday(cardLead, today);
          const fuBucket = cardLead.follow_up_bucket || (fuIso && cardLead.status !== "Won" && cardLead.status !== "Lost"
            ? (fuIso < today ? "overdue" : fuIso === today ? "today" : "upcoming")
            : "");
          const fuCls = fuBucket === "overdue" ? "is-overdue" : fuBucket === "today" ? "is-today" : fuBucket === "upcoming" ? "is-upcoming" : "";
          const fuLabel = fuBucket === "overdue" ? " (Overdue)" : "";
          const chHtml = formatChannelsSubHtml(cardLead);
          const dealVal = Number(cardLead.deal_value || 0);
          const siteStr = String(cardLead.website_url || "").trim();
          const siteHref = siteStr ? (siteStr.startsWith("http") ? siteStr : `https://${siteStr}`) : "";
          const siteRowHtml = siteStr ? `<div class="lead-sub-row"><a class="lead-site-link" href="${esc(siteHref)}" target="_blank" rel="noopener noreferrer">${esc(siteStr)}</a></div>` : "";
          const metaParts = [];
          metaParts.push(`<button type="button" class="lead-ch-edit-btn" data-card-niche-id="${esc(cardLead.id)}" title="Tap to edit niche">${esc(cardLead.niche || "+ Niche")}</button>`);
          metaParts.push(`<button type="button" class="lead-ch-edit-btn" data-card-ch-id="${esc(cardLead.id)}" title="Tap to edit channels" aria-expanded="false">${chHtml || "<span>+ Channel</span>"}</button>`);
          const metaRowHtml = metaParts.length ? `<div class="lead-sub-row">${metaParts.join(`<span style="opacity:0.45;">·</span>`)}</div>` : "";
          const contactHtml = buildContactLinks(cardLead, false, true);
          const isSel = selectedLeadIds.has(cardLead.id);
          return `
            <div class="lead-item ${cardLead.pinned ? "pinned" : ""} ${addedToday ? "is-today" : ""} ${isSel ? "is-selected" : ""}" data-lead-id="${esc(cardLead.id)}" style="padding:15px;">
              <div class="lead-top">
                <div class="lead-head">
                  <div class="lead-brand-row">
                    ${selectMode ? `<input type="checkbox" class="bulk-chk" data-select-id="${esc(cardLead.id)}" ${isSel ? "checked" : ""} aria-label="Select ${esc(cardLead.brand_name)}" />` : ""}
                    <button type="button" class="pin-btn ${cardLead.pinned ? "pinned" : ""}" data-pin-id="${esc(cardLead.id)}" aria-label="${cardLead.pinned ? "Unpin lead" : "Pin lead"}">${cardLead.pinned ? "★" : "☆"}</button>
                    <span class="lead-brand" data-edit-brand-id="${esc(cardLead.id)}" style="font-size:1.08rem;" title="Tap to edit brand name">${esc(cardLead.brand_name)}</span>
                    ${addedToday ? `<span class="lead-today-tag">Today</span>` : ""}
                  </div>
                  ${siteRowHtml}
                </div>
                <div class="lead-top-right">
                  <button type="button" class="card-status-btn" data-card-status-id="${esc(cardLead.id)}" data-status="${esc(cardLead.status)}" aria-expanded="false">
                    <span>${esc(cardLead.status)}</span>
                    <span style="opacity:0.75; font-size:0.72rem;">▾</span>
                  </button>
                  <button type="button" class="card-menu-btn" data-row-lead-id="${esc(cardLead.id)}" aria-label="More row options">⋮</button>
                </div>
              </div>
              ${metaRowHtml}
              ${formatContactNames(cardLead.contact_name) ? `<div class="lead-sub lead-contact-name" data-edit-cname-id="${esc(cardLead.id)}" title="Tap to edit contact name">${SOCIAL_ICONS.user}<span>${esc(formatContactNames(cardLead.contact_name))}</span></div>` : `<div class="lead-sub lead-contact-name is-empty" data-edit-cname-id="${esc(cardLead.id)}" title="Tap to add contact name">${SOCIAL_ICONS.user}<span>+ Add contact name</span></div>`}
              ${contactHtml || `<div class="lead-sub">No direct phone/email/social link saved</div>`}
              <div class="lead-badges">
                <button type="button" class="lead-badge lead-badge-btn ${dcIso ? "" : "is-empty-fu"}" data-card-dc-id="${esc(cardLead.id)}" aria-expanded="false">${SOCIAL_ICONS.cal}<span>${dcIso ? esc(isoToDmyShort(dcIso)) : "Set Date"}</span></button>
                <button type="button" class="lead-badge lead-badge-btn ${fuIso ? fuCls : "is-empty-fu"}" data-card-fu-id="${esc(cardLead.id)}" aria-expanded="false">${SOCIAL_ICONS.fu}<span>${fuIso ? `${esc(isoToDmyShort(fuIso))}${cardLead.follow_up_time ? ` · ${esc(formatTime12h(cardLead.follow_up_time))}` : ""}${fuLabel}` : "Set FU"}</span></button>
                ${dealVal > 0 ? `<span class="lead-badge is-deal">💰 $${Math.round(dealVal).toLocaleString()}</span>` : ""}
                <button type="button" class="lead-badge lead-badge-btn" data-card-touch-id="${esc(cardLead.id)}" aria-expanded="false" aria-label="Touches: ${Number(cardLead.touch_count || 0)}" title="Touches: ${Number(cardLead.touch_count || 0)}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg><span>${Number(cardLead.touch_count || 0)}</span></button>
                ${getStaleDays(cardLead, today) > 0 ? `<span class="lead-badge is-overdue">⏳ Stale · ${getStaleDays(cardLead, today)}d</span>` : ""}
                ${formatCountryBadge(cardLead.country || inferCountryFromLead(cardLead.contact_info, cardLead.website_url)) ? `<span class="lead-badge">${esc(formatCountryBadge(cardLead.country || inferCountryFromLead(cardLead.contact_info, cardLead.website_url)))}</span>` : ""}
              </div>
              ${renderEditableCardBox(cardLead, "problem_found", "Problem Found", "lead-problem", "Tap to add problem...")}
              ${renderEditableCardBox(cardLead, "notes", "Notes", "lead-notes", "Tap to add notes...")}
              <div class="lead-footer">
                <div class="lead-footer-btns">
                  ${Number(cardLead.touch_count || 0) >= 4 && ["Called", "Didn't Connect", "Follow-up"].includes(cardLead.status) ? `<button type="button" class="mini-btn danger" data-status-id="${esc(cardLead.id)}" data-next-st="Lost" title="Max 4 touches reached — mark Lost">Mark Lost</button>` : ""}
                  <button type="button" class="mini-btn" data-copy-id="${esc(cardLead.id)}">Copy</button>
                  <button type="button" class="mini-btn" data-edit-id="${esc(cardLead.id)}">Edit</button>
                </div>
              </div>
            </div>`;
        };
        const prevLeadObj = idx > 0 ? queue[idx - 1] : null;
        const nextLeadObj = idx < queue.length - 1 ? queue[idx + 1] : null;
        const pctProg = Math.round(((idx + 1) / queue.length) * 100);
        focusEl.innerHTML = `
          <div class="focus-wrap">
            <div class="focus-topbar" style="gap:5px;">
              <div style="display:flex; align-items:center; gap:5px; min-width:0;">
                <span class="stats-pill" style="font-size:0.68rem; padding:4px 7px; white-space:nowrap;">${idx + 1} / ${queue.length}</span>
                <div class="view-toggle" role="group" aria-label="Focus queue scope" style="height:28px; grid-template-columns:repeat(2, 1fr);">
                  <button id="btn-focus-due" type="button" class="${focusShowAll ? "" : "active"}" style="padding:0 8px; font-size:0.68rem;">Due</button>
                  <button id="btn-focus-all" type="button" class="${focusShowAll ? "active" : ""}" style="padding:0 8px; font-size:0.68rem;">All</button>
                </div>
              </div>
              <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
                <button id="btn-focus-script" type="button" class="mini-btn" title="Objection Cheat-Sheet" style="height:30px; padding:0 7px; font-size:0.69rem; white-space:nowrap; display:inline-flex; align-items:center;">Script</button>
                <button id="btn-focus-sprint" type="button" class="mini-btn ${callSprintState && callSprintState.active ? "active" : ""}" title="Call Sprint Timer & Scorecard" style="height:30px; padding:0 7px; font-size:0.69rem; white-space:nowrap; display:inline-flex; align-items:center;">${callSprintState && callSprintState.active ? "Sprint ●" : "Sprint"}</button>
                <button id="btn-focus-first" type="button" class="mini-btn" ${idx <= 0 ? "disabled style='opacity:0.4; min-width:30px; height:30px; padding:0; font-size:0.9rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;'" : "style='min-width:30px; height:30px; padding:0; font-size:0.9rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;'"} title="Jump to first lead" aria-label="Jump to first lead">«</button>
                <button id="btn-focus-prev" type="button" class="mini-btn" ${idx <= 0 ? "disabled style='opacity:0.4; min-width:30px; height:30px; padding:0; font-size:1rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;'" : "style='min-width:30px; height:30px; padding:0; font-size:1rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;'"} title="Previous lead" aria-label="Previous lead">‹</button>
                <button id="btn-focus-next" type="button" class="mini-btn" ${idx >= queue.length - 1 && !isPinnedOutOfQueue ? "disabled style='opacity:0.4; min-width:30px; height:30px; padding:0; font-size:1rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;'" : "style='min-width:30px; height:30px; padding:0; font-size:1rem; line-height:1; display:inline-flex; align-items:center; justify-content:center;'"} title="Next lead" aria-label="Next lead">›</button>
              </div>
            </div>
            ${renderCallSprintBarHtml()}
            <div class="focus-progress-track"><div class="focus-progress-fill" style="width:${pctProg}%;"></div></div>
            ${isPinnedOutOfQueue ? `<div style="display:flex; align-items:center; justify-content:center; gap:6px; padding:6px 10px; border-radius:9px; background:rgba(245,158,11,0.1); border:1px solid rgba(245,158,11,0.3); color:#d97706; font-size:0.72rem; font-weight:600;"><span>Saved · Moved out of queue</span><span style="opacity:0.55;">·</span><span>Tap Next when done</span></div>` : ""}
            <div class="focus-carousel-viewport">
              <div id="focus-carousel-track" class="focus-carousel-track">
                <div class="focus-carousel-slide">${buildFocusCardHtml(prevLeadObj)}</div>
                <div class="focus-carousel-slide">${buildFocusCardHtml(l)}</div>
                <div class="focus-carousel-slide">${buildFocusCardHtml(nextLeadObj)}</div>
              </div>
            </div>
          </div>`;
        return;
      }

      if (listViewMode === "sheet") {
        const cellDiv = (id, field, val, extraCls = "", style = "") => {
          const text = String(val || "").trim();
          const cls = `sheet-val ${extraCls} ${text ? "" : "empty"}`;
          return `<div class="${cls}" style="${style}" data-cell-id="${esc(id)}" data-cell-field="${field}">${text ? esc(text) : "—"}</div>`;
        };
        const remaining = allFiltered.length - leads.length;
        sheetEl.innerHTML = `
          <table class="sheet-table">
            <thead>
              <tr>
                <th class="col-num">#</th>
                <th class="col-brand">BRAND</th>
                <th>CONTACT NAME</th>
                <th>CHANNEL</th>
                <th>CONTACT INFO</th>
                <th>NICHE</th>
                <th>PROBLEM FOUND</th>
                <th>CONTACTED</th>
                <th>FOLLOW-UP</th>
                <th>STATUS</th>
                <th>TOUCHES</th>
                <th>DEAL $</th>
                <th>NOTES</th>
              </tr>
            </thead>
            <tbody>
              ${leads.map((l, idx) => {
                const dcIso = dmyToIso(l.date_contacted || "");
                const fuIso = dmyToIso(l.follow_up_date || "");
                const fuBucket = l.follow_up_bucket || (fuIso && l.status !== "Won" && l.status !== "Lost"
                  ? (fuIso < today ? "overdue" : fuIso === today ? "today" : "upcoming")
                  : "");
                const fuColor = fuBucket === "overdue" ? "color:var(--red);" : fuBucket === "today" ? "color:var(--gold);" : "";
                const chArr = Array.isArray(l.channels) && l.channels.length ? l.channels : String(l.channel || "").split(",").map((s) => s.trim()).filter(Boolean);
                const chText = chArr.map(channelDisplayName).join(", ");
                const dealVal = Number(l.deal_value || 0);
                return `
                  <tr data-lead-id="${esc(l.id)}">
                    <td class="col-num" ${selectMode ? "" : `data-row-lead-id="${esc(l.id)}"`}>${selectMode ? `<input type="checkbox" class="bulk-chk" data-select-id="${esc(l.id)}" ${selectedLeadIds.has(l.id) ? "checked" : ""} aria-label="Select lead" />` : idx + 1}</td>
                    <td class="col-brand">
                      <div class="sheet-brand-row">
                        <button type="button" class="pin-btn ${l.pinned ? "pinned" : ""}" data-pin-id="${esc(l.id)}" aria-label="${l.pinned ? "Unpin lead" : "Pin lead"}">${l.pinned ? "★" : "☆"}</button>
                        ${cellDiv(l.id, "brand_name", l.brand_name, "brand-val")}
                      </div>
                      <div class="sheet-brand-meta">
                        ${l.website_url ? `<a class="sheet-domain" href="${esc(String(l.website_url).startsWith("http") ? l.website_url : "https://" + l.website_url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">${esc(l.website_url)}</a>` : `<span class="sheet-domain"></span>`}
                        <button type="button" class="sheet-edit-link" data-copy-id="${esc(l.id)}" aria-label="Copy summary" title="Copy summary" style="color:var(--muted); display:inline-flex; align-items:center; justify-content:center; padding:2px; background:none; border:none;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
                      </div>
                    </td>
                    <td>${cellDiv(l.id, "contact_name", l.contact_name)}</td>
                    <td>${cellDiv(l.id, "channel", chText)}</td>
                    <td>${cellDiv(l.id, "contact_info", l.contact_info, "wide")}</td>
                    <td>${cellDiv(l.id, "niche", l.niche)}</td>
                    <td>${cellDiv(l.id, "problem_found", l.problem_found, "wide")}</td>
                    <td>${cellDiv(l.id, "date_contacted", isoToDmy(dcIso), "date-val")}</td>
                    <td>${cellDiv(l.id, "follow_up_date", isoToDmy(fuIso), "date-val", fuColor)}</td>
                    <td>
                      <button type="button" class="sheet-status-btn" data-card-status-id="${esc(l.id)}" data-status="${esc(l.status)}" aria-expanded="false">
                        <span>${esc(l.status)}</span>
                        <span style="opacity:0.75; font-size:0.7rem;">▾</span>
                      </button>
                    </td>
                    <td>
                      <div class="sheet-touch-cell">
                        <button type="button" class="mini-btn" data-touch-dec-id="${esc(l.id)}">−</button>
                        <span class="sheet-touch-num" data-cell-id="${esc(l.id)}" data-cell-field="touch_count">${l.touch_count || 0}</span>
                        <button type="button" class="mini-btn" data-touch-id="${esc(l.id)}" ${Number(l.touch_count || 0) >= 4 ? "disabled" : ""}>+</button>
                      </div>
                    </td>
                    <td>${cellDiv(l.id, "deal_value", dealVal > 0 ? String(Math.round(dealVal)) : "", "num-val")}</td>
                    <td>${cellDiv(l.id, "notes", l.notes, "wide")}</td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>`;
        return;
      }

      const cardSig = `${listStatusFilter || ""}|${listNicheFilter || ""}|${listChannelFilter || ""}|${listSortMode || ""}|${qSearchEl ? qSearchEl.value.trim().toLowerCase() : ""}`;
      if (cardSig !== lastCardFilterSig) {
        lastCardFilterSig = cardSig;
        cardLimit = 30;
      }
      if (cardSentinelObserver) {
        cardSentinelObserver.disconnect();
        cardSentinelObserver = null;
      }
      const visibleLeads = leads.slice(0, cardLimit);
      const remaining = leads.length - visibleLeads.length;
      const moreHtml = remaining > 0
        ? `<div id="card-load-sentinel" style="padding:10px 0 4px; text-align:center;"><button id="btn-card-more" type="button" class="mini-btn" style="padding:6px 14px; font-size:0.74rem;">Show more (${remaining} left)</button></div>`
        : "";
      listEl.innerHTML = visibleLeads.map((l, idx) => buildLeadCardHtml(l, idx, today)).join("") + moreHtml;
      if (remaining > 0) {
        const sentinel = document.getElementById("card-load-sentinel");
        const loadMoreCards = () => {
          const curOrder = getOrderedFilteredLeads().ordered;
          const start = cardLimit;
          if (start >= curOrder.length) return;
          cardLimit += 30;
          const batch = curOrder.slice(start, cardLimit);
          const sentEl = document.getElementById("card-load-sentinel");
          if (!sentEl) return;
          const tNow = dashData.today_str || todayIso();
          sentEl.insertAdjacentHTML("beforebegin", batch.map((l, i) => buildLeadCardHtml(l, start + i, tNow)).join(""));
          const leftNow = curOrder.length - cardLimit;
          if (leftNow <= 0) {
            if (cardSentinelObserver) { cardSentinelObserver.disconnect(); cardSentinelObserver = null; }
            sentEl.remove();
          } else {
            const btn = document.getElementById("btn-card-more");
            if (btn) btn.textContent = `Show more (${leftNow} left)`;
          }
        };
        const moreBtn = document.getElementById("btn-card-more");
        if (moreBtn) moreBtn.addEventListener("click", loadMoreCards);
        if (sentinel && typeof IntersectionObserver === "function") {
          cardSentinelObserver = new IntersectionObserver((entries) => {
            if (entries.some((en) => en.isIntersecting)) loadMoreCards();
          }, { rootMargin: "320px 0px" });
          cardSentinelObserver.observe(sentinel);
        }
      }
    }

    function patchLeadCardInPlace(leadId) {
      if (listViewMode !== "card" || !leadId) return false;
      const listEl = document.getElementById("lead-list");
      if (!listEl) return false;
      const oldEl = listEl.querySelector(`.lead-item[data-lead-id="${CSS.escape(leadId)}"]`);
      if (!oldEl) return false;
      const lead = (dashData.leads || []).find((l) => l.id === leadId);
      if (!lead) return false;
      const numEl = oldEl.querySelector(".lead-num");
      const parsedIdx = numEl ? Math.max(0, (parseInt(String(numEl.textContent || "").replace(/\D/g, ""), 10) || 1) - 1) : 0;
      const today = dashData.today_str || todayIso();
      oldEl.outerHTML = buildLeadCardHtml(lead, parsedIdx, today);
      return true;
    }

    function buildLeadCardHtml(l, idx, today) {
      const dcIso = dmyToIso(l.date_contacted || "");
      const fuIso = dmyToIso(l.follow_up_date || "");
      const addedToday = isLeadAddedToday(l, today);
      const fuBucket = l.follow_up_bucket || (fuIso && l.status !== "Won" && l.status !== "Lost"
        ? (fuIso < today ? "overdue" : fuIso === today ? "today" : "upcoming")
        : "");
      const fuCls = fuBucket === "overdue" ? "is-overdue" : fuBucket === "today" ? "is-today" : fuBucket === "upcoming" ? "is-upcoming" : "";
      const fuLabel = fuBucket === "overdue" ? " (Overdue)" : "";
      const chHtml = formatChannelsSubHtml(l);
      const dealVal = Number(l.deal_value || 0);
      const siteStr = String(l.website_url || "").trim();
      const siteHref = siteStr ? (siteStr.startsWith("http") ? siteStr : `https://${siteStr}`) : "";
      const siteRowHtml = siteStr ? `<div class="lead-sub-row"><a class="lead-site-link" href="${esc(siteHref)}" target="_blank" rel="noopener noreferrer">${esc(siteStr)}</a></div>` : "";
      const metaParts = [];
      metaParts.push(`<button type="button" class="lead-ch-edit-btn" data-card-niche-id="${esc(l.id)}" title="Tap to edit niche">${esc(l.niche || "+ Niche")}</button>`);
      metaParts.push(`<button type="button" class="lead-ch-edit-btn" data-card-ch-id="${esc(l.id)}" title="Tap to edit channels" aria-expanded="false">${chHtml || "<span>+ Channel</span>"}</button>`);
      const metaRowHtml = metaParts.length ? `<div class="lead-sub-row">${metaParts.join(`<span style="opacity:0.45;">·</span>`)}</div>` : "";
      const contactHtml = buildContactLinks(l, false, true);
      const touches = Number(l.touch_count || 0);
      const staleDays = getStaleDays(l, today);
      const isSel = selectedLeadIds.has(l.id);
      return `
        <div class="lead-item ${l.pinned ? "pinned" : ""} ${addedToday ? "is-today" : ""} ${isSel ? "is-selected" : ""}" data-lead-id="${esc(l.id)}">
          <div class="lead-top">
            <div class="lead-head">
              <div class="lead-brand-row">
                ${selectMode ? `<input type="checkbox" class="bulk-chk" data-select-id="${esc(l.id)}" ${isSel ? "checked" : ""} aria-label="Select ${esc(l.brand_name)}" />` : ""}
                <span class="lead-num">#${idx + 1}</span>
                <button type="button" class="pin-btn ${l.pinned ? "pinned" : ""}" data-pin-id="${esc(l.id)}" aria-label="${l.pinned ? "Unpin lead" : "Pin lead"}">${l.pinned ? "★" : "☆"}</button>
                <span class="lead-brand" data-edit-brand-id="${esc(l.id)}" title="Tap to edit brand name">${esc(l.brand_name)}</span>
                ${addedToday ? `<span class="lead-today-tag">Today</span>` : ""}
              </div>
              ${siteRowHtml}
            </div>
            <div class="lead-top-right">
              <button type="button" class="card-status-btn" data-card-status-id="${esc(l.id)}" data-status="${esc(l.status)}" aria-expanded="false">
                <span>${esc(l.status)}</span>
                <span style="opacity:0.75; font-size:0.72rem;">▾</span>
              </button>
              <button type="button" class="card-menu-btn" data-row-lead-id="${esc(l.id)}" aria-label="More row options">⋮</button>
            </div>
          </div>
          ${metaRowHtml}
          ${formatContactNames(l.contact_name) ? `<div class="lead-sub lead-contact-name" data-edit-cname-id="${esc(l.id)}" title="Tap to edit contact name">${SOCIAL_ICONS.user}<span>${esc(formatContactNames(l.contact_name))}</span></div>` : `<div class="lead-sub lead-contact-name is-empty" data-edit-cname-id="${esc(l.id)}" title="Tap to add contact name">${SOCIAL_ICONS.user}<span>+ Add contact name</span></div>`}
          ${contactHtml}
          <div class="lead-badges">
            <button type="button" class="lead-badge lead-badge-btn ${dcIso ? "" : "is-empty-fu"}" data-card-dc-id="${esc(l.id)}" aria-expanded="false">${SOCIAL_ICONS.cal}<span>${dcIso ? esc(isoToDmyShort(dcIso)) : "Set Date"}</span></button>
            <button type="button" class="lead-badge lead-badge-btn ${fuIso ? fuCls : "is-empty-fu"}" data-card-fu-id="${esc(l.id)}" aria-expanded="false">${SOCIAL_ICONS.fu}<span>${fuIso ? `${esc(isoToDmyShort(fuIso))}${l.follow_up_time ? ` · ${esc(formatTime12h(l.follow_up_time))}` : ""}${fuLabel}` : "Set FU"}</span></button>
            ${dealVal > 0 ? `<span class="lead-badge is-deal">💰 $${Math.round(dealVal).toLocaleString()}</span>` : ""}
            <button type="button" class="lead-badge lead-badge-btn" data-card-touch-id="${esc(l.id)}" aria-expanded="false" aria-label="Touches: ${touches}" title="Touches: ${touches}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg><span>${touches}</span></button>
            ${staleDays > 0 ? `<span class="lead-badge is-overdue">⏳ Stale · ${staleDays}d</span>` : ""}
            ${formatCountryBadge(l.country || inferCountryFromLead(l.contact_info, l.website_url)) ? `<span class="lead-badge">${esc(formatCountryBadge(l.country || inferCountryFromLead(l.contact_info, l.website_url)))}</span>` : ""}
          </div>
          ${renderEditableCardBox(l, "problem_found", "Problem Found", "lead-problem", "Tap to add problem...")}
          ${renderEditableCardBox(l, "notes", "Notes", "lead-notes", "Tap to add notes...")}
          <div class="lead-footer">
            <div class="lead-footer-btns">
              ${touches >= 4 && ["Called", "Didn't Connect", "Follow-up"].includes(l.status) ? `<button type="button" class="mini-btn danger" data-status-id="${esc(l.id)}" data-next-st="Lost" title="Max 4 touches reached — mark Lost">Mark Lost</button>` : ""}
              <button type="button" class="mini-btn" data-copy-id="${esc(l.id)}">Copy</button>
              <button type="button" class="mini-btn" data-edit-id="${esc(l.id)}">Edit</button>
            </div>
          </div>
        </div>`;
    }

    async function copyLeadSummary(lead) {
      if (!lead) return;
      const lines = [
        `Brand: ${lead.brand_name || ""}`,
        lead.website_url ? `URL: ${lead.website_url}` : "",
        (lead.contact_name || lead.contact_info) ? `Contact: ${[lead.contact_name, lead.contact_info].filter(Boolean).join(" · ")}` : "",
        lead.problem_found ? `Problem: ${lead.problem_found}` : "",
        `Touches: ${lead.touch_count || 0}`,
        lead.notes ? `Notes: ${lead.notes}` : "",
      ].filter(Boolean).join("\n");
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(lines);
        } else {
          const ta = document.createElement("textarea");
          ta.value = lines;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        showToast(`Copied ${lead.brand_name || "lead"} summary!`, true);
      } catch (_e) {
        showToast("Could not copy to clipboard.", false);
      }
    }

    function getSelectableLeads() {
      const { ordered, today } = getOrderedFilteredLeads();
      return listViewMode === "focus" ? getFocusQueue(ordered, today) : ordered;
    }

    function updateBulkBar() {
      const bar = document.getElementById("bulk-action-bar");
      const selBtn = document.getElementById("btn-toggle-select");
      const cntLbl = document.getElementById("bulk-count-lbl");
      const allBtn = document.getElementById("btn-bulk-all");
      if (allBtn) {
        const selectable = getSelectableLeads();
        const allSelected = selectable.length > 0 && selectable.every((l) => selectedLeadIds.has(l.id));
        allBtn.textContent = allSelected ? "Cancel" : "All";
      }
      if (selBtn) {
        selBtn.classList.toggle("active", selectMode);
        selBtn.setAttribute("aria-pressed", selectMode ? "true" : "false");
        selBtn.setAttribute("aria-label", selectMode ? "Cancel selection" : "Select leads");
        selBtn.title = selectMode ? "Cancel selection" : "Select leads";
      }
      if (!bar || !cntLbl) return;
      if (!selectMode) {
        bar.classList.add("hidden");
        return;
      }
      cntLbl.textContent = `${selectedLeadIds.size} selected`;
      bar.classList.remove("hidden");
      if (typeof updateScrollTopBtn === "function") updateScrollTopBtn();
    }

    function toggleLeadSelection(id) {
      if (!id) return;
      if (selectedLeadIds.has(id)) selectedLeadIds.delete(id);
      else selectedLeadIds.add(id);
      updateBulkBar();
      renderList();
    }

    async function applyBulkUpdate(patchFn, labelMsg) {
      const ids = [...selectedLeadIds];
      if (!ids.length) {
        showGlobalToast("Select at least 1 lead first", false);
        return;
      }
      for (const id of ids) {
        const lead = (dashData.leads || []).find((l) => l.id === id);
        if (lead) await commitSheetBody({ id, ...patchFn(lead) });
      }
      selectedLeadIds.clear();
      selectMode = false;
      updateBulkBar();
      renderKpis();
      renderList();
      showGlobalToast(`${labelMsg} (${ids.length} leads)`, false);
    }

    document.getElementById("btn-toggle-select").addEventListener("click", () => {
      selectMode = !selectMode;
      if (!selectMode) selectedLeadIds.clear();
      updateBulkBar();
      renderList();
    });
    document.getElementById("btn-bulk-done").addEventListener("click", () => {
      selectMode = false;
      selectedLeadIds.clear();
      updateBulkBar();
      renderList();
    });
    document.getElementById("btn-bulk-all").addEventListener("click", () => {
      const selectable = getSelectableLeads();
      const allSelected = selectable.length > 0 && selectable.every((l) => selectedLeadIds.has(l.id));
      if (allSelected) {
        selectedLeadIds.clear();
      } else {
        selectedLeadIds.clear();
        selectable.forEach((l) => selectedLeadIds.add(l.id));
      }
      updateBulkBar();
      renderList();
    });
    document.getElementById("btn-bulk-date").addEventListener("click", (e) => {
      e.stopPropagation();
      if (bulkStatusMenu) bulkStatusMenu.classList.add("hidden");
      if (!selectedLeadIds.size) {
        showGlobalToast("Select at least 1 lead first", false);
        return;
      }
      openDatePopover({
        anchorEl: e.currentTarget,
        title: `Set Date (${selectedLeadIds.size})`,
        valueIso: todayIso(),
        allowClear: false,
        onSelect: async (pickedIso) => {
          if (pickedIso) {
            await applyBulkUpdate(() => ({ date_contacted: pickedIso }), `Date → ${isoToDmy(pickedIso)}`);
          }
        },
      });
    });
    document.getElementById("btn-bulk-fu").addEventListener("click", (e) => {
      e.stopPropagation();
      if (bulkStatusMenu) bulkStatusMenu.classList.add("hidden");
      if (!selectedLeadIds.size) {
        showGlobalToast("Select at least 1 lead first", false);
        return;
      }
      openDatePopover({
        anchorEl: e.currentTarget,
        title: `Set FU (${selectedLeadIds.size})`,
        valueIso: addDaysIso(3),
        allowClear: true,
        onSelect: async (pickedIso) => {
          await applyBulkUpdate(() => ({ follow_up_date: pickedIso }), pickedIso ? `FU → ${isoToDmy(pickedIso)}` : "Cleared FU");
        },
      });
    });

    const bulkStatusBtn = document.getElementById("btn-bulk-status");
    const bulkStatusMenu = document.getElementById("bulk-status-menu");
    const bulkStatusBackdrop = document.getElementById("bulk-status-backdrop");
    function closeBulkStatusMenu() {
      if (bulkStatusMenu) bulkStatusMenu.classList.add("hidden");
      if (bulkStatusBtn) bulkStatusBtn.setAttribute("aria-expanded", "false");
    }
    bulkStatusBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!selectedLeadIds.size) {
        showGlobalToast("Select at least 1 lead first", false);
        return;
      }
      if (!bulkStatusMenu) return;
      const willOpen = bulkStatusMenu.classList.contains("hidden");
      if (!willOpen) {
        closeBulkStatusMenu();
        return;
      }
      const selArr = (dashData && Array.isArray(dashData.leads) ? dashData.leads : []).filter((l) => selectedLeadIds.has(l.id));
      const sharedSt = (selArr.length > 0 && selArr.every((l) => l.status === selArr[0].status)) ? selArr[0].status : "";
      bulkStatusMenu.innerHTML = STATUSES.map((s) => {
        const on = Boolean(sharedSt && sharedSt === s);
        return `<button type="button" class="dropdown-opt ${on ? "active" : ""}" data-st="${esc(s)}" data-bulk-st="${esc(s)}" style="font-weight:700;"><span>${esc(s)}</span><span class="dropdown-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
      bulkStatusMenu.classList.remove("hidden");
      const r = bulkStatusBtn.getBoundingClientRect();
      const mw = bulkStatusMenu.offsetWidth || 168;
      const mh = bulkStatusMenu.offsetHeight || 260;
      const left = Math.min(window.innerWidth - mw - 10, Math.max(10, r.left));
      const top = Math.max(10, r.top - mh - 8);
      bulkStatusMenu.style.left = `${left}px`;
      bulkStatusMenu.style.top = `${top}px`;
      bulkStatusBtn.setAttribute("aria-expanded", "true");
    });
    if (bulkStatusMenu) {
      bulkStatusMenu.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-bulk-st]");
        if (!b) return;
        const st = b.getAttribute("data-bulk-st");
        closeBulkStatusMenu();
        await applyBulkUpdate(() => ({ status: st }), `Status → ${st}`);
      });
    }
    document.addEventListener("click", (e) => {
      if (bulkStatusMenu && !bulkStatusMenu.classList.contains("hidden") && !e.target.closest("#bulk-status-menu") && !e.target.closest("#btn-bulk-status")) {
        closeBulkStatusMenu();
      }
    });
    document.getElementById("btn-bulk-status-cancel").addEventListener("click", () => bulkStatusBackdrop.classList.add("hidden"));
    bulkStatusBackdrop.addEventListener("click", async (e) => {
      if (e.target === bulkStatusBackdrop) {
        bulkStatusBackdrop.classList.add("hidden");
        return;
      }
      const b = e.target.closest("[data-bulk-st]");
      if (!b) return;
      const st = b.getAttribute("data-bulk-st");
      bulkStatusBackdrop.classList.add("hidden");
      await applyBulkUpdate(() => ({ status: st }), `Status → ${st}`);
    });

    function handleIncomingShare(raw) {
      const text = String(raw || "").trim();
      if (!text) return;
      const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
      const foundUrl = urlMatch ? urlMatch[0].replace(/[.,;)]+$/, "") : "";
      const phoneMatch = text.match(/\+?[\d][\d\s\-()]{7,}\d/);
      const isIg = /instagram\.com/i.test(foundUrl);

      if (typeof switchMobileTab === "function") switchMobileTab("add");
      const infoEl = document.getElementById("f-info");
      if (foundUrl) {
        if (isIg) {
          const cleanIg = stripLinkProtocols(foundUrl);
          const cur = (infoEl.value || "").trim();
          infoEl.value = cur ? (cur.includes(cleanIg) ? cur : `${cur}\n${cleanIg}`) : cleanIg;
          infoEl.dispatchEvent(new Event("input"));
          const brandEl = document.getElementById("f-brand");
          const hMatch = cleanIg.match(/instagram\.com\/([a-zA-Z0-9._]+)/i);
          if (hMatch && !["p", "reel", "reels", "stories", "explore"].includes(hMatch[1].toLowerCase()) && !brandEl.value.trim()) {
            brandEl.value = hMatch[1].replace(/[._]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
          }
        } else {
          applyCleanUrl(foundUrl);
        }
      }
      if (phoneMatch) {
        const ph = phoneMatch[0].trim();
        const cur = (infoEl.value || "").trim();
        if (!cur.includes(ph)) {
          infoEl.value = cur ? `${cur}\n${ph}` : ph;
          infoEl.dispatchEvent(new Event("input"));
        }
      } else if (!foundUrl && text) {
        const cur = (infoEl.value || "").trim();
        infoEl.value = cur ? `${cur}\n${text}` : text;
        infoEl.dispatchEvent(new Event("input"));
      }
      if (typeof checkDuplicate === "function") checkDuplicate();
      showGlobalToast(isIg ? "Instagram link added to Add Lead" : "Shared link loaded into Add Lead", false);
    }
    window.handleNativeShare = handleIncomingShare;
    function handleNativeOpenTab(tab) {
      const target = String(tab || "list");
      try {
        if (target === "list" && typeof closeAddLeadModal === "function") closeAddLeadModal();
      } catch (_e) {}
      if (typeof switchMobileTab === "function") switchMobileTab(target);
    }
    window.handleNativeOpenTab = handleNativeOpenTab;
    if (window.__nsPendingOpenTab) {
      const _pt = window.__nsPendingOpenTab;
      window.__nsPendingOpenTab = null;
      setTimeout(() => handleNativeOpenTab(_pt), 0);
    }

    async function handleListActionClick(e) {
      const selChk = e.target.closest("[data-select-id]");
      if (selChk) {
        e.stopPropagation();
        toggleLeadSelection(selChk.getAttribute("data-select-id"));
        return;
      }
      if (selectMode && !e.target.closest("button, a, input, textarea, select, [data-card-edit-field]")) {
        const card = e.target.closest(".lead-item[data-lead-id]");
        if (card) {
          toggleLeadSelection(card.getAttribute("data-lead-id"));
          return;
        }
      }
      const editContactBtn = e.target.closest("[data-edit-contact-id]");
      if (editContactBtn) {
        e.stopPropagation();
        const lid = editContactBtn.getAttribute("data-edit-contact-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        if (lead) openContactEditModal(lead);
        return;
      }
      const cardDcBtn = e.target.closest("[data-card-dc-id]");
      if (cardDcBtn) {
        e.stopPropagation();
        const lid = cardDcBtn.getAttribute("data-card-dc-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        if (lead) {
          openDatePopover({
            anchorEl: cardDcBtn,
            valueIso: dmyToIso(lead.date_contacted || ""),
            allowClear: false,
            onSelect: async (pickedIso) => {
              const nextIso = pickedIso || "";
              if (!nextIso || nextIso === dmyToIso(lead.date_contacted || "")) return;
              await commitWithUndo(lead, { id: lid, date_contacted: nextIso }, `Date → ${isoToDmy(nextIso)} (${lead.brand_name || "lead"})`);
            },
          });
        }
        return;
      }
      const cardFuBtn = e.target.closest("[data-card-fu-id]");
      if (cardFuBtn) {
        e.stopPropagation();
        const lid = cardFuBtn.getAttribute("data-card-fu-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        if (lead) {
          openDatePopover({
            anchorEl: cardFuBtn,
            valueIso: dmyToIso(lead.follow_up_date || ""),
            timeValue: String(lead.follow_up_time || "").trim().slice(0, 5),
            showTime: true,
            allowClear: true,
            onSelect: async (pickedIso, pickedTime) => {
              const nextIso = pickedIso || "";
              const nextTime = nextIso ? String(pickedTime || "").trim().slice(0, 5) : "";
              if (nextIso === dmyToIso(lead.follow_up_date || "") && nextTime === String(lead.follow_up_time || "").trim().slice(0, 5)) return;
              const timePart = nextTime ? ` · ${formatTime12h(nextTime)}` : "";
              const msg = nextIso ? `FU → ${isoToDmy(nextIso)}${timePart} (${lead.brand_name || "lead"})` : `Cleared FU (${lead.brand_name || "lead"})`;
              await commitWithUndo(lead, { id: lid, follow_up_date: nextIso, follow_up_time: nextTime }, msg);
            },
          });
        }
        return;
      }
      const cardEditBox = e.target.closest("[data-card-edit-id]");
      if (cardEditBox) {
        openInlineCardBoxEditor(cardEditBox);
        return;
      }
      const pinBtn = e.target.closest("[data-pin-id]");
      if (pinBtn) {
        const lid = pinBtn.getAttribute("data-pin-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        if (lead) {
          const nextPinned = !Boolean(lead.pinned);
          await commitWithUndo(lead, { id: lid, pinned: nextPinned }, `${nextPinned ? "Pinned" : "Unpinned"} ${lead.brand_name || "lead"}`);
        }
        return;
      }
      const cnameEl = e.target.closest("[data-edit-cname-id]");
      if (cnameEl) {
        e.stopPropagation();
        if (cnameEl.dataset.editing === "1") return;
        const lid = cnameEl.getAttribute("data-edit-cname-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        if (!lead) return;
        const orig = String(lead.contact_name || "");
        const wrap = document.createElement("div");
        wrap.className = "lead-contact-edit-wrap";
        wrap.innerHTML = SOCIAL_ICONS.user;
        const ta = document.createElement("textarea");
        ta.className = "lead-contact-input";
        ta.rows = 1;
        ta.value = orig;
        ta.placeholder = "Contact name";
        ta.setAttribute("data-editing", "1");
        wrap.appendChild(ta);
        cnameEl.dataset.editing = "1";
        cnameEl.replaceWith(wrap);
        const measureEl = document.createElement("span");
        const cs = getComputedStyle(ta);
        measureEl.style.cssText = `position:fixed; left:-9999px; top:-9999px; visibility:hidden; white-space:pre; font-family:${cs.fontFamily}; font-size:${cs.fontSize}; font-weight:${cs.fontWeight}; letter-spacing:${cs.letterSpacing};`;
        document.body.appendChild(measureEl);
        const autoSize = () => {
          const lines = String(ta.value || ta.placeholder || "").split("\n");
          const longest = lines.reduce((a, b) => (b.length > a.length ? b : a), "");
          measureEl.textContent = longest || "Contact name";
          const parentW = wrap.parentElement ? wrap.parentElement.clientWidth - 62 : 230;
          const desiredW = Math.ceil(measureEl.getBoundingClientRect().width) + 8;
          ta.style.width = `${Math.max(76, Math.min(parentW, desiredW))}px`;
          ta.style.height = "auto";
          ta.style.height = `${Math.min(96, Math.max(22, ta.scrollHeight))}px`;
        };
        autoSize();
        ta.addEventListener("input", autoSize);
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);

        let settled = false;
        const finishCname = async (save) => {
          if (settled) return;
          settled = true;
          measureEl.remove();
          const nextVal = ta.value.trim();
          const finalVal = save ? nextVal : orig;
          const formatted = formatContactNames(finalVal);
          delete cnameEl.dataset.editing;
          cnameEl.classList.toggle("is-empty", !formatted);
          const span = cnameEl.querySelector("span");
          if (span) span.textContent = formatted || "+ Add contact name";
          wrap.replaceWith(cnameEl);
          if (save && nextVal !== orig.trim()) {
            await commitWithUndo(lead, { id: lid, contact_name: nextVal }, nextVal ? `Updated contact (${lead.brand_name || "lead"})` : "Cleared contact name");
          } else if (pendingListRenderAfterEdit) {
            pendingListRenderAfterEdit = false;
            renderList();
          }
        };
        ta.addEventListener("click", (ev) => ev.stopPropagation());
        ta.addEventListener("keydown", (ev) => {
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
      const brandSpan = e.target.closest("[data-edit-brand-id]");
      if (brandSpan) {
        e.stopPropagation();
        if (brandSpan.dataset.editing === "1") return;
        const lid = brandSpan.getAttribute("data-edit-brand-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        if (!lead) return;
        const orig = String(lead.brand_name || "");
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "lead-brand-input";
        inp.value = orig;
        inp.style.fontSize = getComputedStyle(brandSpan).fontSize;
        inp.setAttribute("data-editing", "1");
        inp.setAttribute("aria-label", "Edit brand name");
        const brandRow = brandSpan.closest(".lead-brand-row");
        if (brandRow) brandRow.classList.add("is-editing-brand");
        brandSpan.dataset.editing = "1";
        brandSpan.replaceWith(inp);
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);

        let settled = false;
        const finishBrand = async (save) => {
          if (settled) return;
          settled = true;
          if (brandRow) brandRow.classList.remove("is-editing-brand");
          const nextVal = inp.value.trim();
          const finalVal = save && nextVal ? nextVal : orig;
          delete brandSpan.dataset.editing;
          brandSpan.textContent = finalVal;
          inp.replaceWith(brandSpan);
          if (save && nextVal && nextVal !== orig) {
            await commitWithUndo(lead, { id: lid, brand_name: nextVal }, `Renamed → ${nextVal}`);
          } else if (pendingListRenderAfterEdit) {
            pendingListRenderAfterEdit = false;
            renderList();
          }
        };
        inp.addEventListener("click", (ev) => ev.stopPropagation());
        inp.addEventListener("keydown", (ev) => {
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
      const cardTouchBtn = e.target.closest("[data-card-touch-id]");
      if (cardTouchBtn) {
        e.stopPropagation();
        const lead = (dashData.leads || []).find((l) => l.id === cardTouchBtn.getAttribute("data-card-touch-id"));
        if (lead) openCardTouchMenu(lead, cardTouchBtn);
        return;
      }
      const cardStBtn = e.target.closest("[data-card-status-id]");
      if (cardStBtn) {
        e.stopPropagation();
        const lead = (dashData.leads || []).find((l) => l.id === cardStBtn.getAttribute("data-card-status-id"));
        if (lead) openCardStatusMenu(lead, cardStBtn);
        return;
      }
      const rowBtn = e.target.closest("[data-row-lead-id]");
      if (rowBtn) {
        const lead = (dashData.leads || []).find((l) => l.id === rowBtn.getAttribute("data-row-lead-id"));
        if (lead) openRowMenu(lead, "card", rowBtn);
        return;
      }
      const decBtn = e.target.closest("[data-touch-dec-id]");
      if (decBtn) {
        const id = decBtn.getAttribute("data-touch-dec-id");
        const lead = (dashData.leads || []).find((l) => l.id === id);
        if (lead) {
          const nextTouches = Math.max(0, Number(lead.touch_count || 0) - 1);
          await commitSheetBody({ id, touch_count: nextTouches });
        }
        return;
      }
      const cBtn = e.target.closest("[data-copy-id]");
      if (cBtn) {
        const lead = (dashData.leads || []).find((l) => l.id === cBtn.getAttribute("data-copy-id"));
        if (lead) {
          await copyLeadSummary(lead);
          if (!cBtn.dataset.origHtml) cBtn.dataset.origHtml = cBtn.innerHTML;
          const rect = cBtn.getBoundingClientRect();
          if (rect.width > 0) cBtn.style.width = `${rect.width}px`;
          if (rect.height > 0) cBtn.style.height = `${rect.height}px`;
          cBtn.classList.add("is-copied");
          cBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-label="Copied"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
          clearTimeout(cBtn._copyTimer);
          cBtn._copyTimer = setTimeout(() => {
            cBtn.classList.remove("is-copied");
            cBtn.innerHTML = cBtn.dataset.origHtml || "Copy";
            cBtn.style.width = "";
            cBtn.style.height = "";
          }, 1500);
        }
        return;
      }
      const eBtn = e.target.closest("[data-edit-id]");
      if (eBtn) {
        const id = eBtn.getAttribute("data-edit-id");
        const lead = (dashData.leads || []).find((l) => l.id === id);
        if (lead) loadLeadIntoForm(lead);
        return;
      }
      const tBtn = e.target.closest("[data-touch-id]");
      if (tBtn) {
        const lid = tBtn.getAttribute("data-touch-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        if (lead && Number(lead.touch_count || 0) >= 4) return;
        const body = { id: lid, log_touch: true, touch_summary: "Logged from mobile" };
        if (lead) await commitWithUndo(lead, body, `Touch +1 (${lead.brand_name})`);
        else await commitSheetBody(body);
        return;
      }
      const sBtn = e.target.closest("[data-status-id]");
      if (sBtn) {
        const lid = sBtn.getAttribute("data-status-id");
        const nextSt = sBtn.getAttribute("data-next-st");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        const body = { id: lid, status: nextSt };
        if (lead) await commitWithUndo(lead, body, `${lead.brand_name} → ${nextSt}`);
        else await commitSheetBody(body);
      }
    }

    const mobileUndoStack = [];
    let globalToastTimer = null;
    const globalToastEl = document.getElementById("global-toast");
    const globalToastMsgEl = document.getElementById("global-toast-msg");
    const globalUndoBtnEl = document.getElementById("btn-global-undo");
    const globalDismissBtnEl = document.getElementById("btn-global-dismiss");

    function hideGlobalToast() {
      if (globalToastTimer) {
        clearTimeout(globalToastTimer);
        globalToastTimer = null;
      }
      if (globalToastEl) globalToastEl.classList.add("hidden");
    }

    function showGlobalToast(msg, canUndo = false) {
      if (!globalToastEl) return;
      globalToastMsgEl.textContent = msg;
      globalUndoBtnEl.classList.toggle("hidden", !canUndo);
      globalToastEl.classList.remove("hidden");
      if (globalToastTimer) clearTimeout(globalToastTimer);
      globalToastTimer = setTimeout(() => {
        hideGlobalToast();
      }, canUndo ? 3600 : 2200);
    }

    if (globalDismissBtnEl) {
      globalDismissBtnEl.addEventListener("click", hideGlobalToast);
    }
    if (globalToastMsgEl) {
      globalToastMsgEl.addEventListener("click", hideGlobalToast);
    }

    async function commitWithUndo(lead, body, toastMsg) {
      if (lead) {
        mobileUndoStack.push({ type: "update", prevLead: JSON.parse(JSON.stringify(lead)) });
        if (mobileUndoStack.length > 20) mobileUndoStack.shift();
        if (typeof recordCallSprintAction === "function" && body && (body.status || body.log_touch)) {
          recordCallSprintAction(lead.status, body.status || lead.status, Boolean(body.log_touch));
        }
      }
      await commitSheetBody(body);
      if (toastMsg) showGlobalToast(toastMsg, Boolean(lead));
    }

    globalUndoBtnEl.addEventListener("click", async () => {
      const entry = mobileUndoStack.pop();
      if (!entry) return;
      if (entry.type === "delete" && entry.lead) {
        const restored = entry.lead;
        if (!Array.isArray(dashData.leads)) dashData.leads = [];
        if (!dashData.leads.some((l) => l.id === restored.id)) {
          dashData.leads.push(restored);
          dashData.leads.sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
          persistCachedDash();
        }
        if (isHostedRemote) {
          const ok = await pushCloudAction("/api/leads", restored, restored);
          if (!ok) enqueueMutation("/api/leads", restored, true);
        } else {
          const res = await fetch(apiUrl("/api/leads"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(restored),
          }).catch(() => null);
          if (!res) enqueueMutation("/api/leads", restored, true);
          else fetchLeads();
        }
        if (listViewMode === "focus") {
          focusLeadId = restored.id;
          renderList();
        }
        showGlobalToast(`Restored ${restored.brand_name || "lead"}`, false);
      } else if (entry.type === "update" && entry.prevLead) {
        const p = entry.prevLead;
        const restoreBody = {
          id: p.id,
          status: p.status,
          follow_up_date: p.follow_up_date || "",
          date_contacted: p.date_contacted || "",
          touch_count: Number(p.touch_count || 0),
          pinned: Boolean(p.pinned),
          activity_log: Array.isArray(p.activity_log) ? p.activity_log : [],
          channel: p.channel || "Cold Call",
          channels: Array.isArray(p.channels) ? p.channels : ["Cold Call"],
        };
        if (isHostedRemote) {
          const local = (dashData.leads || []).find((l) => l.id === p.id);
          if (local) Object.assign(local, p);
          persistCachedDash();
          const ok = await pushCloudAction("/api/leads/update", restoreBody, local || p);
          if (!ok) enqueueMutation("/api/leads/update", restoreBody, true);
        } else {
          await commitSheetBody(restoreBody);
        }
        if (listViewMode === "focus") {
          focusLeadId = p.id;
          renderList();
        }
        showGlobalToast(`Undid change on ${p.brand_name || "lead"}`, false);
      }
    });

    async function commitSheetEndpoint(endpoint, body) {
      if (isHostedRemote) {
        const appliedLead = applyLocalMutation(endpoint, body);
        if (endpoint === "/api/leads" && appliedLead) body.id = appliedLead.id;
        const okPush = await pushCloudAction(endpoint, body, appliedLead);
        if (!okPush) enqueueMutation(endpoint, appliedLead || body, true);
        return;
      }
      const res = await fetch(apiUrl(endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => null);
      if (!res) enqueueMutation(endpoint, body);
      else fetchLeads();
    }

    async function commitSheetBody(body) {
      return commitSheetEndpoint("/api/leads/update", body);
    }

    let rowMenuLeadId = null;
    let rowMenuMode = "sheet";
    let deleteConfirmArmed = false;
    const rowActionBackdrop = document.getElementById("row-action-backdrop");
    const rowEditBtn = rowActionBackdrop.querySelector('[data-row-act="edit"]');
    const rowDeleteBtn = rowActionBackdrop.querySelector('[data-row-act="delete"]');
    const sheetOnlyRowActs = ["called", "fu3", "duplicate", "insert_below"];

    function resetDeleteConfirm() {
      deleteConfirmArmed = false;
      if (rowDeleteBtn) {
        rowDeleteBtn.textContent = rowMenuMode === "card" ? "Delete Lead" : "Delete Row";
        rowDeleteBtn.classList.remove("confirming");
      }
    }
    function openRowMenu(lead, mode = "sheet", anchorEl = null) {
      if (!lead) return;
      rowMenuLeadId = lead.id;
      rowMenuMode = mode === "card" ? "card" : "sheet";
      const isCard = rowMenuMode === "card";
      if (rowEditBtn) {
        rowEditBtn.classList.toggle("hidden", isCard);
        rowEditBtn.textContent = "Edit Full Details";
      }
      sheetOnlyRowActs.forEach((act) => {
        const el = rowActionBackdrop.querySelector(`[data-row-act="${act}"]`);
        if (el) el.classList.toggle("hidden", isCard);
      });
      resetDeleteConfirm();
      document.getElementById("row-action-title").textContent = `${lead.brand_name || "Lead"}`;
      const menuEl = rowActionBackdrop.querySelector(".row-sheet-menu");
      if (anchorEl && menuEl) {
        rowActionBackdrop.classList.add("is-popover");
        rowActionBackdrop.classList.remove("hidden");
        const rect = anchorEl.getBoundingClientRect();
        const mw = menuEl.offsetWidth || 168;
        const mh = menuEl.offsetHeight || 160;
        let left = rect.right - mw;
        if (left < 8) left = 8;
        if (left + mw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - mw - 8);
        let top = rect.bottom + 6;
        if (top + mh > window.innerHeight - 12) top = Math.max(8, rect.top - mh - 6);
        menuEl.style.left = `${Math.round(left)}px`;
        menuEl.style.top = `${Math.round(top)}px`;
      } else {
        rowActionBackdrop.classList.remove("is-popover");
        if (menuEl) {
          menuEl.style.left = "";
          menuEl.style.top = "";
        }
        rowActionBackdrop.classList.remove("hidden");
      }
    }
    function closeRowMenu() {
      resetDeleteConfirm();
      rowActionBackdrop.classList.add("hidden");
    }
    rowActionBackdrop.addEventListener("click", async (e) => {
      if (e.target === rowActionBackdrop) {
        closeRowMenu();
        return;
      }
      const btn = e.target.closest("[data-row-act]");
      if (!btn) return;
      const act = btn.getAttribute("data-row-act");
      const lead = (dashData.leads || []).find((l) => l.id === rowMenuLeadId);
      if (!lead || act === "close") {
        closeRowMenu();
        return;
      }
      if (act === "delete") {
        closeRowMenu();
        const bd = document.getElementById("os-confirm-backdrop");
        const tEl = document.getElementById("os-cf-title");
        const sEl = document.getElementById("os-cf-sub");
        const okEl = document.getElementById("os-cf-ok");
        if (bd) bd.classList.remove("is-neutral");
        if (tEl) tEl.textContent = "Delete Lead?";
        if (sEl) sEl.textContent = `Delete "${lead.brand_name || "this lead"}" from your CRM?`;
        if (okEl) okEl.textContent = "Delete";
        if (bd) bd.classList.remove("hidden");
        window.__osConfirmCb = async () => {
          mobileUndoStack.push({ type: "delete", lead: JSON.parse(JSON.stringify(lead)) });
          if (mobileUndoStack.length > 20) mobileUndoStack.shift();
          await commitSheetEndpoint("/api/leads/delete", { id: lead.id });
          showGlobalToast(`Deleted ${lead.brand_name || "lead"}`, true);
        };
        return;
      }
      closeRowMenu();
      if (act === "history") {
        openHistoryModal(lead);
      } else if (act === "edit") {
        loadLeadIntoForm(lead);
      } else if (act === "called") {
        await commitWithUndo(lead, { id: lead.id, log_touch: true, status: "Called" }, `${lead.brand_name} → Called`);
      } else if (act === "fu3") {
        await commitWithUndo(lead, { id: lead.id, status: "Follow-up", follow_up_date: addDaysIso(3) }, `${lead.brand_name} → FU +3d`);
      } else if (act === "duplicate") {
        await commitSheetEndpoint("/api/leads", {
          brand_name: `${lead.brand_name} (copy)`,
          website_url: lead.website_url || "",
          contact_name: lead.contact_name || "",
          contact_info: lead.contact_info || "",
          niche: lead.niche || "",
          channel: lead.channel || "Cold Call",
          channels: lead.channels || [lead.channel || "Cold Call"],
          problem_found: lead.problem_found || "",
          status: lead.status || "To Call",
          date_contacted: todayIso(),
          follow_up_date: lead.follow_up_date || "",
          deal_value: lead.deal_value || 0,
          notes: lead.notes || "",
          insert_after_id: lead.id,
        });
        showGlobalToast(`Duplicated ${lead.brand_name || "lead"}`, false);
      } else if (act === "insert_below") {
        await commitSheetEndpoint("/api/leads", {
          brand_name: "New Lead",
          website_url: "",
          status: "To Call",
          date_contacted: todayIso(),
          insert_after_id: lead.id,
        });
      } else if (act === "delete") {
        mobileUndoStack.push({ type: "delete", lead: JSON.parse(JSON.stringify(lead)) });
        if (mobileUndoStack.length > 20) mobileUndoStack.shift();
        await commitSheetEndpoint("/api/leads/delete", { id: lead.id });
        showGlobalToast(`Deleted ${lead.brand_name || "lead"}`, true);
      }
    });

    document.getElementById("lead-list").addEventListener("click", handleListActionClick);
    document.getElementById("lead-focus").addEventListener("click", async (e) => {
      if (e.target && e.target.id === "btn-focus-add-lead") {
        switchMobileTab("add");
        return;
      }
      if (e.target && (e.target.id === "btn-focus-due" || e.target.id === "btn-focus-all" || e.target.id === "btn-focus-browse-all")) {
        const nextShowAll = e.target.id !== "btn-focus-due";
        if (nextShowAll !== focusShowAll || e.target.id === "btn-focus-browse-all") {
          focusShowAll = nextShowAll;
          focusLeadId = null;
          focusLastIdx = 0;
          focusPinnedActiveId = null;
          renderList();
        }
        return;
      }
      const { ordered, today } = getOrderedFilteredLeads();
      const queue = getFocusQueue(ordered, today);
      const rawIdx = focusLeadId ? queue.findIndex((l) => l.id === focusLeadId) : -1;
      const pinnedMissing = Boolean(focusPinnedActiveId && !queue.some((l) => l.id === focusPinnedActiveId));
      let idx = rawIdx >= 0 ? rawIdx : 0;
      const curLead = rawIdx >= 0 ? queue[rawIdx] : null;
      const nextTargetLead = () => {
        if (!queue.length) return null;
        if (pinnedMissing) return queue[Math.max(0, Math.min(focusLastIdx, queue.length - 1))];
        return idx < queue.length - 1 ? queue[idx + 1] : null;
      };
      const prevTargetLead = () => {
        if (!queue.length) return null;
        const baseIdx = pinnedMissing ? focusLastIdx : idx;
        return baseIdx > 0 ? queue[Math.min(baseIdx - 1, queue.length - 1)] : null;
      };

      if (e.target && e.target.id === "btn-focus-script") {
        if (typeof openScriptSheetModal === "function") openScriptSheetModal();
        return;
      }
      if (e.target && e.target.id === "btn-focus-sprint") {
        if (typeof openCallSprintSetupOrEnd === "function") openCallSprintSetupOrEnd();
        return;
      }
      if (e.target && e.target.id === "btn-focus-sprint-end") {
        if (typeof endCallSprint === "function") endCallSprint();
        return;
      }
      if (e.target && e.target.closest("#btn-focus-first") && queue.length > 0) {
        if (typeof window._cancelFocusSwipe === "function") window._cancelFocusSwipe();
        focusPinnedActiveId = null;
        focusLeadId = null;
        focusLastIdx = 0;
        renderList();
        return;
      }
      if (e.target && e.target.id === "btn-focus-prev") {
        const pt = prevTargetLead();
        if (!pt) return;
        focusPinnedActiveId = null;
        focusLeadId = pt.id;
        renderList();
        return;
      }
      if (e.target && e.target.id === "btn-focus-next") {
        const nt = nextTargetLead();
        if (!nt && !pinnedMissing) return;
        focusPinnedActiveId = null;
        if (nt) focusLeadId = nt.id;
        renderList();
        return;
      }
      const dockBtn = e.target.closest("[data-focus-act]");
      if (dockBtn && (curLead || focusPinnedActiveId)) {
        const act = dockBtn.getAttribute("data-focus-act");
        const activeLead = (focusPinnedActiveId && (dashData.leads || []).find((x) => x.id === focusPinnedActiveId)) || curLead;
        const nextLead = nextTargetLead();
        if (act === "next") {
          focusPinnedActiveId = null;
          if (nextLead) focusLeadId = nextLead.id;
          renderList();
          return;
        }
        if (!activeLead) return;
        focusPinnedActiveId = activeLead.id;
        focusLeadId = activeLead.id;
        if (act === "called") {
          await commitWithUndo(activeLead, { id: activeLead.id, log_touch: true, status: "Called" }, `${activeLead.brand_name} → Called`);
        } else if (act === "noans") {
          await commitWithUndo(activeLead, { id: activeLead.id, log_touch: true, status: "Didn't Connect" }, `${activeLead.brand_name} → Didn't Connect`);
        } else if (act === "fu3") {
          await commitWithUndo(activeLead, { id: activeLead.id, log_touch: true, status: "Follow-up", follow_up_date: addDaysIso(3) }, `${activeLead.brand_name} → FU +3d`);
        } else if (act === "replied") {
          await commitWithUndo(activeLead, { id: activeLead.id, log_touch: true, status: "Replied" }, `${activeLead.brand_name} → Replied`);
        } else if (act === "booked") {
          await commitWithUndo(activeLead, { id: activeLead.id, log_touch: true, status: "Booked" }, `${activeLead.brand_name} → Booked`);
        } else if (act === "lost") {
          await commitWithUndo(activeLead, { id: activeLead.id, log_touch: true, status: "Lost" }, `${activeLead.brand_name} → Lost`);
        }
        renderKpis();
        renderList();
        return;
      }
      handleListActionClick(e);
    });
    document.getElementById("lead-sheet").addEventListener("click", async (e) => {
      if (e.target && e.target.id === "btn-sheet-more") {
        sheetLimit += 30;
        renderList();
        return;
      }
      const numCell = e.target.closest("td.col-num[data-row-lead-id]");
      if (numCell) {
        const lead = (dashData.leads || []).find((l) => l.id === numCell.getAttribute("data-row-lead-id"));
        if (lead) openRowMenu(lead);
        return;
      }
      const decBtn = e.target.closest("[data-touch-dec-id]");
      if (decBtn) {
        const id = decBtn.getAttribute("data-touch-dec-id");
        const lead = (dashData.leads || []).find((l) => l.id === id);
        if (lead) {
          const nextTouches = Math.max(0, Number(lead.touch_count || 0) - 1);
          await commitSheetBody({ id, touch_count: nextTouches });
        }
        return;
      }
      const cell = e.target.closest("[data-cell-id][data-cell-field]");
      if (cell) {
        const id = cell.getAttribute("data-cell-id");
        const field = cell.getAttribute("data-cell-field");
        const lead = (dashData.leads || []).find((l) => l.id === id);
        if (!lead) return;
        if (field === "channel") {
          e.stopPropagation();
          openSheetChannelMenu(lead, cell);
          return;
        }
        if (field === "date_contacted" || field === "follow_up_date") {
          e.stopPropagation();
          openDatePopover({
            anchorEl: cell,
            valueIso: dmyToIso(lead[field] || ""),
            allowClear: field === "follow_up_date",
            onSelect: async (pickedIso) => {
              await commitSheetBody({ id, [field]: pickedIso });
            },
          });
          return;
        }
        let curVal = "";
        if (field === "deal_value") curVal = Number(lead.deal_value || 0) > 0 ? String(Math.round(Number(lead.deal_value))) : "";
        else if (field === "touch_count") curVal = String(Number(lead.touch_count || 0));
        else curVal = String(lead[field] || "");

        let editor;
        if (field === "deal_value" || field === "touch_count") {
          editor = document.createElement("input");
          editor.type = "number";
          editor.min = "0";
          if (field === "touch_count") editor.max = "4";
          editor.className = "sheet-num-input";
          editor.style.borderColor = "var(--gold)";
          editor.style.background = "var(--inset)";
          editor.value = curVal;
        } else {
          editor = document.createElement("textarea");
          editor.className = "sheet-cell-ta";
          editor.value = curVal;
        }
        cell.replaceWith(editor);
        if (editor.tagName === "TEXTAREA") {
          editor.style.height = `${Math.max(34, editor.scrollHeight)}px`;
          editor.addEventListener("input", () => {
            editor.style.height = "auto";
            editor.style.height = `${Math.max(34, editor.scrollHeight)}px`;
          });
        }
        editor.focus();
        let saved = false;
        const finish = async () => {
          if (saved) return;
          saved = true;
          const next = editor.value;
          if (next === curVal) {
            renderList();
            return;
          }
          if (field === "deal_value") {
            await commitSheetBody({ id, deal_value: Math.max(0, Number(next || 0)) });
          } else if (field === "touch_count") {
            await commitSheetBody({ id, touch_count: Math.min(4, Math.max(0, Math.round(Number(next || 0)))) });
          } else {
            await commitSheetBody({ id, [field]: next.trim() });
          }
        };
        editor.addEventListener("blur", finish);
        if (editor.tagName === "INPUT") {
          editor.addEventListener("change", finish);
        }
        return;
      }
      handleListActionClick(e);
    });
    document.getElementById("lead-sheet").addEventListener("change", async (e) => {
      const sel = e.target.closest("[data-sheet-status-id]");
      if (!sel) return;
      await commitSheetBody({ id: sel.getAttribute("data-sheet-status-id"), status: sel.value });
    });

    document.getElementById("hdr-added-today").addEventListener("click", () => {
      listStatusFilter = "__added_today__";
      switchMobileTab("list");
      renderKpis();
      renderList();
      fetchLeads();
    });

    document.getElementById("hdr-stats").addEventListener("click", () => {
      listStatusFilter = "To Call";
      switchMobileTab("list");
      renderKpis();
      renderList();
      fetchLeads();
    });

    const MOBILE_TAB_KEY = "northstar_mobile_active_tab_v1";

    function switchMobileTab(tab) {
      closeFormDropdowns();
      const prevTab = currentMobileTab;
      if (prevTab && prevTab !== tab) {
        tabScrollY[prevTab] = window.scrollY || 0;
      }
      if (prevTab !== tab) {
        if (tab === "goal" && typeof goalSubTab !== "undefined") goalSubTab = "overview";
        if (tab === "habits" && typeof habitSubTab !== "undefined") habitSubTab = "today";
        if (tab === "networth" && typeof nwSubTab !== "undefined") nwSubTab = "overview";
        if (tab === "focus" && typeof focusSubTab !== "undefined") focusSubTab = "timer";
      }
      currentMobileTab = tab;
      if (tab !== "settings" && tab !== "lead-detail" && !(tab === "add" && editingLeadId)) {
        try { localStorage.setItem(MOBILE_TAB_KEY, tab); } catch (_e) {}
      }
      document.documentElement.classList.remove("boot-settings");
      document.documentElement.classList.toggle("add-tab-active", tab === "add");
      document.body.classList.toggle("add-tab-active", tab === "add");
      document.body.classList.toggle("list-tab-active", tab === "list");
      document.body.classList.toggle("analytics-tab-active", tab === "analytics");
      document.body.classList.toggle("goal-tab-active", tab === "goal");
      document.body.classList.toggle("habits-tab-active", tab === "habits");
      document.body.classList.toggle("networth-tab-active", tab === "networth");
      document.body.classList.toggle("focus-tab-active", tab === "focus");
      document.body.classList.toggle("settings-tab-active", tab === "settings");
      document.body.classList.toggle("lead-detail-tab-active", tab === "lead-detail");
      const isOsMod = tab === "goal" || tab === "habits" || tab === "networth" || tab === "focus";
      document.body.classList.toggle("os-module-active", isOsMod);
      document.body.classList.add("os-nav-visible");
      const brandSubEl = document.getElementById("brand-title-sub");
      if (brandSubEl) {
        const subMap = { goal: "Goal", habits: "Habits", networth: "Net Worth", focus: "Focus" };
        brandSubEl.textContent = subMap[tab] || "CRM";
      }
      document.querySelectorAll("[data-os-nav]").forEach((b) => {
        const navKey = b.getAttribute("data-os-nav");
        b.classList.toggle("active", isOsMod ? navKey === tab : navKey === "crm");
      });
      if (typeof syncSheetModeClass === "function") syncSheetModeClass();
      document.getElementById("tab-add").classList.toggle("active", tab === "add");
      document.getElementById("tab-list").classList.toggle("active", tab === "list");
      document.getElementById("tab-analytics").classList.toggle("active", tab === "analytics");
      const tabsWrapEl = document.querySelector(".tabs");
      if (tabsWrapEl) {
        const tIdx = tab === "list" ? 1 : tab === "analytics" ? 2 : 0;
        tabsWrapEl.setAttribute("data-active-idx", String(tIdx));
      }
      const settingsHdrBtn = document.getElementById("btn-server-url");
      if (settingsHdrBtn) settingsHdrBtn.classList.toggle("active", tab === "settings");
      document.getElementById("view-add").classList.remove("is-modal-open");
      document.getElementById("view-add").classList.toggle("hidden", tab !== "add");
      document.getElementById("view-list").classList.toggle("hidden", tab !== "list");
      document.getElementById("view-analytics").classList.toggle("hidden", tab !== "analytics");
      const viewSettingsEl = document.getElementById("view-settings");
      if (viewSettingsEl) viewSettingsEl.classList.toggle("hidden", tab !== "settings");
      const viewLeadDetailEl = document.getElementById("view-lead-detail");
      if (viewLeadDetailEl) viewLeadDetailEl.classList.toggle("hidden", tab !== "lead-detail");
      const vg = document.getElementById("view-goal");
      if (vg) vg.classList.toggle("hidden", tab !== "goal");
      const vh = document.getElementById("view-habits");
      if (vh) vh.classList.toggle("hidden", tab !== "habits");
      const vn = document.getElementById("view-networth");
      if (vn) vn.classList.toggle("hidden", tab !== "networth");
      const vf = document.getElementById("view-focus");
      if (vf) vf.classList.toggle("hidden", tab !== "focus");
      if (tab === "list" && pendingListRenderAfterEdit) {
        pendingListRenderAfterEdit = false;
        renderKpis();
        renderList();
      }
      if (tab !== "list" && selectMode) {
        selectMode = false;
        selectedLeadIds.clear();
        updateBulkBar();
      }
      requestAnimationFrame(() => window.scrollTo(0, tabScrollY[tab] || 0));
      updateScrollTopBtn();
      if (typeof updateFocusLivePill === "function") updateFocusLivePill();
      pushNavState(tab, listViewMode);
    }

    function updateScrollTopBtn() {
      if (!scrollTopBtnEl) return;
      const onList = currentMobileTab === "list";
      const show = onList && listViewMode === "card" && !selectMode && (window.scrollY || 0) > 240;
      scrollTopBtnEl.classList.toggle("hidden", !show);
    }
    if (scrollTopBtnEl) {
      scrollTopBtnEl.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
    window.addEventListener("scroll", updateScrollTopBtn, { passive: true });

    let analyticsRenderedVersion = -1;
    let leadsDataVersion = 0;
    const origFetchLeads = fetchLeads;
    fetchLeads = async function(showFeedback = false) {
      const prevLen = (dashData.leads || []).length;
      const prevSync = lastSyncedAt;
      const res = await origFetchLeads(showFeedback);
      if (lastSyncedAt !== prevSync || (dashData.leads || []).length !== prevLen) {
        leadsDataVersion += 1;
      }
      return res;
    };
    document.getElementById("tab-add").addEventListener("click", () => switchMobileTab("add"));
    document.getElementById("tab-list").addEventListener("click", () => {
      switchMobileTab("list");
      // Only background-sync if last sync was > 60s ago; instant switch with cached DOM
      if (Date.now() - lastSyncedAt > 60000 && !getOfflineQueue().length) {
        fetchLeads(false);
      }
    });
    document.getElementById("tab-analytics").addEventListener("click", () => {
      switchMobileTab("analytics");
      if (analyticsRenderedVersion !== leadsDataVersion || !document.getElementById("analytics-body").children.length) {
        renderAnalytics();
        analyticsRenderedVersion = leadsDataVersion;
      }
      if (Date.now() - lastSyncedAt > 60000 && !getOfflineQueue().length) {
        fetchLeads(false);
      }
    });

    function syncDateChips() {
      const d = document.getElementById("f-date").value;
      document.getElementById("btn-date-today").classList.toggle("active", d === todayIso());
      document.getElementById("btn-date-tomorrow").classList.toggle("active", d === addDaysIso(1));
      const dateDisp = document.getElementById("f-date-display");
      if (dateDisp) {
        dateDisp.textContent = d ? isoToDmy(d) : "dd-mm-yyyy";
        dateDisp.classList.toggle("empty", !d);
      }
      const fu = document.getElementById("f-followup").value;
      const ft = (document.getElementById("f-followup-time") || {}).value || "";
      const fuDisp = document.getElementById("f-followup-display");
      if (fuDisp) {
        fuDisp.textContent = fu ? `${isoToDmyShort(fu)}${ft ? ` · ${formatTime12h(ft)}` : ""}` : "";
        fuDisp.classList.toggle("empty", !fu);
      }
      updateMoreSummary();
    }

    const datePopoverEl = document.getElementById("app-date-popover");
    let datePopoverState = null;
    let pickerYear = new Date().getFullYear();
    let pickerMonth = new Date().getMonth();

    function closeDatePopover() {
      if (datePopoverEl) datePopoverEl.classList.add("hidden");
      if (datePopoverState && datePopoverState.anchorEl && datePopoverState.anchorEl.hasAttribute("aria-expanded")) {
        datePopoverState.anchorEl.setAttribute("aria-expanded", "false");
      }
      datePopoverState = null;
    }

    function positionFixedPopup(menuEl, anchorEl) {
      const r = anchorEl.getBoundingClientRect();
      const pad = 10;
      const w = menuEl.offsetWidth || 240;
      const h = menuEl.offsetHeight || 260;
      const left = Math.min(window.innerWidth - w - pad, Math.max(pad, r.left));
      const spaceBelow = window.innerHeight - r.bottom;
      const top = (spaceBelow >= h + 8 || r.top < h + 64)
        ? Math.min(window.innerHeight - h - pad, r.bottom + 6)
        : Math.max(58, r.top - h - 6);
      menuEl.style.left = `${left}px`;
      menuEl.style.top = `${top}px`;
    }

    function renderDatePopover() {
      if (!datePopoverEl || !datePopoverState) return;
      const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const tIso = todayIso();
      const selectedIso = dmyToIso(datePopoverState.valueIso || "");
      const firstDay = new Date(pickerYear, pickerMonth, 1);
      const startOffset = (firstDay.getDay() + 6) % 7;
      const daysInMonth = new Date(pickerYear, pickerMonth + 1, 0).getDate();
      let cells = "";
      for (let i = 0; i < startOffset; i += 1) cells += "<span></span>";
      for (let d = 1; d <= daysInMonth; d += 1) {
        const iso = `${pickerYear}-${String(pickerMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const cls = ["dp-day", iso === tIso ? "today" : "", iso === selectedIso ? "selected" : ""].filter(Boolean).join(" ");
        cells += `<button type="button" class="${cls}" data-dp-date="${iso}">${d}</button>`;
      }
      const buildTimePickerHtml = (hhmm) => {
        const raw = String(hhmm || "").trim().slice(0, 5);
        const m = raw.match(/^(\d{1,2}):(\d{2})$/);
        const hasTime = Boolean(m);
        const h24 = m ? Number(m[1]) : 11;
        const min = m ? Number(m[2]) : 0;
        const readout = hasTime ? formatTime12h(raw) : "No time set";
        const presets = [
          { lbl: "10:00", val: "10:00" },
          { lbl: "12:00", val: "12:00" },
          { lbl: "14:00", val: "14:00" },
          { lbl: "16:00", val: "16:00" },
          { lbl: "18:00", val: "18:00" },
        ];
        return `
        <div class="dp-time-box">
          <div class="dp-time-head">
            <span class="dp-time-lbl">Call Time</span>
            <span class="dp-time-readout">${esc(readout)}</span>
          </div>
          <div class="dp-time-presets">
            ${presets.map((p) => `<button type="button" class="dp-time-preset ${raw === p.val ? "active" : ""}" data-dp-time-preset="${p.val}">${p.lbl}</button>`).join("")}
          </div>
          <div class="dp-time-controls" style="justify-content:center;">
            <div class="dp-time-group">
              <button type="button" class="dp-time-step" data-dp-tstep="h-1" aria-label="Decrease hour">−</button>
              <span class="dp-time-num">${hasTime ? String(h24).padStart(2, "0") : "--"}</span>
              <button type="button" class="dp-time-step" data-dp-tstep="h+1" aria-label="Increase hour">+</button>
            </div>
            <span style="color:var(--muted); font-weight:700;">:</span>
            <div class="dp-time-group">
              <button type="button" class="dp-time-step" data-dp-tstep="m-5" aria-label="Decrease minutes">−</button>
              <span class="dp-time-num">${hasTime ? String(min).padStart(2, "0") : "--"}</span>
              <button type="button" class="dp-time-step" data-dp-tstep="m+5" aria-label="Increase minutes">+</button>
            </div>
          </div>
          <div class="dp-time-actions">
            ${hasTime ? `<button type="button" class="mini-btn" data-dp-action="clear-time" style="padding:3px 8px; font-size:0.7rem;">Clear Time</button>` : ""}
            <button type="button" class="mini-btn active" data-dp-action="save-time" style="padding:3px 10px; font-size:0.7rem;">Save Time</button>
          </div>
        </div>`;
      };
      datePopoverEl.innerHTML = `
        <div class="dp-header">
          <button type="button" class="dp-nav" data-dp-nav="-1">‹</button>
          <span class="dp-title">${datePopoverState.title ? `${esc(datePopoverState.title)} · ` : ""}${months[pickerMonth]} ${pickerYear}</span>
          <button type="button" class="dp-nav" data-dp-nav="1">›</button>
        </div>
        <div class="dp-weekdays"><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span><span>Su</span></div>
        <div class="dp-grid">${cells}</div>
        ${datePopoverState.showTime ? buildTimePickerHtml(datePopoverState.timeValue) : ""}
        <div class="dp-footer">
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            ${datePopoverState.allowClear
              ? `<button type="button" class="mini-btn" data-dp-action="plus1">+1d</button><button type="button" class="mini-btn" data-dp-action="plus3">+3d</button><button type="button" class="mini-btn" data-dp-action="plus7">+7d</button>`
              : `<button type="button" class="mini-btn" data-dp-action="today">Today</button><button type="button" class="mini-btn" data-dp-action="tomorrow">Tomorrow</button>`}
          </div>
          ${datePopoverState.allowClear ? `<button type="button" class="mini-btn" data-dp-action="clear">Clear</button>` : `<button type="button" class="mini-btn" data-dp-action="close">Close</button>`}
        </div>`;
    }

    function openDatePopover(opts) {
      if (!datePopoverEl || !opts || !opts.anchorEl) return;
      if (datePopoverState && datePopoverState.anchorEl === opts.anchorEl && !datePopoverEl.classList.contains("hidden")) {
        closeDatePopover();
        return;
      }
      closeFormDropdowns();
      closeSheetChannelMenu();
      closeDatePopover();
      datePopoverState = opts;
      const parts = dmyToIso(opts.valueIso || "").split("-").map(Number);
      if (parts.length === 3 && parts[0] > 1900) {
        pickerYear = parts[0];
        pickerMonth = parts[1] - 1;
      } else {
        const now = new Date();
        pickerYear = now.getFullYear();
        pickerMonth = now.getMonth();
      }
      renderDatePopover();
      datePopoverEl.classList.remove("hidden");
      if (opts.anchorEl.hasAttribute("aria-expanded")) opts.anchorEl.setAttribute("aria-expanded", "true");
      positionFixedPopup(datePopoverEl, opts.anchorEl);
    }

    datePopoverEl.addEventListener("click", async (e) => {
      e.stopPropagation();
      const nav = e.target.closest("[data-dp-nav]");
      if (nav) {
        pickerMonth += Number(nav.getAttribute("data-dp-nav"));
        if (pickerMonth < 0) { pickerMonth = 11; pickerYear -= 1; }
        if (pickerMonth > 11) { pickerMonth = 0; pickerYear += 1; }
        renderDatePopover();
        return;
      }
      const presetBtn = e.target.closest("[data-dp-time-preset]");
      if (presetBtn && datePopoverState) {
        datePopoverState.timeValue = presetBtn.getAttribute("data-dp-time-preset") || "";
        renderDatePopover();
        return;
      }
      const stepBtn = e.target.closest("[data-dp-tstep]");
      if (stepBtn && datePopoverState) {
        const cur = String(datePopoverState.timeValue || "11:00").match(/^(\d{1,2}):(\d{2})$/);
        let h24 = cur ? Number(cur[1]) : 11;
        let min = cur ? Number(cur[2]) : 0;
        const cmd = stepBtn.getAttribute("data-dp-tstep");
        if (cmd === "h+1") h24 = (h24 + 1) % 24;
        else if (cmd === "h-1") h24 = (h24 + 23) % 24;
        else if (cmd === "m+5") min = (Math.floor(min / 5) * 5 + 5) % 60;
        else if (cmd === "m-5") min = (Math.floor(min / 5) * 5 + 55) % 60;
        datePopoverState.timeValue = `${String(h24).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
        renderDatePopover();
        return;
      }
      const apBtn = e.target.closest("[data-dp-ap]");
      if (apBtn && datePopoverState) {
        const cur = String(datePopoverState.timeValue || "11:00").match(/^(\d{1,2}):(\d{2})$/);
        let h24 = cur ? Number(cur[1]) : 11;
        const min = cur ? Number(cur[2]) : 0;
        const want = apBtn.getAttribute("data-dp-ap");
        if (want === "PM" && h24 < 12) h24 += 12;
        if (want === "AM" && h24 >= 12) h24 -= 12;
        datePopoverState.timeValue = `${String(h24).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
        renderDatePopover();
        return;
      }
      const dayBtn = e.target.closest("[data-dp-date]");
      if (dayBtn && datePopoverState) {
        const cb = datePopoverState.onSelect;
        const val = dayBtn.getAttribute("data-dp-date");
        const tVal = datePopoverState.timeValue || "";
        closeDatePopover();
        if (cb) await cb(val, tVal);
        return;
      }
      const act = e.target.closest("[data-dp-action]");
      if (act && datePopoverState) {
        const kind = act.getAttribute("data-dp-action");
        if (kind === "close") {
          closeDatePopover();
          return;
        }
        if (kind === "clear-time") {
          datePopoverState.timeValue = "";
          renderDatePopover();
          return;
        }
        if (kind === "save-time") {
          const cb = datePopoverState.onSelect;
          const tVal = datePopoverState.timeValue || "";
          const curDate = dmyToIso(datePopoverState.valueIso || "") || todayIso();
          closeDatePopover();
          if (cb) await cb(curDate, tVal);
          return;
        }
        const cb = datePopoverState.onSelect;
        const tVal = kind === "clear" ? "" : (datePopoverState.timeValue || "");
        const val = kind === "today"
          ? todayIso()
          : (kind === "tomorrow" || kind === "plus1")
            ? addDaysIso(1)
            : kind === "plus3"
              ? addDaysIso(3)
              : kind === "plus7"
                ? addDaysIso(7)
                : "";
        closeDatePopover();
        if (cb) await cb(val, tVal);
      }
    });

    const sheetChannelMenuEl = document.getElementById("sheet-channel-menu");
    let sheetChannelState = null;

    function closeSheetChannelMenu() {
      if (sheetChannelMenuEl) sheetChannelMenuEl.classList.add("hidden");
      sheetChannelState = null;
    }

    function renderSheetChannelMenu() {
      if (!sheetChannelMenuEl || !sheetChannelState) return;
      const activeList = CHANNELS.filter((c) => sheetChannelState.channels.includes(c));
      sheetChannelMenuEl.innerHTML = CHANNELS.map((c) => {
        const on = activeList.includes(c);
        return `<button type="button" class="dropdown-opt ${on ? "active" : ""}" data-sheet-ch="${esc(c)}">${channelLabelHtml(c)}<span class="dropdown-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
    }

    document.addEventListener("click", (e) => {
      const nBtn = e.target && e.target.closest ? e.target.closest("[data-card-niche-id]") : null;
      if (nBtn) {
        e.stopPropagation();
        const lid = nBtn.getAttribute("data-card-niche-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid);
        if (!lead || typeof openOsPickModal !== "function") return;
        const curNiche = String(lead.niche || "").trim();
        const opts = [...getLearnedNiches()];
        if (curNiche && !opts.includes(curNiche)) opts.unshift(curNiche);
        if (curNiche) opts.push("Clear");
        openOsPickModal(nBtn, opts, curNiche, async (val) => {
          const next = val === "Clear" ? "" : String(val || "").trim();
          if (next === curNiche) return;
          await commitWithUndo(lead, { id: lid, niche: next }, next ? `Niche → ${next}` : "Cleared niche");
        });
        return;
      }
      const chBtn = e.target && e.target.closest ? e.target.closest("[data-card-ch-id]") : null;
      if (!chBtn) return;
      e.stopPropagation();
      const lid = chBtn.getAttribute("data-card-ch-id");
      const lead = (dashData.leads || []).find((l) => l.id === lid);
      if (lead) openSheetChannelMenu(lead, chBtn);
    });

    function openSheetChannelMenu(lead, cellEl) {
      if (!sheetChannelMenuEl || !lead || !cellEl) return;
      if (sheetChannelState && sheetChannelState.leadId === lead.id && !sheetChannelMenuEl.classList.contains("hidden")) {
        closeSheetChannelMenu();
        return;
      }
      closeFormDropdowns();
      closeDatePopover();
      const chs = Array.isArray(lead.channels) && lead.channels.length
        ? lead.channels.slice()
        : String(lead.channel || "").split(",").map((s) => s.trim()).filter(Boolean);
      sheetChannelState = { leadId: lead.id, channels: chs.length ? chs : ["Cold Call"] };
      renderSheetChannelMenu();
      sheetChannelMenuEl.classList.remove("hidden");
      positionFixedPopup(sheetChannelMenuEl, cellEl);
    }

    sheetChannelMenuEl.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!sheetChannelState) return;
      const b = e.target.closest("[data-sheet-ch]");
      if (!b) return;
      const ch = b.getAttribute("data-sheet-ch");
      const list = sheetChannelState.channels;
      const idx = list.indexOf(ch);
      if (idx >= 0) {
        if (list.length > 1) list.splice(idx, 1);
      } else {
        list.push(ch);
      }
      const ordered = CHANNELS.filter((c) => list.includes(c));
      sheetChannelState.channels = ordered;
      renderSheetChannelMenu();
      await commitSheetBody({ id: sheetChannelState.leadId, channel: ordered.join(", "), channels: ordered });
    });

    const cardTouchMenuEl = document.getElementById("card-touch-menu");
    let cardTouchState = null;

    function closeCardTouchMenu() {
      if (cardTouchMenuEl) cardTouchMenuEl.classList.add("hidden");
      if (cardTouchState && cardTouchState.btnEl) {
        cardTouchState.btnEl.setAttribute("aria-expanded", "false");
      }
      cardTouchState = null;
    }

    function openCardTouchMenu(lead, btnEl) {
      if (!cardTouchMenuEl || !lead || !btnEl) return;
      if (cardTouchState && cardTouchState.leadId === lead.id && !cardTouchMenuEl.classList.contains("hidden")) {
        closeCardTouchMenu();
        return;
      }
      closeFormDropdowns();
      closeCardTouchMenu();
      cardTouchState = { leadId: lead.id, btnEl };
      const cur = Math.min(4, Math.max(0, Number(lead.touch_count || 0)));
      cardTouchMenuEl.innerHTML = [0, 1, 2, 3, 4].map((n) => {
        const on = n === cur;
        return `<button type="button" class="dropdown-opt ${on ? "active" : ""}" data-card-touch-val="${n}"><span>${n} ${n === 1 ? "touch" : "touches"}</span><span class="dropdown-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
      cardTouchMenuEl.classList.remove("hidden");
      btnEl.setAttribute("aria-expanded", "true");
      positionFixedPopup(cardTouchMenuEl, btnEl);
    }

    cardTouchMenuEl.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!cardTouchState) return;
      const b = e.target.closest("[data-card-touch-val]");
      if (!b) return;
      const leadId = cardTouchState.leadId;
      const nextTouches = Math.min(4, Math.max(0, Number(b.getAttribute("data-card-touch-val") || 0)));
      const lead = (dashData.leads || []).find((l) => l.id === leadId);
      closeCardTouchMenu();
      await commitWithUndo(lead, { id: leadId, touch_count: nextTouches }, `Touches → ${nextTouches}`);
    });

    const cardStatusMenuEl = document.getElementById("card-status-menu");
    let cardStatusState = null;

    function closeCardStatusMenu() {
      if (cardStatusMenuEl) cardStatusMenuEl.classList.add("hidden");
      if (cardStatusState && cardStatusState.btnEl) {
        cardStatusState.btnEl.setAttribute("aria-expanded", "false");
      }
      cardStatusState = null;
    }

    function openCardStatusMenu(lead, btnEl) {
      if (!cardStatusMenuEl || !lead || !btnEl) return;
      if (cardStatusState && cardStatusState.leadId === lead.id && !cardStatusMenuEl.classList.contains("hidden")) {
        closeCardStatusMenu();
        return;
      }
      closeFormDropdowns();
      cardStatusState = { leadId: lead.id, btnEl };
      const cur = lead.status || "To Call";
      cardStatusMenuEl.innerHTML = STATUSES.map((s) => {
        const on = s === cur;
        return `<button type="button" class="dropdown-opt ${on ? "active" : ""}" data-card-st="${esc(s)}"><span>${esc(s)}</span><span class="dropdown-check">${on ? "✓" : ""}</span></button>`;
      }).join("");
      cardStatusMenuEl.classList.remove("hidden");
      btnEl.setAttribute("aria-expanded", "true");
      positionFixedPopup(cardStatusMenuEl, btnEl);
    }

    cardStatusMenuEl.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!cardStatusState) return;
      const b = e.target.closest("[data-card-st]");
      if (!b) return;
      const leadId = cardStatusState.leadId;
      const nextStatus = b.getAttribute("data-card-st");
      const lead = (dashData.leads || []).find((l) => l.id === leadId);
      const needsFollowUp = nextStatus === "Follow-up" && !(lead && String(lead.follow_up_date || "").trim());
      closeCardStatusMenu();
      await commitWithUndo(lead, { id: leadId, status: nextStatus }, `${(lead && lead.brand_name) || "Lead"} → ${nextStatus}`);
      if (needsFollowUp) {
        const freshAnchor = document.querySelector(`[data-card-status-id="${CSS.escape(leadId)}"]`) || document.getElementById("lead-count-hint");
        if (freshAnchor) {
          openDatePopover({
            anchorEl: freshAnchor,
            title: "Set Follow-up",
            valueIso: addDaysIso(3),
            allowClear: true,
            onSelect: async (pickedIso) => {
              if (pickedIso) {
                const cur = (dashData.leads || []).find((l) => l.id === leadId);
                await commitWithUndo(cur, { id: leadId, follow_up_date: pickedIso }, `FU set to ${isoToDmy(pickedIso)}`);
              }
            },
          });
        }
      } else if ((nextStatus === "Booked" || nextStatus === "Won") && !(lead && Number(lead.deal_value || 0) > 0)) {
        openDealModal(lead);
      }
    });

    const historyBackdrop = document.getElementById("history-backdrop");
    function formatHistAt(isoStr) {
      const s = String(isoStr || "");
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
      if (m) return `${m[3]}-${m[2]}-${m[1]} ${m[4]}:${m[5]}`;
      return s || "—";
    }
    function openHistoryModal(lead) {
      if (!lead || !historyBackdrop) return;
      document.getElementById("history-title").textContent = `${lead.brand_name || "Lead"} · History`;
      document.getElementById("history-sub").textContent = `Touches: ${Number(lead.touch_count || 0)} / 4 · Status: ${lead.status || "To Call"}`;
      const log = Array.isArray(lead.activity_log) ? lead.activity_log.slice().reverse() : [];
      const listEl = document.getElementById("history-list");
      if (!log.length) {
        listEl.innerHTML = `<div class="lead-sub" style="padding:12px 6px;">No activity logged yet.</div>`;
      } else {
        listEl.innerHTML = log.map((entry) => `
          <div class="history-item">
            <div class="history-item-top">
              <span>${esc(formatHistAt(entry.at))}</span>
              <span class="lead-badge" style="padding:2px 7px; font-size:0.68rem;">${esc(entry.status || entry.type || "log")}</span>
            </div>
            <div class="history-item-summary">${esc(entry.summary || entry.type || "Updated")}</div>
          </div>
        `).join("");
      }
      historyBackdrop.classList.remove("hidden");
    }
    document.getElementById("btn-history-close").addEventListener("click", () => historyBackdrop.classList.add("hidden"));
    historyBackdrop.addEventListener("click", (e) => {
      if (e.target === historyBackdrop) historyBackdrop.classList.add("hidden");
    });

    const dealBackdrop = document.getElementById("deal-modal-backdrop");
    let dealModalLeadId = null;
    function openDealModal(lead) {
      if (!lead || !dealBackdrop) return;
      dealModalLeadId = lead.id;
      document.getElementById("deal-modal-title").textContent = `Deal Value ($) · ${lead.brand_name || "Lead"}`;
      const inp = document.getElementById("deal-modal-input");
      inp.value = Number(lead.deal_value || 0) > 0 ? String(Math.round(Number(lead.deal_value))) : "";
      dealBackdrop.classList.remove("hidden");
    }
    document.getElementById("btn-deal-skip").addEventListener("click", () => {
      dealBackdrop.classList.add("hidden");
      dealModalLeadId = null;
    });
    dealBackdrop.addEventListener("click", (e) => {
      if (e.target === dealBackdrop) {
        dealBackdrop.classList.add("hidden");
        dealModalLeadId = null;
      }
    });
    document.getElementById("btn-deal-save").addEventListener("click", async () => {
      if (!dealModalLeadId) return;
      const val = Math.max(0, Math.round(Number(document.getElementById("deal-modal-input").value || 0)));
      const lid = dealModalLeadId;
      dealBackdrop.classList.add("hidden");
      dealModalLeadId = null;
      await commitSheetBody({ id: lid, deal_value: val });
      showGlobalToast(`Saved deal value $${val.toLocaleString()}`, false);
    });

    const contactEditBackdrop = document.getElementById("contact-edit-backdrop");
    const contactEditListEl = document.getElementById("contact-edit-list");
    const contactEditInputEl = document.getElementById("contact-edit-input");
    let contactEditLeadId = null;
    let contactEditEntries = [];

    function cleanContactEntry(raw) {
      return String(raw || "")
        .trim()
        .replace(/^https?:\/\//i, "")
        .trim();
    }

    let contactEditWaDigits = new Set();
    let contactEditWaTouched = false;
    let contactEditLeadCountry = "";

    function renderContactEditList() {
      if (!contactEditListEl) return;
      if (!contactEditEntries.length) {
        contactEditListEl.innerHTML = `<div class="lead-sub" style="padding:8px 6px; text-align:center;">No contact info yet. Add one below.</div>`;
        return;
      }
      contactEditListEl.innerHTML = contactEditEntries.map((entry, idx) => {
        const isPh = isPhoneEntry(entry);
        const waDigits = isPh ? phoneToWaDigits(entry, contactEditLeadCountry) : "";
        const waOn = Boolean(waDigits && contactEditWaDigits.has(waDigits));
        const waBtn = waDigits
          ? `<button type="button" class="contact-edit-wa-btn ${waOn ? "active" : ""}" data-contact-wa-digits="${esc(waDigits)}" aria-pressed="${waOn ? "true" : "false"}" title="${waOn ? "Show WhatsApp link (tap to turn off)" : "WhatsApp link hidden (tap to enable)"}">${SOCIAL_ICONS.wa}</button>`
          : "";
        return `
        <div class="contact-edit-row" data-contact-row-idx="${idx}">
          <span class="contact-drag-handle" data-contact-drag-idx="${idx}" aria-label="Drag to reorder" title="Drag to reorder"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></span>
          <input type="text" class="contact-edit-inline" data-contact-edit-idx="${idx}" value="${esc(entry)}" autocomplete="off" aria-label="Edit contact entry" />
          ${waBtn}
          <button type="button" class="contact-edit-del" data-contact-del-idx="${idx}" aria-label="Remove contact entry" title="Remove"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
        </div>`;
      }).join("");
    }

    function openContactEditModal(lead) {
      if (!lead || !contactEditBackdrop) return;
      contactEditLeadId = lead.id;
      contactEditLeadCountry = lead.country || "";
      contactEditEntries = String(lead.contact_info || "")
        .split(/\r?\n/)
        .map((line) => cleanContactEntry(line))
        .filter(Boolean);
      const savedSet = getLeadWaDigitsSet(lead.id);
      const waChActive = hasWhatsAppChannel(lead);
      if (!waChActive) {
        contactEditWaDigits = new Set();
        contactEditWaTouched = false;
      } else if (savedSet !== null) {
        contactEditWaDigits = new Set(savedSet);
        contactEditWaTouched = true;
      } else {
        contactEditWaDigits = new Set();
        contactEditEntries.forEach((entry) => {
          if (isPhoneEntry(entry)) {
            const d = phoneToWaDigits(entry, contactEditLeadCountry);
            if (d) contactEditWaDigits.add(d);
          }
        });
        contactEditWaTouched = false;
      }
      document.getElementById("contact-edit-title").textContent = `Contact Info · ${lead.brand_name || "Lead"}`;
      contactEditInputEl.value = "";
      renderContactEditList();
      contactEditBackdrop.classList.remove("hidden");
    }

    function closeContactEditModal() {
      if (contactEditBackdrop) contactEditBackdrop.classList.add("hidden");
      contactEditLeadId = null;
      contactEditEntries = [];
      contactEditWaDigits = new Set();
      contactEditWaTouched = false;
      contactEditLeadCountry = "";
    }

    function addContactEditEntryFromInput() {
      const cleaned = cleanContactEntry(contactEditInputEl.value);
      if (!cleaned) return false;
      const lines = cleaned.split(/\r?\n/).map((l) => cleanContactEntry(l)).filter(Boolean);
      lines.forEach((line) => {
        if (!contactEditEntries.some((x) => x.toLowerCase() === line.toLowerCase())) {
          contactEditEntries.push(line);
        }
      });
      contactEditInputEl.value = "";
      renderContactEditList();
      return true;
    }

    async function persistContactEditChanges(customToast) {
      if (!contactEditLeadId) return;
      const lead = (dashData.leads || []).find((l) => l.id === contactEditLeadId);
      const lid = contactEditLeadId;
      const nextEntries = contactEditEntries.slice();
      const waChanged = contactEditWaTouched;
      const nextWaList = [...contactEditWaDigits];
      if (!lead) return;
      if (waChanged) {
        saveLeadWaDigits(lid, nextWaList);
      }

      const prevInfo = String(lead.contact_info || "");
      const nextInfo = nextEntries.join("\n");
      const prevChannels = Array.isArray(lead.channels) && lead.channels.length
        ? lead.channels.map((c) => String(c || "").trim()).filter(Boolean)
        : String(lead.channel || "Cold Call").split(",").map((c) => c.trim()).filter(Boolean);
      let nextChannels = prevChannels.slice();
      if (waChanged) {
        const hasWaUrl = /wa\.me\/|whatsapp\.com\//i.test(nextInfo);
        if (nextWaList.length > 0 && !nextChannels.includes("WhatsApp")) {
          nextChannels.push("WhatsApp");
        } else if (nextWaList.length === 0 && !hasWaUrl && nextChannels.includes("WhatsApp")) {
          nextChannels = nextChannels.filter((c) => c !== "WhatsApp");
          if (!nextChannels.length) nextChannels = ["Cold Call"];
        }
      }
      const channelsChanged = JSON.stringify(nextChannels) !== JSON.stringify(prevChannels);
      if (waChanged && prevInfo === nextInfo && !channelsChanged) {
        renderList();
        return;
      }
      if (channelsChanged && prevInfo === nextInfo) {
        await commitWithUndo(lead, { id: lid, channels: nextChannels, channel: nextChannels.join(", ") }, customToast || `Updated WhatsApp for ${lead.brand_name || "lead"}`);
        return;
      }
      const syncedChannels = syncChannelsWithContactInfo(prevInfo, nextInfo, nextChannels);
      const addedCh = syncedChannels.filter((c) => !prevChannels.includes(c));
      const patch = {
        id: lid,
        contact_info: nextInfo,
        channels: syncedChannels,
        channel: syncedChannels.join(", "),
      };
      const label = customToast || (addedCh.length
        ? `Updated contacts · Added ${addedCh.join(", ")}`
        : "Updated contact info");
      await commitWithUndo(lead, patch, label);
    }

    contactEditListEl.addEventListener("click", async (e) => {
      const waBtn = e.target.closest("[data-contact-wa-digits]");
      if (waBtn) {
        const d = waBtn.getAttribute("data-contact-wa-digits");
        if (d) {
          contactEditWaTouched = true;
          if (contactEditWaDigits.has(d)) contactEditWaDigits.delete(d);
          else contactEditWaDigits.add(d);
          renderContactEditList();
          await persistContactEditChanges();
        }
        return;
      }
      const delBtn = e.target.closest("[data-contact-del-idx]");
      if (!delBtn) return;
      const idx = Number(delBtn.getAttribute("data-contact-del-idx"));
      if (!Number.isInteger(idx) || idx < 0 || idx >= contactEditEntries.length) return;
      const entry = contactEditEntries[idx];
      const bd = document.getElementById("os-confirm-backdrop");
      const tEl = document.getElementById("os-cf-title");
      const sEl = document.getElementById("os-cf-sub");
      const okEl = document.getElementById("os-cf-ok");
      if (tEl) tEl.textContent = "Remove Contact?";
      if (sEl) sEl.textContent = `Remove "${entry}" from this lead?`;
      if (okEl) okEl.textContent = "Delete";
      if (bd) bd.classList.remove("hidden");
      window.__osConfirmCb = async () => {
        if (idx >= 0 && idx < contactEditEntries.length) {
          contactEditEntries.splice(idx, 1);
          renderContactEditList();
          await persistContactEditChanges("Removed contact");
        }
      };
    });

    contactEditListEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.classList.contains("contact-edit-inline")) {
        e.preventDefault();
        e.target.blur();
      }
    });

    // Touch/mouse drag-to-reorder contact entries (drag handle only)
    (() => {
      let dragRow = null;
      let startIdx = -1;
      let curIdx = -1;
      let startY = 0;
      const getRows = () => [...contactEditListEl.querySelectorAll(".contact-edit-row")];
      const endDrag = async () => {
        if (!dragRow) return;
        dragRow.classList.remove("is-dragging");
        dragRow.style.transform = "";
        dragRow = null;
        if (startIdx >= 0 && curIdx >= 0 && startIdx !== curIdx) {
          const [moved] = contactEditEntries.splice(startIdx, 1);
          contactEditEntries.splice(curIdx, 0, moved);
          renderContactEditList();
          await persistContactEditChanges("Contact order updated");
        }
        startIdx = -1;
        curIdx = -1;
      };
      const moveDrag = (clientY) => {
        if (!dragRow) return;
        dragRow.style.transform = `translateY(${Math.round(clientY - startY)}px)`;
        const rows = getRows();
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          if (r === dragRow) continue;
          const rect = r.getBoundingClientRect();
          const mid = rect.top + rect.height / 2;
          if (i < curIdx && clientY < mid) {
            contactEditListEl.insertBefore(dragRow, r);
            curIdx = i;
            startY = clientY;
            dragRow.style.transform = "";
            break;
          } else if (i > curIdx && clientY > mid) {
            contactEditListEl.insertBefore(dragRow, r.nextSibling);
            curIdx = i;
            startY = clientY;
            dragRow.style.transform = "";
            break;
          }
        }
      };
      contactEditListEl.addEventListener("touchstart", (e) => {
        const handle = e.target.closest(".contact-drag-handle");
        if (!handle || e.touches.length !== 1) return;
        const row = handle.closest(".contact-edit-row");
        if (!row) return;
        const rows = getRows();
        if (rows.length < 2) return;
        startIdx = rows.indexOf(row);
        curIdx = startIdx;
        startY = e.touches[0].clientY;
        dragRow = row;
        dragRow.classList.add("is-dragging");
        if (navigator.vibrate) try { navigator.vibrate(10); } catch (_e) {}
      }, { passive: true });
      contactEditListEl.addEventListener("touchmove", (e) => {
        if (!dragRow || e.touches.length !== 1) return;
        e.preventDefault();
        moveDrag(e.touches[0].clientY);
      }, { passive: false });
      contactEditListEl.addEventListener("touchend", endDrag, { passive: true });
      contactEditListEl.addEventListener("touchcancel", endDrag, { passive: true });
    })();
    contactEditListEl.addEventListener("focusout", async (e) => {
      const inp = e.target.closest(".contact-edit-inline");
      if (!inp) return;
      const idx = Number(inp.getAttribute("data-contact-edit-idx"));
      if (!Number.isInteger(idx) || idx < 0 || idx >= contactEditEntries.length) return;
      const cleaned = cleanContactEntry(inp.value);
      if (!cleaned) {
        inp.value = contactEditEntries[idx];
        return;
      }
      if (cleaned !== contactEditEntries[idx]) {
        contactEditEntries[idx] = cleaned;
        renderContactEditList();
        await persistContactEditChanges("Updated contact");
      }
    });

    document.getElementById("btn-contact-add-item").addEventListener("click", async () => {
      if (addContactEditEntryFromInput()) {
        await persistContactEditChanges("Added contact");
      }
      contactEditInputEl.focus();
    });

    contactEditInputEl.addEventListener("keydown", async (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (addContactEditEntryFromInput()) {
          await persistContactEditChanges("Added contact");
        }
      }
    });

    contactEditInputEl.addEventListener("paste", (e) => {
      const pasted = (e.clipboardData || window.clipboardData)?.getData("text") || "";
      if (/^https?:\/\//i.test(pasted.trim())) {
        e.preventDefault();
        const cleaned = cleanContactEntry(pasted);
        const start = contactEditInputEl.selectionStart || 0;
        const end = contactEditInputEl.selectionEnd || 0;
        const cur = contactEditInputEl.value;
        contactEditInputEl.value = cur.slice(0, start) + cleaned + cur.slice(end);
        const pos = start + cleaned.length;
        contactEditInputEl.setSelectionRange(pos, pos);
      }
    });

    document.getElementById("btn-contact-cancel").addEventListener("click", closeContactEditModal);
    contactEditBackdrop.addEventListener("click", (e) => {
      if (e.target === contactEditBackdrop) closeContactEditModal();
    });

    // Swipe Left/Right in Focus Mode
    (function setupFocusSwipe() {
      const focusEl = document.getElementById("lead-focus");
      if (!focusEl) return;
      focusEl.style.touchAction = "pan-y";
      let sx = 0, sy = 0, tracking = false, draggingHoriz = false, startAtMs = 0, activeTrack = null, isAnimating = false, snapToken = 0;
      window._cancelFocusSwipe = () => {
        snapToken += 1;
        isAnimating = false;
        tracking = false;
        draggingHoriz = false;
        activeTrack = null;
      };
      const snapTrack = (track, targetPct, cb) => {
        if (!track) { if (cb) cb(); return; }
        const myToken = ++snapToken;
        isAnimating = true;
        track.style.transition = "transform 0.12s cubic-bezier(0.25, 1, 0.5, 1)";
        track.style.transform = `translate3d(${targetPct}%, 0, 0)`;
        let done = false;
        const finish = () => {
          if (done || myToken !== snapToken) return;
          done = true;
          isAnimating = false;
          track.classList.remove("is-swiping");
          track.removeEventListener("transitionend", finish);
          if (cb) cb();
        };
        track.addEventListener("transitionend", finish);
        setTimeout(finish, 145);
      };
      focusEl.addEventListener("touchstart", (e) => {
        if (isAnimating || listViewMode !== "focus" || e.touches.length !== 1) return;
        if (e.target.closest("input, textarea, select")) {
          tracking = false;
          return;
        }
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        startAtMs = Date.now();
        draggingHoriz = false;
        tracking = true;
        activeTrack = focusEl.querySelector("#focus-carousel-track");
      }, { passive: true });
      focusEl.addEventListener("touchmove", (e) => {
        if (!tracking || isAnimating || listViewMode !== "focus" || !activeTrack || !e.touches.length) return;
        const dx = e.touches[0].clientX - sx;
        const dy = e.touches[0].clientY - sy;
        if (!draggingHoriz) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if (Math.abs(dx) > Math.abs(dy) * 1.1) {
            draggingHoriz = true;
            activeTrack.classList.add("is-swiping");
            activeTrack.style.transition = "none";
          } else {
            tracking = false;
            return;
          }
        }
        const { ordered, today } = getOrderedFilteredLeads();
        const queue = getFocusQueue(ordered, today);
        let idx = focusLeadId ? queue.findIndex((l) => l.id === focusLeadId) : 0;
        if (idx < 0) idx = 0;
        let offsetPx = dx;
        if (queue.length <= 1 || (dx > 0 && idx <= 0) || (dx < 0 && idx >= queue.length - 1)) {
          offsetPx = dx * 0.22; // soft rubber-band resistance at ends
        }
        activeTrack.style.transform = `translate3d(calc(-33.3333% + ${offsetPx}px), 0, 0)`;
      }, { passive: true });
      focusEl.addEventListener("touchcancel", () => {
        if (draggingHoriz && activeTrack) {
          snapTrack(activeTrack, -33.3333);
        }
        tracking = false;
        draggingHoriz = false;
        activeTrack = null;
      }, { passive: true });
      focusEl.addEventListener("touchend", (e) => {
        if (!tracking || listViewMode !== "focus" || !e.changedTouches.length) return;
        const wasDragging = draggingHoriz;
        const track = activeTrack;
        tracking = false;
        draggingHoriz = false;
        activeTrack = null;
        if (!wasDragging || !track) return;
        const dx = e.changedTouches[0].clientX - sx;
        const dt = Math.max(1, Date.now() - startAtMs);
        const fastFlick = Math.abs(dx) > 22 && Math.abs(dx) / dt > 0.25;
        const commitSwipe = Math.abs(dx) > 44 || fastFlick;
        const { ordered, today } = getOrderedFilteredLeads();
        const queue = getFocusQueue(ordered, today);
        const pinnedMissing = Boolean(focusPinnedActiveId && !queue.some((l) => l.id === focusPinnedActiveId));
        if ((queue.length <= 1 && !pinnedMissing) || !commitSwipe) {
          snapTrack(track, -33.3333);
          return;
        }
        let idx = focusLeadId ? queue.findIndex((l) => l.id === focusLeadId) : -1;
        if (idx < 0) idx = 0;
        const baseIdx = pinnedMissing ? focusLastIdx : idx;
        if (dx < 0) {
          const nextObj = queue.length
            ? (pinnedMissing ? queue[Math.max(0, Math.min(focusLastIdx, queue.length - 1))] : (idx < queue.length - 1 ? queue[idx + 1] : null))
            : null;
          if (!nextObj && !pinnedMissing) {
            snapTrack(track, -33.3333);
            return;
          }
          snapTrack(track, -66.6667, () => {
            focusPinnedActiveId = null;
            if (nextObj) focusLeadId = nextObj.id;
            renderList();
          });
        } else if (baseIdx > 0 && queue.length) {
          const prevObj = queue[Math.min(baseIdx - 1, queue.length - 1)];
          snapTrack(track, 0, () => {
            focusPinnedActiveId = null;
            focusLeadId = prevObj.id;
            renderList();
          });
        } else {
          snapTrack(track, -33.3333);
        }
      }, { passive: true });
    })();

    // Export filtered leads to CSV (with confirmation modal)
    function runExportCsv(ordered) {
      const cols = [
        "brand_name", "contact_name", "website_url", "niche", "channel",
        "contact_info", "country", "date_contacted", "problem_found", "status",
        "touch_count", "follow_up_date", "deal_value", "last_outcome", "notes",
      ];
      const csvEsc = (v) => {
        const s = String(v === undefined || v === null ? "" : v);
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [cols.join(",")];
      ordered.forEach((l) => {
        lines.push(cols.map((c) => csvEsc(l[c])).join(","));
      });
      const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `northstar-leads-${todayIso()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showGlobalToast(`Exported ${ordered.length} leads to CSV`, false);
    }

    document.getElementById("btn-export-csv").addEventListener("click", () => {
      const { ordered } = getOrderedFilteredLeads();
      const bd = document.getElementById("os-confirm-backdrop");
      const tEl = document.getElementById("os-cf-title");
      const sEl = document.getElementById("os-cf-sub");
      const okEl = document.getElementById("os-cf-ok");
      if (!bd || !okEl) {
        runExportCsv(ordered);
        return;
      }
      if (tEl) tEl.textContent = "Download CSV?";
      if (sEl) sEl.textContent = `Export ${ordered.length} lead${ordered.length === 1 ? "" : "s"} from the CRM as a CSV file?`;
      okEl.textContent = "Download";
      bd.classList.add("is-neutral");
      bd.classList.remove("hidden");
      const clearNeutral = () => bd.classList.remove("is-neutral");
      document.getElementById("os-cf-cancel")?.addEventListener("click", clearNeutral, { once: true });
      bd.addEventListener("click", (ev) => { if (ev.target === bd) clearNeutral(); }, { once: true });
      window.__osConfirmCb = () => {
        clearNeutral();
        runExportCsv(ordered);
      };
    });

    document.getElementById("btn-f-date").addEventListener("click", (e) => {
      e.stopPropagation();
      openDatePopover({
        anchorEl: e.currentTarget,
        valueIso: document.getElementById("f-date").value,
        allowClear: false,
        onSelect: (pickedIso) => {
          document.getElementById("f-date").value = pickedIso;
          syncDateChips();
        },
      });
    });

    document.getElementById("btn-f-followup").addEventListener("click", (e) => {
      e.stopPropagation();
      openDatePopover({
        anchorEl: e.currentTarget,
        valueIso: document.getElementById("f-followup").value,
        timeValue: (document.getElementById("f-followup-time") || {}).value || "",
        showTime: true,
        allowClear: true,
        onSelect: (pickedIso, pickedTime) => {
          document.getElementById("f-followup").value = pickedIso || "";
          const ftEl = document.getElementById("f-followup-time");
          if (ftEl) ftEl.value = pickedIso ? String(pickedTime || "").trim().slice(0, 5) : "";
          syncDateChips();
        },
      });
    });

    document.getElementById("f-deal-value").addEventListener("input", updateMoreSummary);
    document.getElementById("f-problem").addEventListener("input", () => {
      syncProblemChips();
      autoResizeTextarea("f-problem", 48, 160);
    });
    document.getElementById("f-notes").addEventListener("input", () => {
      updateMoreSummary();
      autoResizeTextarea("f-notes", 48, 160);
    });

    document.getElementById("btn-date-today").addEventListener("click", () => {
      document.getElementById("f-date").value = todayIso();
      syncDateChips();
    });
    document.getElementById("btn-date-tomorrow").addEventListener("click", () => {
      document.getElementById("f-date").value = addDaysIso(1);
      syncDateChips();
    });
    syncDateChips();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
        const syncBtn = document.getElementById("btn-sync-status");
        if (syncBtn) syncBtn.addEventListener("click", () => reg.update().catch(() => {}));
      }).catch(() => {});
    }
    loadCachedDash();
    try {
      const returnToSettings = localStorage.getItem("northstar_return_settings_once_v1") === "1";
      const sp = new URLSearchParams(window.location.search || "");
      const sharedCombined = [sp.get("share_title"), sp.get("share_text"), sp.get("share_url")].filter(Boolean).join(" ").trim();
      const shortcutParam = String(sp.get("shortcut") || "").trim().toLowerCase();
      window.handleNativeShortcut = function (rawKey) {
        const key = String(rawKey || "").trim().toLowerCase();
        if (!key) return;
        if (key === "add") {
          switchMobileTab("add");
        } else if (key === "tocall") {
          listStatusFilter = "To Call";
          if (typeof renderKpis === "function") renderKpis();
          if (typeof renderLeadsList === "function") renderLeadsList();
          switchMobileTab("list");
        } else if (key === "habits") {
          habitsSubTab = "today";
          switchMobileTab("habits");
        } else if (key === "focus") {
          focusSubTab = "timer";
          switchMobileTab("focus");
          if (typeof focusRunning !== "undefined" && !focusRunning && typeof startFocusInterval === "function") {
            startFocusInterval();
            if (typeof renderFocusModule === "function") renderFocusModule();
          }
        }
      };
      if (sharedCombined) {
        try { history.replaceState(null, "", window.location.pathname); } catch (_e) {}
        setTimeout(() => handleIncomingShare(sharedCombined), 120);
      } else if (shortcutParam) {
        try { history.replaceState(null, "", window.location.pathname); } catch (_e) {}
        setTimeout(() => window.handleNativeShortcut(shortcutParam), 120);
      } else if (returnToSettings) {
        try { localStorage.removeItem("northstar_return_settings_once_v1"); } catch (_e) {}
        if (typeof refreshSettingsPageUI === "function") refreshSettingsPageUI();
        switchMobileTab("settings");
      } else {
        const defView = getDefaultViewPref();
        const savedTab = defView === "last" ? localStorage.getItem(MOBILE_TAB_KEY) : defView;
        if (savedTab && ["list", "goal", "habits", "networth", "focus"].includes(savedTab)) {
          switchMobileTab(savedTab);
        } else if (savedTab === "focus_crm") {
          listViewMode = "focus";
          try { localStorage.setItem(VIEW_MODE_KEY, "focus"); } catch (_e) {}
          if (typeof updateViewToggleUI === "function") updateViewToggleUI();
          switchMobileTab("list");
          renderList();
        } else if (savedTab === "list" || savedTab === "analytics") {
          switchMobileTab(savedTab);
          if (savedTab === "analytics") renderAnalytics();
          else renderList();
        } else if (savedTab === "add") {
          switchMobileTab("add");
        }
      }
    } catch (_e) {}
    let exitConfirmOpen = false;
    let allowAppExit = false;
    let exitGuardArmed = false;
    const exitBackdropEl = document.getElementById("exit-confirm-backdrop");
    const exitStayBtn = document.getElementById("btn-exit-stay");
    const exitCloseBtn = document.getElementById("btn-exit-close");

    function armExitGuardOnce() {
      if (exitGuardArmed || allowAppExit) return;
      exitGuardArmed = true;
      try {
        // Ensure a sentinel sits directly behind the current view after first user gesture
        // (Chrome Android skips pushState entries created before user interaction)
        const curState = history.state;
        const viewState = (curState && curState.tab)
          ? curState
          : { tab: currentMobileTab || "add", mode: listViewMode || "card" };
        history.replaceState({ _exitGuard: true }, "");
        history.pushState(viewState, "");
        navHistoryReady = true;
      } catch (_e) {}
    }

    function closeExitConfirm(stayInApp) {
      if (exitBackdropEl) exitBackdropEl.classList.add("hidden");
      exitConfirmOpen = false;
      if (stayInApp) {
        if (!isNativeCapacitor) {
          try { history.pushState({ tab: currentMobileTab || "add", mode: listViewMode || "card" }, ""); } catch (_e) {}
        }
      } else {
        allowAppExit = true;
        if (isNativeCapacitor && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
          try { window.Capacitor.Plugins.App.exitApp(); return; } catch (_e) {}
        }
        // Fallback for non-native web/PWA
        try { window.close(); } catch (_e) {}
        try { history.go(-1); } catch (_e) {}
      }
    }
    if (exitStayBtn) exitStayBtn.addEventListener("click", () => closeExitConfirm(true));
    if (exitCloseBtn) exitCloseBtn.addEventListener("click", () => closeExitConfirm(false));
    if (exitBackdropEl) {
      exitBackdropEl.addEventListener("click", (e) => {
        if (e.target === exitBackdropEl) closeExitConfirm(true);
      });
    }

    if (isNativeCapacitor && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
      nativeNavStack.push({ tab: currentMobileTab || "add", mode: listViewMode || "card" });
      navHistoryReady = true;
      window.Capacitor.Plugins.App.addListener("backButton", () => {
        if (exitConfirmOpen) {
          closeExitConfirm(true);
          return;
        }
        const _vaModalCap = document.getElementById("view-add");
        if (_vaModalCap && _vaModalCap.classList.contains("is-modal-open")) {
          closeAddLeadModal();
          return;
        }
        const openBackdrops = [
          "os-confirm-backdrop",
          "os-pick-backdrop",
          "sprint-setup-backdrop",
        "sprint-score-backdrop",
        "script-sheet-backdrop",
        "os-num-backdrop",
          "os-time-backdrop",
          "os-date-backdrop",
          "os-stones-backdrop",
          "os-goal-backdrop",
          "os-habit-backdrop",
          "os-hcal-backdrop",
          "os-nw-edit-backdrop",
          "os-fsess-backdrop",
          "os-recap-backdrop",
          "os-qs-backdrop",
          "os-snap-note-backdrop",
          "notif-lead-backdrop",
          "deal-modal-backdrop",
          "contact-edit-backdrop",
          "history-backdrop",
          "row-action-backdrop",
          "bulk-status-backdrop",
        ];
        for (const bid of openBackdrops) {
          const el = document.getElementById(bid);
          if (el && !el.classList.contains("hidden")) {
            el.classList.add("hidden");
            if (bid === "os-confirm-backdrop") window.__osConfirmCb = null;
            return;
          }
        }
        if (selectMode) {
          selectMode = false;
          selectedLeadIds.clear();
          updateBulkBar();
          renderList();
          return;
        }
        if (typeof popCrmDrawerOnBack === "function" && popCrmDrawerOnBack()) {
          return;
        }
        if (nativeNavStack.length > 1) {
          nativeNavStack.pop();
          const prev = nativeNavStack[nativeNavStack.length - 1];
          isApplyingPopState = true;
          try {
            if (prev.mode && prev.mode !== listViewMode) {
              listViewMode = prev.mode;
              try { localStorage.setItem(VIEW_MODE_KEY, prev.mode); } catch (_err) {}
              if (typeof updateViewToggleUI === "function") updateViewToggleUI();
            }
            if (prev.tab === "settings" && typeof refreshSettingsPageUI === "function") {
              refreshSettingsPageUI();
            }
            switchMobileTab(prev.tab);
            if (prev.tab === "list") renderList();
            else if (prev.tab === "analytics") renderAnalytics();
          } finally {
            isApplyingPopState = false;
          }
          return;
        }
        if (currentMobileTab === "settings" || currentMobileTab === "lead-detail") {
          const targetTab = (lastNonSettingsTab && lastNonSettingsTab !== "settings" && lastNonSettingsTab !== "lead-detail") ? lastNonSettingsTab : "list";
          isApplyingPopState = true;
          try {
            nativeNavStack.length = 0;
            nativeNavStack.push({ tab: targetTab, mode: listViewMode || "card" });
            switchMobileTab(targetTab);
            if (targetTab === "list") renderList();
            else if (targetTab === "analytics") renderAnalytics();
          } finally {
            isApplyingPopState = false;
          }
          return;
        }
        if (exitBackdropEl) {
          exitConfirmOpen = true;
          exitBackdropEl.classList.remove("hidden");
        }
      });
    } else {
      // Arm on first real interaction so Chrome's History Manipulation Intervention won't skip the guard
      ["pointerdown", "touchstart", "keydown"].forEach((evName) => {
        document.addEventListener(evName, armExitGuardOnce, { once: true, passive: true });
      });

      try {
        history.replaceState({ tab: currentMobileTab || "add", mode: listViewMode || "card" }, "");
        navHistoryReady = true;
      } catch (_e) {}
    }
    window.addEventListener("popstate", (e) => {
      if (allowAppExit) return;
      if (exitConfirmOpen) {
        closeExitConfirm(true);
        return;
      }
      const _vaModalWeb = document.getElementById("view-add");
      if (_vaModalWeb && _vaModalWeb.classList.contains("is-modal-open")) {
        closeAddLeadModal();
        return;
      }
      const openBackdrops = [
        "os-confirm-backdrop",
        "os-pick-backdrop",
        "sprint-setup-backdrop",
        "sprint-score-backdrop",
        "script-sheet-backdrop",
        "os-num-backdrop",
        "os-time-backdrop",
        "os-date-backdrop",
        "os-stones-backdrop",
        "os-goal-backdrop",
        "os-habit-backdrop",
        "os-hcal-backdrop",
        "os-nw-edit-backdrop",
          "os-fsess-backdrop",
        "os-recap-backdrop",
        "os-qs-backdrop",
        "os-snap-note-backdrop",
        "notif-lead-backdrop",
        "deal-modal-backdrop",
        "contact-edit-backdrop",
        "history-backdrop",
        "row-action-backdrop",
        "bulk-status-backdrop",
      ];
      for (const bid of openBackdrops) {
        const el = document.getElementById(bid);
        if (el && !el.classList.contains("hidden")) {
          el.classList.add("hidden");
          if (bid === "os-confirm-backdrop") window.__osConfirmCb = null;
          pushNavState(currentMobileTab || "list", listViewMode || "card");
          return;
        }
      }
      if (selectMode) {
        selectMode = false;
        selectedLeadIds.clear();
        updateBulkBar();
        renderList();
        pushNavState(currentMobileTab || "list", listViewMode || "card");
        return;
      }
      if (typeof popCrmDrawerOnBack === "function" && popCrmDrawerOnBack()) {
        pushNavState(currentMobileTab || "list", listViewMode || "card");
        return;
      }
      const st = e.state;
      if (st && st._exitGuard) {
        if (currentMobileTab === "settings" || currentMobileTab === "lead-detail") {
          const targetTab = (lastNonSettingsTab && lastNonSettingsTab !== "settings" && lastNonSettingsTab !== "lead-detail") ? lastNonSettingsTab : "list";
          switchMobileTab(targetTab);
          if (targetTab === "list") renderList();
          else if (targetTab === "analytics") renderAnalytics();
          return;
        }
        if (exitBackdropEl) {
          exitConfirmOpen = true;
          exitBackdropEl.classList.remove("hidden");
        }
        return;
      }
      if (!st || !st.tab) return;
      isApplyingPopState = true;
      try {
        if (st.mode && st.mode !== listViewMode) {
          listViewMode = st.mode;
          try { localStorage.setItem(VIEW_MODE_KEY, st.mode); } catch (_err) {}
          if (typeof updateViewToggleUI === "function") updateViewToggleUI();
        }
        if (st.tab === "settings" && typeof refreshSettingsPageUI === "function") {
          refreshSettingsPageUI();
        }
        switchMobileTab(st.tab);
        if (st.tab === "list") renderList();
        else if (st.tab === "analytics") renderAnalytics();
      } finally {
        isApplyingPopState = false;
      }
    });
    renderOfflineBanner();

    // Horizontal swipe navigation between Add <-> Leads <-> Analytics
    (function initTabSwipe() {
      const TAB_ORDER = ["add", "list", "analytics"];
      const EDGE_GUARD_PX = 28;
      const MIN_SWIPE_X = 64;
      const mainEl = document.querySelector("main");
      if (!mainEl) return;

      let startX = 0;
      let startY = 0;
      let tracking = false;

      mainEl.addEventListener("touchstart", (e) => {
        tracking = false;
        if (!e.touches || e.touches.length !== 1) return;
        if (currentMobileTab === "settings" || currentMobileTab === "lead-detail") { return; }
        const authGate = document.getElementById("auth-gate");
        if (authGate && !authGate.classList.contains("hidden")) return;
        if (typeof exitConfirmOpen !== "undefined" && exitConfirmOpen) return;

        const t = e.touches[0];
        const vw = window.innerWidth || document.documentElement.clientWidth || 0;
        if (t.clientX < EDGE_GUARD_PX || t.clientX > vw - EDGE_GUARD_PX) return;

        const target = e.target;
        if (target && target.closest) {
          if (target.closest("input, textarea, select, .dropdown-menu, .dp-popover, .row-sheet-backdrop, #contact-edit-backdrop, #history-backdrop, #bulk-status-backdrop, #exit-confirm-backdrop")) {
            return;
          }
          if (currentMobileTab === "list" && (target.closest("#lead-sheet") || target.closest("#lead-focus"))) {
            return;
          }
          if (target.closest(".kpi-primary-grid, .kpi-secondary-grid, .sheet-wrap, .os-hdrag-handle, .os-hm-scroll, .os-heatmap-wrap")) {
            return;
          }
        }

        startX = t.clientX;
        startY = t.clientY;
        tracking = true;
      }, { passive: true });

      mainEl.addEventListener("touchcancel", () => {
        tracking = false;
      }, { passive: true });

      mainEl.addEventListener("touchend", (e) => {
        if (!tracking || !e.changedTouches || !e.changedTouches.length) return;
        tracking = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        if (Math.abs(dx) < MIN_SWIPE_X || Math.abs(dx) < Math.abs(dy) * 1.45) return;

        const curIdx = TAB_ORDER.indexOf(currentMobileTab);
        if (curIdx === -1) {
          const osCfg = typeof OS_HDR_SUBTABS_CFG === "object" && OS_HDR_SUBTABS_CFG ? OS_HDR_SUBTABS_CFG[currentMobileTab] : null;
          if (!osCfg) return;
          const osCur = currentMobileTab === "goal" ? goalSubTab
            : currentMobileTab === "habits" ? habitSubTab
            : currentMobileTab === "networth" ? nwSubTab
            : currentMobileTab === "focus" ? focusSubTab
            : osCfg.keys[0];
          const osIdx = Math.max(0, osCfg.keys.indexOf(osCur));
          const osNextIdx = dx < 0 ? osIdx + 1 : osIdx - 1;
          if (osNextIdx < 0 || osNextIdx >= osCfg.keys.length) return;
          const nextVal = osCfg.keys[osNextIdx];
          if (currentMobileTab === "goal") { goalSubTab = nextVal; renderGoalModule(); }
          else if (currentMobileTab === "habits") { habitSubTab = nextVal; renderHabitsModule(); }
          else if (currentMobileTab === "networth") { nwSubTab = nextVal; renderNetWorthModule(); }
          else if (currentMobileTab === "focus") { focusSubTab = nextVal; renderFocusModule(); }
          if (typeof syncOsHeaderSubtabs === "function") syncOsHeaderSubtabs();
          return;
        }
        const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
        if (nextIdx < 0 || nextIdx >= TAB_ORDER.length) return;

        const nextTab = TAB_ORDER[nextIdx];
        switchMobileTab(nextTab);
        if (nextTab === "list") renderList();
        else if (nextTab === "analytics") renderAnalytics();
      }, { passive: true });
    })();

    // Pull-to-refresh on Leads (Card/Focus) and Analytics
    (function initPullToRefresh() {
      const ptrEl = document.getElementById("ptr-indicator");
      const ptrTextEl = document.getElementById("ptr-text");
      if (!ptrEl || !ptrTextEl) return;

      const MAX_PULL = 64;
      const TRIGGER_PULL = 48;
      let startX = 0;
      let startY = 0;
      let pulling = false;
      let syncing = false;
      let pullDist = 0;

      const resetPtr = () => {
        pulling = false;
        pullDist = 0;
        ptrEl.classList.remove("is-dragging", "is-ready");
        if (!syncing) {
          ptrEl.style.height = "0px";
          ptrEl.style.opacity = "0";
        }
      };

      document.addEventListener("touchstart", (e) => {
        if (syncing || !e.touches || e.touches.length !== 1) return;
        const allowed = ["list", "analytics", "goal", "habits", "networth", "focus"];
        if (!allowed.includes(currentMobileTab)) return;
        if (currentMobileTab === "list" && listViewMode === "sheet") return;
        if ((window.scrollY || 0) > 2) return;
        const t = e.target;
        if (t && t.closest && t.closest("input, textarea, select, [data-os-hdrag], .dropdown-menu, .dp-popover, .row-sheet-backdrop, .notif-lead-backdrop, #view-add.is-modal-open, #contact-edit-backdrop, #history-backdrop, #bulk-status-backdrop, #exit-confirm-backdrop")) {
          return;
        }
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        pulling = true;
        pullDist = 0;
      }, { passive: true });

      document.addEventListener("touchmove", (e) => {
        if (!pulling || syncing || !e.touches || e.touches.length !== 1) return;
        if ((window.scrollY || 0) > 2) {
          resetPtr();
          return;
        }
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        if (dy <= 6 || Math.abs(dy) < Math.abs(dx) * 1.4) {
          if (pullDist > 0) resetPtr();
          return;
        }
        pullDist = Math.min(MAX_PULL, dy * 0.55);
        ptrEl.classList.add("is-dragging");
        ptrEl.style.height = `${Math.round(pullDist)}px`;
        ptrEl.style.opacity = String(Math.min(1, pullDist / 34));
        const ready = pullDist >= TRIGGER_PULL;
        ptrEl.classList.toggle("is-ready", ready);
        ptrTextEl.textContent = ready ? "Release to sync" : "Pull to sync";
      }, { passive: true });

      document.addEventListener("touchend", async () => {
        if (!pulling) return;
        const shouldSync = pullDist >= TRIGGER_PULL && !syncing;
        if (!shouldSync) {
          resetPtr();
          return;
        }
        pulling = false;
        syncing = true;
        ptrEl.classList.remove("is-dragging", "is-ready");
        ptrEl.classList.add("is-syncing");
        ptrEl.style.height = "40px";
        ptrEl.style.opacity = "1";
        ptrTextEl.textContent = "Syncing…";
        try {
          const osTabLabels = {
            goal: "Goal",
            habits: "Habits",
            networth: "Net Worth",
            focus: "Focus",
          };
          const osLbl = osTabLabels[currentMobileTab];
          if (osLbl) {
            if (typeof pullOsState === "function") await pullOsState(true);
            lastSyncedAt = Date.now();
            updateSyncLabel();
            showGlobalToast(`${osLbl} synced`, false);
          } else {
            if (typeof getOfflineQueue === "function" && getOfflineQueue().length) {
              await syncOfflineQueue(false);
            }
            await fetchLeads(true);
          }
        } catch (_err) {}
        setTimeout(() => {
          syncing = false;
          ptrEl.classList.remove("is-syncing");
          ptrEl.style.height = "0px";
          ptrEl.style.opacity = "0";
          ptrTextEl.textContent = "Pull to sync";
        }, 300);
      }, { passive: true });

      document.addEventListener("touchcancel", resetPtr, { passive: true });
    })();

    let rtSocket = null;
    let rtTimer = null;
    let rtHb = null;
    function connectRealtime() {
      if (!isHostedRemote || !getSbKey() || document.visibilityState !== "visible") return;
      if (rtSocket && (rtSocket.readyState === WebSocket.OPEN || rtSocket.readyState === WebSocket.CONNECTING)) return;
      try {
        const wsUrl = `${SB_URL.replace(/^http/, "ws")}/realtime/v1/websocket?apikey=${encodeURIComponent(getSbKey())}&vsn=1.0.0`;
        rtSocket = new WebSocket(wsUrl);
        rtSocket.onopen = () => {
          const s = getSbSession();
          const joinPayload = { config: { postgres_changes: [{ event: "*", schema: "public", table: "leads" }] } };
          if (s && s.access_token) joinPayload.access_token = s.access_token;
          rtSocket.send(JSON.stringify({
            topic: "realtime:public:leads",
            event: "phx_join",
            payload: joinPayload,
            ref: "1",
          }));
          const dialJoin = { config: { broadcast: { self: false } } };
          if (s && s.access_token) dialJoin.access_token = s.access_token;
          rtSocket.send(JSON.stringify({
            topic: "realtime:northstar-dial",
            event: "phx_join",
            payload: dialJoin,
            ref: "2",
          }));
          if (rtHb) clearInterval(rtHb);
          rtHb = setInterval(() => {
            if (rtSocket && rtSocket.readyState === WebSocket.OPEN) {
              rtSocket.send(JSON.stringify({ topic: "phoenix", event: "heartbeat", payload: {}, ref: "hb" }));
            }
          }, 25000);
        };
        rtSocket.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg && msg.event === "postgres_changes") {
              if (rtTimer) clearTimeout(rtTimer);
              rtTimer = setTimeout(() => {
                if (isEditingLeadInline()) return;
                if (!getOfflineQueue().length) fetchLeads(false);
              }, 250);
            } else if (msg && msg.event === "broadcast" && msg.payload && msg.payload.event === "dial_handoff") {
              const p = msg.payload.payload || {};
              showDialHandoffBanner(p);
            }
          } catch (_e) {}
        };
        rtSocket.onclose = () => {
          if (rtHb) { clearInterval(rtHb); rtHb = null; }
        };
      } catch (_e) {}
    }

    let activeDialHandoffLeadId = "";
    function findLeadByNotifHint(leadId, titleHint) {
      const leads = Array.isArray(dashData && dashData.leads) ? dashData.leads : [];
      const lid = String(leadId || "").trim();
      if (lid) {
        const hit = leads.find((l) => String(l.id) === lid);
        if (hit) return hit;
      }
      const t = String(titleHint || "").replace(/^(Call Back:|Call)\s*/i, "").split("·")[0].trim().toLowerCase();
      if (t) {
        return leads.find((l) => String(l.brand_name || "").trim().toLowerCase() === t) || null;
      }
      return null;
    }

    function flushPendingNotifLead() {
      const pend = window._pendingNotifLead;
      if (!pend) return;
      if (openQuickLeadModal(pend.id, pend.title)) {
        window._pendingNotifLead = null;
      }
    }

    let activeDetailLeadId = "";
    function renderLeadDetailPage() {
      const bodyEl = document.getElementById("lead-detail-body");
      if (!bodyEl) return;
      const leads = Array.isArray(dashData && dashData.leads) ? dashData.leads : [];
      const lead = activeDetailLeadId ? leads.find((l) => String(l.id) === String(activeDetailLeadId)) : null;
      if (!lead) {
        bodyEl.innerHTML = `<div class="lead-item" style="text-align:center; padding:24px; color:var(--muted);">Lead not found.</div>`;
        return;
      }
      const today = todayIso();
      const idx = leads.findIndex((l) => String(l.id) === String(lead.id));
      const cardNum = idx >= 0 ? idx + 1 : 1;
      const dcIso = dmyToIso(lead.date_contacted || "");
      const fuIso = dmyToIso(lead.follow_up_date || "");
      const addedToday = isLeadAddedToday(lead, today);
      const fuBucket = lead.follow_up_bucket || (fuIso && lead.status !== "Won" && lead.status !== "Lost"
        ? (fuIso < today ? "overdue" : fuIso === today ? "today" : "upcoming")
        : "");
      const fuCls = fuBucket === "overdue" ? "is-overdue" : fuBucket === "today" ? "is-today" : fuBucket === "upcoming" ? "is-upcoming" : "";
      const fuLabel = fuBucket === "overdue" ? " (Overdue)" : "";
      const chHtml = formatChannelsSubHtml(lead);
      const dealVal = Number(lead.deal_value || 0);
      const siteStr = String(lead.website_url || "").trim();
      const siteHref = siteStr ? (siteStr.startsWith("http") ? siteStr : `https://${siteStr}`) : "";
      const siteRowHtml = siteStr ? `<div class="lead-sub-row"><a class="lead-site-link" href="${esc(siteHref)}" target="_blank" rel="noopener noreferrer">${esc(siteStr)}</a></div>` : "";
      const metaParts = [];
      metaParts.push(`<button type="button" class="lead-ch-edit-btn" data-card-niche-id="${esc(lead.id)}" title="Tap to edit niche">${esc(lead.niche || "+ Niche")}</button>`);
      metaParts.push(`<button type="button" class="lead-ch-edit-btn" data-card-ch-id="${esc(lead.id)}" title="Tap to edit channels" aria-expanded="false">${chHtml || "<span>+ Channel</span>"}</button>`);
      const metaRowHtml = metaParts.length ? `<div class="lead-sub-row">${metaParts.join(`<span style="opacity:0.45;">·</span>`)}</div>` : "";
      const contactHtml = buildContactLinks(lead, false, true);
      bodyEl.innerHTML = `
        <div class="lead-item ${lead.pinned ? "pinned" : ""} ${addedToday ? "is-today" : ""}" data-lead-id="${esc(lead.id)}">
          <div class="lead-top">
            <div class="lead-head">
              <div class="lead-brand-row">
                <span class="lead-num">#${cardNum}</span>
                <button type="button" class="pin-btn ${lead.pinned ? "pinned" : ""}" data-pin-id="${esc(lead.id)}" aria-label="${lead.pinned ? "Unpin lead" : "Pin lead"}">${lead.pinned ? "★" : "☆"}</button>
                <span class="lead-brand" data-edit-brand-id="${esc(lead.id)}" title="Tap to edit brand name">${esc(lead.brand_name || "Lead")}</span>
              </div>
              ${siteRowHtml}
            </div>
            <div class="lead-top-right">
              <button type="button" class="card-status-btn" data-card-status-id="${esc(lead.id)}" data-status="${esc(lead.status)}" aria-expanded="false">
                <span>${esc(lead.status)}</span>
                <span style="opacity:0.75; font-size:0.72rem;">▾</span>
              </button>
              <button type="button" class="card-menu-btn" data-row-lead-id="${esc(lead.id)}" aria-label="More row options">⋮</button>
            </div>
          </div>
          ${metaRowHtml}
          ${formatContactNames(lead.contact_name) ? `<div class="lead-sub lead-contact-name" data-edit-cname-id="${esc(lead.id)}" title="Tap to edit contact name">${SOCIAL_ICONS.user}<span>${esc(formatContactNames(lead.contact_name))}</span></div>` : `<div class="lead-sub lead-contact-name is-empty" data-edit-cname-id="${esc(lead.id)}" title="Tap to add contact name">${SOCIAL_ICONS.user}<span>+ Add contact name</span></div>`}
          ${contactHtml || `<div class="lead-sub">No direct phone/email/social link saved</div>`}
          <div class="lead-badges">
            <button type="button" class="lead-badge lead-badge-btn ${dcIso ? "" : "is-empty-fu"}" data-card-dc-id="${esc(lead.id)}" aria-expanded="false">${SOCIAL_ICONS.cal}<span>${dcIso ? esc(isoToDmyShort(dcIso)) : "Set Date"}</span></button>
            <button type="button" class="lead-badge lead-badge-btn ${fuIso ? fuCls : "is-empty-fu"}" data-card-fu-id="${esc(lead.id)}" aria-expanded="false">${SOCIAL_ICONS.fu}<span>${fuIso ? `${esc(isoToDmyShort(fuIso))}${lead.follow_up_time ? ` · ${esc(formatTime12h(lead.follow_up_time))}` : ""}${fuLabel}` : "Set FU"}</span></button>
            ${dealVal > 0 ? `<span class="lead-badge is-deal">💰 $${Math.round(dealVal).toLocaleString()}</span>` : ""}
            <button type="button" class="lead-badge lead-badge-btn" data-card-touch-id="${esc(lead.id)}" aria-expanded="false" aria-label="Touches: ${Number(lead.touch_count || 0)}" title="Touches: ${Number(lead.touch_count || 0)}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg><span>${Number(lead.touch_count || 0)}</span></button>
            ${getStaleDays(lead, today) > 0 ? `<span class="lead-badge is-overdue">⏳ Stale · ${getStaleDays(lead, today)}d</span>` : ""}
            ${formatCountryBadge(lead.country || inferCountryFromLead(lead.contact_info, lead.website_url)) ? `<span class="lead-badge">${esc(formatCountryBadge(lead.country || inferCountryFromLead(lead.contact_info, lead.website_url)))}</span>` : ""}
          </div>
          ${renderEditableCardBox(lead, "problem_found", "Problem Found", "lead-problem", "Tap to add problem...")}
          ${renderEditableCardBox(lead, "notes", "Notes", "lead-notes", "Tap to add notes...")}
          <div class="lead-footer">
            <div class="lead-footer-btns">
              ${Number(lead.touch_count || 0) >= 4 && ["Called", "Didn't Connect", "Follow-up"].includes(lead.status) ? `<button type="button" class="mini-btn danger" data-status-id="${esc(lead.id)}" data-next-st="Lost" title="Max 4 touches reached — mark Lost">Mark Lost</button>` : ""}
              <button type="button" class="mini-btn" data-copy-id="${esc(lead.id)}">Copy</button>
              <button type="button" class="mini-btn" data-edit-id="${esc(lead.id)}">Edit</button>
            </div>
          </div>
        </div>`;
    }

    function openQuickLeadModal(leadOrId, titleHint = "") {
      const lead = (leadOrId && typeof leadOrId === "object")
        ? leadOrId
        : findLeadByNotifHint(leadOrId, titleHint);
      if (!lead) {
        if (leadOrId || titleHint) {
          window._pendingNotifLead = { id: typeof leadOrId === "string" ? leadOrId : "", title: titleHint };
        }
        return false;
      }
      if (currentMobileTab && currentMobileTab !== "settings" && currentMobileTab !== "lead-detail") {
        lastNonSettingsTab = currentMobileTab;
      }
      activeDetailLeadId = String(lead.id);
      const oldBackdrop = document.getElementById("notif-lead-backdrop");
      if (oldBackdrop) oldBackdrop.classList.add("hidden");
      switchMobileTab("lead-detail");
      renderLeadDetailPage();
      return true;
    }

    const detailBodyEl = document.getElementById("lead-detail-body");
    if (detailBodyEl) {
      detailBodyEl.addEventListener("click", (e) => {
        handleListActionClick(e);
      });
    }
    const detailBackBtn = document.getElementById("btn-lead-detail-back");
    if (detailBackBtn) {
      detailBackBtn.addEventListener("click", () => {
        const target = (lastNonSettingsTab && lastNonSettingsTab !== "settings" && lastNonSettingsTab !== "lead-detail") ? lastNonSettingsTab : "list";
        switchMobileTab(target);
        if (target === "list") renderList();
        else if (target === "analytics") renderAnalytics();
      });
    }
    const detailFocusBtn = document.getElementById("btn-lead-detail-focus");
    if (detailFocusBtn) {
      detailFocusBtn.addEventListener("click", () => {
        if (!activeDetailLeadId) return;
        focusLeadId = activeDetailLeadId;
        focusShowAll = true;
        listViewMode = "focus";
        try { localStorage.setItem(VIEW_MODE_KEY, "focus"); } catch (_e) {}
        if (typeof updateViewToggleUI === "function") updateViewToggleUI();
        switchMobileTab("list");
        renderList();
      });
    }

    function showDialHandoffBanner(p) {
      const banner = document.getElementById("dial-handoff-banner");
      const titleEl = document.getElementById("dial-handoff-title");
      const subEl = document.getElementById("dial-handoff-sub");
      const callEl = document.getElementById("dial-handoff-call");
      const title = String((p && p.title) || "Call Lead").trim();
      const phone = String((p && p.phone) || "").trim();
      const body = String((p && p.body) || phone || "Sent from desktop").trim();
      activeDialHandoffLeadId = String((p && p.lead_id) || "");
      const tel = phone.replace(/[^\d+]/g, "");
      if (titleEl) titleEl.textContent = title;
      if (subEl) subEl.textContent = body;
      if (callEl) {
        if (tel.replace(/\D/g, "").length >= 7) {
          callEl.href = `tel:${tel}`;
          callEl.classList.remove("hidden");
        } else {
          callEl.classList.add("hidden");
        }
      }
      if (banner) banner.classList.remove("hidden");
      try {
        const cap = window.Capacitor;
        const ln = cap && cap.Plugins && cap.Plugins.LocalNotifications;
        if (ln && typeof ln.schedule === "function") {
          ln.schedule({
            notifications: [{
              id: Math.floor(Date.now() % 2000000000),
              title,
              body,
              extra: { lead_id: activeDialHandoffLeadId, title },
              schedule: { at: new Date(Date.now() + 250) },
            }],
          }).catch(() => {});
        }
      } catch (_e) {}
    }
    const dialBannerEl = document.getElementById("dial-handoff-banner");
    if (dialBannerEl) {
      dialBannerEl.addEventListener("click", (e) => {
        if (e.target.closest("#dial-handoff-close") || e.target.closest("#dial-handoff-call")) return;
        const titleTxt = (document.getElementById("dial-handoff-title") || {}).textContent || "";
        dialBannerEl.classList.add("hidden");
        openQuickLeadModal(activeDialHandoffLeadId, titleTxt);
      });
    }
    const dialCloseBtn = document.getElementById("dial-handoff-close");
    if (dialCloseBtn) {
      dialCloseBtn.addEventListener("click", () => {
        const banner = document.getElementById("dial-handoff-banner");
        if (banner) banner.classList.add("hidden");
      });
    }

    // Native Capacitor FCM Push Registration (0 extra DB queries once token is saved)
    const FCM_TOKEN_KEY = "northstar_fcm_token_v1";
    async function saveFcmTokenToSupabase(token) {
      if (!token || !isHostedRemote) return;
      const cleanToken = String(token).trim();
      if (!cleanToken) return;
      try {
        const prev = localStorage.getItem(FCM_TOKEN_KEY);
        if (prev === cleanToken) return;
      } catch (_e) {}
      const s = getSbSession();
      if (!s || !s.access_token || !s.user || !s.user.id) return;
      try {
        const endpoint = `fcm:${cleanToken}`;
        const res = await fetch(`${SB_URL}/rest/v1/push_subscriptions?on_conflict=endpoint`, {
          method: "POST",
          headers: {
            apikey: getSbKey(),
            Authorization: `Bearer ${s.access_token}`,
            "Content-Type": "application/json",
            Prefer: "resolution=merge-duplicates",
          },
          body: JSON.stringify({
            user_id: s.user.id,
            endpoint,
            p256dh: "fcm",
            auth: "android",
          }),
        });
        if (res.ok) {
          try { localStorage.setItem(FCM_TOKEN_KEY, cleanToken); } catch (_e) {}
        }
      } catch (_e) {}
    }

    async function initNativeFcmPush() {
      const cap = window.Capacitor;
      const pn = cap && cap.Plugins && cap.Plugins.PushNotifications;
      if (!pn || typeof pn.register !== "function") return;
      try {
        if (!window._nsFcmListenersBound) {
          window._nsFcmListenersBound = true;
          pn.addListener("registration", (tokenObj) => {
            const tok = tokenObj && tokenObj.value ? String(tokenObj.value) : "";
            if (tok) saveFcmTokenToSupabase(tok);
          });
          pn.addListener("pushNotificationReceived", (notif) => {
            const title = (notif && notif.title) || "Northstar CRM";
            const body = (notif && notif.body) || "";
            const leadId = (notif && notif.data && notif.data.lead_id) || "";
            if (typeof showDialHandoffBanner === "function") {
              showDialHandoffBanner({ title, body, phone: body, lead_id: leadId });
            }
          });
          pn.addListener("pushNotificationActionPerformed", (action) => {
            const n = action && action.notification;
            const leadId = (n && n.data && n.data.lead_id) || "";
            const title = (n && n.title) || (n && n.data && n.data.title) || "";
            setTimeout(() => openQuickLeadModal(leadId, title), 250);
          });
          const ln = cap && cap.Plugins && cap.Plugins.LocalNotifications;
          if (ln && typeof ln.addListener === "function") {
            ln.addListener("localNotificationActionPerformed", (action) => {
              const n = action && action.notification;
              const leadId = (n && n.extra && n.extra.lead_id) || "";
              const title = (n && n.title) || (n && n.extra && n.extra.title) || "";
              setTimeout(() => openQuickLeadModal(leadId, title), 250);
            });
          }
        }
        let perm = await pn.checkPermissions();
        if (perm && perm.receive !== "granted") {
          perm = await pn.requestPermissions();
        }
        if (perm && perm.receive === "granted") {
          await pn.register();
        }
      } catch (_e) {}
    }
    initNativeFcmPush();
    setTimeout(initNativeFcmPush, 2000);

    // =========================================================
    // Northstar OS Mobile Dashboards (Goal, Habits, Net Worth)
    // Ultra-light delta sync via public.northstar_state (~5 KB total)
    // =========================================================
    const OS_CACHE_KEY = "northstar_os_state_v1";
    const OS_WM_KEY = "northstar_os_watermark_v1";
    let osState = { goal: null, net_worth: null, habits: null, focus: null, scripts: null };
    let osLastPullAt = 0;
    let osCountdownTimer = null;

    try {
      const cached = JSON.parse(localStorage.getItem(OS_CACHE_KEY) || "{}");
      if (cached && typeof cached === "object") osState = { ...osState, ...cached };
    } catch (_e) {}

    function saveOsCache() {
      try { localStorage.setItem(OS_CACHE_KEY, JSON.stringify(osState)); } catch (_e) {}
    }

    function getJwtUserId(token) {
      const s = getSbSession();
      if (s && s.user && s.user.id) return String(s.user.id);
      try {
        const parts = String(token || "").split(".");
        if (parts.length >= 2) {
          const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
          const obj = JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)));
          if (obj && obj.sub) return String(obj.sub);
        }
      } catch (_e) {}
      return "";
    }

    async function pullOsState(force = false) {
      if (!isHostedRemote) return;
      const now = Date.now();
      if (!force && now - osLastPullAt < 60000) return;
      osLastPullAt = now;
      try {
        const wm = localStorage.getItem(OS_WM_KEY) || "";
        const q = wm
          ? `?select=module,payload,updated_at&updated_at=gt.${encodeURIComponent(wm)}`
          : "?select=module,payload,updated_at";
        const res = await sbFetch(`${SB_URL}/rest/v1/northstar_state${q}`);
        if (!res.ok) return;
        const rows = await res.json();
        if (!Array.isArray(rows) || !rows.length) return;
        let bestWm = wm;
        for (const r of rows) {
          if (r && r.module && r.payload && typeof r.payload === "object") {
            osState[r.module] = r.payload;
          }
          if (r && r.updated_at && String(r.updated_at) > bestWm) bestWm = String(r.updated_at);
        }
        saveOsCache();
        if (bestWm) try { localStorage.setItem(OS_WM_KEY, bestWm); } catch (_e) {}
        renderActiveOsModule();
      } catch (_e) {}
    }

    async function flushPendingOsMods() {
      if (!isHostedRemote || (navigator && navigator.onLine === false)) return;
      const pend = getPendingOsMods();
      if (!pend.length) return;
      for (const mod of pend) {
        if (osState && osState[mod] != null) {
          await pushOsModule(mod, osState[mod]);
        } else {
          markOsPending(mod, false);
        }
      }
    }

    async function pushOsModule(mod, payload) {
      osState[mod] = payload;
      saveOsCache();
      renderActiveOsModule();
      if (!isHostedRemote) return;
      if (navigator && navigator.onLine === false) {
        markOsPending(mod, true);
        return;
      }
      const token = await ensureSbToken(false);
      const uid = getJwtUserId(token);
      if (!uid) {
        markOsPending(mod, true);
        showGlobalToast("OS sync blocked: not signed in", false);
        return;
      }
      try {
        const res = await sbFetch(`${SB_URL}/rest/v1/northstar_state?on_conflict=user_id,module&select=updated_at`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Prefer: "resolution=merge-duplicates,return=representation",
          },
          body: JSON.stringify({
            user_id: uid,
            module: mod,
            payload,
            updated_at: new Date().toISOString(),
          }),
        });
        if (res.ok) {
          const rows = await res.json().catch(() => []);
          const rAt = (Array.isArray(rows) && rows[0] && rows[0].updated_at) ? String(rows[0].updated_at) : "";
          if (rAt) {
            try { localStorage.setItem(OS_WM_KEY, rAt); } catch (_e) {}
          }
          markOsPending(mod, false);
          lastSyncedAt = Date.now();
          updateSyncLabel();
        } else {
          markOsPending(mod, true);
          const errTxt = await res.text().catch(() => "");
          showGlobalToast(`OS push ${res.status}: ${errTxt.slice(0, 60)}`, false);
        }
      } catch (err) {
        markOsPending(mod, true);
        const em = (err && err.message) || String(err || "network");
        showGlobalToast(`OS push error: ${em.slice(0, 60)}`, false);
      }
    }

    function nwVal(x) {
      return Number((x && (x.value !== undefined && x.value !== null ? x.value : x.amount)) || 0);
    }
    function focusSessMin(s) {
      if (!s) return 0;
      if (s.duration_seconds !== undefined && s.duration_seconds !== null) {
        return Math.max(0, Math.round(Number(s.duration_seconds) / 60));
      }
      return Math.max(0, Number(s.minutes || 0));
    }
    function focusSessLabel(s) {
      return String((s && (s.task_name || s.label || "")) || "").trim();
    }
    function fmtUsd(n) {
      const v = Number(n || 0);
      return "$" + Math.round(v).toLocaleString();
    }
    function fmtDmy(iso) {
      const s = String(iso || "").trim().slice(0, 10);
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
    }

    let goalDetailTab = "roadmap"; // "roadmap" | "milestones" | "history"
    let goalSubTab = "overview"; // "overview" | "roadmap"
    const GOAL_PROG_SRC_KEY = "northstar_goal_progress_src_v1";
    let goalProgressSrc = "income"; // "income" | "networth"
    try {
      const savedSrc = localStorage.getItem(GOAL_PROG_SRC_KEY);
      if (savedSrc === "networth" || savedSrc === "income") goalProgressSrc = savedSrc;
    } catch (_e) {}
    function renderGoalModule() {
      const el = document.getElementById("view-goal");
      if (!el) return;
      if (typeof syncOsHeaderGoalButtons === "function") syncOsHeaderGoalButtons();
      const g = osState.goal;
      if (!g) {
        el.innerHTML = `<div class="os-card"><div class="os-eyebrow">Goal Countdown</div><div class="os-empty-hint">No goal synced yet. Run <code>northstar_state.sql</code> in Supabase SQL Editor and reopen your desktop app once to sync.</div></div>`;
        return;
      }
      const targetAmt = Number(g.target_amount || 0);
      const entries = Array.isArray(g.entries) ? g.entries : [];
      const incomeEarned = entries.reduce((sum, e) => sum + Number((e && e.amount) || 0), 0);
      const nwObj = osState.net_worth || {};
      const nwAssets = (Array.isArray(nwObj.assets) ? nwObj.assets : []).reduce((s, x) => s + nwVal(x), 0);
      const nwLiabs = (Array.isArray(nwObj.liabilities) ? nwObj.liabilities : []).reduce((s, x) => s + nwVal(x), 0);
      const netWorthVal = nwAssets - nwLiabs;
      const earned = goalProgressSrc === "networth" ? Math.max(0, netWorthVal) : incomeEarned;
      const remaining = Math.max(0, targetAmt - earned);
      const pct = targetAmt > 0 ? Math.min(100, (earned / targetAmt) * 100) : 0;
      const tDate = String(g.target_date || "");
      const targetMs = tDate ? Date.parse(`${tDate}T23:59:59`) : NaN;
      const diffMs = Number.isNaN(targetMs) ? 0 : Math.max(0, targetMs - Date.now());
      const days = Math.floor(diffMs / 86400000);
      const hrs = Math.floor((diffMs % 86400000) / 3600000);
      const mins = Math.floor((diffMs % 3600000) / 60000);
      const secs = Math.floor((diffMs % 60000) / 1000);
      const dLeft = Math.max(1, Math.ceil(diffMs / 86400000));
      const daily = remaining / dLeft;
      const weekly = daily * 7;
      const monthly = daily * 30.4375;
      const stones = Array.isArray(g.stepping_stones) ? g.stepping_stones : [];

      let nextMarked = false;
      const goalTopTabs = "";

      el.innerHTML = goalSubTab === "overview" ? `${goalTopTabs}
        <div class="os-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span class="os-eyebrow">Time Remaining</span>
            <span id="os-goal-date-pill" style="background:transparent; border:1px solid rgba(255,255,255,0.28); border-radius:999px; padding:4px 10px; display:inline-flex; align-items:center; font-size:0.7rem; font-weight:700; color:#ffffff; font-variant-numeric:tabular-nums;">${esc(fmtDmy(tDate))}</span>
          </div>
          <div style="font-size:1.12rem; font-weight:800; color:var(--text); letter-spacing:-0.015em; cursor:pointer;" data-os-gedit="1">${esc(g.title || "Goal")}</div>
          <div class="os-cd-grid">
            <div class="os-cd-tile"><div class="os-cd-num" id="os-cd-d">${days}</div><div class="os-cd-lbl">DAYS</div></div>
            <div class="os-cd-tile"><div class="os-cd-num" id="os-cd-h">${String(hrs).padStart(2, "0")}</div><div class="os-cd-lbl">HRS</div></div>
            <div class="os-cd-tile"><div class="os-cd-num" id="os-cd-m">${String(mins).padStart(2, "0")}</div><div class="os-cd-lbl">MIN</div></div>
            <div class="os-cd-tile"><div class="os-cd-num" id="os-cd-s">${String(secs).padStart(2, "0")}</div><div class="os-cd-lbl">SEC</div></div>
          </div>
        </div>
        <div class="os-card" style="gap:11px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span class="os-eyebrow">Target Progress</span>
            <div class="os-seg os-seg-2" style="height:26px; padding:2px; align-items:center;">
              <button type="button" class="${goalProgressSrc === "income" ? "active" : ""}" data-os-gsrc="income" style="height:20px; padding:0 9px; font-size:0.66rem; font-weight:600;">Income</button>
              <button type="button" class="${goalProgressSrc === "networth" ? "active" : ""}" data-os-gsrc="networth" style="height:20px; padding:0 9px; font-size:0.66rem; font-weight:600;">Net Worth</button>
            </div>
          </div>
          <div class="os-goal-hero-row">
            <div class="os-goal-ring-wrap">
              <svg class="os-goal-ring-svg" viewBox="0 0 130 130" aria-hidden="true">
                <defs>
                  <linearGradient id="osRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#f5f4f0"/>
                    <stop offset="100%" stop-color="#34d399"/>
                  </linearGradient>
                </defs>
                <circle class="os-goal-ring-track" cx="65" cy="65" r="50" />
                <circle class="os-goal-ring-fill" cx="65" cy="65" r="50" style="stroke-dashoffset:${(314.159 * (1 - Math.min(100, Math.max(0, pct)) / 100)).toFixed(2)};" />
              </svg>
              <div class="os-goal-ring-center">
                <span class="os-goal-ring-pct">${pct.toFixed(1)}%</span>
                <span class="os-goal-ring-sub">${goalProgressSrc === "networth" ? "NET WORTH" : "INCOME"}</span>
              </div>
            </div>
            <div style="min-width:0; flex:1; display:flex; flex-direction:column; gap:3px;">
              <div class="os-eyebrow" style="font-size:0.58rem; letter-spacing:0.08em;">Current ${goalProgressSrc === "networth" ? "Net Worth" : "Income"}</div>
              <div style="font-size:2.05rem; font-weight:800; color:var(--text); font-variant-numeric:tabular-nums; letter-spacing:-0.03em; line-height:1;">${fmtUsd(earned)}</div>
              <div style="font-size:0.76rem; font-weight:500; color:var(--muted); font-variant-numeric:tabular-nums;">of ${fmtUsd(targetAmt)} target</div>
            </div>
          </div>
          <div class="os-bar-track" style="position:relative; height:7px; overflow:hidden; background:rgba(255,255,255,0.065);">
            <div class="os-bar-fill" style="width:${pct.toFixed(1)}%; height:100%; border-radius:999px; transition:width 0.25s ease;"></div>
          </div>
          <div class="os-stat-rail">
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Remaining</div><div class="os-stat-val">${fmtUsd(remaining)}</div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Daily Pace</div><div class="os-stat-val">${fmtUsd(daily)}<span style="font-size:0.72rem; font-weight:600; color:var(--muted);">/d</span></div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Weekly Pace</div><div class="os-stat-val">${fmtUsd(weekly)}<span style="font-size:0.72rem; font-weight:600; color:var(--muted);">/w</span></div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Monthly Pace</div><div class="os-stat-val">${fmtUsd(monthly)}<span style="font-size:0.72rem; font-weight:600; color:var(--muted);">/mo</span></div></div>
          </div>
        </div>
        <div class="os-card" style="gap:9px;">
          <div class="os-eyebrow">Record Progress</div>
          <div class="os-habit-btns">
            <input id="os-inc-amt" class="os-input" type="text" inputmode="decimal" data-comma-num="1" autocomplete="off" placeholder="Amount $" style="flex:1; height:38px;" />
            <button type="button" class="os-btn-solid" id="os-inc-add" style="height:38px;">+ Add Income</button>
          </div>
          <label style="display:flex; align-items:center; gap:8px; font-size:0.74rem; color:var(--muted); cursor:pointer; user-select:none;">
            <input id="os-inc-to-cash" type="checkbox" style="width:15px; height:15px; accent-color:#34d399;" />
            <span>Also add to Cash asset (Net Worth)</span>
          </label>
          <div class="os-hstepper" style="grid-template-columns:repeat(4,1fr);">
            <button type="button" class="os-hstep-btn" data-os-quick-inc="1000">+$1K</button>
            <button type="button" class="os-hstep-btn" data-os-quick-inc="5000">+$5K</button>
            <button type="button" class="os-hstep-btn" data-os-quick-inc="10000">+$10K</button>
            <button type="button" class="os-hstep-btn" data-os-quick-inc="25000">+$25K</button>
          </div>
        </div>` : `${goalTopTabs}
        ${(() => {
          const stonesDone = stones.filter((st) => earned >= Number(st.amount || 0) && Number(st.amount || 0) > 0).length;
          const nextStone = stones.find((st) => earned < Number(st.amount || 0));
          const badgeDefs = [
            { title: "First Spark", pct: 0.001, label: "$1K" },
            { title: "Momentum", pct: 0.01, label: "$10K" },
            { title: "Traction", pct: 0.025, label: "$25K" },
            { title: "Breakout", pct: 0.05, label: "$50K" },
            { title: "Six Figures", pct: 0.1, label: "$100K" },
            { title: "Quarter Club", pct: 0.25, label: "$250K" },
            { title: "Halfway", pct: 0.5, label: "$500K" },
            { title: "Summit", pct: 1.0, label: "$1M" },
          ].map((b) => {
            const need = targetAmt > 0 ? Math.round(targetAmt * b.pct) : 0;
            return { ...b, need, unlocked: targetAmt > 0 && earned >= need };
          });
          const badgesDone = badgeDefs.filter((b) => b.unlocked).length;

          const tabBar = `
            <div class="os-seg" style="grid-template-columns:repeat(2,1fr);">
              <button type="button" class="${goalDetailTab === "roadmap" ? "active" : ""}" data-os-gtab="roadmap" style="font-size:0.78rem; gap:4px; display:inline-flex; align-items:center; justify-content:center;">Steps <span style="font-size:0.64rem; opacity:0.65; font-variant-numeric:tabular-nums;">${stonesDone}/${stones.length}</span></button>
              <button type="button" class="${goalDetailTab === "history" ? "active" : ""}" data-os-gtab="history" style="font-size:0.78rem; gap:4px; display:inline-flex; align-items:center; justify-content:center;">Log <span style="font-size:0.64rem; opacity:0.65; font-variant-numeric:tabular-nums;">${entries.length}</span></button>
            </div>`;

          let paneHtml = "";
          if (goalDetailTab !== "history") {
            let bannerHtml = "";
            if (nextStone) {
              const nsAmt = Number(nextStone.amount || 0);
              const nsPct = nsAmt > 0 ? Math.min(100, (earned / nsAmt) * 100) : 0;
              const nsRem = Math.max(0, nsAmt - earned);
              const nsMs = nextStone.target_date ? Date.parse(`${nextStone.target_date}T23:59:59`) : NaN;
              const nsDays = Number.isNaN(nsMs) ? 0 : Math.max(1, Math.ceil((nsMs - Date.now()) / 86400000));
              const nsPace = nsDays > 0 ? nsRem / nsDays : 0;
              bannerHtml = `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:0 13px 6px;">
                  <span class="os-eyebrow" style="font-size:0.58rem;">Milestones</span>
                  <button type="button" id="os-st-open-btn" style="height:26px; padding:0 11px; border-radius:999px; background:#f5f4f0; border:1px solid #f5f4f0; color:#11110f; font-size:0.68rem; font-weight:700; cursor:pointer;">Manage</button>
                </div>
                <div style="margin:0 13px 10px; padding:12px 13px; border-radius:12px; background:#121210; border:1px solid rgba(255,255,255,0.09); display:flex; flex-direction:column; gap:8px;">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                    <div>
                      <div style="display:flex; align-items:center; gap:6px;">
                        <span class="os-eyebrow" style="font-size:0.55rem;">Next Milestone</span>
                        ${nsDays > 0 ? `<span class="os-next-pill" style="font-size:0.62rem; font-weight:700; color:#fbbf24; background:rgba(251,191,36,0.12); border:1px solid rgba(251,191,36,0.28); padding:1px 6px; border-radius:999px; font-variant-numeric:tabular-nums;">${nsDays}d left</span>` : ""}
                      </div>
                      <div style="font-size:0.94rem; font-weight:800; color:var(--text); margin-top:3px;">${esc(nextStone.title || "")}</div>
                    </div>
                    <div style="text-align:right;">
                      <div style="font-size:0.96rem; font-weight:800; color:var(--text); font-variant-numeric:tabular-nums;">${fmtUsd(nsAmt)}</div>
                      <div style="font-size:0.68rem; color:var(--muted); margin-top:1px;">${nsPct.toFixed(1)}% · ${esc(fmtDmy(nextStone.target_date) || "—")}</div>
                    </div>
                  </div>
                  <div class="os-bar-track" style="height:5px; background:rgba(255,255,255,0.07);"><div class="os-bar-fill" style="width:${nsPct.toFixed(1)}%; transition:width 0.25s ease;"></div></div>
                  <div style="display:flex; justify-content:space-between; font-size:0.7rem; color:var(--muted); font-variant-numeric:tabular-nums;">
                    <span>${fmtUsd(nsRem)} left</span>
                    <span>${nsPace > 0 ? `${fmtUsd(nsPace)}/day pace` : "Reached"}</span>
                  </div>
                </div>`;
            }
            const stonesHtml = stones.length ? stones.map((st, idx) => {
              const amt = Number(st.amount || 0);
              const reached = earned >= amt && amt > 0;
              const isNext = !reached && !nextMarked;
              if (isNext) nextMarked = true;
              const isLast = idx === stones.length - 1;
              const dotBg = reached ? "var(--sage)" : (isNext ? "#fbbf24" : "#181816");
              const dotBorder = reached ? "var(--sage)" : (isNext ? "#fbbf24" : "rgba(255,255,255,0.25)");
              const dotGlow = isNext ? "box-shadow:0 0 0 4px rgba(251,191,36,0.14);" : "";
              return `<div style="display:flex; gap:11px; padding:0 14px; align-items:stretch;">
                <div style="width:18px; display:flex; flex-direction:column; align-items:center; flex-shrink:0;">
                  <div style="width:12px; height:12px; border-radius:999px; background:${dotBg}; border:1.5px solid ${dotBorder}; margin-top:14px; display:flex; align-items:center; justify-content:center; font-size:0.55rem; font-weight:900; color:#0b1912; ${dotGlow}">${reached ? "✓" : ""}</div>
                  ${!isLast ? `<div style="width:1.5px; flex:1; background:${reached ? "rgba(52,211,153,0.45)" : "rgba(255,255,255,0.09)"}; margin-top:3px;"></div>` : ""}
                </div>
                <div style="flex:1; min-width:0; display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px 0 12px; border-bottom:${isLast ? "none" : "1px solid rgba(255,255,255,0.05)"};">
                  <div>
                    <div style="display:flex; align-items:center; gap:6px;"><span class="os-habit-name" style="font-size:0.86rem;">${esc(st.title || "")}</span>${isNext ? `<span class="os-next-pill">NEXT</span>` : ""}${reached ? `<span class="os-next-pill" style="color:var(--sage); border-color:rgba(52,211,153,0.4); background:rgba(52,211,153,0.12);">DONE</span>` : ""}</div>
                    <div class="os-habit-meta" style="margin-top:1px;">${esc(fmtDmy(st.target_date) || "")}</div>
                  </div>
                  <span style="font-size:0.84rem; font-weight:700; color:${reached ? "var(--sage)" : "var(--text)"}; font-variant-numeric:tabular-nums;">${fmtUsd(amt)}</span>
                </div>
              </div>`;
            }).join("") : `<div class="os-empty-hint" style="padding:12px 13px;">No stepping stones set yet.</div>`;
            paneHtml = `${bannerHtml}<div>${stonesHtml}</div>`;
          } else {
            const totalLogged = entries.reduce((s, x) => s + Number((x && x.amount) || 0), 0);
            const histHdr = `<div style="display:flex; justify-content:space-between; align-items:center; padding:0 13px 6px; gap:8px;">
              <div>
                <div class="os-eyebrow">Income Log</div>
                ${entries.length ? `<div style="font-size:0.7rem; color:var(--muted); margin-top:1px; font-variant-numeric:tabular-nums;">${fmtUsd(totalLogged)} total · ${entries.length} ${entries.length === 1 ? "entry" : "entries"}</div>` : ""}
              </div>
              ${entries.length ? `<div style="display:flex; gap:6px;"><button type="button" class="os-chip-btn" id="os-inc-undo" style="height:26px; padding:0 9px; font-size:0.68rem;">Undo Last</button><button type="button" class="os-chip-btn" id="os-inc-clear" style="height:26px; padding:0 9px; font-size:0.68rem; color:#fca5a5; border-color:rgba(248,113,113,0.3);">Clear All</button></div>` : ""}
            </div>`;
            const rev = entries.map((en, idx) => ({ en, idx })).reverse();
            const histRows = rev.length ? rev.map(({ en, idx }) => `
              <div class="os-milestone-row" style="padding:10px 13px;">
                <div style="min-width:0; flex:1;">
                  <div style="display:flex; align-items:center; gap:6px;"><span class="os-habit-name" style="color:var(--sage); font-variant-numeric:tabular-nums; font-size:0.88rem;">+${fmtUsd(en.amount)}</span>${en.added_to_cash ? `<span style="font-size:0.58rem; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:var(--sage); background:rgba(52,211,153,0.12); border:1px solid rgba(52,211,153,0.3); padding:1px 6px; border-radius:999px;">Net Worth</span>` : ""}</div>
                  <div class="os-habit-meta" style="margin-top:1px;">${esc(en.note || "Income")} · ${esc(fmtDmy(String(en.timestamp || en.created_at || "").slice(0, 10)))}</div>
                </div>
                <button type="button" data-os-inc-del="${idx}" aria-label="Delete entry" style="width:26px; height:26px; border-radius:7px; border:none; background:transparent; color:var(--muted); opacity:0.55; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
              </div>`).join("") : `<div class="os-empty-hint" style="padding:12px 13px;">No entries yet. Log income above to start tracking.</div>`;
            paneHtml = `${histHdr}<div>${histRows}</div>`;
          }

          return `<div class="os-card" style="padding:12px 0 4px; gap:10px;"><div style="padding:0 13px;">${tabBar}</div>${paneHtml}</div>`;
        })()}`;
    }

    let habitFilterCat = "All";
    let habitSubTab = "today";
    function parseIsoLocal(iso) {
      const [y, m, d] = String(iso || "").split("-").map(Number);
      return new Date(y || 2026, (m || 1) - 1, d || 1);
    }
    function toIsoLocal(dt) {
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    }
    function shiftIsoDays(iso, delta) {
      const d = parseIsoLocal(iso);
      d.setDate(d.getDate() + delta);
      return toIsoLocal(d);
    }
    function isHabitScheduledOn(h, iso) {
      const cad = String((h && h.cadence) || "daily").toLowerCase();
      const dow = parseIsoLocal(iso).getDay(); // 0=Sun..6=Sat
      if (cad === "weekdays") return dow >= 1 && dow <= 5;
      if (cad === "weekends") return dow === 0 || dow === 6;
      return true;
    }
    function isHabitDoneOn(h, iso) {
      if (!h) return false;
      if (h.habit_type === "count") {
        const target = Math.max(1, Number(h.target_count || 1));
        const dc = h.daily_counts && typeof h.daily_counts === "object" ? h.daily_counts : {};
        return Number(dc[iso] || 0) >= target;
      }
      const cd = Array.isArray(h.completed_dates) ? h.completed_dates : [];
      return cd.includes(iso);
    }
    function isHabitExcusedOn(h, iso) {
      return Array.isArray(h && h.excused_dates) && h.excused_dates.includes(iso);
    }

    function computeHabitStreaks(h, todayIsoStr) {
      let cur = 0;
      let cursor = todayIsoStr;
      for (let i = 0; i < 365; i++) {
        if (!isHabitScheduledOn(h, cursor)) {
          cursor = shiftIsoDays(cursor, -1);
          continue;
        }
        if (isHabitDoneOn(h, cursor)) {
          cur += 1;
          cursor = shiftIsoDays(cursor, -1);
        } else if (isHabitExcusedOn(h, cursor)) {
          cursor = shiftIsoDays(cursor, -1);
        } else if (i === 0) {
          cursor = shiftIsoDays(cursor, -1);
        } else {
          break;
        }
      }
      let best = cur;
      let run = 0;
      for (let i = 364; i >= 0; i--) {
        const iso = shiftIsoDays(todayIsoStr, -i);
        if (!isHabitScheduledOn(h, iso)) continue;
        if (isHabitDoneOn(h, iso)) {
          run += 1;
          if (run > best) best = run;
        } else if (!isHabitExcusedOn(h, iso)) {
          run = 0;
        }
      }
      return { cur, best };
    }

    function renderHabitsModule() {
      if (typeof syncLeadProspectingHabit === "function") syncLeadProspectingHabit(true);
      const el = document.getElementById("view-habits");
      if (!el) return;
      const hObj = osState.habits;
      const list = hObj && Array.isArray(hObj.habits) ? hObj.habits : null;
      if (!list) {
        el.innerHTML = `<div class="os-card"><div class="os-eyebrow">Habits</div><div class="os-empty-hint">No habits synced yet. Run <code>northstar_state.sql</code> in Supabase SQL Editor and reopen your desktop app once to sync.</div></div>`;
        return;
      }
      const activeList = list.filter((h) => h && !h.archived);
      const today = todayIso();
      const cats = ["All"];
      activeList.forEach((h) => {
        const c = String(h.category || "").trim();
        if (c && !cats.includes(c)) cats.push(c);
      });
      if (!cats.includes(habitFilterCat)) habitFilterCat = "All";

      let schedToday = 0;
      let doneToday = 0;
      let partialSumToday = 0;
      let bestStreakAll = 0;
      activeList.forEach((h) => {
        const st = computeHabitStreaks(h, today);
        if (st.best > bestStreakAll) bestStreakAll = st.best;
        if (isHabitScheduledOn(h, today)) {
          schedToday += 1;
          if (h.habit_type === "count") {
            const target = Math.max(1, Number(h.target_count || 1));
            const cur = Number(((h.daily_counts && h.daily_counts[today]) || 0));
            partialSumToday += Math.min(1, Math.max(0, cur / target));
            if (cur >= target) doneToday += 1;
          } else {
            const d = isHabitDoneOn(h, today);
            if (d) { doneToday += 1; partialSumToday += 1; }
          }
        }
      });

      let rate7Num = 0;
      let rate7Den = 0;
      for (let i = 0; i < 7; i++) {
        const iso = shiftIsoDays(today, -i);
        activeList.forEach((h) => {
          if (!isHabitScheduledOn(h, iso)) return;
          rate7Den += 1;
          if (isHabitDoneOn(h, iso)) rate7Num += 1;
        });
      }
      const rate7Pct = rate7Den ? Math.round((rate7Num / rate7Den) * 100) : 0;

      let checkins30 = 0;
      for (let i = 0; i < 30; i++) {
        const iso = shiftIsoDays(today, -i);
        activeList.forEach((h) => {
          if (isHabitDoneOn(h, iso)) checkins30 += 1;
        });
      }

      const filtered = (habitFilterCat === "All"
        ? activeList
        : activeList.filter((h) => String(h.category || "").trim() === habitFilterCat)
      ).slice().sort((a, b) => {
        const sa = isHabitScheduledOn(a, today) ? 0 : 1;
        const sb = isHabitScheduledOn(b, today) ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return 0;
      });

      const capFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
      const catDotCls = (c) => {
        const k = String(c || "").toLowerCase();
        if (k === "work") return "is-work";
        if (k === "health") return "is-health";
        if (k === "focus") return "is-focus";
        return "";
      };

      const rowsHtml = filtered.map((h, idx) => {
        const isCount = h.habit_type === "count";
        const target = Math.max(1, Number(h.target_count || 1));
        const unitTxt = h.unit ? ` ${esc(h.unit)}` : "";
        const dCounts = h.daily_counts && typeof h.daily_counts === "object" ? h.daily_counts : {};
        const cDates = Array.isArray(h.completed_dates) ? h.completed_dates : [];
        const cur = isCount ? Number(dCounts[today] || 0) : (cDates.includes(today) ? 1 : 0);
        const done = isCount ? cur >= target : cur > 0;
        const excused = isHabitExcusedOn(h, today);
        const scheduled = isHabitScheduledOn(h, today);
        const pct = Math.min(100, (cur / target) * 100);
        const st = computeHabitStreaks(h, today);
        const cadTxt = capFirst(String(h.cadence || "daily"));
        const catTxt = String(h.category || "").trim();
        const autoTag = isLeadProspectingHabit(h) ? ` · Auto` : "";
        const bestTxt = st.cur === 0 && st.best > 0 ? ` · Best ${st.best}d` : "";
        const frozenBadge = excused ? `<span style="font-size:0.62rem; font-weight:700; color:#38bdf8; padding:1px 6px; border-radius:999px; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.28);">Frozen</span>` : "";
        const liveStreak = st.cur > 0 ? `<span class="os-hstreak-pill">${st.cur}d</span>` : "";
        const freezeBtn = `<button type="button" data-os-hfreeze="${esc(h.id)}" aria-label="${excused ? "Unfreeze streak" : "Freeze streak for today"}" style="width:26px; height:26px; border-radius:999px; border:1px solid ${excused ? "rgba(56,189,248,0.45)" : "transparent"}; background:${excused ? "rgba(56,189,248,0.14)" : "transparent"}; color:${excused ? "#38bdf8" : "var(--muted)"}; opacity:${excused ? "1" : "0.34"}; font-size:0.78rem; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">❄</button>`;
        const dragGrip = `<span class="os-hdrag-handle" data-os-hdrag="${esc(h.id)}" aria-label="Drag to reorder"><svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor"><circle cx="2.5" cy="2.5" r="1.15"/><circle cx="7.5" cy="2.5" r="1.15"/><circle cx="2.5" cy="7" r="1.15"/><circle cx="7.5" cy="7" r="1.15"/><circle cx="2.5" cy="11.5" r="1.15"/><circle cx="7.5" cy="11.5" r="1.15"/></svg></span><span class="os-hnum" style="min-width:16px; font-size:0.72rem; font-weight:700; color:var(--muted); font-variant-numeric:tabular-nums; text-align:center; flex-shrink:0;">${idx + 1}</span>`;
        const metaRow = `<div class="os-hmeta-row"><span>${esc(catTxt ? `${catTxt} · ${cadTxt}` : cadTxt)}${autoTag}${bestTxt}</span>${frozenBadge}${liveStreak}</div>`;

        if (!scheduled && !done && cur === 0) {
          return `
            <div class="os-hrow is-rest" data-os-hid="${esc(h.id)}">
              ${dragGrip}
              <div style="min-width:0; flex:1; cursor:pointer;" data-os-hedit="${esc(h.id)}">
                <div class="os-habit-name" style="font-size:0.86rem;">${esc(h.name || "Habit")}</div>
                <div class="os-hmeta-row"><span>Rest day · ${esc(cadTxt)}${st.best > 0 ? ` · Best ${st.best}d` : ""}</span></div>
              </div>
              ${isCount
                ? `<button type="button" class="os-hcount-btn" data-os-hset="${esc(h.id)}" style="font-size:0.78rem; color:var(--muted);">Log</button>`
                : `<button type="button" class="os-check-circle" data-os-htog="${esc(h.id)}" aria-label="Log anyway">✓</button>`}
            </div>`;
        }

        return isCount ? `
          <div class="os-hrow ${done ? "is-done" : ""}" data-os-hid="${esc(h.id)}">
            <div class="os-habit-top" style="align-items:center; gap:8px;">
              ${dragGrip}
              <div style="min-width:0; flex:1; cursor:pointer;" data-os-hedit="${esc(h.id)}">
                <div class="os-habit-name">${esc(h.name || "Habit")}</div>
                ${metaRow}
              </div>
              ${freezeBtn}
              <button type="button" class="os-hcount-btn${done ? " is-done" : ""}" data-os-hset="${esc(h.id)}" aria-label="Set count for ${esc(h.name || "Habit")}"><span>${cur}</span><span style="color:var(--muted); font-weight:500; font-size:0.74rem;">/ ${target}${unitTxt}</span></button>
            </div>
            <div class="os-bar-track" style="height:5px; background:rgba(255,255,255,0.06);"><div class="os-bar-fill" style="width:${pct.toFixed(0)}%; transition:width 0.2s ease;"></div></div>
            <div class="os-hstepper">
              <button type="button" class="os-hstep-btn is-minus" data-os-hdec="${esc(h.id)}" aria-label="Decrease">−</button>
              <button type="button" class="os-hstep-btn" data-os-hadd="${esc(h.id)}" data-os-hstep="1">+1</button>
              <button type="button" class="os-hstep-btn" data-os-hadd="${esc(h.id)}" data-os-hstep="5">+5</button>
              <button type="button" class="os-hstep-btn" data-os-hadd="${esc(h.id)}" data-os-hstep="10">+10</button>
            </div>
          </div>` : `
          <div class="os-hrow os-hrow-inline ${done ? "is-done" : ""}" data-os-hid="${esc(h.id)}">
            ${dragGrip}
            <div style="min-width:0; flex:1; cursor:pointer;" data-os-hedit="${esc(h.id)}">
              <div class="os-habit-name">${esc(h.name || "Habit")}</div>
              ${metaRow}
            </div>
            ${freezeBtn}
            <button type="button" class="os-check-circle ${done ? "is-done" : ""}" data-os-htog="${esc(h.id)}" aria-label="${done ? "Undo" : "Mark done"}">✓</button>
          </div>`;
      }).join("");

      const overallPct = schedToday ? Math.round((partialSumToday / schedToday) * 100) : 0;

      // 16-week heatmap (Mon..Sun rows, 16 week columns ending on current week)
      const todayDate = parseIsoLocal(today);
      const todayDowMon0 = (todayDate.getDay() + 6) % 7;
      const thisMondayIso = shiftIsoDays(today, -todayDowMon0);
      const hmStartIso = shiftIsoDays(thisMondayIso, -15 * 7);
      const dowLabels = ["M", "", "W", "", "F", "", "S"];
      let hmCellsHtml = "";
      for (let row = 0; row < 7; row++) {
        hmCellsHtml += `<div class="os-hm-dow">${dowLabels[row]}</div>`;
        for (let col = 0; col < 16; col++) {
          const iso = shiftIsoDays(hmStartIso, col * 7 + row);
          const isFuture = iso > today;
          const isToday = iso === today;
          let lv = "";
          let excCnt = 0;
          if (!isFuture && activeList.length) {
            let sDen = 0;
            let sDone = 0;
            activeList.forEach((h) => {
              if (!isHabitScheduledOn(h, iso)) return;
              sDen += 1;
              if (h.habit_type === "count") {
                const target = Math.max(1, Number(h.target_count || 1));
                const cnt = Number(((h.daily_counts && h.daily_counts[iso]) || 0));
                if (cnt > 0) sDone += Math.min(1, cnt / target);
                else if (isHabitExcusedOn(h, iso)) excCnt += 1;
              } else if (isHabitDoneOn(h, iso)) {
                sDone += 1;
              } else if (isHabitExcusedOn(h, iso)) {
                excCnt += 1;
              }
            });
            if (sDen > 0 && sDone > 0) {
              const r = sDone / sDen;
              lv = r >= 0.99 ? "l4" : r >= 0.66 ? "l3" : r >= 0.33 ? "l2" : "l1";
            }
          }
          const isFrzHm = !isFuture && excCnt > 0 && !lv;
          const hmStyle = isFrzHm ? "background:rgba(56,189,248,0.32); box-shadow:inset 0 0 0 1px rgba(56,189,248,0.55);" : "";
          hmCellsHtml += `<div class="os-hm-cell ${lv}${isToday ? " is-today" : ""}${isFuture ? " is-future" : ""}" style="${hmStyle}" title="${iso}${excCnt ? ` (${excCnt} frozen)` : ""}"></div>`;
        }
      }

      // 7-day checklist (current week Mon..Sun)
      const wkDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      const wkIsos = Array.from({ length: 7 }, (_, i) => shiftIsoDays(thisMondayIso, i));
      const wkHeadHtml = `<div class="os-wk-row is-head"><div style="text-align:left; font-size:0.62rem; font-weight:700; letter-spacing:0.06em;">HABIT</div>${wkIsos.map((iso, i) => {
        const dNum = parseIsoLocal(iso).getDate();
        return `<div class="os-wk-day${iso === today ? " is-today" : ""}"><span>${wkDays[i]}</span><span>${dNum}</span></div>`;
      }).join("")}</div>`;
      const wkRowsHtml = activeList.map((h) => {
        const isCnt = h.habit_type === "count";
        const cells = wkIsos.map((iso) => {
          const done = isHabitDoneOn(h, iso);
          const frozen = !done && isHabitExcusedOn(h, iso);
          const sched = isHabitScheduledOn(h, iso);
          const isToday = iso === today;
          const isFuture = iso > today;
          const cntVal = isCnt ? Number(((h.daily_counts && h.daily_counts[iso]) || 0)) : 0;
          const partial = isCnt && !done && cntVal > 0;
          const cls = `os-wk-box${done ? " is-done" : ""}${!sched && !done && !partial && !frozen ? " is-rest" : ""}${isToday ? " is-today" : ""}${isFuture ? " is-future" : ""}`;
          const pStyle = frozen
            ? "background:rgba(56,189,248,0.16); border-color:rgba(56,189,248,0.45); color:#7dd3fc; font-size:0.68rem;"
            : partial
              ? "background:rgba(52,211,153,0.16); border-color:rgba(52,211,153,0.42); color:var(--sage); font-size:0.62rem; font-variant-numeric:tabular-nums;"
              : "";
          const label = done ? "✓" : (frozen ? "❄" : (partial ? String(cntVal) : (!sched ? "–" : "")));
          return `<button type="button" class="${cls}" style="${pStyle}" data-os-hwk="${esc(h.id)}|${iso}" aria-label="${esc(h.name || "Habit")} ${iso}">${label}</button>`;
        }).join("");
        return `<div class="os-wk-row"><button type="button" class="os-wk-name" data-os-hcal="${esc(h.id)}" style="background:none; border:none; padding:0; text-align:left; cursor:pointer;">${esc(h.name || "Habit")}</button>${cells}</div>`;
      }).join("");

      const todayCardHtml = `
        <div class="os-card" style="padding:0; gap:0; overflow:hidden;">
          <div style="padding:14px 14px 12px; display:flex; flex-direction:column; gap:10px; border-bottom:1px solid rgba(255,255,255,0.065);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span class="os-eyebrow">Today's Check-In</span>
              <span class="os-card-outline-pill" style="background:transparent; border:1px solid rgba(255,255,255,0.28); border-radius:999px; padding:4px 10px; display:inline-flex; align-items:center; font-size:0.7rem; font-weight:700; color:#ffffff; font-variant-numeric:tabular-nums;">${doneToday} / ${schedToday} · ${overallPct}%</span>
            </div>
            <div class="os-bar-track" style="height:7px; background:rgba(255,255,255,0.065);"><div class="os-bar-fill" style="width:${overallPct}%; transition:width 0.2s ease;"></div></div>
            <div class="os-seg" style="width:100%; display:grid; grid-template-columns:repeat(${cats.length},1fr); min-width:0; height:32px; padding:2px; align-items:center;">${cats.map((c) => `<button type="button" class="${habitFilterCat === c ? "active" : ""}" data-os-hcat="${esc(c)}" style="height:26px; padding:0 4px; font-size:0.74rem; white-space:nowrap;">${esc(c)}</button>`).join("")}</div>
          </div>
          <div class="os-habit-list" style="border:none; border-radius:0; background:transparent;">${rowsHtml || `<div class="os-empty-hint" style="padding:14px;">No active habits in this category.</div>`}</div>
        </div>`;

      const statsCardsHtml = `
        <div class="os-card" style="gap:10px;">
          <div class="os-eyebrow">Consistency Overview</div>
          <div class="os-stat-rail is-3">
            <div class="os-stat-rail-cell"><div class="os-eyebrow" style="white-space:nowrap;">Best Streak</div><div class="os-stat-val">${bestStreakAll}d</div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow" style="white-space:nowrap;">7-Day Rate</div><div class="os-stat-val">${rate7Pct}%</div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow" style="white-space:nowrap;">30D Done</div><div class="os-stat-val">${checkins30}</div></div>
          </div>
          <div class="os-hm-wrap">
            <div class="os-hm-top">
              <span class="os-eyebrow" style="font-size:0.58rem;">16-Week Heatmap</span>
              <span class="os-hm-legend"><span class="os-hm-cell" style="width:8px;height:8px;background:rgba(56,189,248,0.32);box-shadow:inset 0 0 0 1px rgba(56,189,248,0.55);margin-right:2px;"></span>Frozen &nbsp;·&nbsp; Less <span class="os-hm-cell" style="width:8px;height:8px;"></span><span class="os-hm-cell l1" style="width:8px;height:8px;"></span><span class="os-hm-cell l2" style="width:8px;height:8px;"></span><span class="os-hm-cell l3" style="width:8px;height:8px;"></span><span class="os-hm-cell l4" style="width:8px;height:8px;"></span> More</span>
            </div>
            <div class="os-hm-grid">${hmCellsHtml}</div>
          </div>
        </div>
        ${activeList.length ? `
        <div class="os-card" style="padding:13px 0 6px; gap:4px;">
          <div style="display:flex; justify-content:space-between; align-items:center; padding:0 13px 4px;">
            <span class="os-eyebrow">7-Day Checklist</span>
          </div>
          <div class="os-wk-table">${wkHeadHtml}${wkRowsHtml}</div>
        </div>` : ""}`;

      el.innerHTML = `${habitSubTab === "stats" ? statsCardsHtml : todayCardHtml}`;
    }

    const NW_ASSET_CATS = ["Cash", "Bank Balances", "Stocks", "Mutual Funds", "Cryptocurrency", "Real Estate", "Business Equity", "Other Investments", "Other Valuable Assets"];
    const NW_LIAB_CATS = ["Credit Card Debt", "Personal Loans", "Education Loans", "Business Loans", "Other Outstanding Debts"];
    let nwAddType = "asset";
    let nwAddCat = "Cash";
    let nwAddDate = todayIso();
    let nwSubTab = "overview"; // "overview" | "history"
    function renderNetWorthModule() {
      const el = document.getElementById("view-networth");
      if (!el) return;
      if (typeof syncOsHeaderGoalButtons === "function") syncOsHeaderGoalButtons();
      const nw = osState.net_worth || { assets: [], liabilities: [], snapshots: [], goal_target: 0 };
      const assets = Array.isArray(nw.assets) ? nw.assets : [];
      const liabs = Array.isArray(nw.liabilities) ? nw.liabilities : [];
      const snaps = Array.isArray(nw.snapshots) ? nw.snapshots : [];
      const totA = assets.reduce((s, x) => s + nwVal(x), 0);
      const totL = liabs.reduce((s, x) => s + nwVal(x), 0);
      const net = totA - totL;
      const goalTarget = Number(nw.goal_target || (osState.goal && osState.goal.target_amount) || 0);
      const pct = goalTarget > 0 ? Math.min(100, (Math.max(0, net) / goalTarget) * 100) : 0;
      const rem = Math.max(0, goalTarget - net);
      const tDate = String((osState.goal && osState.goal.target_date) || "");
      const targetMs = tDate ? Date.parse(`${tDate}T23:59:59`) : NaN;
      const monthsLeft = Number.isNaN(targetMs) ? 0 : Math.max(1, (targetMs - Date.now()) / (86400000 * 30.4375));
      const reqMo = monthsLeft > 0 ? rem / monthsLeft : 0;

      const sortedSnaps = snaps.slice().sort((a, b) => String(a.month_key || "").localeCompare(String(b.month_key || "")));
      const prevSnap = sortedSnaps.length >= 2 ? sortedSnaps[sortedSnaps.length - 2] : null;
      const prevVal = prevSnap ? Number(prevSnap.net_worth || 0) : null;
      const moDiff = prevVal !== null ? net - prevVal : null;
      const moPct = (prevVal !== null && Math.abs(prevVal) > 0) ? (moDiff / Math.abs(prevVal)) * 100 : null;

      const assetCats = {};
      assets.forEach((a) => { const c = a.category || "Other"; assetCats[c] = (assetCats[c] || 0) + nwVal(a); });
      const liabCats = {};
      liabs.forEach((l) => { const c = l.category || "Other"; liabCats[c] = (liabCats[c] || 0) + nwVal(l); });
      const catChoices = nwAddType === "liability" ? NW_LIAB_CATS : NW_ASSET_CATS;
      if (!catChoices.includes(nwAddCat)) nwAddCat = catChoices[0];
      const nowD = new Date();
      const curMoKey = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}`;
      const fmtMoLbl = (mk) => {
        const [y, m] = String(mk || "").split("-").map(Number);
        if (!y || !m) return String(mk || "");
        return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
      };
      const hasCurSnap = snaps.some((s) => s.month_key === curMoKey);

      const nwTopTabs = "";

      el.innerHTML = nwSubTab === "overview" ? `${nwTopTabs}
        <div class="os-card" style="gap:9px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span class="os-eyebrow">Net Worth Position</span>
            <span class="os-card-outline-pill" style="background:transparent; border:1px solid rgba(255,255,255,0.28); border-radius:999px; padding:4px 10px; display:inline-flex; align-items:center; font-size:0.7rem; font-weight:700; color:#ffffff; font-variant-numeric:tabular-nums;">${goalTarget > 0 ? `${pct.toFixed(1)}% of ${fmtUsd(goalTarget)}` : "No goal"}</span>
          </div>
          <div style="display:grid; grid-template-columns:1fr auto 1fr auto 1.15fr; align-items:center; gap:4px; background:#121210; border:1px solid var(--border); border-radius:11px; padding:10px 8px; text-align:center;">
            <div><div class="os-eyebrow" style="font-size:0.54rem;">Assets</div><div style="font-size:0.95rem; font-weight:800; color:var(--sage); font-variant-numeric:tabular-nums;">${fmtUsd(totA)}</div></div>
            <span style="color:var(--muted); font-weight:700;">−</span>
            <div><div class="os-eyebrow" style="font-size:0.54rem;">Liabilities</div><div style="font-size:0.95rem; font-weight:800; color:var(--red); font-variant-numeric:tabular-nums;">${fmtUsd(totL)}</div></div>
            <span style="color:var(--muted); font-weight:700;">=</span>
            <div><div class="os-eyebrow" style="font-size:0.54rem;">Net Worth</div><div style="font-size:1.15rem; font-weight:800; color:var(--text); font-variant-numeric:tabular-nums;">${fmtUsd(net)}</div></div>
          </div>
          ${goalTarget > 0 ? `<div class="os-bar-track" style="height:7px; border-radius:999px; border:none; background:rgba(255,255,255,0.07); overflow:hidden;"><div style="height:100%; width:${pct.toFixed(1)}%; background:var(--sage); border-radius:999px; transition:width 0.25s ease;"></div></div><div style="display:flex; justify-content:space-between; font-size:0.72rem; color:var(--muted); font-variant-numeric:tabular-nums;"><span>${fmtUsd(rem)} left</span><span>${reqMo > 0 ? `${fmtUsd(reqMo)}/mo` : "Goal reached"}</span></div>` : ""}
          <div class="os-stat-rail">
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Previous</div><div class="os-stat-val">${prevVal !== null ? fmtUsd(prevVal) : "—"}</div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Current</div><div class="os-stat-val">${fmtUsd(net)}</div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Mo. Change ($)</div><div class="os-stat-val" style="color:${moDiff === null ? "var(--text)" : moDiff >= 0 ? "var(--sage)" : "var(--red)"};">${moDiff !== null ? `${moDiff >= 0 ? "+" : ""}${fmtUsd(moDiff)}` : "—"}</div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Mo. Change (%)</div><div class="os-stat-val" style="color:${moPct === null ? "var(--text)" : moPct >= 0 ? "var(--sage)" : "var(--red)"};">${moPct !== null ? `${moPct >= 0 ? "+" : ""}${moPct.toFixed(1)}%` : "—"}</div></div>
          </div>
        </div>
        <div class="os-card" style="gap:9px;">
          <div class="os-eyebrow">Add Entry</div>
          <div class="os-seg os-seg-2">
            <button type="button" class="is-asset ${nwAddType === "asset" ? "active" : ""}" data-os-nw-type="asset">Asset</button>
            <button type="button" class="is-liability ${nwAddType === "liability" ? "active" : ""}" data-os-nw-type="liability">Liability</button>
          </div>
          <div style="display:grid; grid-template-columns:1.25fr 0.85fr; gap:8px;">
            <input id="os-nw-name" class="os-input" type="text" placeholder="${nwAddType === "liability" ? "Name (e.g. Visa Card)" : "Name (e.g. Checking)"}" style="height:38px;" />
            <button type="button" id="os-nw-cat-btn" class="os-input" style="height:38px; padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:6px; cursor:pointer; text-align:left; font-size:0.82rem;">
              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(nwAddCat)}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="m6 9 6 6 6-6"/></svg>
            </button>
          </div>
          <div style="display:grid; grid-template-columns:1.25fr 0.85fr; gap:8px;">
            <input id="os-nw-amt" class="os-input" type="text" inputmode="decimal" data-comma-num="1" autocomplete="off" placeholder="Amount $" style="height:38px;" />
            <button type="button" id="os-nw-date-btn" class="os-input" style="height:38px; padding:0 10px; display:flex; align-items:center; justify-content:space-between; gap:6px; cursor:pointer; font-size:0.8rem; color:var(--text);">
              <span id="os-nw-date-lbl">${esc(fmtDmy(nwAddDate || todayIso()))}</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
            </button>
          </div>
          <div style="display:flex; gap:8px; align-items:center;">
            <input id="os-nw-desc" class="os-input" type="text" placeholder="Description (optional)" style="flex:1; height:38px; font-size:0.82rem;" />
            <button type="button" id="os-nw-add-btn" class="os-btn-solid ${nwAddType === "liability" ? "is-liability" : "is-asset"}" style="height:38px; flex-shrink:0;">+ Add ${nwAddType === "liability" ? "Liability" : "Asset"}</button>
          </div>
        </div>
        <div class="os-card" style="padding:14px 0 4px; gap:0;"><div style="display:flex; justify-content:space-between; align-items:baseline; padding:0 14px 10px; border-bottom:1px solid rgba(255,255,255,0.065);"><span class="os-eyebrow">Assets</span><span style="font-size:0.86rem; font-weight:700; color:var(--sage); font-variant-numeric:tabular-nums;">${fmtUsd(totA)}</span></div>${assets.length ? assets.map((a, i) => `<div class="os-milestone-row" data-os-nw-edit="assets:${i}" style="cursor:pointer; gap:10px;"><span style="width:6px; height:6px; border-radius:999px; background:var(--sage); opacity:0.85; flex-shrink:0;"></span><div style="min-width:0; flex:1;"><div class="os-habit-name">${esc(a.name || "Asset")}</div><div class="os-habit-meta">${esc([a.category || "Other", a.updated_at ? fmtDmy(a.updated_at) : "", a.description || ""].filter(Boolean).join(" · "))}</div></div><div style="display:flex; align-items:center; gap:6px; flex-shrink:0;"><span style="font-weight:700; color:var(--sage); font-variant-numeric:tabular-nums; margin-right:2px;">${fmtUsd(nwVal(a))}</span><button type="button" data-os-nw-edit="assets:${i}" aria-label="Edit asset" style="width:26px; height:26px; border-radius:7px; border:none; background:transparent; color:var(--muted); opacity:0.55; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button><button type="button" data-os-nw-del="assets:${i}" aria-label="Delete asset" style="width:26px; height:26px; border-radius:7px; border:none; background:transparent; color:var(--muted); opacity:0.5; font-size:0.95rem; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button></div></div>`).join("") : `<div class="os-empty-hint" style="padding:12px 14px;">No assets added yet.</div>`}</div>
        <div class="os-card" style="padding:14px 0 4px; gap:0;"><div style="display:flex; justify-content:space-between; align-items:baseline; padding:0 14px 10px; border-bottom:1px solid rgba(255,255,255,0.065);"><span class="os-eyebrow">Liabilities</span><span style="font-size:0.86rem; font-weight:700; color:var(--red); font-variant-numeric:tabular-nums;">${fmtUsd(totL)}</span></div>${liabs.length ? liabs.map((l, i) => `<div class="os-milestone-row" data-os-nw-edit="liabilities:${i}" style="cursor:pointer; gap:10px;"><span style="width:6px; height:6px; border-radius:999px; background:var(--red); opacity:0.85; flex-shrink:0;"></span><div style="min-width:0; flex:1;"><div class="os-habit-name">${esc(l.name || "Liability")}</div><div class="os-habit-meta">${esc([l.category || "Other", l.updated_at ? fmtDmy(l.updated_at) : "", l.description || ""].filter(Boolean).join(" · "))}</div></div><div style="display:flex; align-items:center; gap:6px; flex-shrink:0;"><span style="font-weight:700; color:var(--red); font-variant-numeric:tabular-nums; margin-right:2px;">${fmtUsd(nwVal(l))}</span><button type="button" data-os-nw-edit="liabilities:${i}" aria-label="Edit liability" style="width:26px; height:26px; border-radius:7px; border:none; background:transparent; color:var(--muted); opacity:0.55; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button><button type="button" data-os-nw-del="liabilities:${i}" aria-label="Delete liability" style="width:26px; height:26px; border-radius:7px; border:none; background:transparent; color:var(--muted); opacity:0.5; font-size:0.95rem; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button></div></div>`).join("") : `<div class="os-empty-hint" style="padding:12px 14px;">No liabilities added yet.</div>`}</div>` : `${nwTopTabs}
        <div class="os-card" style="gap:8px;">
          <div class="os-eyebrow">Category Breakdown</div>
          <div class="os-stat-grid">
            <div class="os-stat-box"><div class="os-eyebrow" style="margin-bottom:4px;">Assets</div>${Object.entries(assetCats).map(([c, v]) => `<div style="display:flex; justify-content:space-between; font-size:0.75rem; margin-top:2px;"><span style="color:var(--muted);">${esc(c)}</span><span style="color:var(--sage); font-weight:700;">${fmtUsd(v)}</span></div>`).join("") || `<div style="font-size:0.74rem; color:var(--muted);">None yet</div>`}</div>
            <div class="os-stat-box"><div class="os-eyebrow" style="margin-bottom:4px;">Liabilities</div>${Object.entries(liabCats).map(([c, v]) => `<div style="display:flex; justify-content:space-between; font-size:0.75rem; margin-top:2px;"><span style="color:var(--muted);">${esc(c)}</span><span style="color:var(--red); font-weight:700;">${fmtUsd(v)}</span></div>`).join("") || `<div style="font-size:0.74rem; color:var(--muted);">None yet</div>`}</div>
          </div>
        </div>
        <div class="os-card" style="padding:14px 0 4px; gap:0;">
          <div style="display:flex; justify-content:space-between; align-items:center; padding:0 14px 10px; gap:8px; border-bottom:1px solid rgba(255,255,255,0.065);">
            <span class="os-eyebrow">Wealth History</span>
            <button type="button" id="os-nw-snap-btn" style="height:26px; padding:0 11px; border-radius:999px; background:#f5f4f0; border:1px solid #f5f4f0; color:#11110f; font-size:0.68rem; font-weight:700; cursor:pointer;">${hasCurSnap ? "Update" : "+ Record"} ${esc(fmtMoLbl(curMoKey))}</button>
          </div>
          ${(() => {
            if (!sortedSnaps.length) return "";
            const pts = sortedSnaps.slice(-12);
            const W = 310, H = 118, PL = 10, PR = 10, PT = 22, PB = 22;
            const vals = pts.flatMap((s) => [Number(s.net_worth || 0), Number(s.total_assets || 0), Number(s.total_liabilities || 0)]);
            const minV = Math.min(0, ...vals);
            let maxV = Math.max(...vals);
            if (maxV === minV) maxV += 1000;
            const span = Math.max(1, maxV - minV);
            const midV = minV + span / 2;
            const xAt = (i) => pts.length === 1 ? W / 2 : PL + (i / (pts.length - 1)) * (W - PL - PR);
            const yAt = (v) => PT + (1 - (v - minV) / span) * (H - PT - PB);
            const lineFor = (k) => pts.map((s, i) => `${xAt(i).toFixed(1)},${yAt(Number(s[k] || 0)).toFixed(1)}`).join(" ");
            const areaPath = pts.length > 1
              ? `M${xAt(0).toFixed(1)},${yAt(0).toFixed(1)} ${pts.map((s, i) => `L${xAt(i).toFixed(1)},${yAt(Number(s.net_worth || 0)).toFixed(1)}`).join(" ")} L${xAt(pts.length - 1).toFixed(1)},${yAt(0).toFixed(1)} Z`
              : "";
            const dots = (k, col, r = 2.6) => pts.map((s, i) => `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(Number(s[k] || 0)).toFixed(1)}" r="${r}" fill="${col}" stroke="#161614" stroke-width="1.3"/>`).join("");
            const singleGuide = pts.length === 1 ? (() => {
              const cx = xAt(0).toFixed(1);
              const cy = yAt(Number(pts[0].net_worth || 0)).toFixed(1);
              return `<line x1="${cx}" y1="${PT}" x2="${cx}" y2="${H - PB}" stroke="rgba(226,180,104,0.18)" stroke-dasharray="3 3"/><line x1="${PL}" y1="${cy}" x2="${W - PR}" y2="${cy}" stroke="rgba(226,180,104,0.22)" stroke-dasharray="4 4"/><circle cx="${cx}" cy="${cy}" r="8" fill="rgba(226,180,104,0.14)"/><text x="${cx}" y="${Math.max(12, Number(cy) - 11).toFixed(1)}" text-anchor="middle" fill="#e2b468" font-size="10" font-weight="700">${esc(fmtUsd(pts[0].net_worth))}</text>`;
            })() : "";
            const xLbls = pts.length === 1
              ? `<text x="${(W / 2).toFixed(1)}" y="${H - 5}" fill="#8e8d87" font-size="9" text-anchor="middle">${esc(fmtMoLbl(pts[0].month_key || ""))}</text>`
              : `<text x="${PL}" y="${H - 5}" fill="#8e8d87" font-size="9">${esc(fmtMoLbl(pts[0].month_key || ""))}</text><text x="${W - PR}" y="${H - 5}" fill="#8e8d87" font-size="9" text-anchor="end">${esc(fmtMoLbl(pts[pts.length - 1].month_key || ""))}</text>`;
            const cntLbl = `${sortedSnaps.length} ${sortedSnaps.length === 1 ? "snapshot" : "snapshots"}`;
            const hint = pts.length === 1 ? `<div style="text-align:center; font-size:0.66rem; color:var(--muted); margin-top:2px;">Record next month's snapshot to plot your trend line</div>` : "";
            return `<div style="padding:10px 14px 10px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
                <span style="font-size:0.66rem; color:var(--muted);">${esc(cntLbl)}</span>
                <div style="display:flex; gap:10px; font-size:0.64rem; color:var(--muted);">
                  <span style="display:inline-flex; align-items:center; gap:4px;"><span style="width:6px; height:6px; border-radius:999px; background:#e2b468;"></span>Net Worth</span>
                  <span style="display:inline-flex; align-items:center; gap:4px;"><span style="width:6px; height:6px; border-radius:999px; background:#34d399;"></span>Assets</span>
                  <span style="display:inline-flex; align-items:center; gap:4px;"><span style="width:6px; height:6px; border-radius:999px; background:#f87171;"></span>Debt</span>
                </div>
              </div>
              <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
                <defs>
                  <linearGradient id="osNwGoldArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#e2b468" stop-opacity="0.22"/>
                    <stop offset="100%" stop-color="#e2b468" stop-opacity="0"/>
                  </linearGradient>
                </defs>
                <line x1="${PL}" y1="${PT}" x2="${W - PR}" y2="${PT}" stroke="rgba(255,255,255,0.06)"/>
                <line x1="${PL}" y1="${yAt(midV).toFixed(1)}" x2="${W - PR}" y2="${yAt(midV).toFixed(1)}" stroke="rgba(255,255,255,0.045)" stroke-dasharray="2 4"/>
                <line x1="${PL}" y1="${yAt(0).toFixed(1)}" x2="${W - PR}" y2="${yAt(0).toFixed(1)}" stroke="rgba(255,255,255,0.14)" stroke-dasharray="3 3"/>
                ${areaPath ? `<path d="${areaPath}" fill="url(#osNwGoldArea)"/>` : ""}
                ${singleGuide}
                ${pts.length > 1 ? `<polyline fill="none" stroke="rgba(52,211,153,0.75)" stroke-width="1.5" stroke-dasharray="4 4" points="${lineFor("total_assets")}"/>` : ""}
                ${pts.length > 1 ? `<polyline fill="none" stroke="rgba(248,113,113,0.7)" stroke-width="1.4" stroke-dasharray="4 4" points="${lineFor("total_liabilities")}"/>` : ""}
                ${pts.length > 1 ? `<polyline fill="none" stroke="#e2b468" stroke-width="2" points="${lineFor("net_worth")}"/>` : ""}
                ${dots("total_assets", "#34d399", 2.5)}
                ${dots("total_liabilities", "#f87171", 2.5)}
                ${dots("net_worth", "#e2b468", 3.8)}
                ${xLbls}
              </svg>
              ${hint}
            </div>`;
          })()}
          <div style="border-top:1px solid rgba(255,255,255,0.065);">
          ${sortedSnaps.length ? sortedSnaps.slice(-6).reverse().map((sn) => {
            const realIdx = snaps.indexOf(sn);
            return `<div class="os-milestone-row" style="padding:10px 14px;"><div style="min-width:0; flex:1;"><div class="os-habit-name">${esc(fmtMoLbl(sn.month_key || sn.snapshot_date || ""))}</div><div class="os-habit-meta"><span style="color:rgba(52,211,153,0.85);">Assets ${fmtUsd(sn.total_assets)}</span> · <span style="color:rgba(248,113,113,0.82);">Debt ${fmtUsd(sn.total_liabilities)}</span></div>${sn.note ? `<div style="font-size:0.7rem; color:#cfcec8; margin-top:2px;">${esc(sn.note)}</div>` : ""}</div><div style="display:flex; align-items:center; gap:10px;"><span style="font-weight:800; color:var(--text); font-variant-numeric:tabular-nums; font-size:0.9rem;">${fmtUsd(sn.net_worth)}</span>${realIdx >= 0 ? `<button type="button" data-os-nw-del="snapshots:${realIdx}" aria-label="Delete snapshot" style="width:28px; height:28px; border-radius:8px; border:1px solid rgba(255,255,255,0.08); background:transparent; color:var(--muted); font-size:0.95rem; line-height:1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>` : ""}</div></div>`;
          }).join("") : `<div class="os-empty-hint" style="padding:12px 14px;">No snapshots yet.</div>`}
          </div>
        </div>`;
    }

    const FOCUS_CATS = ["Work", "Outreach", "Design", "Learning", "Health", "Admin", "Other"];
    const FOCUS_QUICK_STARTS = [
      { label: "Outreach", cat: "Outreach", min: 30 },
      { label: "Deep Work", cat: "Work", min: 45 },
      { label: "Design", cat: "Design", min: 60 },
    ];
    let focusKind = "timer"; // "timer" | "stopwatch"
    let focusSubTab = "timer"; // "timer" | "stats"
    let focusPresetMin = 25;
    let focusRemainSec = 25 * 60;
    let focusElapsedSec = 0;
    let focusRunning = false;
    let focusAnchorMs = 0;
    let focusTickId = null;
    let focusTaskLabel = "";
    let focusCategory = "Work";
    function parseCommaNum(v) {
      return Number(String(v || "").replace(/,/g, "").trim());
    }
    function fmtCommaInput(v) {
      const clean = String(v || "").replace(/[^\d.]/g, "");
      if (!clean) return "";
      const parts = clean.split(".");
      const intPart = parts[0].replace(/^0+(?=\d)/, "");
      const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      return parts.length > 1 ? `${formattedInt}.${parts[1].slice(0, 2)}` : formattedInt;
    }
    document.addEventListener("input", (e) => {
      const inp = e.target;
      if (!inp || !inp.hasAttribute || !inp.hasAttribute("data-comma-num")) return;
      const raw = String(inp.value || "");
      const caret = typeof inp.selectionStart === "number" ? inp.selectionStart : raw.length;
      const digitsBefore = raw.slice(0, caret).replace(/[^\d.]/g, "").length;
      const formatted = fmtCommaInput(raw);
      if (formatted === raw) return;
      inp.value = formatted;
      let pos = 0;
      let seen = 0;
      while (pos < formatted.length && seen < digitsBefore) {
        if (/[\d.]/.test(formatted[pos])) seen += 1;
        pos += 1;
      }
      try { inp.setSelectionRange(pos, pos); } catch (_err) {}
    }, true);

    let osNumModalCb = null;
    let osNumModalOpts = {};

    function updateOsNumPreview() {
      const inp = document.getElementById("os-num-input");
      const prev = document.getElementById("os-num-preview");
      const clr = document.getElementById("os-num-clear");
      const presetsEl = document.getElementById("os-num-presets");
      if (!inp) return;
      const raw = String(inp.value || "").replace(/,/g, "").trim();
      const num = Number(raw);
      if (clr) clr.style.visibility = raw ? "visible" : "hidden";
      if (prev) {
        if (!raw || !Number.isFinite(num)) {
          prev.textContent = osNumModalOpts.rangeText || "";
        } else if (osNumModalOpts.prefix === "$") {
          prev.textContent = `Target: $${Math.round(num).toLocaleString("en-US")}`;
        } else if (osNumModalOpts.suffix === "min") {
          const m = Math.round(num);
          prev.textContent = m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim() : `${m} minutes`;
        } else {
          prev.textContent = osNumModalOpts.rangeText || "";
        }
      }
      if (presetsEl) {
        presetsEl.querySelectorAll("[data-os-num-preset]").forEach((b) => {
          b.classList.toggle("active", raw !== "" && Number(b.getAttribute("data-os-num-preset")) === Math.round(num));
        });
      }
    }

    function openOsNumModal(title, initialVal, minVal, maxVal, cb, opts) {
      const bd = document.getElementById("os-num-backdrop");
      const tEl = document.getElementById("os-num-title");
      const subEl = document.getElementById("os-num-sub");
      const preEl = document.getElementById("os-num-prefix");
      const sufEl = document.getElementById("os-num-suffix");
      const presetsEl = document.getElementById("os-num-presets");
      const inp = document.getElementById("os-num-input");
      if (!bd || !inp) return;
      const o = opts || {};
      osNumModalOpts = {
        prefix: o.prefix || "",
        suffix: o.suffix || "",
        rangeText: o.hint || "",
      };
      if (tEl) tEl.textContent = title;
      if (subEl) {
        subEl.textContent = o.subtitle || "";
        subEl.style.display = o.subtitle ? "block" : "none";
      }
      if (preEl) {
        preEl.textContent = o.prefix || "";
        preEl.classList.toggle("hidden", !o.prefix);
      }
      if (sufEl) {
        sufEl.textContent = o.suffix || "";
        sufEl.classList.toggle("hidden", !o.suffix);
      }
      if (presetsEl) {
        const list = Array.isArray(o.presets) ? o.presets : [];
        if (list.length) {
          presetsEl.innerHTML = list.map((p) => `<button type="button" class="os-num-preset-btn" data-os-num-preset="${p.value}">${esc(p.label)}</button>`).join("");
          presetsEl.classList.remove("hidden");
        } else {
          presetsEl.innerHTML = "";
          presetsEl.classList.add("hidden");
        }
      }
      inp.min = String(minVal);
      inp.max = String(maxVal);
      inp.value = fmtCommaInput(String(initialVal));
      osNumModalCb = (raw) => {
        const n = Math.round(parseCommaNum(raw));
        if (Number.isFinite(n) && n >= minVal && n <= maxVal) cb(n);
      };
      updateOsNumPreview();
      bd.classList.remove("hidden");
    }
    function closeOsNumModal() {
      const bd = document.getElementById("os-num-backdrop");
      if (bd) bd.classList.add("hidden");
      osNumModalCb = null;
    }
    document.getElementById("os-num-cancel")?.addEventListener("click", closeOsNumModal);
    document.getElementById("os-num-clear")?.addEventListener("click", () => {
      const inp = document.getElementById("os-num-input");
      if (inp) { inp.value = ""; inp.focus(); updateOsNumPreview(); }
    });
    document.getElementById("os-num-presets")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-os-num-preset]");
      if (!btn) return;
      const inp = document.getElementById("os-num-input");
      if (inp) {
        inp.value = fmtCommaInput(btn.getAttribute("data-os-num-preset") || "");
        updateOsNumPreview();
      }
    });
    document.getElementById("os-num-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-num-backdrop") closeOsNumModal();
    });
    document.getElementById("os-num-ok")?.addEventListener("click", () => {
      const inp = document.getElementById("os-num-input");
      const cb = osNumModalCb;
      const v = inp ? inp.value : "";
      closeOsNumModal();
      if (cb) cb(v);
    });
    document.getElementById("os-num-input")?.addEventListener("input", updateOsNumPreview);
    document.getElementById("os-num-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("os-num-ok")?.click();
      } else if (e.key === "Escape") {
        closeOsNumModal();
      }
    });

    let osPickModalCb = null;
    let osPickAnchorEl = null;
    function openOsPickModal(anchorEl, options, currentVal, cb) {
      const bd = document.getElementById("os-pick-backdrop");
      const menu = document.getElementById("os-pick-menu");
      if (!bd || !menu || !anchorEl) return;
      if (!bd.classList.contains("hidden") && osPickAnchorEl === anchorEl) {
        closeOsPickModal();
        return;
      }
      osPickModalCb = cb;
      osPickAnchorEl = anchorEl;
      const hasClear = options.length > 0 && options[options.length - 1] === "Clear";
      const mainOpts = hasClear ? options.slice(0, -1) : options;
      menu.innerHTML = mainOpts.map((opt) => {
        const active = opt === currentVal;
        return `<button type="button" class="dropdown-opt ${active ? "active" : ""}" data-os-pick-val="${esc(opt)}" style="width:100%; border-radius:8px; padding:9px 11px; font-size:0.84rem; display:flex; align-items:center; justify-content:space-between; gap:8px;"><span>${esc(opt)}</span><span class="dropdown-check">${active ? "✓" : ""}</span></button>`;
      }).join("") + (hasClear ? `<div class="os-pick-clear-wrap"><button type="button" class="os-pick-clear-btn" data-os-pick-val="Clear">Clear</button></div>` : "");
      bd.classList.remove("hidden");
      menu.scrollTop = 0;
      if (typeof syncBodyScrollLock === "function") syncBodyScrollLock();
      const rect = anchorEl.getBoundingClientRect();
      menu.style.width = "max-content";
      menu.style.minWidth = "118px";
      menu.style.maxWidth = `${Math.min(210, window.innerWidth - 20)}px`;
      let left = rect.left;
      const mw = menu.offsetWidth || 132;
      if (left + mw > window.innerWidth - 10) {
        left = Math.max(10, rect.right - mw);
      }
      if (left + mw > window.innerWidth - 10) {
        left = Math.max(10, window.innerWidth - mw - 10);
      }
      menu.style.left = `${Math.round(left)}px`;
      const estH = Math.min(240, options.length * 38 + 12);
      const spaceBelow = window.innerHeight - rect.bottom - 76;
      if (spaceBelow >= estH || rect.top < estH) {
        menu.style.top = `${rect.bottom + 6}px`;
        menu.style.bottom = "auto";
      } else {
        menu.style.top = "auto";
        menu.style.bottom = `${window.innerHeight - rect.top + 6}px`;
      }
    }
    function closeOsPickModal() {
      const bd = document.getElementById("os-pick-backdrop");
      if (bd) bd.classList.add("hidden");
      if (typeof syncBodyScrollLock === "function") syncBodyScrollLock();
      osPickModalCb = null;
      osPickAnchorEl = null;
    }
    document.getElementById("os-pick-backdrop")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-os-pick-val]");
      if (btn) {
        const val = btn.getAttribute("data-os-pick-val");
        const cb = osPickModalCb;
        closeOsPickModal();
        if (cb && val !== null) cb(val);
        return;
      }
      if (e.target && e.target.id === "os-pick-backdrop") closeOsPickModal();
    });
    let osPickTouchY = 0;
    document.getElementById("os-pick-backdrop")?.addEventListener("touchstart", (e) => {
      if (e.touches && e.touches.length) osPickTouchY = e.touches[0].clientY;
    }, { passive: true });
    document.getElementById("os-pick-backdrop")?.addEventListener("touchmove", (e) => {
      const menu = e.target.closest("#os-pick-menu");
      if (!menu) { e.preventDefault(); e.stopPropagation(); return; }
      if (menu.scrollHeight <= menu.clientHeight + 1) { e.preventDefault(); e.stopPropagation(); return; }
      const curY = (e.touches && e.touches.length) ? e.touches[0].clientY : osPickTouchY;
      const dy = curY - osPickTouchY;
      osPickTouchY = curY;
      const atTop = menu.scrollTop <= 1 && dy > 0;
      const atBot = menu.scrollTop + menu.clientHeight >= menu.scrollHeight - 2 && dy < 0;
      if (atTop || atBot) e.preventDefault();
      e.stopPropagation();
    }, { passive: false });
    {
      const nm = document.getElementById("niche-menu");
      let nmTouchY = 0;
      if (nm) {
        nm.addEventListener("touchstart", (e) => {
          if (e.touches && e.touches.length) nmTouchY = e.touches[0].clientY;
        }, { passive: true });
        nm.addEventListener("touchmove", (e) => {
          if (nm.scrollHeight <= nm.clientHeight + 1) { e.preventDefault(); e.stopPropagation(); return; }
          const curY = (e.touches && e.touches.length) ? e.touches[0].clientY : nmTouchY;
          const dy = curY - nmTouchY;
          nmTouchY = curY;
          const atTop = nm.scrollTop <= 1 && dy > 0;
          const atBot = nm.scrollTop + nm.clientHeight >= nm.scrollHeight - 2 && dy < 0;
          if (atTop || atBot) e.preventDefault();
          e.stopPropagation();
        }, { passive: false });
      }
    }
    window.addEventListener("scroll", () => {
      if (!bodyScrollLocked && osPickAnchorEl) closeOsPickModal();
    }, { passive: true });

    let bodyScrollLocked = false;
    let bodyLockedScrollY = 0;
    function syncBodyScrollLock() {
      const anyOpen = Boolean(document.querySelector(
        "#os-pick-backdrop:not(.hidden), .notif-lead-backdrop:not(.hidden), .row-sheet-backdrop:not(.hidden)"
      ));
      if (anyOpen !== bodyScrollLocked) {
        bodyScrollLocked = anyOpen;
        document.documentElement.classList.toggle("modal-scroll-locked", anyOpen);
      }
    }
    const scrollLockObserver = new MutationObserver(syncBodyScrollLock);
    document.querySelectorAll("#os-pick-backdrop, .notif-lead-backdrop, .row-sheet-backdrop").forEach((el) => {
      scrollLockObserver.observe(el, { attributes: true, attributeFilter: ["class"] });
    });

    function fmtClockSmart(sec) {
      const s = Math.max(0, Math.floor(sec));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
      return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    }
    function fmtDurationShort(totalMin) {
      const m = Math.max(0, Math.round(Number(totalMin || 0)));
      if (m <= 0) return "0m";
      const h = Math.floor(m / 60);
      const rem = m % 60;
      if (h > 0 && rem > 0) return `${h}h ${rem}m`;
      if (h > 0) return `${h}h`;
      return `${m}m`;
    }
    function getFocusStats() {
      const f = osState.focus || { daily_goal_minutes: 120, sessions: [] };
      const today = todayIso();
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 6);
      const weekCut = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, "0")}-${String(weekAgo.getDate()).padStart(2, "0")}`;
      const sessions = Array.isArray(f.sessions) ? f.sessions : [];
      let todayMin = 0;
      let weekMin = 0;
      const byCat = {};
      for (const s of sessions) {
        const d = String((s && (s.date || s.created_at || ""))).slice(0, 10);
        const mins = focusSessMin(s);
        if (d === today) todayMin += mins;
        if (d >= weekCut && d <= today) {
          weekMin += mins;
          const cat = String((s && s.category) || "Work").trim() || "Work";
          byCat[cat] = (byCat[cat] || 0) + mins;
        }
      }
      return { todayMin, weekMin, count: sessions.length, byCat, goalMin: Math.max(5, Number(f.daily_goal_minutes || 120)), sessions };
    }
    async function logFocusSession(mins, label = "", category = "") {
      if (!(mins > 0)) return;
      const base = osState.focus && typeof osState.focus === "object"
        ? JSON.parse(JSON.stringify(osState.focus))
        : { daily_goal_minutes: 120, sessions: [] };
      if (!Array.isArray(base.sessions)) base.sessions = [];
      const cleanLabel = String(label || focusTaskLabel || "").trim();
      const cleanCat = String(category || focusCategory || "Work").trim() || "Work";
      base.sessions.push({
        id: `f_${Date.now().toString(36)}`,
        task_name: cleanLabel || cleanCat,
        category: cleanCat,
        mode: focusKind || "timer",
        duration_seconds: Math.round(mins * 60),
        date: todayIso(),
        created_at: new Date().toISOString().slice(0, 19),
      });
      await pushOsModule("focus", base);
      showGlobalToast(`Logged ${fmtDurationShort(mins)} · ${cleanCat}`, false);
    }
    const THEME_PREF_KEY = "northstar_theme_v1";
    function getThemePref() {
      try { return localStorage.getItem(THEME_PREF_KEY) === "light" ? "light" : "dark"; } catch (_e) { return "dark"; }
    }
    function applyThemePref(mode) {
      const isLight = mode === "light";
      document.documentElement.classList.toggle("theme-light", isLight);
      const tc = document.querySelector('meta[name="theme-color"]');
      if (tc) tc.setAttribute("content", isLight ? "#f4f3ef" : "#111110");
      try {
        const sb = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar;
        if (sb) {
          if (sb.setBackgroundColor) sb.setBackgroundColor({ color: isLight ? "#f4f3ef" : "#111110" });
          if (sb.setStyle) sb.setStyle({ style: isLight ? "LIGHT" : "DARK" });
        }
      } catch (_e) {}
      document.querySelectorAll("#settings-theme-seg [data-os-theme]").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-os-theme") === (isLight ? "light" : "dark"));
      });
    }
    document.getElementById("settings-theme-seg")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-os-theme]");
      if (!btn) return;
      const mode = btn.getAttribute("data-os-theme") === "light" ? "light" : "dark";
      try { localStorage.setItem(THEME_PREF_KEY, mode); } catch (_e) {}
      applyThemePref(mode);
      showGlobalToast(mode === "light" ? "Light mode enabled" : "Dark mode enabled", false);
    });
    applyThemePref(getThemePref());

    const CHIME_PREF_KEY = "northstar_focus_chime_v1";
    function isFocusChimeEnabled() {
      try { return localStorage.getItem(CHIME_PREF_KEY) !== "0"; } catch (_e) { return true; }
    }
    function refreshChimeToggleUI() {
      const btn = document.getElementById("os-chime-toggle");
      if (!btn) return;
      const on = isFocusChimeEnabled();
      btn.textContent = on ? "On" : "Off";
      btn.style.background = on ? "rgba(52,211,153,0.14)" : "";
      btn.style.borderColor = on ? "rgba(52,211,153,0.4)" : "";
      btn.style.color = on ? "var(--sage)" : "";
    }
    document.getElementById("os-chime-toggle")?.addEventListener("click", () => {
      const next = !isFocusChimeEnabled();
      try { localStorage.setItem(CHIME_PREF_KEY, next ? "1" : "0"); } catch (_e) {}
      refreshChimeToggleUI();
      showGlobalToast(next ? "Focus chime enabled" : "Focus chime muted", false);
    });
    refreshChimeToggleUI();

    document.getElementById("btn-settings-sync-all")?.addEventListener("click", async () => {
      const b = document.getElementById("btn-settings-sync-all");
      if (b) { b.disabled = true; b.textContent = "Syncing all…"; }
      try {
        if (typeof getOfflineQueue === "function" && getOfflineQueue().length && typeof syncOfflineQueue === "function") {
          await syncOfflineQueue(false);
        }
        if (typeof fetchLeads === "function") await fetchLeads(true);
        if (typeof pullOsState === "function") await pullOsState(true);
        lastSyncedAt = Date.now();
        updateSyncLabel();
        showGlobalToast("All dashboards synced", false);
      } catch (_e) {
        showGlobalToast("Sync failed — check connection", false);
      } finally {
        if (b) { b.disabled = false; b.textContent = "Sync All Dashboards Now"; }
      }
    });

    const restoreBtn = document.getElementById("btn-settings-restore-json");
    const restoreFile = document.getElementById("settings-restore-file");
    if (restoreBtn && restoreFile) {
      restoreBtn.addEventListener("click", () => restoreFile.click());
      restoreFile.addEventListener("change", async (e) => {
        const f = e.target && e.target.files && e.target.files[0];
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          let restored = 0;
          if (parsed && parsed.os_state && typeof parsed.os_state === "object") {
            for (const mod of ["goal", "habits", "net_worth", "focus"]) {
              if (parsed.os_state[mod] && typeof parsed.os_state[mod] === "object") {
                if (typeof pushOsModule === "function") await pushOsModule(mod, parsed.os_state[mod]);
                restored += 1;
              }
            }
          }
          if (parsed && parsed.preferences && parsed.preferences.default_view) {
            try { localStorage.setItem(DEFAULT_VIEW_KEY, String(parsed.preferences.default_view)); } catch (_e) {}
            if (typeof refreshDefaultViewUI === "function") refreshDefaultViewUI();
          }
          showGlobalToast(restored > 0 ? `Restored ${restored} OS modules` : "Backup loaded (no OS data found)", false);
        } catch (_err) {
          showGlobalToast("Invalid backup JSON file", false);
        } finally {
          restoreFile.value = "";
        }
      });
    }

    function playFocusChime() {
      if (!isFocusChimeEnabled()) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + i * 0.14);
          gain.gain.setValueAtTime(0.001, now + i * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.14 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.55);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.14);
          osc.stop(now + i * 0.14 + 0.58);
        });
      } catch (_e) {}
    }
    const OVERLAY_PREF_KEY = "northstar_overlay_enabled_v1";
    let lastOverlayPushSec = -1;
    let overlayGraceUntil = 0;
    function setOverlayToggleVisual(on) {
      const btn = document.getElementById("os-overlay-toggle");
      if (!btn) return;
      btn.textContent = on ? "On" : "Off";
      btn.classList.toggle("is-on", on);
      btn.style.background = on ? "rgba(52,211,153,0.14)" : "";
      btn.style.borderColor = on ? "rgba(52,211,153,0.4)" : "";
      btn.style.color = on ? "var(--sage)" : "";
    }
    function isOverlayEnabled() {
      const ov = window.NorthstarOverlay;
      if (ov && typeof ov.isRunning === "function" && Date.now() > overlayGraceUntil) {
        const alive = !!ov.isRunning();
        try { localStorage.setItem(OVERLAY_PREF_KEY, alive ? "1" : "0"); } catch (_e) {}
        return alive;
      }
      try { return localStorage.getItem(OVERLAY_PREF_KEY) === "1"; } catch (_e) { return false; }
    }
    function renderOverlayToggleUi() {
      const on = isOverlayEnabled() && !!(window.NorthstarOverlay && window.NorthstarOverlay.hasPermission());
      setOverlayToggleVisual(on);
    }
    window.renderOverlayToggleUi = renderOverlayToggleUi;
    renderOverlayToggleUi();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) renderOverlayToggleUi();
    });
    setInterval(() => {
      if (!document.hidden && typeof currentMobileTab !== "undefined" && currentMobileTab === "settings") {
        renderOverlayToggleUi();
      }
    }, 1000);
    document.getElementById("os-overlay-toggle")?.addEventListener("click", () => {
      if (!window.NorthstarOverlay) {
        showGlobalToast("Install the latest APK to enable Floating Bubble", true);
        return;
      }
      if (!window.NorthstarOverlay.hasPermission()) {
        showGlobalToast("Enable 'Display over other apps' in Settings", false);
        window.NorthstarOverlay.requestPermission();
        return;
      }
      const nextOn = !isOverlayEnabled();
      overlayGraceUntil = Date.now() + 900;
      try { localStorage.setItem(OVERLAY_PREF_KEY, nextOn ? "1" : "0"); } catch (_e) {}
      if (nextOn) {
        const lbl = focusRunning ? fmtClockSmart(focusKind === "stopwatch" ? focusElapsedSec : focusRemainSec) : "✦";
        window.NorthstarOverlay.show(lbl);
        showGlobalToast("Floating bubble on (long-press to close)", false);
      } else {
        window.NorthstarOverlay.hide();
        showGlobalToast("Floating bubble off", false);
      }
      setOverlayToggleVisual(nextOn);
    });

    function updateFocusLivePill() {
      const pill = document.getElementById("os-focus-live-pill");
      const txt = document.getElementById("os-focus-live-txt");
      if (!pill || !txt) return;
      const sec = focusKind === "stopwatch" ? focusElapsedSec : focusRemainSec;
      const show = focusRunning && currentMobileTab !== "focus" && currentMobileTab !== "settings" && currentMobileTab !== "lead_detail";
      pill.classList.toggle("hidden", !show);
      if (show) {
        txt.textContent = `Focus · ${fmtClockSmart(sec)}`;
      }
      if (window.NorthstarOverlay && isOverlayEnabled() && window.NorthstarOverlay.hasPermission() && sec !== lastOverlayPushSec) {
        lastOverlayPushSec = sec;
        try { window.NorthstarOverlay.show(focusRunning ? fmtClockSmart(sec) : "✦"); } catch (_e) {}
      }
    }
    const FOCUS_RUNTIME_KEY = "northstar_focus_runtime_v1";
    const FOCUS_DONE_NOTIF_ID = 99001;

    function saveFocusRuntimeState() {
      try {
        localStorage.setItem(FOCUS_RUNTIME_KEY, JSON.stringify({
          running: focusRunning,
          kind: focusKind,
          anchorMs: focusAnchorMs,
          elapsedSec: focusElapsedSec,
          remainSec: focusRemainSec,
          presetMin: focusPresetMin,
          label: focusTaskLabel,
          category: focusCategory,
        }));
      } catch (_e) {}
    }

    function syncFocusNativeNotifications() {
      const lbl = (focusTaskLabel || focusCategory || "Focus").trim();
      const ov = window.NorthstarOverlay;
      if (ov && typeof ov.startTimerNotification === "function" && typeof ov.stopTimerNotification === "function") {
        try {
          if (focusRunning && focusAnchorMs) {
            ov.startTimerNotification(`Focus · ${lbl}`, focusKind, Math.round(focusAnchorMs));
          } else {
            ov.stopTimerNotification();
          }
        } catch (_e) {}
      }
      const ln = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (ln) {
        try {
          ln.cancel({ notifications: [{ id: FOCUS_DONE_NOTIF_ID }] }).catch(() => {});
          if (focusRunning && focusKind === "timer" && focusAnchorMs > Date.now() + 1000) {
            ln.schedule({
              notifications: [{
                id: FOCUS_DONE_NOTIF_ID,
                title: "Focus Session Complete",
                body: `${lbl} (${focusPresetMin}m) finished`,
                schedule: { at: new Date(focusAnchorMs), allowWhileIdle: true },
              }],
            }).catch(() => {});
          }
        } catch (_e) {}
      }
    }

    function applyPendingNativeFocusAction() {
      const ov = window.NorthstarOverlay;
      if (!ov || typeof ov.consumePendingFocusAction !== "function") return;
      let raw = "";
      try { raw = String(ov.consumePendingFocusAction() || ""); } catch (_e) {}
      if (!raw) return;
      let p = null;
      try { p = JSON.parse(raw); } catch (_e) {}
      if (!p || !p.action) return;
      const act = String(p.action);
      if (p.kind === "stopwatch" || p.kind === "timer") focusKind = p.kind;
      if (act === "pause") {
        if (focusTickId) { clearInterval(focusTickId); focusTickId = null; }
        focusRunning = false;
        focusAnchorMs = 0;
        const sec = Math.max(0, Number(p.frozenSec) || 0);
        if (focusKind === "stopwatch") focusElapsedSec = sec;
        else focusRemainSec = sec;
        saveFocusRuntimeState();
        updateFocusLivePill();
        if (currentMobileTab === "focus" && typeof renderFocusModule === "function") renderFocusModule();
      } else if (act === "resume") {
        const am = Number(p.anchorMs) || 0;
        focusAnchorMs = am > 0 ? am : (focusKind === "stopwatch" ? Date.now() - focusElapsedSec * 1000 : Date.now() + focusRemainSec * 1000);
        if (focusKind === "stopwatch") focusElapsedSec = Math.max(0, Math.floor((Date.now() - focusAnchorMs) / 1000));
        else focusRemainSec = Math.max(0, Math.floor((focusAnchorMs - Date.now()) / 1000));
        focusRunning = true;
        if (focusTickId) clearInterval(focusTickId);
        focusTickId = setInterval(tickFocusTimer, 500);
        saveFocusRuntimeState();
        updateFocusLivePill();
        if (currentMobileTab === "focus" && typeof renderFocusModule === "function") renderFocusModule();
      } else if (act === "reset") {
        if (focusTickId) { clearInterval(focusTickId); focusTickId = null; }
        focusRunning = false;
        focusAnchorMs = 0;
        if (focusKind === "stopwatch") focusElapsedSec = 0;
        else focusRemainSec = focusPresetMin * 60;
        saveFocusRuntimeState();
        syncFocusNativeNotifications();
        updateFocusLivePill();
        if (currentMobileTab === "focus" && typeof renderFocusModule === "function") renderFocusModule();
      }
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) applyPendingNativeFocusAction();
    });
    setTimeout(applyPendingNativeFocusAction, 350);
    setInterval(() => {
      if (!document.hidden) applyPendingNativeFocusAction();
    }, 1000);

    function stopFocusInterval() {
      focusRunning = false;
      focusAnchorMs = 0;
      if (focusTickId) { clearInterval(focusTickId); focusTickId = null; }
      saveFocusRuntimeState();
      syncFocusNativeNotifications();
      updateFocusLivePill();
    }
    function tickFocusTimer() {
      if (typeof applyPendingNativeFocusAction === "function") applyPendingNativeFocusAction();
      if (!focusRunning || !focusAnchorMs) return;
      const cEl = document.getElementById("os-focus-clock");
      const rEl = document.getElementById("os-focus-ring");
      if (focusKind === "stopwatch") {
        focusElapsedSec = Math.max(0, Math.floor((Date.now() - focusAnchorMs) / 1000));
        if (cEl) cEl.textContent = fmtClockSmart(focusElapsedSec);
        if (rEl) {
          const p = (focusElapsedSec % 3600) / 3600;
          rEl.setAttribute("stroke-dashoffset", (565.49 * (1 - p)).toFixed(2));
        }
        updateFocusLivePill();
        return;
      }
      focusRemainSec = Math.max(0, Math.floor((focusAnchorMs - Date.now()) / 1000));
      if (cEl) cEl.textContent = fmtClockSmart(focusRemainSec);
      if (rEl && focusPresetMin > 0) {
        const p = Math.max(0, Math.min(1, (focusPresetMin * 60 - focusRemainSec) / (focusPresetMin * 60)));
        rEl.setAttribute("stroke-dashoffset", (565.49 * (1 - p)).toFixed(2));
      }
      updateFocusLivePill();
      if (focusRemainSec <= 0) {
        const doneMin = focusPresetMin;
        stopFocusInterval();
        focusRemainSec = focusPresetMin * 60;
        saveFocusRuntimeState();
        if (navigator.vibrate) try { navigator.vibrate([180, 80, 180]); } catch (_e) {}
        playFocusChime();
        logFocusSession(doneMin);
      }
    }
    function startFocusTick() {
      focusRunning = true;
      if (focusKind === "stopwatch") {
        focusAnchorMs = Date.now() - focusElapsedSec * 1000;
      } else {
        focusAnchorMs = Date.now() + focusRemainSec * 1000;
      }
      if (focusTickId) clearInterval(focusTickId);
      focusTickId = setInterval(tickFocusTimer, 500);
      saveFocusRuntimeState();
      syncFocusNativeNotifications();
      updateFocusLivePill();
    }

    (function restoreFocusRuntimeState() {
      let raw = null;
      try { raw = JSON.parse(localStorage.getItem(FOCUS_RUNTIME_KEY) || "null"); } catch (_e) {}
      if (!raw || typeof raw !== "object") return;
      focusKind = raw.kind === "stopwatch" ? "stopwatch" : "timer";
      if (Number(raw.presetMin) > 0) focusPresetMin = Number(raw.presetMin);
      if (typeof raw.label === "string") focusTaskLabel = raw.label;
      if (typeof raw.category === "string" && raw.category) focusCategory = raw.category;
      if (raw.running && Number(raw.anchorMs) > 0) {
        focusAnchorMs = Number(raw.anchorMs);
        if (focusKind === "stopwatch") {
          focusElapsedSec = Math.max(0, Math.floor((Date.now() - focusAnchorMs) / 1000));
          focusRunning = true;
          if (focusTickId) clearInterval(focusTickId);
          focusTickId = setInterval(tickFocusTimer, 500);
          syncFocusNativeNotifications();
          updateFocusLivePill();
        } else {
          const left = Math.floor((focusAnchorMs - Date.now()) / 1000);
          if (left > 0) {
            focusRemainSec = left;
            focusRunning = true;
            if (focusTickId) clearInterval(focusTickId);
            focusTickId = setInterval(tickFocusTimer, 500);
            syncFocusNativeNotifications();
            updateFocusLivePill();
          } else {
            const doneMin = focusPresetMin;
            focusRunning = false;
            focusAnchorMs = 0;
            focusRemainSec = focusPresetMin * 60;
            saveFocusRuntimeState();
            syncFocusNativeNotifications();
            setTimeout(() => {
              if (typeof logFocusSession === "function") logFocusSession(doneMin);
              if (typeof showGlobalToast === "function") showGlobalToast(`Focus session complete (${doneMin}m)`, false);
            }, 800);
          }
        }
      } else {
        focusElapsedSec = Math.max(0, Number(raw.elapsedSec) || 0);
        const maxSec = focusPresetMin * 60;
        const savedRemain = Number(raw.remainSec);
        focusRemainSec = (savedRemain > 0 && savedRemain <= maxSec) ? savedRemain : maxSec;
        if (savedRemain !== focusRemainSec) saveFocusRuntimeState();
      }
    })();
    function renderFocusModule() {
      const el = document.getElementById("view-focus");
      if (!el) return;
      if (typeof syncOsHeaderGoalButtons === "function") syncOsHeaderGoalButtons();
      const st = getFocusStats();
      const pct = Math.min(100, (st.todayMin / st.goalMin) * 100);
      const dispSec = focusKind === "stopwatch" ? focusElapsedSec : focusRemainSec;
      const timerPct = focusKind === "stopwatch"
        ? (focusElapsedSec % 3600) / 3600
        : (focusPresetMin > 0 ? Math.max(0, Math.min(1, (focusPresetMin * 60 - focusRemainSec) / (focusPresetMin * 60))) : 0);
      const ringCirc = 565.49;
      const ringOffset = ringCirc * (1 - timerPct);
      const recent = st.sessions.map((s, idx) => ({ s, idx })).slice(-8).reverse();
      const catEntries = Object.entries(st.byCat).sort((a, b) => b[1] - a[1]);
      const timerTabHtml = `
        <div class="os-card" style="gap:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="os-eyebrow">Today's Goal</span>
            <span class="os-card-outline-pill" style="background:transparent; border:1px solid rgba(255,255,255,0.28); border-radius:999px; padding:4px 10px; display:inline-flex; align-items:center; font-size:0.7rem; font-weight:700; color:#ffffff; font-variant-numeric:tabular-nums;">${st.todayMin}m / ${st.goalMin}m · ${Math.round(pct)}%</span>
          </div>
          <div class="os-bar-track"><div class="os-bar-fill" style="width:${pct.toFixed(1)}%;"></div></div>
          <div class="os-stat-rail is-3">
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Today</div><div class="os-stat-val">${fmtDurationShort(st.todayMin)}</div></div>
            <div class="os-stat-rail-cell"><div class="os-eyebrow">Week</div><div class="os-stat-val">${fmtDurationShort(st.weekMin)}</div></div>
            <div class="os-stat-rail-cell" style="border-right:none; border-bottom:none;"><div class="os-eyebrow">Sessions</div><div class="os-stat-val">${st.count}</div></div>
          </div>
        </div>
        <div class="os-card" style="align-items:center; padding:18px 14px 14px; gap:16px;">
          <div class="os-ring-wrap" style="width:276px; height:276px; margin:0 auto;">
            <svg width="276" height="276" viewBox="0 0 212 212" style="transform:rotate(-90deg); display:block;">
              <circle cx="106" cy="106" r="90" fill="#0b0b0a" stroke="rgba(255,255,255,0.065)" stroke-width="4.5" />
              <circle id="os-focus-ring" cx="106" cy="106" r="90" fill="none" stroke="#f5f4f0" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${ringCirc}" stroke-dashoffset="${ringOffset.toFixed(2)}" style="transition:stroke-dashoffset 0.3s ease;" />
            </svg>
            <div class="os-ring-center" style="gap:10px;">
              <div class="os-fkind-wrap" style="display:inline-flex; align-items:center; padding:2px; border-radius:999px; background:rgba(255,255,255,0.045); border:1px solid rgba(255,255,255,0.07); gap:2px;">
                <button type="button" class="${focusKind === "stopwatch" ? "is-active" : ""}" data-os-fkind="stopwatch" style="height:23px; padding:0 10px; border-radius:999px; border:none; font-size:0.66rem; font-weight:600; cursor:pointer; background:${focusKind === "stopwatch" ? "rgba(255,255,255,0.1)" : "transparent"}; color:${focusKind === "stopwatch" ? "var(--text)" : "var(--muted)"};">Stopwatch</button>
                <button type="button" class="${focusKind === "timer" ? "is-active" : ""}" data-os-fkind="timer" style="height:23px; padding:0 10px; border-radius:999px; border:none; font-size:0.66rem; font-weight:600; cursor:pointer; background:${focusKind === "timer" ? "rgba(255,255,255,0.1)" : "transparent"}; color:${focusKind === "timer" ? "var(--text)" : "var(--muted)"};">Timer</button>
              </div>
              <div class="os-ring-time" id="os-focus-clock" style="font-size:${dispSec >= 3600 ? "2.15rem" : "2.9rem"}; font-weight:700; letter-spacing:-0.03em; line-height:1; cursor:${focusKind === "timer" ? "pointer" : "default"};">${fmtClockSmart(dispSec)}</div>
              <div class="os-ring-sub" style="font-size:0.58rem; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; margin-top:-4px; color:${focusRunning ? "var(--sage)" : "var(--muted)"};">${focusRunning ? "Running" : "Ready"}</div>
              <div style="display:inline-flex; align-items:center; justify-content:center; gap:7px; margin-top:4px;">
                <button type="button" id="os-focus-reset" style="height:29px; min-width:48px; padding:0 9px; border-radius:999px; border:1px solid rgba(255,255,255,0.08); background:rgba(255,255,255,0.03); color:var(--muted); font-size:0.68rem; font-weight:600; cursor:pointer;">Reset</button>
                <button type="button" id="os-focus-toggle" style="height:33px; min-width:74px; padding:0 16px; border-radius:999px; border:none; background:#f5f4f0; color:#111110; font-size:0.78rem; font-weight:700; cursor:pointer;">${focusRunning ? "Pause" : "Start"}</button>
                <button type="button" id="os-focus-log" style="height:29px; min-width:48px; padding:0 9px; border-radius:999px; border:1px solid rgba(255,255,255,0.08); background:rgba(255,255,255,0.03); color:var(--muted); font-size:0.68rem; font-weight:600; cursor:pointer;">Log</button>
              </div>
            </div>
          </div>
          <div style="width:100%; display:grid; grid-template-columns:1fr 106px; align-items:center; padding:4px; border-radius:11px; background:#0b0b0a; border:1px solid rgba(255,255,255,0.075); gap:4px;">
            <input id="os-focus-label" class="os-input" type="text" placeholder="What are you working on?" value="${esc(focusTaskLabel)}" style="height:34px; border:none; background:transparent; padding:0 10px;" />
            <button type="button" id="os-focus-cat-btn" style="height:34px; border:none; border-left:1px solid rgba(255,255,255,0.075); background:transparent; color:var(--text); padding:0 8px 0 10px; display:flex; align-items:center; justify-content:space-between; gap:4px; cursor:pointer; text-align:left; font-size:0.8rem; font-weight:500;">
              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(focusCategory)}</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="m6 9 6 6 6-6"/></svg>
            </button>
          </div>
        </div>
        <div class="os-card" style="gap:8px;">
          <div class="os-eyebrow">Timer Presets</div>
          <div class="os-seg">
            ${[25, 45, 60, 90].map((m) => `<button type="button" class="${focusKind === "timer" && focusPresetMin === m ? "active" : ""}" data-os-fpreset="${m}">${m}m</button>`).join("")}
          </div>
          <div class="os-habit-btns" style="gap:6px;">
            <input id="os-focus-custom-inp" class="os-input" type="number" inputmode="numeric" placeholder="Custom mins" style="flex:1; height:34px;" />
            <button type="button" id="os-focus-custom-set" class="os-btn-ghost" style="height:34px;">Set</button>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:2px;">
            <span class="os-eyebrow">Quick Start</span>
            <button type="button" id="os-qs-open-btn" style="height:26px; padding:0 10px; border-radius:999px; background:#f5f4f0; border:1px solid #f5f4f0; color:#11110f; display:inline-flex; align-items:center; gap:4px; font-size:0.68rem; font-weight:700; cursor:pointer;">Edit<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#11110f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          </div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            ${getFocusQuickStarts().map((q) => `<button type="button" class="os-btn-ghost" style="width:100%; height:34px; font-weight:700;" data-os-fquick="${esc(q.label)}|${esc(q.cat)}|${q.min}">${esc(q.label)} · ${q.min}m</button>`).join("")}
          </div>
        </div>`;

      const statsTabHtml = `
        <div class="os-card" style="padding:13px 0 4px;">
          <div class="os-eyebrow" style="padding:0 13px 6px;">Time by Category (7D)</div>
          ${catEntries.length ? catEntries.map(([cat, mins]) => {
            const cw = st.weekMin > 0 ? Math.round((mins / st.weekMin) * 100) : 0;
            return `<div class="os-milestone-row"><div style="flex:1; min-width:0;"><div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:4px;"><span style="font-weight:700; color:var(--text);">${esc(cat)}</span><span style="color:var(--sage); font-weight:700;">${fmtDurationShort(mins)} · ${cw}%</span></div><div class="os-bar-track" style="height:5px;"><div class="os-bar-fill" style="width:${cw}%;"></div></div></div></div>`;
          }).join("") : `<div class="os-empty-hint" style="padding:10px 13px 12px;">No focus time logged in the last 7 days.</div>`}
        </div>
        <div class="os-card" style="padding:13px 0 4px;">
          <div style="display:flex; justify-content:space-between; align-items:center; padding:0 13px 6px;">
            <span class="os-eyebrow">Recent Sessions</span>
            <button type="button" id="os-focus-manual-log" class="os-chip-btn" style="height:26px; padding:0 10px; font-size:0.7rem; font-weight:700; border-radius:999px; background:#f5f4f0; color:#11110f; border-color:#f5f4f0;">+ Log</button>
          </div>
          ${recent.length ? recent.map(({ s, idx }) => {
            const dTxt = fmtDmy(String(s.date || s.created_at || "").slice(0, 10));
            const tTxt = String(s.created_at || "").length >= 16 ? String(s.created_at).slice(11, 16) : "";
            const lbl = focusSessLabel(s);
            const cat = String(s.category || "Work").trim();
            const metaParts = [lbl ? cat : "", dTxt, tTxt].filter(Boolean);
            return `<div class="os-milestone-row" data-os-fedit="${idx}" style="cursor:pointer;">
              <div style="min-width:0; flex:1;">
                <div class="os-habit-name" style="font-size:0.82rem;">${esc(lbl || cat)}</div>
                <div class="os-habit-meta">${esc(metaParts.join(" · "))}</div>
              </div>
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="font-weight:700; color:var(--sage); font-variant-numeric:tabular-nums; font-size:0.82rem; margin-right:2px;">${fmtDurationShort(focusSessMin(s))}</span>
                <button type="button" data-os-fedit="${idx}" aria-label="Edit session" style="width:26px; height:26px; border-radius:7px; border:none; background:transparent; color:var(--muted); opacity:0.55; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
                <button type="button" data-os-fdel="${idx}" aria-label="Delete session" style="width:26px; height:26px; border-radius:7px; border:none; background:transparent; color:var(--muted); opacity:0.55; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
              </div>
            </div>`;
          }).join("") : `<div class="os-empty-hint" style="padding:12px 13px;">No sessions logged yet. Start the timer or tap + Log.</div>`}
        </div>`;

      el.innerHTML = `${focusSubTab === "stats" ? statsTabHtml : timerTabHtml}`;
    }

    function syncOsHdrHeight() {
      const hdr = document.querySelector("header");
      if (!hdr) return;
      const h = Math.round(hdr.getBoundingClientRect().height || 0);
      if (h > 0) document.documentElement.style.setProperty("--hdr-h", `${h}px`);
    }
    syncOsHdrHeight();
    window.addEventListener("resize", syncOsHdrHeight);
    if (window.ResizeObserver) {
      const hdrEl = document.querySelector("header");
      if (hdrEl) new ResizeObserver(syncOsHdrHeight).observe(hdrEl);
    }

    const OS_HDR_SUBTABS_CFG = {
      goal: { labels: ["Target", "Roadmap"], keys: ["overview", "roadmap"] },
      habits: { labels: ["Daily", "Streaks"], keys: ["today", "stats"] },
      networth: { labels: ["Balance", "History"], keys: ["overview", "history"] },
      focus: { labels: ["Timer", "Log"], keys: ["timer", "stats"] },
    };
    function syncOsHeaderSubtabs() {
      const cfg = OS_HDR_SUBTABS_CFG[currentMobileTab];
      const seg = document.getElementById("os-header-subtabs-seg");
      const b0 = document.getElementById("os-hdr-tab-0");
      const b1 = document.getElementById("os-hdr-tab-1");
      if (!cfg || !seg || !b0 || !b1) return;
      b0.textContent = cfg.labels[0];
      b1.textContent = cfg.labels[1];
      let curKey = cfg.keys[0];
      if (currentMobileTab === "goal") curKey = goalSubTab;
      else if (currentMobileTab === "habits") curKey = habitSubTab;
      else if (currentMobileTab === "networth") curKey = nwSubTab;
      else if (currentMobileTab === "focus") curKey = focusSubTab;
      const idx = curKey === cfg.keys[1] ? 1 : 0;
      seg.setAttribute("data-active-idx", String(idx));
      b0.classList.toggle("active", idx === 0);
      b1.classList.toggle("active", idx === 1);
    }
    document.getElementById("os-header-subtabs-seg")?.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const idx = btn.id === "os-hdr-tab-1" ? 1 : 0;
      const cfg = OS_HDR_SUBTABS_CFG[currentMobileTab];
      if (!cfg) return;
      const val = cfg.keys[idx];
      if (currentMobileTab === "goal") { goalSubTab = val; renderGoalModule(); }
      else if (currentMobileTab === "habits") { habitSubTab = val; renderHabitsModule(); }
      else if (currentMobileTab === "networth") { nwSubTab = val; renderNetWorthModule(); }
      else if (currentMobileTab === "focus") { focusSubTab = val; renderFocusModule(); }
      syncOsHeaderSubtabs();
      window.scrollTo({ top: 0, behavior: "instant" });
    });

    function renderActiveOsModule() {
      syncOsHdrHeight();
      syncOsHeaderSubtabs();
      if (currentMobileTab === "goal") renderGoalModule();
      else if (currentMobileTab === "habits") renderHabitsModule();
      else if (currentMobileTab === "networth") renderNetWorthModule();
      else if (currentMobileTab === "focus") renderFocusModule();
    }

    document.getElementById("view-networth")?.addEventListener("click", async (e) => {
      const nwSubBtn = e.target.closest("[data-os-nwsubtab]");
      if (nwSubBtn) {
        nwSubTab = nwSubBtn.getAttribute("data-os-nwsubtab") === "history" ? "history" : "overview";
        renderNetWorthModule();
        return;
      }
      const nwCatBtn = e.target.closest("#os-nw-cat-btn");
      if (nwCatBtn) {
        const cats = nwAddType === "liability" ? NW_LIAB_CATS : NW_ASSET_CATS;
        openOsPickModal(nwCatBtn, cats, nwAddCat, (val) => {
          nwAddCat = val || "Other";
          const lbl = nwCatBtn.querySelector("span");
          if (lbl) lbl.textContent = nwAddCat;
        });
        return;
      }
      const tBtn = e.target.closest("[data-os-nw-type]");
      if (tBtn) {
        nwAddType = tBtn.getAttribute("data-os-nw-type") || "asset";
        nwAddCat = nwAddType === "liability" ? NW_LIAB_CATS[0] : NW_ASSET_CATS[0];
        renderNetWorthModule();
        return;
      }
      if (e.target.closest("#os-nw-set-goal")) {
        const cur = Number((osState.net_worth && osState.net_worth.goal_target) || (osState.goal && osState.goal.target_amount) || 0);
        openOsNumModal("Net Worth Goal", cur, 100, 1000000000, async (n) => {
          const next = osState.net_worth ? JSON.parse(JSON.stringify(osState.net_worth)) : { assets: [], liabilities: [], snapshots: [], goal_target: 0 };
          next.goal_target = n;
          await pushOsModule("net_worth", next);
        }, {
          subtitle: "Target wealth milestone",
          prefix: "$",
          presets: [
            { label: "$100K", value: 100000 },
            { label: "$250K", value: 250000 },
            { label: "$500K", value: 500000 },
            { label: "$1M", value: 1000000 },
            { label: "$5M", value: 5000000 },
          ],
        });
        return;
      }
      if (e.target.closest("#os-nw-snap-btn")) {
        const nw = osState.net_worth || {};
        const snaps = Array.isArray(nw.snapshots) ? nw.snapshots : [];
        const nowD = new Date();
        const mk = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}`;
        const existing = snaps.find((s) => s.month_key === mk);
        const tEl = document.getElementById("os-sn-title");
        const nEl = document.getElementById("os-sn-note");
        if (tEl) tEl.textContent = existing ? `Update ${mk} Snapshot` : `Record ${mk} Snapshot`;
        if (nEl) nEl.value = (existing && existing.note) || "";
        document.getElementById("os-snap-note-backdrop")?.classList.remove("hidden");
        return;
      }
      const delBtn = e.target.closest("[data-os-nw-del]");
      if (delBtn) {
        e.stopPropagation();
        const [bucket, idxStr] = String(delBtn.getAttribute("data-os-nw-del") || "").split(":");
        const idx = Number(idxStr);
        const cur = osState.net_worth || {};
        const item = Array.isArray(cur[bucket]) ? cur[bucket][idx] : null;
        if (!item) return;
        const kindLbl = bucket === "liabilities" ? "Liability" : (bucket === "snapshots" ? "Snapshot" : "Asset");
        const nm = bucket === "snapshots" ? String(item.month_key || item.snapshot_date || "Snapshot") : String(item.name || kindLbl);
        const amtLbl = bucket === "snapshots" ? fmtUsd(item.net_worth) : fmtUsd(nwVal(item));
        const bd = document.getElementById("os-confirm-backdrop");
        const tEl = document.getElementById("os-cf-title");
        const sEl = document.getElementById("os-cf-sub");
        const okEl = document.getElementById("os-cf-ok");
        if (tEl) tEl.textContent = `Delete ${kindLbl}?`;
        if (sEl) sEl.textContent = `Remove "${nm}" (${amtLbl})?`;
        if (okEl) okEl.textContent = "Delete";
        if (bd) bd.classList.remove("hidden");
        window.__osConfirmCb = async () => {
          const next = osState.net_worth ? JSON.parse(JSON.stringify(osState.net_worth)) : { assets: [], liabilities: [], snapshots: [], goal_target: 0 };
          if (Array.isArray(next[bucket]) && idx >= 0 && idx < next[bucket].length) {
            next[bucket].splice(idx, 1);
            await pushOsModule("net_worth", next);
            showGlobalToast(`${kindLbl} deleted`, false);
          }
        };
        return;
      }
      const editRow = e.target.closest("[data-os-nw-edit]");
      if (editRow) {
        const [bucket, idxStr] = String(editRow.getAttribute("data-os-nw-edit") || "").split(":");
        const idx = Number(idxStr);
        if (typeof openNwEditModal === "function") openNwEditModal(bucket, idx);
        return;
      }
      if (e.target.closest("#os-nw-date-btn")) {
        openOsDateModal(nwAddDate || todayIso(), (iso) => {
          nwAddDate = iso || todayIso();
          const dLbl = document.getElementById("os-nw-date-lbl");
          if (dLbl) dLbl.textContent = fmtDmy(nwAddDate);
        }, { label: "Date Updated", mode: "past" });
        return;
      }
      if (e.target.closest("#os-nw-add-btn")) {
        const name = ((document.getElementById("os-nw-name") || {}).value || "").trim();
        const cat = String(nwAddCat || "Other").trim();
        const amt = parseCommaNum((document.getElementById("os-nw-amt") || {}).value || 0);
        const description = ((document.getElementById("os-nw-desc") || {}).value || "").trim();
        const updated_at = String(nwAddDate || todayIso()).trim();
        if (!name || !(amt > 0)) return;
        const next = osState.net_worth ? JSON.parse(JSON.stringify(osState.net_worth)) : { assets: [], liabilities: [], snapshots: [], goal_target: 0 };
        const key = nwAddType === "liability" ? "liabilities" : "assets";
        if (!Array.isArray(next[key])) next[key] = [];
        const newEntry = nwAddType === "liability"
          ? { id: `nw_${Date.now().toString(36)}`, name, category: cat, amount: amt, description, updated_at }
          : { id: `nw_${Date.now().toString(36)}`, name, category: cat, value: amt, description, updated_at };
        next[key].push(newEntry);
        nwAddDate = todayIso();
        await pushOsModule("net_worth", next);
        showGlobalToast(`Added ${name}`, false);
      }
    });

    document.getElementById("view-focus")?.addEventListener("input", (e) => {
      if (e.target && e.target.id === "os-focus-label") {
        focusTaskLabel = e.target.value || "";
      }
    });
    document.getElementById("view-focus")?.addEventListener("click", async (e) => {
      const fcBtn = e.target.closest("#os-focus-cat-btn");
      if (fcBtn) {
        openOsPickModal(fcBtn, FOCUS_CATS, focusCategory, (val) => {
          focusCategory = val || "Work";
          const lbl = fcBtn.querySelector("span");
          if (lbl) lbl.textContent = focusCategory;
        });
        return;
      }
      const fSubTab = e.target.closest("[data-os-fsubtab]");
      if (fSubTab) {
        focusSubTab = fSubTab.getAttribute("data-os-fsubtab") === "stats" ? "stats" : "timer";
        renderFocusModule();
        return;
      }
      const kBtn = e.target.closest("[data-os-fkind]");
      if (kBtn) {
        focusKind = kBtn.getAttribute("data-os-fkind") || "timer";
        focusRemainSec = focusPresetMin * 60;
        focusElapsedSec = 0;
        stopFocusInterval();
        renderFocusModule();
        return;
      }
      const pBtn = e.target.closest("[data-os-fpreset]");
      if (pBtn) {
        focusKind = "timer";
        focusPresetMin = Number(pBtn.getAttribute("data-os-fpreset") || 25);
        focusRemainSec = focusPresetMin * 60;
        stopFocusInterval();
        renderFocusModule();
        return;
      }
      const qBtn = e.target.closest("[data-os-fquick]");
      if (qBtn) {
        const [lbl, cat, minStr] = String(qBtn.getAttribute("data-os-fquick") || "").split("|");
        focusKind = "timer";
        focusTaskLabel = lbl || "";
        focusCategory = cat || "Work";
        focusPresetMin = Math.max(1, Number(minStr || 25));
        focusRemainSec = focusPresetMin * 60;
        startFocusTick();
        renderFocusModule();
        return;
      }
      if (e.target.closest("#os-focus-custom-set")) {
        const inp = document.getElementById("os-focus-custom-inp");
        const n = Math.round(Number((inp && inp.value) || 0));
        if (n >= 1 && n <= 360) {
          focusKind = "timer";
          focusPresetMin = n;
          focusRemainSec = n * 60;
          stopFocusInterval();
          renderFocusModule();
        }
        return;
      }
      if (e.target.closest("#os-focus-clock") && focusKind === "timer") {
        openOsNumModal("Custom Timer", focusPresetMin, 1, 360, (n) => {
          focusPresetMin = n;
          focusRemainSec = n * 60;
          stopFocusInterval();
          renderFocusModule();
        }, {
          subtitle: "Minutes per focus session",
          suffix: "min",
          presets: [
            { label: "15m", value: 15 },
            { label: "25m", value: 25 },
            { label: "45m", value: 45 },
            { label: "60m", value: 60 },
            { label: "90m", value: 90 },
          ],
        });
        return;
      }
      if (e.target.closest("#os-focus-edit-goal")) {
        const curGoal = Number((osState.focus && osState.focus.daily_goal_minutes) || 120);
        openOsNumModal("Daily Focus Goal", curGoal, 5, 1440, async (n) => {
          const next = osState.focus ? JSON.parse(JSON.stringify(osState.focus)) : { daily_goal_minutes: 120, sessions: [] };
          next.daily_goal_minutes = n;
          await pushOsModule("focus", next);
        }, {
          subtitle: "Daily deep-work target",
          suffix: "min",
          presets: [
            { label: "1h", value: 60 },
            { label: "1.5h", value: 90 },
            { label: "2h", value: 120 },
            { label: "3h", value: 180 },
            { label: "4h", value: 240 },
          ],
        });
        return;
      }
      if (e.target.closest("#os-focus-manual-log")) {
        openFocusSessionModal(-1);
        return;
      }
      const fEditBtn = e.target.closest("[data-os-fedit]");
      if (fEditBtn && !e.target.closest("[data-os-fdel]")) {
        openFocusSessionModal(Number(fEditBtn.getAttribute("data-os-fedit")));
        return;
      }
      const delBtn = e.target.closest("[data-os-fdel]");
      if (delBtn) {
        const idx = Number(delBtn.getAttribute("data-os-fdel"));
        const curSessions = osState.focus && Array.isArray(osState.focus.sessions) ? osState.focus.sessions : [];
        const s = curSessions[idx];
        if (!s) return;
        const lbl = focusSessLabel(s) || String(s.category || "Focus session").trim();
        const dur = fmtDurationShort(focusSessMin(s));
        const dTxt = fmtDmy(String(s.date || s.created_at || "").slice(0, 10));
        const bd = document.getElementById("os-confirm-backdrop");
        const tEl = document.getElementById("os-cf-title");
        const sEl = document.getElementById("os-cf-sub");
        const okEl = document.getElementById("os-cf-ok");
        if (tEl) tEl.textContent = "Delete Session?";
        if (sEl) sEl.textContent = `Remove "${lbl}" (${dur}${dTxt ? ` · ${dTxt}` : ""})?`;
        if (okEl) okEl.textContent = "Delete";
        if (bd) bd.classList.remove("hidden");
        window.__osConfirmCb = async () => {
          const next = osState.focus ? JSON.parse(JSON.stringify(osState.focus)) : { daily_goal_minutes: 120, sessions: [] };
          if (Array.isArray(next.sessions) && idx >= 0 && idx < next.sessions.length) {
            next.sessions.splice(idx, 1);
            await pushOsModule("focus", next);
            showGlobalToast("Session deleted", false);
          }
        };
        return;
      }
      if (e.target.closest("#os-focus-reset")) {
        stopFocusInterval();
        focusRemainSec = focusPresetMin * 60;
        focusElapsedSec = 0;
        saveFocusRuntimeState();
        renderFocusModule();
        return;
      }
      if (e.target.closest("#os-focus-log")) {
        const elapsedMin = focusKind === "stopwatch"
          ? Math.max(1, Math.round(focusElapsedSec / 60))
          : Math.max(1, Math.round((focusPresetMin * 60 - focusRemainSec) / 60) || focusPresetMin);
        openOsNumModal("Log Focus Session", elapsedMin, 1, 720, async (n) => {
          stopFocusInterval();
          focusRemainSec = focusPresetMin * 60;
          focusElapsedSec = 0;
          saveFocusRuntimeState();
          await logFocusSession(n);
        }, {
          subtitle: "Adjust duration before saving",
          suffix: "min",
          presets: [
            { label: "15m", value: 15 },
            { label: "25m", value: 25 },
            { label: "45m", value: 45 },
            { label: "60m", value: 60 },
          ],
        });
        return;
      }
      if (e.target.closest("#os-focus-toggle")) {
        if (focusRunning) {
          tickFocusTimer();
          stopFocusInterval();
        } else {
          startFocusTick();
        }
        renderFocusModule();
      }
    });

    let kbBaseH = window.innerHeight || document.documentElement.clientHeight || 0;
    function syncKbOpenState() {
      const vvH = (window.visualViewport && window.visualViewport.height) || 0;
      const winH = window.innerHeight || document.documentElement.clientHeight || 0;
      const curH = vvH > 0 ? Math.min(vvH, winH || vvH) : winH;
      if (curH > kbBaseH) kbBaseH = curH;
      const kbVisible = kbBaseH > 0 && (kbBaseH - curH) > 120;
      document.body.classList.toggle("kb-open", kbVisible);
    }
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", syncKbOpenState);
    }
    window.addEventListener("resize", syncKbOpenState);
    window.addEventListener("orientationchange", () => {
      kbBaseH = 0;
      setTimeout(syncKbOpenState, 250);
    });
    document.addEventListener("focusout", () => {
      setTimeout(syncKbOpenState, 120);
    });
    document.getElementById("os-bottom-nav")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-os-nav]");
      if (!btn) return;
      const target = btn.getAttribute("data-os-nav");
      if (target === "crm") {
        lastNonSettingsTab = "list";
        switchMobileTab("list");
        renderList();
      } else {
        if (currentMobileTab && ["add", "list", "analytics"].includes(currentMobileTab)) {
          lastNonSettingsTab = currentMobileTab;
        }
        switchMobileTab(target);
        renderActiveOsModule();
        pullOsState(false);
      }
    });

    document.getElementById("os-cf-cancel")?.addEventListener("click", () => {
      document.getElementById("os-confirm-backdrop")?.classList.add("hidden");
      window.__osConfirmCb = null;
    });
    document.getElementById("os-confirm-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-confirm-backdrop") {
        e.target.classList.add("hidden");
        window.__osConfirmCb = null;
      }
    });
    document.getElementById("os-cf-ok")?.addEventListener("click", async () => {
      const cb = window.__osConfirmCb;
      window.__osConfirmCb = null;
      document.getElementById("os-confirm-backdrop")?.classList.add("hidden");
      if (cb) await cb();
    });

    let goalEditDateIso = "";
    let osDpViewY = 2027;
    let osDpViewM = 8;
    let osDpSelIso = "";
    let osDpCb = null;

    function fmtPrettyIso(iso) {
      if (!iso) return "Select date";
      const d = parseIsoLocal(iso);
      return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    }
    function renderOsDateGrid() {
      const mEl = document.getElementById("os-dp-month");
      const pEl = document.getElementById("os-dp-preview");
      const gEl = document.getElementById("os-dp-grid");
      if (!gEl) return;
      const monthDt = new Date(osDpViewY, osDpViewM, 1);
      if (mEl) mEl.textContent = monthDt.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      if (pEl) pEl.textContent = fmtPrettyIso(osDpSelIso);
      const firstDow = monthDt.getDay();
      const daysInMo = new Date(osDpViewY, osDpViewM + 1, 0).getDate();
      const today = todayIso();
      let html = ["S", "M", "T", "W", "T", "F", "S"].map((d) => `<div style="font-size:0.65rem; font-weight:700; color:var(--muted); padding:2px 0 4px;">${d}</div>`).join("");
      for (let i = 0; i < firstDow; i++) html += `<div></div>`;
      for (let day = 1; day <= daysInMo; day++) {
        const iso = `${osDpViewY}-${String(osDpViewM + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const isSel = iso === osDpSelIso;
        const isToday = iso === today;
        const style = isSel
          ? "background:#f5f4f0; color:#11110f; font-weight:800;"
          : isToday
            ? "background:transparent; color:var(--text); font-weight:700; box-shadow:inset 0 0 0 1px var(--border-strong);"
            : "background:transparent; color:var(--text); font-weight:600;";
        html += `<button type="button" data-os-dp-day="${iso}" style="height:34px; width:34px; margin:0 auto; border-radius:999px; border:none; cursor:pointer; font-size:0.8rem; font-variant-numeric:tabular-nums; ${style}">${day}</button>`;
      }
      gEl.innerHTML = html;
    }
    function openOsDateModal(initialIso, cb, opts) {
      const o = opts || {};
      const base = initialIso ? parseIsoLocal(initialIso) : new Date();
      osDpViewY = base.getFullYear();
      osDpViewM = base.getMonth();
      osDpSelIso = toIsoLocal(base);
      osDpCb = cb;
      const eb = document.getElementById("os-dp-eyebrow");
      if (eb) eb.textContent = o.label || "Target Deadline";
      const pr = document.getElementById("os-dp-presets");
      if (pr) {
        if (o.mode === "past") {
          pr.innerHTML = [
            ["0", "Today"],
            ["-1", "Yesterday"],
            ["-7", "-7d"],
            ["-30", "-30d"],
          ].map(([q, lbl]) => `<button type="button" class="os-num-preset-btn" data-os-dp-q="${q}" style="height:28px; font-size:0.7rem;">${lbl}</button>`).join("");
        } else {
          pr.innerHTML = [
            ["30", "+30d"],
            ["90", "+90d"],
            ["180", "+6mo"],
            ["365", "+1yr"],
            ["eoy", "End of Yr"],
          ].map(([q, lbl]) => `<button type="button" class="os-num-preset-btn" data-os-dp-q="${q}" style="height:28px; font-size:0.7rem;">${lbl}</button>`).join("");
        }
      }
      renderOsDateGrid();
      document.getElementById("os-date-backdrop")?.classList.remove("hidden");
    }
    document.getElementById("os-dp-prev-m")?.addEventListener("click", () => {
      osDpViewM -= 1;
      if (osDpViewM < 0) { osDpViewM = 11; osDpViewY -= 1; }
      renderOsDateGrid();
    });
    document.getElementById("os-dp-next-m")?.addEventListener("click", () => {
      osDpViewM += 1;
      if (osDpViewM > 11) { osDpViewM = 0; osDpViewY += 1; }
      renderOsDateGrid();
    });
    document.getElementById("os-dp-prev-y")?.addEventListener("click", () => { osDpViewY -= 1; renderOsDateGrid(); });
    document.getElementById("os-dp-next-y")?.addEventListener("click", () => { osDpViewY += 1; renderOsDateGrid(); });
    document.getElementById("os-dp-cancel")?.addEventListener("click", () => {
      document.getElementById("os-date-backdrop")?.classList.add("hidden");
      osDpCb = null;
    });
    document.getElementById("os-dp-ok")?.addEventListener("click", () => {
      const cb = osDpCb;
      const val = osDpSelIso;
      osDpCb = null;
      document.getElementById("os-date-backdrop")?.classList.add("hidden");
      if (cb && val) cb(val);
    });
    document.getElementById("os-date-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-date-backdrop") {
        e.target.classList.add("hidden");
        osDpCb = null;
        return;
      }
      const dBtn = e.target.closest("[data-os-dp-day]");
      if (dBtn) {
        osDpSelIso = dBtn.getAttribute("data-os-dp-day") || osDpSelIso;
        renderOsDateGrid();
        return;
      }
      const qBtn = e.target.closest("[data-os-dp-q]");
      if (qBtn) {
        const q = qBtn.getAttribute("data-os-dp-q");
        const dt = new Date();
        if (q === "eoy") {
          dt.setMonth(11, 31);
        } else {
          dt.setDate(dt.getDate() + (q === "0" ? 0 : Number(q || 0)));
        }
        osDpViewY = dt.getFullYear();
        osDpViewM = dt.getMonth();
        osDpSelIso = toIsoLocal(dt);
        renderOsDateGrid();
      }
    });

    document.getElementById("os-gl-date-btn")?.addEventListener("click", () => {
      openOsDateModal(goalEditDateIso, (iso) => {
        goalEditDateIso = iso;
        const lbl = document.getElementById("os-gl-date-lbl");
        if (lbl) lbl.textContent = fmtPrettyIso(iso);
      });
    });

    document.getElementById("os-gl-cancel")?.addEventListener("click", () => {
      document.getElementById("os-goal-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-goal-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-goal-backdrop") e.target.classList.add("hidden");
    });
    document.getElementById("os-gl-save")?.addEventListener("click", async () => {
      const title = String(((document.getElementById("os-gl-title") || {}).value) || "").trim();
      const targetAmt = parseCommaNum(((document.getElementById("os-gl-amt") || {}).value) || 0);
      const targetDate = String(goalEditDateIso || "").trim();
      if (!title || !(targetAmt > 0) || !targetDate) return;
      const next = osState.goal ? JSON.parse(JSON.stringify(osState.goal)) : { entries: [], stepping_stones: [] };
      next.title = title;
      next.target_amount = targetAmt;
      next.target_date = targetDate;
      document.getElementById("os-goal-backdrop")?.classList.add("hidden");
      await pushOsModule("goal", next);
      showGlobalToast("Goal updated", false);
    });

    async function revertLinkedCashEntries(removedEntries) {
      if (!Array.isArray(removedEntries) || !removedEntries.length) return 0;
      const linked = removedEntries.filter((en) => en && en.added_to_cash && Number(en.amount || 0) > 0);
      if (!linked.length || !osState.net_worth || !Array.isArray(osState.net_worth.assets)) return 0;
      const nwNext = JSON.parse(JSON.stringify(osState.net_worth));
      let reverted = 0;
      for (const en of linked) {
        const amt = Number(en.amount || 0);
        let idx = en.cash_asset_id ? nwNext.assets.findIndex((a) => a && a.id === en.cash_asset_id) : -1;
        if (idx < 0) idx = nwNext.assets.findIndex((a) => a && String(a.category || "").toLowerCase() === "cash");
        if (idx >= 0) {
          const newAmt = nwVal(nwNext.assets[idx]) - amt;
          if (newAmt <= 0.005) nwNext.assets.splice(idx, 1);
          else { nwNext.assets[idx].value = Math.round(newAmt * 100) / 100; delete nwNext.assets[idx].amount; nwNext.assets[idx].updated_at = todayIso(); }
          reverted += 1;
        }
      }
      if (reverted > 0) await pushOsModule("net_worth", nwNext);
      return reverted;
    }

    function openGoalEditModal() {
      const g = osState.goal || {};
      const tEl = document.getElementById("os-gl-title");
      const aEl = document.getElementById("os-gl-amt");
      const lEl = document.getElementById("os-gl-date-lbl");
      if (tEl) tEl.value = g.title || "";
      if (aEl) aEl.value = fmtCommaInput(String(g.target_amount || ""));
      goalEditDateIso = g.target_date || todayIso();
      if (lEl) lEl.textContent = fmtPrettyIso(goalEditDateIso);
      document.getElementById("os-goal-backdrop")?.classList.remove("hidden");
    }
    function syncOsHeaderGoalButtons() {
      const gBtn = document.getElementById("hdr-goal-edit-btn");
      if (gBtn) {
        const hasG = Number((osState.goal && osState.goal.target_amount) || 0) > 0;
        const lbl = hasG ? "Edit Goal" : "Set Goal";
        gBtn.textContent = lbl;
        gBtn.title = lbl;
      }
      const nwBtn = document.getElementById("hdr-nw-goal-btn");
      if (nwBtn) {
        const hasNw = Number((osState.net_worth && osState.net_worth.goal_target) || 0) > 0;
        const lbl = hasNw ? "Edit Goal" : "Set Goal";
        nwBtn.textContent = lbl;
        nwBtn.title = lbl;
      }
      const fBtn = document.getElementById("hdr-focus-goal-btn");
      if (fBtn) {
        const hasF = Number((osState.focus && osState.focus.daily_goal_minutes) || 0) > 0;
        const lbl = hasF ? "Edit Goal" : "Set Goal";
        fBtn.textContent = lbl;
        fBtn.title = lbl;
      }
    }
    function openAddLeadModal() {
      const va = document.getElementById("view-add");
      if (!va) return;
      const tEl = document.getElementById("add-modal-title");
      if (tEl) tEl.textContent = (typeof editingLeadId !== "undefined" && editingLeadId) ? "Edit Lead" : "Add Lead";
      va.classList.remove("hidden");
      va.classList.add("is-modal-open");
    }
    function closeAddLeadModal() {
      const va = document.getElementById("view-add");
      if (!va) return;
      va.classList.remove("is-modal-open");
      if (currentMobileTab !== "add") va.classList.add("hidden");
    }
    document.getElementById("hdr-crm-add-btn")?.addEventListener("click", openAddLeadModal);
    document.getElementById("add-modal-close-x")?.addEventListener("click", closeAddLeadModal);
    document.getElementById("view-add")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "view-add" && e.target.classList.contains("is-modal-open")) {
        closeAddLeadModal();
      }
    });
    document.getElementById("hdr-goal-edit-btn")?.addEventListener("click", openGoalEditModal);
    document.getElementById("hdr-habit-add-btn")?.addEventListener("click", () => {
      if (typeof openHabitFormModal === "function") openHabitFormModal(null);
    });
    document.getElementById("hdr-nw-goal-btn")?.addEventListener("click", () => {
      const cur = Number((osState.net_worth && osState.net_worth.goal_target) || (osState.goal && osState.goal.target_amount) || 0);
      openOsNumModal("Net Worth Goal", cur, 100, 1000000000, async (n) => {
        const next = osState.net_worth ? JSON.parse(JSON.stringify(osState.net_worth)) : { assets: [], liabilities: [], snapshots: [], goal_target: 0 };
        next.goal_target = n;
        await pushOsModule("net_worth", next);
      }, {
        subtitle: "Target wealth milestone",
        prefix: "$",
        presets: [
          { label: "$100K", value: 100000 },
          { label: "$250K", value: 250000 },
          { label: "$500K", value: 500000 },
          { label: "$1M", value: 1000000 },
          { label: "$5M", value: 5000000 },
        ],
      });
    });
    document.getElementById("hdr-focus-goal-btn")?.addEventListener("click", () => {
      const curGoal = Number((osState.focus && osState.focus.daily_goal_minutes) || 120);
      openOsNumModal("Daily Focus Goal", curGoal, 5, 1440, async (n) => {
        const next = osState.focus ? JSON.parse(JSON.stringify(osState.focus)) : { daily_goal_minutes: 120, sessions: [] };
        next.daily_goal_minutes = n;
        await pushOsModule("focus", next);
      }, {
        subtitle: "Daily deep-work target",
        suffix: "min",
        presets: [
          { label: "1h", value: 60 },
          { label: "1.5h", value: 90 },
          { label: "2h", value: 120 },
          { label: "3h", value: 180 },
          { label: "4h", value: 240 },
        ],
      });
    });
    document.getElementById("view-goal")?.addEventListener("click", async (e) => {
      if (e.target.closest("#os-st-open-btn")) {
        if (typeof openStonesModal === "function") openStonesModal();
        return;
      }
      if (e.target.closest("[data-os-gedit]")) {
        openGoalEditModal();
        return;
      }
      const gSrc = e.target.closest("[data-os-gsrc]");
      if (gSrc) {
        goalProgressSrc = gSrc.getAttribute("data-os-gsrc") === "networth" ? "networth" : "income";
        try { localStorage.setItem(GOAL_PROG_SRC_KEY, goalProgressSrc); } catch (_e) {}
        renderGoalModule();
        return;
      }
      const gSubTab = e.target.closest("[data-os-gsubtab]");
      if (gSubTab) {
        goalSubTab = gSubTab.getAttribute("data-os-gsubtab") === "roadmap" ? "roadmap" : "overview";
        renderGoalModule();
        return;
      }
      const gTab = e.target.closest("[data-os-gtab]");
      if (gTab) {
        goalDetailTab = gTab.getAttribute("data-os-gtab") || "roadmap";
        renderGoalModule();
        return;
      }
      if (e.target.closest("#os-inc-undo") && osState.goal && Array.isArray(osState.goal.entries) && osState.goal.entries.length) {
        const next = JSON.parse(JSON.stringify(osState.goal));
        const removed = next.entries.pop();
        const revCnt = await revertLinkedCashEntries(removed ? [removed] : []);
        await pushOsModule("goal", next);
        showGlobalToast(revCnt ? "Removed entry & Cash" : "Removed last entry", false);
        return;
      }
      if (e.target.closest("#os-inc-clear") && osState.goal && Array.isArray(osState.goal.entries) && osState.goal.entries.length) {
        const bd = document.getElementById("os-confirm-backdrop");
        const tEl = document.getElementById("os-cf-title");
        const sEl = document.getElementById("os-cf-sub");
        const okEl = document.getElementById("os-cf-ok");
        if (tEl) tEl.textContent = "Clear Income Log?";
        if (sEl) sEl.textContent = `This will remove all ${osState.goal.entries.length} logged entries (and revert any linked Cash entries).`;
        if (okEl) okEl.textContent = "Clear All";
        if (bd) bd.classList.remove("hidden");
        window.__osConfirmCb = async () => {
          const next = JSON.parse(JSON.stringify(osState.goal));
          const removedAll = Array.isArray(next.entries) ? next.entries.slice() : [];
          next.entries = [];
          const revCnt = await revertLinkedCashEntries(removedAll);
          await pushOsModule("goal", next);
          showGlobalToast(revCnt ? "Cleared log & linked Cash" : "Cleared income log", false);
        };
        return;
      }
      const incDel = e.target.closest("[data-os-inc-del]");
      if (incDel && osState.goal && Array.isArray(osState.goal.entries)) {
        const idx = Number(incDel.getAttribute("data-os-inc-del"));
        const en = osState.goal.entries[idx];
        if (!en) return;
        const dTxt = fmtDmy(String(en.timestamp || en.created_at || "").slice(0, 10));
        const bd = document.getElementById("os-confirm-backdrop");
        const tEl = document.getElementById("os-cf-title");
        const sEl = document.getElementById("os-cf-sub");
        const okEl = document.getElementById("os-cf-ok");
        if (tEl) tEl.textContent = "Delete Income Entry?";
        if (sEl) sEl.textContent = `Remove +${fmtUsd(en.amount)} (${en.note || "Income"}${dTxt ? ` · ${dTxt}` : ""})${en.added_to_cash ? " and revert linked Cash?" : "?"}`;
        if (okEl) okEl.textContent = "Delete";
        if (bd) bd.classList.remove("hidden");
        window.__osConfirmCb = async () => {
          if (!osState.goal || !Array.isArray(osState.goal.entries) || idx >= osState.goal.entries.length) return;
          const next = JSON.parse(JSON.stringify(osState.goal));
          const [removed] = next.entries.splice(idx, 1);
          const revCnt = await revertLinkedCashEntries(removed ? [removed] : []);
          await pushOsModule("goal", next);
          showGlobalToast(revCnt ? "Deleted entry & reverted Cash" : "Entry deleted", false);
        };
        return;
      }
      const qBtn = e.target.closest("[data-os-quick-inc]");
      if (qBtn) {
        const inp = document.getElementById("os-inc-amt");
        if (inp) {
          const cur = parseCommaNum(inp.value || 0);
          const add = Number(qBtn.getAttribute("data-os-quick-inc") || 0);
          const nextVal = (Number.isFinite(cur) && cur > 0 ? cur : 0) + add;
          inp.value = fmtCommaInput(String(nextVal));
        }
        return;
      }
      const addBtn = e.target.closest("#os-inc-add");
      let amt = 0;
      if (addBtn) {
        const inp = document.getElementById("os-inc-amt");
        amt = parseCommaNum((inp && inp.value) || 0);
        if (inp) inp.value = "";
      } else return;
      if (!osState.goal || !(amt > 0)) return;
      const toCashEl = document.getElementById("os-inc-to-cash");
      const addToCash = !!(toCashEl && toCashEl.checked);
      const nowIso = new Date().toISOString().slice(0, 19);
      const entryObj = {
        id: `e_${Date.now().toString(36)}`,
        amount: amt,
        note: "Logged from phone",
        timestamp: nowIso,
      };
      if (addToCash) {
        const nwNext = osState.net_worth
          ? JSON.parse(JSON.stringify(osState.net_worth))
          : { assets: [], liabilities: [], snapshots: [], goal_target: 0 };
        if (!Array.isArray(nwNext.assets)) nwNext.assets = [];
        let cashAsset = nwNext.assets.find((a) => a && String(a.category || "").toLowerCase() === "cash");
        if (cashAsset) {
          cashAsset.value = nwVal(cashAsset) + amt;
          delete cashAsset.amount;
          cashAsset.updated_at = todayIso();
        } else {
          cashAsset = { id: `a_${Date.now().toString(36)}`, name: "Cash", category: "Cash", value: amt, description: "Cash on hand & deposits", updated_at: todayIso() };
          nwNext.assets.push(cashAsset);
        }
        entryObj.added_to_cash = true;
        entryObj.cash_asset_id = cashAsset.id || "";
        await pushOsModule("net_worth", nwNext);
      }
      const next = JSON.parse(JSON.stringify(osState.goal));
      if (!Array.isArray(next.entries)) next.entries = [];
      next.entries.push(entryObj);
      await pushOsModule("goal", next);
      showGlobalToast(addToCash ? `Added ${fmtUsd(amt)} (+ Cash)` : `Added ${fmtUsd(amt)}`, false);
    });

    let editingHabitId = null;
    let hbFormType = "check";
    let hbFormCat = "Work";
    let hbFormCad = "daily";

    function syncHabitModalUi() {
      const countRow = document.getElementById("os-hb-count-row");
      if (countRow) countRow.classList.toggle("hidden", hbFormType !== "count");
      if (countRow && hbFormType === "count") countRow.style.display = "grid";
      document.querySelectorAll("#os-hb-type-seg [data-os-hb-type]").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-os-hb-type") === hbFormType);
      });
      const catInp = document.getElementById("os-hb-cat-input");
      if (catInp && catInp.value !== (hbFormCat || "")) catInp.value = hbFormCat || "";
      document.querySelectorAll("#os-hb-cad-pills [data-os-hb-cad]").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-os-hb-cad") === hbFormCad);
      });
    }

    function openHabitFormModal(habitObj) {
      const bd = document.getElementById("os-habit-backdrop");
      const titleEl = document.getElementById("os-hb-title");
      const delBtn = document.getElementById("os-hb-del");
      const nameEl = document.getElementById("os-hb-name");
      const targetEl = document.getElementById("os-hb-target");
      const unitEl = document.getElementById("os-hb-unit");
      if (!bd || !nameEl) return;
      if (habitObj) {
        editingHabitId = habitObj.id;
        if (titleEl) titleEl.textContent = "Edit Habit";
        if (delBtn) delBtn.classList.remove("hidden");
        nameEl.value = habitObj.name || "";
        hbFormType = habitObj.habit_type === "count" ? "count" : "check";
        hbFormCat = habitObj.category || "Work";
        hbFormCad = String(habitObj.cadence || "daily").toLowerCase();
        if (targetEl) targetEl.value = fmtCommaInput(String(habitObj.target_count || 10));
        if (unitEl) unitEl.value = habitObj.unit || "";
      } else {
        editingHabitId = null;
        if (titleEl) titleEl.textContent = "New Habit";
        if (delBtn) delBtn.classList.add("hidden");
        nameEl.value = "";
        hbFormType = "check";
        hbFormCat = "Work";
        hbFormCad = "daily";
        if (targetEl) targetEl.value = "10";
        if (unitEl) unitEl.value = "";
      }
      syncHabitModalUi();
      bd.classList.remove("hidden");
    }

    function closeHabitFormModal() {
      const bd = document.getElementById("os-habit-backdrop");
      if (bd) bd.classList.add("hidden");
      editingHabitId = null;
    }

    document.getElementById("os-hb-cancel")?.addEventListener("click", closeHabitFormModal);
    document.getElementById("os-habit-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-habit-backdrop") closeHabitFormModal();
      const tBtn = e.target.closest("[data-os-hb-type]");
      if (tBtn) { hbFormType = tBtn.getAttribute("data-os-hb-type") || "check"; syncHabitModalUi(); return; }
      const cBtn = e.target.closest("[data-os-hb-cat]");
      if (cBtn) { hbFormCat = cBtn.getAttribute("data-os-hb-cat") || "Work"; syncHabitModalUi(); return; }
      const dBtn = e.target.closest("[data-os-hb-cad]");
      if (dBtn) { hbFormCad = dBtn.getAttribute("data-os-hb-cad") || "daily"; syncHabitModalUi(); return; }
    });
    let osUndoSnap = null;
    let osUndoTimer = null;
    function showHabitUndoToast(msg, prevHabits) {
      const el = document.getElementById("os-undo-toast");
      const mEl = document.getElementById("os-undo-msg");
      if (!el || !mEl || !prevHabits) return;
      osUndoSnap = prevHabits;
      mEl.textContent = msg;
      el.classList.remove("hidden");
      if (osUndoTimer) clearTimeout(osUndoTimer);
      osUndoTimer = setTimeout(() => {
        el.classList.add("hidden");
        osUndoSnap = null;
        osUndoTimer = null;
      }, 5000);
    }
    document.getElementById("os-undo-btn")?.addEventListener("click", async () => {
      const snap = osUndoSnap;
      osUndoSnap = null;
      if (osUndoTimer) { clearTimeout(osUndoTimer); osUndoTimer = null; }
      document.getElementById("os-undo-toast")?.classList.add("hidden");
      if (snap) {
        await pushOsModule("habits", snap);
        showGlobalToast("Undone", false);
      }
    });

    document.getElementById("os-hb-del")?.addEventListener("click", () => {
      if (!editingHabitId || !osState.habits || !Array.isArray(osState.habits.habits)) return;
      const targetId = editingHabitId;
      const hObj = osState.habits.habits.find((x) => x.id === targetId);
      if (!hObj) return;
      const delName = hObj.name || "Habit";
      const bd = document.getElementById("os-confirm-backdrop");
      const tEl = document.getElementById("os-cf-title");
      const sEl = document.getElementById("os-cf-sub");
      const okEl = document.getElementById("os-cf-ok");
      if (tEl) tEl.textContent = "Delete Habit?";
      if (sEl) sEl.textContent = `Remove "${delName}" and its tracking history?`;
      if (okEl) okEl.textContent = "Delete";
      if (bd) bd.classList.remove("hidden");
      window.__osConfirmCb = async () => {
        if (!osState.habits || !Array.isArray(osState.habits.habits)) return;
        const prevSnap = JSON.parse(JSON.stringify(osState.habits));
        const next = JSON.parse(JSON.stringify(osState.habits));
        const idx = next.habits.findIndex((x) => x.id === targetId);
        if (idx >= 0) {
          next.habits.splice(idx, 1);
          closeHabitFormModal();
          await pushOsModule("habits", next);
          showHabitUndoToast(`Deleted ${delName}`, prevSnap);
        }
      };
    });
    document.getElementById("os-hb-cat-input")?.addEventListener("input", (e) => {
      hbFormCat = e.target.value;
    });
    document.getElementById("os-hb-cat-btn")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const baseCats = ["Work", "Health", "Focus", "Other"];
      const seen = new Set(baseCats.map((c) => c.toLowerCase()));
      const cats = baseCats.slice();
      const habits = (osState && osState.habits && Array.isArray(osState.habits.habits)) ? osState.habits.habits : [];
      habits.forEach((h) => {
        const c = String((h && h.category) || "").trim();
        if (c && !seen.has(c.toLowerCase())) {
          seen.add(c.toLowerCase());
          cats.push(c);
        }
      });
      const typed = String(hbFormCat || "").trim();
      if (typed && !seen.has(typed.toLowerCase())) {
        cats.push(typed);
      }
      openOsPickModal(btn, cats, hbFormCat || "Work", (val) => {
        hbFormCat = val || "Work";
        const catInp = document.getElementById("os-hb-cat-input");
        if (catInp) catInp.value = hbFormCat;
      });
    });
    document.getElementById("os-hb-save")?.addEventListener("click", async () => {
      const name = String(((document.getElementById("os-hb-name") || {}).value) || "").trim();
      if (!name) return;
      const targetRaw = parseCommaNum(((document.getElementById("os-hb-target") || {}).value) || 1);
      const targetCount = hbFormType === "count" ? Math.max(1, Math.round(targetRaw || 1)) : 1;
      const unit = hbFormType === "count" ? String(((document.getElementById("os-hb-unit") || {}).value) || "").trim() : "";
      const next = osState.habits && Array.isArray(osState.habits.habits)
        ? JSON.parse(JSON.stringify(osState.habits))
        : { habits: [] };
      if (editingHabitId) {
        const h = next.habits.find((x) => x.id === editingHabitId);
        if (h) {
          h.name = name;
          h.habit_type = hbFormType;
          h.category = hbFormCat;
          h.cadence = hbFormCad;
          h.target_count = targetCount;
          h.unit = unit;
        }
      } else {
        next.habits.push({
          id: `h_${Date.now()}`,
          name,
          habit_type: hbFormType,
          category: hbFormCat,
          cadence: hbFormCad,
          target_count: targetCount,
          unit,
          completed_dates: [],
          daily_counts: {},
        });
      }
      closeHabitFormModal();
      await pushOsModule("habits", next);
      showGlobalToast(editingHabitId ? "Habit updated" : "Habit added", false);
    });

    document.getElementById("view-habits")?.addEventListener("click", async (e) => {
      const hcalBtn = e.target.closest("[data-os-hcal]");
      if (hcalBtn) {
        const hid = hcalBtn.getAttribute("data-os-hcal");
        if (hid && typeof openHabitCalModal === "function") openHabitCalModal(hid);
        return;
      }
      if (e.target.closest("#os-hb-add-btn")) {
        openHabitFormModal(null);
        return;
      }
      if (!osState.habits || !Array.isArray(osState.habits.habits)) return;
      const editBtn = e.target.closest("[data-os-hedit]");
      if (editBtn) {
        const hid = editBtn.getAttribute("data-os-hedit");
        const h = osState.habits.habits.find((x) => x.id === hid);
        if (h) openHabitFormModal(h);
        return;
      }
      const tabBtn = e.target.closest("[data-os-htab]");
      if (tabBtn) {
        habitSubTab = tabBtn.getAttribute("data-os-htab") === "stats" ? "stats" : "today";
        renderHabitsModule();
        return;
      }
      const catBtn = e.target.closest("[data-os-hcat]");
      if (catBtn) {
        habitFilterCat = catBtn.getAttribute("data-os-hcat") || "All";
        renderHabitsModule();
        return;
      }
      const wkBtn = e.target.closest("[data-os-hwk]");
      if (wkBtn) {
        const [hid, iso] = String(wkBtn.getAttribute("data-os-hwk") || "").split("|");
        if (!hid || !iso) return;
        const hRef = osState.habits.habits.find((x) => x.id === hid);
        if (!hRef) return;
        if (hRef.habit_type === "count") {
          const target = Math.max(1, Number(hRef.target_count || 1));
          const curVal = Number(((hRef.daily_counts && hRef.daily_counts[iso]) || 0));
          const unitLabel = hRef.unit ? ` ${hRef.unit}` : "";
          const presets = Array.from(new Set([0, Math.round(target * 0.25), Math.round(target * 0.5), Math.round(target * 0.75), target]))
            .sort((a, b) => a - b)
            .map((v) => ({ label: v === target ? `${v} (Goal)` : String(v), value: v }));
          openOsNumModal(hRef.name || "Set Count", curVal, 0, Math.max(9999, target * 10), async (n) => {
            const next = JSON.parse(JSON.stringify(osState.habits));
            const nh = next.habits.find((x) => x.id === hid);
            if (!nh) return;
            nh.daily_counts = nh.daily_counts || {};
            nh.daily_counts[iso] = n;
            await pushOsModule("habits", next);
          }, {
            subtitle: `${fmtPrettyIso(iso)} · Target: ${target}${unitLabel}`,
            presets,
          });
          return;
        }
        const next = JSON.parse(JSON.stringify(osState.habits));
        const h = next.habits.find((x) => x.id === hid);
        if (!h) return;
        h.completed_dates = Array.isArray(h.completed_dates) ? h.completed_dates : [];
        const i = h.completed_dates.indexOf(iso);
        if (i >= 0) h.completed_dates.splice(i, 1);
        else h.completed_dates.push(iso);
        await pushOsModule("habits", next);
        return;
      }
      const setBtn = e.target.closest("[data-os-hset]");
      if (setBtn) {
        const hid = setBtn.getAttribute("data-os-hset");
        const h = osState.habits.habits.find((x) => x.id === hid);
        if (!h) return;
        const today = todayIso();
        const target = Math.max(1, Number(h.target_count || 1));
        const cur = Number(((h.daily_counts && h.daily_counts[today]) || 0));
        const unitLabel = h.unit ? ` ${h.unit}` : "";
        const presets = Array.from(new Set([0, Math.round(target * 0.25), Math.round(target * 0.5), Math.round(target * 0.75), target]))
          .sort((a, b) => a - b)
          .map((v) => ({ label: v === target ? `${v} (Goal)` : String(v), value: v }));
        openOsNumModal(h.name || "Set Count", cur, 0, Math.max(9999, target * 10), async (n) => {
          const next = JSON.parse(JSON.stringify(osState.habits));
          const nh = next.habits.find((x) => x.id === hid);
          if (!nh) return;
          nh.daily_counts = nh.daily_counts || {};
          nh.daily_counts[today] = n;
          await pushOsModule("habits", next);
        }, {
          subtitle: `Target: ${target}${unitLabel} today`,
          presets,
        });
        return;
      }
      const frzBtn = e.target.closest("[data-os-hfreeze]");
      if (frzBtn) {
        const hid = frzBtn.getAttribute("data-os-hfreeze");
        const prevSnap = JSON.parse(JSON.stringify(osState.habits));
        const next = JSON.parse(JSON.stringify(osState.habits));
        const h = next.habits.find((x) => x.id === hid);
        if (!h) return;
        const today = todayIso();
        h.excused_dates = Array.isArray(h.excused_dates) ? h.excused_dates : [];
        const i = h.excused_dates.indexOf(today);
        let tMsg;
        if (i >= 0) { h.excused_dates.splice(i, 1); tMsg = `Unfroze ${h.name || "Habit"}`; }
        else { h.excused_dates.push(today); h.excused_dates.sort(); tMsg = `Froze ${h.name || "Habit"} today`; }
        await pushOsModule("habits", next);
        showHabitUndoToast(tMsg, prevSnap);
        return;
      }
      const decBtn = e.target.closest("[data-os-hdec]");
      const addBtn = e.target.closest("[data-os-hadd]");
      const togBtn = e.target.closest("[data-os-htog]");
      if (!decBtn && !addBtn && !togBtn) return;
      const prevToggleSnap = JSON.parse(JSON.stringify(osState.habits));
      const next = JSON.parse(JSON.stringify(osState.habits));
      const today = todayIso();
      const hid = (decBtn && decBtn.getAttribute("data-os-hdec"))
        || (addBtn && addBtn.getAttribute("data-os-hadd"))
        || (togBtn && togBtn.getAttribute("data-os-htog"));
      const h = next.habits.find((x) => x.id === hid);
      if (!h) return;
      let toastMsg = `Updated ${h.name || "Habit"}`;
      if (decBtn) {
        h.daily_counts = h.daily_counts || {};
        h.daily_counts[today] = Math.max(0, Number(h.daily_counts[today] || 0) - 1);
      } else if (addBtn) {
        const step = Number(addBtn.getAttribute("data-os-hstep") || 1);
        h.daily_counts = h.daily_counts || {};
        h.daily_counts[today] = Math.max(0, Number(h.daily_counts[today] || 0) + step);
        toastMsg = `+${step} ${h.name || "Habit"}`;
      } else if (togBtn) {
        h.completed_dates = Array.isArray(h.completed_dates) ? h.completed_dates : [];
        const i = h.completed_dates.indexOf(today);
        if (i >= 0) { h.completed_dates.splice(i, 1); toastMsg = `Unchecked ${h.name || "Habit"}`; }
        else { h.completed_dates.push(today); toastMsg = `Completed ${h.name || "Habit"}`; }
      }
      await pushOsModule("habits", next);
      showHabitUndoToast(toastMsg, prevToggleSnap);
    });

    // Open tel: links in the standalone Android Dialer app (new task) inside Capacitor APK
    document.addEventListener("click", (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href^="tel:"]') : null;
      if (!a) return;
      const cardEl = a.closest("[data-lead-id]");
      if (cardEl && typeof syncScriptOverlayForLead === "function") {
        const lid = cardEl.getAttribute("data-lead-id");
        const lead = (dashData.leads || []).find((l) => l.id === lid) || null;
        syncScriptOverlayForLead(lead);
      }
      const ov = window.NorthstarOverlay;
      if (ov && typeof ov.openDialer === "function") {
        e.preventDefault();
        ov.openDialer(a.getAttribute("href") || "");
      }
    });

    // --- Active Focus Pill click + inline Pause ---
    document.getElementById("os-focus-live-jump")?.addEventListener("click", () => {
      switchMobileTab("focus");
    });
    document.getElementById("os-focus-live-pause")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (focusRunning) {
        tickFocusTimer();
        stopFocusInterval();
        renderFocusModule();
        if (navigator.vibrate) try { navigator.vibrate(10); } catch (_e) {}
        showGlobalToast("Focus paused", false);
      }
    });

    // --- Goal Stepping Stones Modal ---
    let stEditIdx = -1;
    let stFormDate = "";
    function renderStonesModalList() {
      const listEl = document.getElementById("os-st-list");
      if (!listEl) return;
      const stones = (osState.goal && Array.isArray(osState.goal.stepping_stones)) ? osState.goal.stepping_stones : [];
      listEl.innerHTML = stones.length ? stones.map((st, i) => `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; border-radius:9px; background:var(--inset, #121210); border:1px solid var(--border);">
          <div style="min-width:0; flex:1; cursor:pointer;" data-os-st-edit="${i}">
            <div style="font-size:0.82rem; font-weight:700; color:var(--text);">${esc(st.title || "")}</div>
            <div style="font-size:0.68rem; color:var(--muted);">${fmtUsd(st.amount)} · ${esc(fmtDmy(st.target_date) || "No date")}</div>
          </div>
          <button type="button" data-os-st-del="${i}" aria-label="Delete stone" style="width:28px; height:28px; display:inline-flex; align-items:center; justify-content:center; border-radius:7px; border:none; background:transparent; color:var(--muted); cursor:pointer;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
        </div>`).join("") : `<div style="font-size:0.76rem; color:var(--muted); padding:4px 0;">No stepping stones yet.</div>`;
    }
    function resetStoneForm() {
      stEditIdx = -1;
      stFormDate = "";
      const lbl = document.getElementById("os-st-form-lbl");
      const saveBtn = document.getElementById("os-st-save");
      const tEl = document.getElementById("os-st-title");
      const aEl = document.getElementById("os-st-amt");
      const dLbl = document.getElementById("os-st-date-lbl");
      if (lbl) lbl.textContent = "Add Stone";
      if (saveBtn) saveBtn.textContent = "Add Stone";
      if (tEl) tEl.value = "";
      if (aEl) aEl.value = "";
      if (dLbl) dLbl.textContent = "Target Date";
    }
    function openStonesModal() {
      resetStoneForm();
      renderStonesModalList();
      document.getElementById("os-stones-backdrop")?.classList.remove("hidden");
    }
    document.getElementById("os-st-close")?.addEventListener("click", () => {
      document.getElementById("os-stones-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-st-reset")?.addEventListener("click", resetStoneForm);
    document.getElementById("os-st-date-btn")?.addEventListener("click", () => {
      openOsDateModal(stFormDate || todayIso(), (iso) => {
        stFormDate = iso;
        const dLbl = document.getElementById("os-st-date-lbl");
        if (dLbl) dLbl.textContent = iso;
      });
    });
    document.getElementById("os-st-save")?.addEventListener("click", async () => {
      const title = String(((document.getElementById("os-st-title") || {}).value) || "").trim();
      const amount = parseCommaNum(((document.getElementById("os-st-amt") || {}).value) || 0);
      if (!title || !(amount > 0)) return;
      const next = osState.goal ? JSON.parse(JSON.stringify(osState.goal)) : { entries: [], stepping_stones: [] };
      if (!Array.isArray(next.stepping_stones)) next.stepping_stones = [];
      const item = { title, amount, target_date: stFormDate || "" };
      if (stEditIdx >= 0 && stEditIdx < next.stepping_stones.length) next.stepping_stones[stEditIdx] = item;
      else next.stepping_stones.push(item);
      next.stepping_stones.sort((a, b) => Number(a.amount || 0) - Number(b.amount || 0));
      resetStoneForm();
      await pushOsModule("goal", next);
      renderStonesModalList();
      showGlobalToast("Stepping stones saved", false);
    });
    document.getElementById("os-stones-backdrop")?.addEventListener("click", async (e) => {
      if (e.target && e.target.id === "os-stones-backdrop") { e.target.classList.add("hidden"); return; }
      const editEl = e.target.closest("[data-os-st-edit]");
      if (editEl) {
        const idx = Number(editEl.getAttribute("data-os-st-edit"));
        const stones = (osState.goal && Array.isArray(osState.goal.stepping_stones)) ? osState.goal.stepping_stones : [];
        const st = stones[idx];
        if (!st) return;
        stEditIdx = idx;
        stFormDate = st.target_date || "";
        const lbl = document.getElementById("os-st-form-lbl");
        const saveBtn = document.getElementById("os-st-save");
        const tEl = document.getElementById("os-st-title");
        const aEl = document.getElementById("os-st-amt");
        const dLbl = document.getElementById("os-st-date-lbl");
        if (lbl) lbl.textContent = "Edit Stone";
        if (saveBtn) saveBtn.textContent = "Update";
        if (tEl) tEl.value = st.title || "";
        if (aEl) aEl.value = fmtCommaInput(String(st.amount || ""));
        if (dLbl) dLbl.textContent = stFormDate || "Target Date";
        return;
      }
      const delEl = e.target.closest("[data-os-st-del]");
      if (delEl && osState.goal && Array.isArray(osState.goal.stepping_stones)) {
        const idx = Number(delEl.getAttribute("data-os-st-del"));
        const item = osState.goal.stepping_stones[idx];
        if (!item) return;
        const bd = document.getElementById("os-confirm-backdrop");
        const tEl = document.getElementById("os-cf-title");
        const sEl = document.getElementById("os-cf-sub");
        const okEl = document.getElementById("os-cf-ok");
        if (tEl) tEl.textContent = "Delete Milestone?";
        if (sEl) sEl.textContent = `Remove "${item.title || "Milestone"}" (${fmtUsd(item.amount)})?`;
        if (okEl) okEl.textContent = "Delete";
        if (bd) bd.classList.remove("hidden");
        window.__osConfirmCb = async () => {
          if (!osState.goal || !Array.isArray(osState.goal.stepping_stones) || idx >= osState.goal.stepping_stones.length) return;
          const next = JSON.parse(JSON.stringify(osState.goal));
          next.stepping_stones.splice(idx, 1);
          resetStoneForm();
          await pushOsModule("goal", next);
          renderStonesModalList();
          showGlobalToast("Milestone deleted", false);
        };
      }
    });

    // --- Habit Monthly Calendar Modal ---
    let hcalHabitId = null;
    let hcalFreezeMode = false;
    let hcalY = new Date().getFullYear();
    let hcalM = new Date().getMonth();
    function renderHabitCalGrid() {
      const h = osState.habits && Array.isArray(osState.habits.habits)
        ? osState.habits.habits.find((x) => x.id === hcalHabitId) : null;
      if (!h) return;
      const tEl = document.getElementById("os-hcal-title");
      const sEl = document.getElementById("os-hcal-sub");
      const mEl = document.getElementById("os-hcal-month");
      const gEl = document.getElementById("os-hcal-grid");
      if (!gEl) return;
      const today = todayIso();
      const st = computeHabitStreaks(h, today);
      if (tEl) tEl.textContent = h.name || "Habit Calendar";
      if (mEl) mEl.textContent = new Date(hcalY, hcalM, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
      const firstDow = new Date(hcalY, hcalM, 1).getDay();
      const daysInMo = new Date(hcalY, hcalM + 1, 0).getDate();
      let sched = 0, doneCnt = 0;
      let html = ["S", "M", "T", "W", "T", "F", "S"].map((d) => `<div style="font-size:0.64rem; font-weight:700; color:var(--muted); padding:2px 0;">${d}</div>`).join("");
      for (let i = 0; i < firstDow; i++) html += `<div></div>`;
      for (let day = 1; day <= daysInMo; day++) {
        const iso = `${hcalY}-${String(hcalM + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const isFuture = iso > today;
        const isDone = isHabitDoneOn(h, iso);
        const isFrozen = !isDone && isHabitExcusedOn(h, iso);
        const isSched = isHabitScheduledOn(h, iso);
        const isCnt = h.habit_type === "count";
        const cntVal = isCnt ? Number(((h.daily_counts && h.daily_counts[iso]) || 0)) : 0;
        const partial = isCnt && !isDone && cntVal > 0;
        if (!isFuture && isSched && (!isFrozen || isDone)) { sched += 1; if (isDone) doneCnt += 1; }
        const bg = isDone
          ? "background:var(--sage); color:#0b1912; font-weight:800;"
          : isFrozen
            ? "background:rgba(56,189,248,0.18); color:#7dd3fc; font-weight:700; box-shadow:inset 0 0 0 1px rgba(56,189,248,0.48);"
            : partial
              ? "background:rgba(52,211,153,0.2); color:var(--sage); font-weight:700; box-shadow:inset 0 0 0 1px rgba(52,211,153,0.4);"
              : "background:rgba(255,255,255,0.03); color:#cfcec8; font-weight:600;";
        const ring = iso === today ? "box-shadow:inset 0 0 0 1.5px rgba(255,255,255,0.75);" : "";
        const inner = isFrozen
          ? `<div style="display:flex; flex-direction:column; align-items:center; justify-content:center; line-height:1.05;"><span>${day}</span><span style="font-size:0.52rem;">❄</span></div>`
          : isCnt && cntVal > 0
            ? `<div style="display:flex; flex-direction:column; align-items:center; justify-content:center; line-height:1.05;"><span>${day}</span><span style="font-size:0.54rem; font-weight:800; opacity:0.9;">${cntVal}</span></div>`
            : String(day);
        html += `<button type="button" data-os-hcal-day="${iso}" ${isFuture ? "disabled" : ""} style="height:36px; width:36px; margin:0 auto; border-radius:8px; border:none; font-size:0.78rem; font-variant-numeric:tabular-nums; cursor:${isFuture ? "default" : "pointer"}; opacity:${isFuture ? "0.25" : (!isSched && !isDone && !partial && !isFrozen ? "0.5" : "1")}; display:inline-flex; align-items:center; justify-content:center; ${bg} ${ring}">${inner}</button>`;
      }
      gEl.innerHTML = html;
      const moPct = sched ? Math.round((doneCnt / sched) * 100) : 0;
      if (sEl) sEl.textContent = `${st.cur}d streak · Best ${st.best}d · ${moPct}% this month`;
      const hintEl = document.getElementById("os-hcal-hint");
      if (hintEl) {
        hintEl.textContent = hcalFreezeMode
          ? "Freeze Mode ON — tap any past or today date to freeze / unfreeze"
          : (h.habit_type === "count" ? "Tap any past or today date to log count" : "Tap any past or today date to toggle completion");
      }
      const fBtn = document.getElementById("os-hcal-freeze-mode");
      if (fBtn) {
        fBtn.style.background = hcalFreezeMode ? "rgba(56,189,248,0.18)" : "";
        fBtn.style.borderColor = hcalFreezeMode ? "rgba(56,189,248,0.5)" : "";
        fBtn.style.color = hcalFreezeMode ? "#7dd3fc" : "";
      }
    }
    document.getElementById("os-hcal-freeze-mode")?.addEventListener("click", () => {
      hcalFreezeMode = !hcalFreezeMode;
      renderHabitCalGrid();
    });
    function openHabitCalModal(hid) {
      hcalHabitId = hid;
      const d = new Date();
      hcalY = d.getFullYear();
      hcalM = d.getMonth();
      renderHabitCalGrid();
      document.getElementById("os-hcal-backdrop")?.classList.remove("hidden");
    }
    document.getElementById("os-hcal-close")?.addEventListener("click", () => {
      document.getElementById("os-hcal-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-hcal-prev")?.addEventListener("click", () => {
      hcalM -= 1; if (hcalM < 0) { hcalM = 11; hcalY -= 1; } renderHabitCalGrid();
    });
    document.getElementById("os-hcal-next")?.addEventListener("click", () => {
      hcalM += 1; if (hcalM > 11) { hcalM = 0; hcalY += 1; } renderHabitCalGrid();
    });
    document.getElementById("os-hcal-backdrop")?.addEventListener("click", async (e) => {
      if (e.target && e.target.id === "os-hcal-backdrop") { e.target.classList.add("hidden"); return; }
      const dBtn = e.target.closest("[data-os-hcal-day]");
      if (!dBtn || !hcalHabitId || !osState.habits) return;
      const iso = dBtn.getAttribute("data-os-hcal-day");
      if (!iso) return;
      const hRef = osState.habits.habits.find((x) => x.id === hcalHabitId);
      if (!hRef) return;
      if (hcalFreezeMode) {
        const next = JSON.parse(JSON.stringify(osState.habits));
        const h = next.habits.find((x) => x.id === hcalHabitId);
        if (!h) return;
        h.excused_dates = Array.isArray(h.excused_dates) ? h.excused_dates : [];
        const i = h.excused_dates.indexOf(iso);
        if (i >= 0) h.excused_dates.splice(i, 1);
        else { h.excused_dates.push(iso); h.excused_dates.sort(); }
        await pushOsModule("habits", next);
        renderHabitCalGrid();
        return;
      }
      if (hRef.habit_type === "count") {
        const target = Math.max(1, Number(hRef.target_count || 1));
        const curVal = Number(((hRef.daily_counts && hRef.daily_counts[iso]) || 0));
        const unitLabel = hRef.unit ? ` ${hRef.unit}` : "";
        const presets = Array.from(new Set([0, Math.round(target * 0.25), Math.round(target * 0.5), Math.round(target * 0.75), target]))
          .sort((a, b) => a - b)
          .map((v) => ({ label: v === target ? `${v} (Goal)` : String(v), value: v }));
        openOsNumModal(hRef.name || "Set Count", curVal, 0, Math.max(9999, target * 10), async (n) => {
          const next = JSON.parse(JSON.stringify(osState.habits));
          const nh = next.habits.find((x) => x.id === hcalHabitId);
          if (!nh) return;
          nh.daily_counts = nh.daily_counts || {};
          nh.daily_counts[iso] = n;
          await pushOsModule("habits", next);
          renderHabitCalGrid();
        }, {
          subtitle: `${fmtPrettyIso(iso)} · Target: ${target}${unitLabel}`,
          presets,
        });
        return;
      }
      const next = JSON.parse(JSON.stringify(osState.habits));
      const h = next.habits.find((x) => x.id === hcalHabitId);
      if (!h) return;
      h.completed_dates = Array.isArray(h.completed_dates) ? h.completed_dates : [];
      const i = h.completed_dates.indexOf(iso);
      if (i >= 0) h.completed_dates.splice(i, 1);
      else h.completed_dates.push(iso);
      await pushOsModule("habits", next);
      renderHabitCalGrid();
    });

    // --- Net Worth Edit Entry Modal ---
    let nweBucket = "assets";
    let nweIdx = -1;
    let nweCat = "Other";
    let nweDate = todayIso();
    function openNwEditModal(bucket, idx) {
      const nw = osState.net_worth || {};
      const item = Array.isArray(nw[bucket]) ? nw[bucket][idx] : null;
      if (!item) return;
      nweBucket = bucket;
      nweIdx = idx;
      nweCat = item.category || "Other";
      nweDate = item.updated_at || todayIso();
      const tEl = document.getElementById("os-nwe-title");
      const nEl = document.getElementById("os-nwe-name");
      const cLbl = document.getElementById("os-nwe-cat-lbl");
      const aEl = document.getElementById("os-nwe-amt");
      const dEl = document.getElementById("os-nwe-desc");
      const dtLbl = document.getElementById("os-nwe-date-lbl");
      if (tEl) tEl.textContent = bucket === "liabilities" ? "Edit Liability" : "Edit Asset";
      if (nEl) nEl.value = item.name || "";
      if (cLbl) cLbl.textContent = nweCat;
      if (aEl) aEl.value = fmtCommaInput(String(nwVal(item) || ""));
      if (dEl) dEl.value = item.description || "";
      if (dtLbl) dtLbl.textContent = fmtDmy(nweDate);
      document.getElementById("os-nw-edit-backdrop")?.classList.remove("hidden");
    }
    document.getElementById("os-nwe-date-btn")?.addEventListener("click", () => {
      openOsDateModal(nweDate || todayIso(), (iso) => {
        nweDate = iso || todayIso();
        const dtLbl = document.getElementById("os-nwe-date-lbl");
        if (dtLbl) dtLbl.textContent = fmtDmy(nweDate);
      }, { label: "Date Updated", mode: "past" });
    });
    document.getElementById("os-nwe-cat-btn")?.addEventListener("click", (e) => {
      const cats = nweBucket === "liabilities" ? NW_LIAB_CATS : NW_ASSET_CATS;
      openOsPickModal(e.currentTarget, cats, nweCat, (val) => {
        nweCat = val || "Other";
        const cLbl = document.getElementById("os-nwe-cat-lbl");
        if (cLbl) cLbl.textContent = nweCat;
      });
    });
    document.getElementById("os-nwe-cancel")?.addEventListener("click", () => {
      document.getElementById("os-nw-edit-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-nw-edit-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-nw-edit-backdrop") e.target.classList.add("hidden");
    });
    document.getElementById("os-nwe-del")?.addEventListener("click", () => {
      if (!osState.net_worth || !Array.isArray(osState.net_worth[nweBucket])) return;
      const item = osState.net_worth[nweBucket][nweIdx];
      if (!item) return;
      const kindLbl = nweBucket === "liabilities" ? "Liability" : "Asset";
      const bd = document.getElementById("os-confirm-backdrop");
      const tEl = document.getElementById("os-cf-title");
      const sEl = document.getElementById("os-cf-sub");
      const okEl = document.getElementById("os-cf-ok");
      if (tEl) tEl.textContent = `Delete ${kindLbl}?`;
      if (sEl) sEl.textContent = `Remove "${item.name || kindLbl}" (${fmtUsd(nwVal(item))})?`;
      if (okEl) okEl.textContent = "Delete";
      if (bd) bd.classList.remove("hidden");
      window.__osConfirmCb = async () => {
        if (!osState.net_worth || !Array.isArray(osState.net_worth[nweBucket])) return;
        const next = JSON.parse(JSON.stringify(osState.net_worth));
        if (nweIdx >= 0 && nweIdx < next[nweBucket].length) {
          next[nweBucket].splice(nweIdx, 1);
          document.getElementById("os-nw-edit-backdrop")?.classList.add("hidden");
          await pushOsModule("net_worth", next);
          showGlobalToast(`${kindLbl} deleted`, false);
        }
      };
    });

    // --- Focus Session Manual Log / Edit Modal ---
    let fsEditIdx = -1;
    let fsCat = "Work";
    let fsDate = todayIso();
    function openFocusSessionModal(idx) {
      const sessions = osState.focus && Array.isArray(osState.focus.sessions) ? osState.focus.sessions : [];
      const existing = (idx >= 0 && idx < sessions.length) ? sessions[idx] : null;
      fsEditIdx = existing ? idx : -1;
      fsCat = existing ? (String(existing.category || "Work").trim() || "Work") : (focusCategory || "Work");
      fsDate = existing ? (String(existing.date || existing.created_at || todayIso()).slice(0, 10) || todayIso()) : todayIso();
      const tEl = document.getElementById("os-fs-title");
      const lEl = document.getElementById("os-fs-label");
      const cLbl = document.getElementById("os-fs-cat-lbl");
      const mEl = document.getElementById("os-fs-min");
      const dLbl = document.getElementById("os-fs-date-lbl");
      const sBtn = document.getElementById("os-fs-save");
      if (tEl) tEl.textContent = existing ? "Edit Focus Session" : "Log Focus Session";
      if (lEl) lEl.value = existing ? focusSessLabel(existing) : "";
      if (cLbl) cLbl.textContent = fsCat;
      if (mEl) mEl.value = String(existing ? Math.max(1, focusSessMin(existing)) : (focusPresetMin || 25));
      if (dLbl) dLbl.textContent = fmtDmy(fsDate);
      if (sBtn) sBtn.textContent = existing ? "Update" : "Log Session";
      document.getElementById("os-fsess-backdrop")?.classList.remove("hidden");
    }
    document.getElementById("os-fs-cat-btn")?.addEventListener("click", (e) => {
      openOsPickModal(e.currentTarget, FOCUS_CATS, fsCat, (val) => {
        fsCat = val || "Work";
        const cLbl = document.getElementById("os-fs-cat-lbl");
        if (cLbl) cLbl.textContent = fsCat;
      });
    });
    document.getElementById("os-fs-date-btn")?.addEventListener("click", () => {
      openOsDateModal(fsDate || todayIso(), (iso) => {
        fsDate = iso || todayIso();
        const dLbl = document.getElementById("os-fs-date-lbl");
        if (dLbl) dLbl.textContent = fmtDmy(fsDate);
      }, { label: "Session Date", mode: "past" });
    });
    ["os-fs-close", "os-fs-cancel"].forEach((id) => {
      document.getElementById(id)?.addEventListener("click", () => {
        document.getElementById("os-fsess-backdrop")?.classList.add("hidden");
      });
    });
    document.getElementById("os-fsess-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-fsess-backdrop") e.target.classList.add("hidden");
    });
    document.getElementById("os-fs-save")?.addEventListener("click", async () => {
      const label = String(((document.getElementById("os-fs-label") || {}).value) || "").trim();
      const mins = Math.max(1, Math.min(720, Math.round(Number(((document.getElementById("os-fs-min") || {}).value) || 0))));
      if (!mins) return;
      const next = osState.focus ? JSON.parse(JSON.stringify(osState.focus)) : { daily_goal_minutes: 120, sessions: [] };
      if (!Array.isArray(next.sessions)) next.sessions = [];
      if (fsEditIdx >= 0 && fsEditIdx < next.sessions.length) {
        const old = next.sessions[fsEditIdx] || {};
        next.sessions[fsEditIdx] = {
          ...old,
          task_name: label,
          category: fsCat,
          duration_seconds: mins * 60,
          date: fsDate || todayIso(),
        };
        document.getElementById("os-fsess-backdrop")?.classList.add("hidden");
        await pushOsModule("focus", next);
        showGlobalToast("Session updated", false);
      } else {
        const nowIso = new Date().toISOString().slice(11, 19);
        const dtStr = fsDate || todayIso();
        next.sessions.push({
          id: `fc_${Date.now().toString(36)}`,
          task_name: label,
          category: fsCat,
          duration_seconds: mins * 60,
          date: dtStr,
          created_at: `${dtStr}T${nowIso}`,
        });
        document.getElementById("os-fsess-backdrop")?.classList.add("hidden");
        await pushOsModule("focus", next);
        showGlobalToast(`Logged ${fmtDurationShort(mins)} · ${fsCat}`, false);
      }
    });
    document.getElementById("os-nwe-save")?.addEventListener("click", async () => {
      const name = String(((document.getElementById("os-nwe-name") || {}).value) || "").trim();
      const amount = parseCommaNum(((document.getElementById("os-nwe-amt") || {}).value) || 0);
      const description = String(((document.getElementById("os-nwe-desc") || {}).value) || "").trim();
      if (!name || !(amount > 0) || !osState.net_worth) return;
      const next = JSON.parse(JSON.stringify(osState.net_worth));
      if (Array.isArray(next[nweBucket]) && nweIdx >= 0 && nweIdx < next[nweBucket].length) {
        const updatedItem = { ...next[nweBucket][nweIdx], name, category: nweCat, description, updated_at: nweDate || todayIso() };
        if (nweBucket === "liabilities") {
          updatedItem.amount = amount;
          delete updatedItem.value;
        } else {
          updatedItem.value = amount;
          delete updatedItem.amount;
        }
        next[nweBucket][nweIdx] = updatedItem;
        document.getElementById("os-nw-edit-backdrop")?.classList.add("hidden");
        await pushOsModule("net_worth", next);
        showGlobalToast("Entry updated", false);
      }
    });

    // --- Weekly OS Recap Modal ---
    function openWeeklyOsRecap() {
      const body = document.getElementById("os-recap-body");
      if (!body) return;
      const today = todayIso();
      const cutoff7 = shiftIsoDays(today, -6);
      const goalEntries = (osState.goal && Array.isArray(osState.goal.entries)) ? osState.goal.entries : [];
      const inc7 = goalEntries.filter((e) => String(e.timestamp || e.created_at || "").slice(0, 10) >= cutoff7).reduce((s, e) => s + Number(e.amount || 0), 0);
      const fst = getFocusStats();
      const hList = (osState.habits && Array.isArray(osState.habits.habits)) ? osState.habits.habits.filter((h) => h && !h.archived) : [];
      let hNum = 0, hDen = 0;
      for (let i = 0; i < 7; i++) {
        const iso = shiftIsoDays(today, -i);
        hList.forEach((h) => {
          if (!isHabitScheduledOn(h, iso)) return;
          hDen += 1;
          if (isHabitDoneOn(h, iso)) hNum += 1;
        });
      }
      const hRate = hDen ? Math.round((hNum / hDen) * 100) : 0;
      const nw = osState.net_worth || {};
      const totA = (nw.assets || []).reduce((s, x) => s + nwVal(x), 0);
      const totL = (nw.liabilities || []).reduce((s, x) => s + nwVal(x), 0);
      const net = totA - totL;
      body.innerHTML = `
        <div class="os-stat-rail">
          <div class="os-stat-rail-cell"><div class="os-eyebrow">Income (7D)</div><div class="os-stat-val" style="color:var(--sage);">${fmtUsd(inc7)}</div></div>
          <div class="os-stat-rail-cell"><div class="os-eyebrow">Focus (7D)</div><div class="os-stat-val">${fmtDurationShort(fst.weekMin)}</div></div>
          <div class="os-stat-rail-cell"><div class="os-eyebrow">Habit Rate</div><div class="os-stat-val">${hRate}%</div></div>
          <div class="os-stat-rail-cell"><div class="os-eyebrow">Net Worth</div><div class="os-stat-val">${fmtUsd(net)}</div></div>
        </div>
        <div style="font-size:0.74rem; color:var(--muted); text-align:center;">${hNum}/${hDen} scheduled habits done · ${fst.sessionsCount} focus sessions logged</div>`;
      document.getElementById("os-recap-backdrop")?.classList.remove("hidden");
    }
    document.getElementById("btn-settings-weekly-recap")?.addEventListener("click", openWeeklyOsRecap);
    document.getElementById("os-recap-close")?.addEventListener("click", () => {
      document.getElementById("os-recap-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-recap-ok")?.addEventListener("click", () => {
      document.getElementById("os-recap-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-recap-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-recap-backdrop") e.target.classList.add("hidden");
    });

    // --- Drag-to-reorder Habits (touch & pointer) ---
    (function initHabitDragReorder() {
      const container = document.getElementById("view-habits");
      if (!container) return;
      let dragRow = null;
      let dragList = null;
      let dragStartY = 0;
      let dragMoved = false;

      function startDrag(handle, clientY) {
        const row = handle.closest(".os-hrow[data-os-hid]");
        const list = row && row.parentElement;
        if (!row || !list) return;
        dragRow = row;
        dragList = list;
        dragStartY = clientY;
        dragMoved = false;
        row.classList.add("is-dragging");
        if (navigator.vibrate) try { navigator.vibrate(14); } catch (_e) {}
      }
      function renumberVisibleRows() {
        if (!dragList) return;
        dragList.querySelectorAll(".os-hrow[data-os-hid] .os-hnum").forEach((el, i) => {
          el.textContent = String(i + 1);
        });
      }
      function moveDrag(clientY) {
        if (!dragRow || !dragList) return;
        const dy = clientY - dragStartY;
        if (Math.abs(dy) > 3) dragMoved = true;
        dragRow.style.transform = `translateY(${dy}px) scale(1.015)`;
        const siblings = Array.from(dragList.querySelectorAll(".os-hrow[data-os-hid]"));
        for (const sib of siblings) {
          if (sib === dragRow) continue;
          const r = sib.getBoundingClientRect();
          const mid = r.top + r.height / 2;
          const dr = dragRow.getBoundingClientRect();
          const dMid = dr.top + dr.height / 2;
          if (dMid < mid && sib.compareDocumentPosition(dragRow) & Node.DOCUMENT_POSITION_FOLLOWING) {
            dragList.insertBefore(dragRow, sib);
            dragStartY = clientY;
            dragRow.style.transform = `translateY(0px) scale(1.015)`;
            renumberVisibleRows();
            break;
          } else if (dMid > mid && sib.compareDocumentPosition(dragRow) & Node.DOCUMENT_POSITION_PRECEDING) {
            dragList.insertBefore(dragRow, sib.nextSibling);
            dragStartY = clientY;
            dragRow.style.transform = `translateY(0px) scale(1.015)`;
            renumberVisibleRows();
            break;
          }
        }
      }
      async function endDrag() {
        if (!dragRow || !dragList) return;
        const moved = dragMoved;
        const row = dragRow;
        const list = dragList;
        row.classList.remove("is-dragging");
        row.style.transform = "";
        dragRow = null;
        dragList = null;
        if (!moved || !osState.habits || !Array.isArray(osState.habits.habits)) return;
        const orderedIds = Array.from(list.querySelectorAll(".os-hrow[data-os-hid]")).map((el) => el.getAttribute("data-os-hid")).filter(Boolean);
        if (orderedIds.length < 2) return;
        const next = JSON.parse(JSON.stringify(osState.habits));
        const byId = new Map(next.habits.map((h) => [h.id, h]));
        const reordered = [];
        orderedIds.forEach((id) => {
          if (byId.has(id)) { reordered.push(byId.get(id)); byId.delete(id); }
        });
        byId.forEach((h) => reordered.push(h));
        next.habits = reordered;
        await pushOsModule("habits", next);
      }

      container.addEventListener("touchstart", (e) => {
        const handle = e.target.closest("[data-os-hdrag]");
        if (!handle || !e.touches[0]) return;
        startDrag(handle, e.touches[0].clientY);
      }, { passive: true });
      window.addEventListener("touchmove", (e) => {
        if (!dragRow || !e.touches[0]) return;
        e.preventDefault();
        moveDrag(e.touches[0].clientY);
      }, { passive: false });
      window.addEventListener("touchend", endDrag, { passive: true });
      window.addEventListener("touchcancel", endDrag, { passive: true });

      container.addEventListener("mousedown", (e) => {
        const handle = e.target.closest("[data-os-hdrag]");
        if (!handle) return;
        e.preventDefault();
        startDrag(handle, e.clientY);
      });
      window.addEventListener("mousemove", (e) => {
        if (!dragRow) return;
        moveDrag(e.clientY);
      });
      window.addEventListener("mouseup", endDrag);
    })();

    // --- Focus Quick Starts Manager ---
    function getFocusQuickStarts() {
      const custom = osState.focus && Array.isArray(osState.focus.quick_starts) ? osState.focus.quick_starts : null;
      return (custom && custom.length) ? custom : FOCUS_QUICK_STARTS;
    }
    let qsEditIdx = -1;
    let qsFormCat = "Work";
    function renderQsModalList() {
      const listEl = document.getElementById("os-qs-list");
      if (!listEl) return;
      const list = getFocusQuickStarts();
      listEl.innerHTML = list.map((q, i) => `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; border-radius:9px; background:var(--inset, #121210); border:1px solid var(--border);">
          <div style="min-width:0; flex:1; cursor:pointer;" data-os-qs-edit="${i}">
            <div style="font-size:0.82rem; font-weight:700; color:var(--text);">${esc(q.label || "")}</div>
            <div style="font-size:0.68rem; color:var(--muted);">${esc(q.cat || "Work")} · ${Number(q.min || 25)}m</div>
          </div>
          <button type="button" data-os-qs-del="${i}" aria-label="Delete preset" style="width:28px; height:28px; display:inline-flex; align-items:center; justify-content:center; border-radius:7px; border:none; background:transparent; color:var(--muted); cursor:pointer;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
        </div>`).join("");
    }
    function resetQsForm() {
      qsEditIdx = -1;
      qsFormCat = "Work";
      const lbl = document.getElementById("os-qs-form-lbl");
      const saveBtn = document.getElementById("os-qs-save");
      const lEl = document.getElementById("os-qs-label");
      const mEl = document.getElementById("os-qs-min");
      const cLbl = document.getElementById("os-qs-cat-lbl");
      if (lbl) lbl.textContent = "Add Preset";
      if (saveBtn) saveBtn.textContent = "Add";
      if (lEl) lEl.value = "";
      if (mEl) mEl.value = "30";
      if (cLbl) cLbl.textContent = qsFormCat;
    }
    document.getElementById("view-focus")?.addEventListener("click", (e) => {
      if (e.target.closest("#os-qs-open-btn")) {
        resetQsForm();
        renderQsModalList();
        document.getElementById("os-qs-backdrop")?.classList.remove("hidden");
      }
    });
    document.getElementById("os-qs-close")?.addEventListener("click", () => document.getElementById("os-qs-backdrop")?.classList.add("hidden"));
    document.getElementById("os-qs-reset")?.addEventListener("click", resetQsForm);
    document.getElementById("os-qs-cat-btn")?.addEventListener("click", (e) => {
      openOsPickModal(e.currentTarget, FOCUS_CATS, qsFormCat, (val) => {
        qsFormCat = val || "Work";
        const cLbl = document.getElementById("os-qs-cat-lbl");
        if (cLbl) cLbl.textContent = qsFormCat;
      });
    });
    document.getElementById("os-qs-save")?.addEventListener("click", async () => {
      const label = String(((document.getElementById("os-qs-label") || {}).value) || "").trim();
      const min = Math.max(1, Math.min(360, Math.round(Number(((document.getElementById("os-qs-min") || {}).value) || 25))));
      if (!label) return;
      const next = osState.focus ? JSON.parse(JSON.stringify(osState.focus)) : { daily_goal_minutes: 120, sessions: [] };
      const curList = getFocusQuickStarts().slice();
      const item = { label, cat: qsFormCat, min };
      if (qsEditIdx >= 0 && qsEditIdx < curList.length) curList[qsEditIdx] = item;
      else curList.push(item);
      next.quick_starts = curList;
      resetQsForm();
      await pushOsModule("focus", next);
      renderQsModalList();
      showGlobalToast("Quick starts updated", false);
    });
    document.getElementById("os-qs-backdrop")?.addEventListener("click", async (e) => {
      if (e.target && e.target.id === "os-qs-backdrop") { e.target.classList.add("hidden"); return; }
      const editEl = e.target.closest("[data-os-qs-edit]");
      if (editEl) {
        const idx = Number(editEl.getAttribute("data-os-qs-edit"));
        const q = getFocusQuickStarts()[idx];
        if (!q) return;
        qsEditIdx = idx;
        qsFormCat = q.cat || "Work";
        document.getElementById("os-qs-form-lbl").textContent = "Edit Preset";
        document.getElementById("os-qs-save").textContent = "Update";
        document.getElementById("os-qs-label").value = q.label || "";
        document.getElementById("os-qs-min").value = String(q.min || 25);
        document.getElementById("os-qs-cat-lbl").textContent = qsFormCat;
        return;
      }
      const delEl = e.target.closest("[data-os-qs-del]");
      if (delEl) {
        const idx = Number(delEl.getAttribute("data-os-qs-del"));
        const curList = getFocusQuickStarts().slice();
        if (curList.length <= 1) {
          showGlobalToast("Keep at least 1 preset", true);
          return;
        }
        const item = curList[idx];
        if (!item) return;
        const bd = document.getElementById("os-confirm-backdrop");
        const tEl = document.getElementById("os-cf-title");
        const sEl = document.getElementById("os-cf-sub");
        const okEl = document.getElementById("os-cf-ok");
        if (tEl) tEl.textContent = "Delete Quick Start?";
        if (sEl) sEl.textContent = `Remove "${item.label || "Preset"}" (${Number(item.min || 25)}m · ${item.cat || "Work"})?`;
        if (okEl) okEl.textContent = "Delete";
        if (bd) bd.classList.remove("hidden");
        window.__osConfirmCb = async () => {
          const latest = getFocusQuickStarts().slice();
          if (latest.length <= 1 || idx >= latest.length) return;
          latest.splice(idx, 1);
          const next = osState.focus ? JSON.parse(JSON.stringify(osState.focus)) : { daily_goal_minutes: 120, sessions: [] };
          next.quick_starts = latest;
          resetQsForm();
          await pushOsModule("focus", next);
          renderQsModalList();
          showGlobalToast("Quick start deleted", false);
        };
      }
    });

    // --- Habits End-of-Day Local Reminder ---
    const HABIT_NUDGE_KEY = "northstar_habit_nudge_v1";
    function getHabitNudgePref() {
      try {
        const p = JSON.parse(localStorage.getItem(HABIT_NUDGE_KEY) || "null");
        if (p && typeof p === "object") return { enabled: !!p.enabled, time: String(p.time || "21:00") };
      } catch (_e) {}
      return { enabled: false, time: "21:00" };
    }
    async function syncHabitNudgeSchedule(pref) {
      try {
        const ln = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
        if (!ln) return;
        await ln.cancel({ notifications: [{ id: 88001 }] }).catch(() => {});
        if (!pref.enabled) return;
        const perm = await ln.requestPermissions().catch(() => ({ display: "denied" }));
        if (perm && perm.display !== "granted") return;
        const [hh, mm] = String(pref.time || "21:00").split(":").map(Number);
        await ln.schedule({
          notifications: [{
            id: 88001,
            title: "Northstar Habits",
            body: "Finish your remaining habits before the day wraps.",
            schedule: { repeats: true, on: { hour: hh || 21, minute: mm || 0 } },
          }],
        });
      } catch (_e) {}
    }
    function fmt12h(hhmm) {
      const [hRaw, mRaw] = String(hhmm || "21:00").split(":").map(Number);
      const h = Number.isFinite(hRaw) ? hRaw : 21;
      const m = Number.isFinite(mRaw) ? mRaw : 0;
      const ampm = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 || 12;
      return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
    }
    function renderHabitNudgeSettingsUi() {
      const pref = getHabitNudgePref();
      const tBtn = document.getElementById("os-hnudge-time-btn");
      const tog = document.getElementById("os-hnudge-toggle");
      if (tBtn) tBtn.textContent = String(pref.time || "21:00");
      if (tog) {
        tog.textContent = pref.enabled ? "On" : "Off";
        tog.classList.toggle("is-on", Boolean(pref.enabled));
        tog.style.background = pref.enabled ? "rgba(52,211,153,0.14)" : "";
        tog.style.borderColor = pref.enabled ? "rgba(52,211,153,0.4)" : "";
        tog.style.color = pref.enabled ? "var(--sage)" : "";
      }
    }
    let tpHour24 = 21;
    let tpMin = 0;
    function renderTimePickerUi() {
      document.getElementById("os-tp-h-val").textContent = String(tpHour24).padStart(2, "0");
      document.getElementById("os-tp-m-val").textContent = String(tpMin).padStart(2, "0");
    }
    renderHabitNudgeSettingsUi();
    document.getElementById("os-hnudge-time-btn")?.addEventListener("click", () => {
      const pref = getHabitNudgePref();
      const [hh, mm] = String(pref.time || "21:00").split(":").map(Number);
      tpHour24 = Number.isFinite(hh) ? hh : 21;
      tpMin = Number.isFinite(mm) ? mm : 0;
      renderTimePickerUi();
      document.getElementById("os-time-backdrop")?.classList.remove("hidden");
    });
    document.getElementById("os-tp-h-up")?.addEventListener("click", () => { tpHour24 = (tpHour24 + 1) % 24; renderTimePickerUi(); });
    document.getElementById("os-tp-h-dn")?.addEventListener("click", () => { tpHour24 = (tpHour24 + 23) % 24; renderTimePickerUi(); });
    document.getElementById("os-tp-m-up")?.addEventListener("click", () => { tpMin = (tpMin + 15) % 60; renderTimePickerUi(); });
    document.getElementById("os-tp-m-dn")?.addEventListener("click", () => { tpMin = (tpMin + 45) % 60; renderTimePickerUi(); });
    document.getElementById("os-tp-am")?.addEventListener("click", () => { if (tpHour24 >= 12) tpHour24 -= 12; renderTimePickerUi(); });
    document.getElementById("os-tp-pm")?.addEventListener("click", () => { if (tpHour24 < 12) tpHour24 += 12; renderTimePickerUi(); });
    document.getElementById("os-tp-cancel")?.addEventListener("click", () => document.getElementById("os-time-backdrop")?.classList.add("hidden"));
    document.getElementById("os-time-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-time-backdrop") { e.target.classList.add("hidden"); return; }
      const qBtn = e.target.closest("[data-os-tp-q]");
      if (qBtn) {
        const [hh, mm] = String(qBtn.getAttribute("data-os-tp-q") || "21:00").split(":").map(Number);
        tpHour24 = hh; tpMin = mm;
        renderTimePickerUi();
      }
    });
    document.getElementById("os-tp-save")?.addEventListener("click", async () => {
      const pref = getHabitNudgePref();
      pref.time = `${String(tpHour24).padStart(2, "0")}:${String(tpMin).padStart(2, "0")}`;
      try { localStorage.setItem(HABIT_NUDGE_KEY, JSON.stringify(pref)); } catch (_e) {}
      document.getElementById("os-time-backdrop")?.classList.add("hidden");
      renderHabitNudgeSettingsUi();
      if (pref.enabled) await syncHabitNudgeSchedule(pref);
      showGlobalToast(`Reminder time: ${pref.time}`, false);
    });
    document.getElementById("os-hnudge-toggle")?.addEventListener("click", async () => {
      const pref = getHabitNudgePref();
      pref.enabled = !pref.enabled;
      try { localStorage.setItem(HABIT_NUDGE_KEY, JSON.stringify(pref)); } catch (_e) {}
      await syncHabitNudgeSchedule(pref);
      renderHabitNudgeSettingsUi();
      showGlobalToast(pref.enabled ? `Daily reminder set for ${pref.time}` : "Daily reminder off", false);
    });

    // --- Net Worth Snapshot Note Modal ---
    document.getElementById("os-sn-cancel")?.addEventListener("click", () => {
      document.getElementById("os-snap-note-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-snap-note-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "os-snap-note-backdrop") e.target.classList.add("hidden");
    });
    document.getElementById("os-sn-save")?.addEventListener("click", async () => {
      const note = String(((document.getElementById("os-sn-note") || {}).value) || "").trim();
      const next = osState.net_worth ? JSON.parse(JSON.stringify(osState.net_worth)) : { assets: [], liabilities: [], snapshots: [], goal_target: 0 };
      if (!Array.isArray(next.snapshots)) next.snapshots = [];
      const totA = (next.assets || []).reduce((s, x) => s + nwVal(x), 0);
      const totL = (next.liabilities || []).reduce((s, x) => s + nwVal(x), 0);
      const nowD = new Date();
      const mk = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}`;
      const snapObj = { month_key: mk, snapshot_date: todayIso(), total_assets: totA, total_liabilities: totL, net_worth: totA - totL, note };
      const idx = next.snapshots.findIndex((s) => s.month_key === mk);
      if (idx >= 0) next.snapshots[idx] = snapObj;
      else next.snapshots.push(snapObj);
      document.getElementById("os-snap-note-backdrop")?.classList.add("hidden");
      await pushOsModule("net_worth", next);
      showGlobalToast(`Saved ${mk} snapshot`, false);
    });

    // --- CRM Focus Mode → Start Outreach Timer ---
    document.getElementById("lead-focus")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-crm-start-timer]");
      if (!btn) return;
      const mins = Math.max(1, Number(btn.getAttribute("data-crm-start-timer") || 30));
      focusKind = "timer";
      focusTaskLabel = "Outreach Calls";
      focusCategory = "Outreach";
      focusPresetMin = mins;
      focusRemainSec = mins * 60;
      startFocusTick();
      showGlobalToast(`Started ${mins}m Outreach timer`, false);
    });

    if (!osCountdownTimer) {
      osCountdownTimer = setInterval(() => {
        if (currentMobileTab !== "goal" || !osState.goal || !osState.goal.target_date) return;
        const targetMs = Date.parse(`${osState.goal.target_date}T23:59:59`);
        if (Number.isNaN(targetMs)) return;
        const diffMs = Math.max(0, targetMs - Date.now());
        const dEl = document.getElementById("os-cd-d");
        const hEl = document.getElementById("os-cd-h");
        const mEl = document.getElementById("os-cd-m");
        const sEl = document.getElementById("os-cd-s");
        if (dEl) dEl.textContent = String(Math.floor(diffMs / 86400000));
        if (hEl) hEl.textContent = String(Math.floor((diffMs % 86400000) / 3600000)).padStart(2, "0");
        if (mEl) mEl.textContent = String(Math.floor((diffMs % 3600000) / 60000)).padStart(2, "0");
        if (sEl) sEl.textContent = String(Math.floor((diffMs % 60000) / 1000)).padStart(2, "0");
      }, 1000);
    }

    // In-app call-back reminder checker (runs every 30s while app is open)
    const CB_REM_KEY = "northstar_dismissed_reminders_v1";
    let activeReminderLeadId = "";

    function getDismissedReminders() {
      try {
        const raw = localStorage.getItem(CB_REM_KEY);
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === "object") ? obj : {};
      } catch (_e) {
        return {};
      }
    }

    function markReminderDismissed(key) {
      const obj = getDismissedReminders();
      obj[key] = 1;
      // Keep only today's keys to avoid growing forever
      const t = todayIso();
      const cleaned = {};
      Object.keys(obj).forEach((k) => {
        if (k.startsWith(t + "|")) cleaned[k] = 1;
      });
      try { localStorage.setItem(CB_REM_KEY, JSON.stringify(cleaned)); } catch (_e) {}
    }

    function checkDueCallbackReminders() {
      if (isHostedRemote && !getSbSession()) return;
      const bar = document.getElementById("callback-reminder-bar");
      const titleEl = document.getElementById("cb-rem-title");
      const subEl = document.getElementById("cb-rem-sub");
      if (!bar || !titleEl || !subEl) return;
      const t = todayIso();
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const dismissed = getDismissedReminders();

      const due = (dashData.leads || []).filter((l) => {
        if (!l || l.status === "Won" || l.status === "Lost") return false;
        const fu = dmyToIso(l.follow_up_date || "");
        const ft = String(l.follow_up_time || "").trim().slice(0, 5);
        if (fu !== t || !ft) return false;
        const m = ft.match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return false;
        const leadMins = Number(m[1]) * 60 + Number(m[2]);
        const key = `${t}|${l.id}|${ft}`;
        return nowMins >= leadMins && !dismissed[key];
      });

      if (!due.length) {
        bar.classList.add("hidden");
        activeReminderLeadId = "";
        return;
      }

      const first = due[0];
      const ft = String(first.follow_up_time || "").trim().slice(0, 5);
      activeReminderLeadId = first.id;
      bar.dataset.remKey = `${t}|${first.id}|${ft}`;
      titleEl.textContent = `Call Back: ${first.brand_name || "Lead"}`;
      subEl.textContent = `Scheduled for ${formatTime12h(ft)}${due.length > 1 ? ` · +${due.length - 1} more due` : ""}`;
      bar.classList.remove("hidden");
    }

    const cbRemViewBtn = document.getElementById("btn-cb-rem-view");
    const cbRemDismissBtn = document.getElementById("btn-cb-rem-dismiss");
    if (cbRemDismissBtn) {
      cbRemDismissBtn.addEventListener("click", () => {
        const bar = document.getElementById("callback-reminder-bar");
        if (bar && bar.dataset.remKey) markReminderDismissed(bar.dataset.remKey);
        checkDueCallbackReminders();
      });
    }
    if (cbRemViewBtn) {
      cbRemViewBtn.addEventListener("click", () => {
        const bar = document.getElementById("callback-reminder-bar");
        const lid = activeReminderLeadId;
        if (bar && bar.dataset.remKey) markReminderDismissed(bar.dataset.remKey);
        if (bar) bar.classList.add("hidden");
        if (lid) {
          if (typeof openQuickLeadModal === "function" && openQuickLeadModal(lid)) {
            return;
          }
          focusLeadId = lid;
          listViewMode = "focus";
          localStorage.setItem(VIEW_MODE_KEY, "focus");
          updateViewToggleUI();
          switchMobileTab("list");
          renderList();
        }
      });
    }
    setInterval(checkDueCallbackReminders, 30000);

    fetchLeads().then(() => {
      if (getOfflineQueue().length) syncOfflineQueue(false);
      connectRealtime();
      checkDueCallbackReminders();
      syncNativeCallbackNotifications();
    });
    const origCheckDue = checkDueCallbackReminders;
    checkDueCallbackReminders = function() {
      origCheckDue();
    };
    setInterval(syncNativeCallbackNotifications, 60000);
    if (isHostedRemote) {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          connectRealtime();
          if (!getOfflineQueue().length && !isEditingLeadInline()) fetchLeads(false);
        }
      });
      setInterval(() => {
        if (document.visibilityState !== "visible" || getOfflineQueue().length) return;
        if (isEditingLeadInline()) return;
        connectRealtime();
        fetchLeads(false);
      }, 300000);
    }
    const SCRIPTS_STORAGE_KEY = "northstar_scripts_v1";
    const DEFAULT_SCRIPTS = {
      gatekeeper: [
        { id: "gk0", title: "Opener", body: "Hi, quick question — I was looking at {brand}'s store ({niche}) and noticed {problem}. Who handles email marketing or retention there?" },
        { id: "gk2", title: "\"What is this regarding?\"", body: "Just calling about a quick email capture gap I spotted on {brand} — {problem}. Is the founder or marketing lead around?" },
        { id: "gk3", title: "\"Send an email\"", body: "Happy to! What's the best email to reach them directly so it doesn't sit in the general inbox?" },
      ],
      decision: [
        { id: "dm0", title: "Opener", body: "Hey {contact}, calling about {brand}. I was checking your {niche} store and noticed {problem} — mind if I take 20 seconds?" },
        { id: "dm1", title: "\"Not interested\"", body: "Totally fair — before I let you go, are you already happy with what % of {brand}'s revenue comes from email right now?" },
        { id: "dm2", title: "\"Send me an email\"", body: "I'll keep it to 3 lines. Should I focus on {problem}, welcome flow, or abandoned cart?" },
        { id: "dm3", title: "\"We do it in-house\"", body: "Nice, most brands we help do too. I just noticed {problem} on {brand} — mind if I send a 60-sec walkthrough?" },
        { id: "dm4", title: "\"Too busy right now\"", body: "Got it, I'll be out of your hair in 10 seconds. Better to try you Thursday afternoon or Friday morning?" },
      ],
    };
    let scriptActiveTab = "gatekeeper";
    let scriptSelectedIdx = -1;
    let scriptEditMode = false;
    let scriptInlineEditIdx = -1;
    let scriptSyncTimer = null;
    function getActiveFocusLeadForScript() {
      const leads = Array.isArray(dashData && dashData.leads) ? dashData.leads : [];
      if (focusLeadId) {
        const hit = leads.find((x) => x.id === focusLeadId);
        if (hit) return hit;
      }
      return null;
    }
    function applyScriptVars(text, lead) {
      const raw = String(text || "");
      const brand = (lead && String(lead.brand_name || "").trim()) || "your brand";
      const contactRaw = lead ? String(lead.contact_name || "").trim() : "";
      const contact = contactRaw ? contactRaw.split(/[,/]/)[0].trim().split(/\s+/)[0] : "there";
      const niche = (lead && String(lead.niche || "").trim()) || "your";
      const problem = (lead && String(lead.problem_found || "").trim()) || "a quick gap on your signup flow";
      return raw
        .replace(/\{brand\}/gi, brand)
        .replace(/\{contact\}/gi, contact)
        .replace(/\{niche\}/gi, niche)
        .replace(/\{problem\}/gi, problem);
    }
    function loadScriptsData() {
      try {
        if (osState && osState.scripts && Array.isArray(osState.scripts.gatekeeper) && Array.isArray(osState.scripts.decision)) {
          return osState.scripts;
        }
      } catch (_e) {}
      try {
        const raw = JSON.parse(localStorage.getItem(SCRIPTS_STORAGE_KEY) || "null");
        if (raw && Array.isArray(raw.gatekeeper) && Array.isArray(raw.decision)) return raw;
      } catch (_e) {}
      return JSON.parse(JSON.stringify(DEFAULT_SCRIPTS));
    }
    function syncScriptOverlayForLead(leadObj) {
      const ov = window.NorthstarOverlay;
      if (!ov || typeof ov.setScriptData !== "function") return;
      try {
        const data = loadScriptsData();
        const lead = leadObj || getActiveFocusLeadForScript() || null;
        const mapArr = (arr, targetLead) => (Array.isArray(arr) ? arr : []).map((item) => ({
          title: applyScriptVars(item.title || "", targetLead),
          body: applyScriptVars(item.body || "", targetLead),
        }));
        const metaParts = lead
          ? [
              String(lead.contact_name || "").trim(),
              String(lead.niche || "").trim(),
              String(lead.problem_found || "").trim(),
            ].filter(Boolean)
          : [];
        const payload = {
          brand: lead ? String(lead.brand_name || "").trim() : "",
          meta: metaParts.join(" · "),
          gatekeeper: mapArr(data.gatekeeper, lead),
          decision: mapArr(data.decision, lead),
          generic: {
            gatekeeper: mapArr(data.gatekeeper, null),
            decision: mapArr(data.decision, null),
          },
        };
        ov.setScriptData(JSON.stringify(payload));
      } catch (_e) {}
    }
    function saveScriptsData(data, immediate = false) {
      try { localStorage.setItem(SCRIPTS_STORAGE_KEY, JSON.stringify(data)); } catch (_e) {}
      if (osState) osState.scripts = data;
      syncScriptOverlayForLead(null);
      if (scriptSyncTimer) clearTimeout(scriptSyncTimer);
      if (immediate) {
        if (typeof pushOsModule === "function") pushOsModule("scripts", data).catch(() => {});
      } else {
        scriptSyncTimer = setTimeout(() => {
          scriptSyncTimer = null;
          if (typeof pushOsModule === "function") pushOsModule("scripts", data).catch(() => {});
        }, 800);
      }
    }
    function renderScriptCards() {
      const box = document.getElementById("script-cards-list");
      if (!box) return;
      const data = loadScriptsData();
      const list = data[scriptActiveTab] || [];
      const lead = getActiveFocusLeadForScript();
      syncScriptOverlayForLead(lead);
      document.querySelectorAll("#script-tab-seg [data-script-tab]").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-script-tab") === scriptActiveTab);
      });
      const modeBtn = document.getElementById("script-mode-toggle");
      if (modeBtn) {
        modeBtn.textContent = scriptEditMode ? "Preview" : "Edit";
        modeBtn.classList.toggle("active", scriptEditMode);
      }
      document.getElementById("script-vars-hint")?.classList.toggle("hidden", !scriptEditMode);
      const quickEl = document.getElementById("script-quick-tabs");
      if (quickEl) {
        if (scriptEditMode || !list.length) {
          quickEl.innerHTML = "";
          quickEl.classList.add("hidden");
        } else {
          if (scriptSelectedIdx >= list.length) scriptSelectedIdx = -1;
          const shortLbl = (t) => String(t || "Card").replace(/^["“”]+|["“”]+$/g, "").trim();
          quickEl.innerHTML =
            `<button type="button" class="mini-btn ${scriptSelectedIdx === -1 ? "active" : ""}" data-sc-pick="-1" style="padding:4px 9px; font-size:0.7rem; border-radius:999px;">All</button>` +
            list.map((item, idx) => `<button type="button" class="mini-btn ${scriptSelectedIdx === idx ? "active" : ""}" data-sc-pick="${idx}" style="padding:4px 9px; font-size:0.7rem; border-radius:999px;">${esc(shortLbl(item.title))}</button>`).join("");
          quickEl.classList.remove("hidden");
        }
      }
      const scDragGrip = (i) => `<span class="os-hdrag-handle" data-sc-drag="${i}" aria-label="Drag to reorder" style="width:16px; height:22px; margin-left:-2px;"><svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor"><circle cx="2.5" cy="2.5" r="1.15"/><circle cx="7.5" cy="2.5" r="1.15"/><circle cx="2.5" cy="7" r="1.15"/><circle cx="7.5" cy="7" r="1.15"/><circle cx="2.5" cy="11.5" r="1.15"/><circle cx="7.5" cy="11.5" r="1.15"/></svg></span>`;
      if (scriptEditMode) {
        box.innerHTML = list.map((item, idx) => `
          <div class="script-card" data-sc-idx="${idx}" data-sc-order="${idx}">
            <div style="display:flex; gap:5px; align-items:center;">
              ${list.length > 1 ? scDragGrip(idx) : ""}
              <input type="text" value="${esc(item.title || "")}" placeholder="Opener / objection title..." data-sc-field="title" style="flex:1; min-width:0;" />
              <button type="button" class="mini-btn" data-sc-del="${idx}" title="Delete" style="padding:5px 8px; color:var(--red);">✕</button>
            </div>
            <textarea placeholder="Write your line (use {brand}, {contact}, {niche}, {problem})..." data-sc-field="body">${esc(item.body || "")}</textarea>
          </div>
        `).join("");
      } else {
        const viewIndices = scriptSelectedIdx >= 0 && list[scriptSelectedIdx]
          ? [scriptSelectedIdx]
          : list.map((_, i) => i);
        box.innerHTML = viewIndices.map((idx) => {
          const item = list[idx];
          if (idx === scriptInlineEditIdx) {
            return `
              <div class="script-card" data-sc-inline-idx="${idx}" data-sc-order="${idx}">
                <div style="font-size:0.66rem; color:var(--muted); line-height:1.25;">Tags: <code>{brand}</code> <code>{contact}</code> <code>{niche}</code> <code>{problem}</code></div>
                <input type="text" value="${esc(item.title || "")}" placeholder="Opener / objection title..." data-sc-inline-field="title" />
                <textarea placeholder="Write your line..." data-sc-inline-field="body">${esc(item.body || "")}</textarea>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <button type="button" class="mini-btn" data-sc-del="${idx}" title="Delete card" style="padding:5px 9px; font-size:0.74rem; color:var(--red);">Delete</button>
                  <div style="display:flex; gap:6px;">
                    <button type="button" class="mini-btn" data-sc-inline-cancel="1" style="padding:5px 10px; font-size:0.74rem;">Cancel</button>
                    <button type="button" class="mini-btn active" data-sc-inline-save="${idx}" style="padding:5px 12px; font-size:0.74rem;">Save</button>
                  </div>
                </div>
              </div>
            `;
          }
          return `
            <div class="script-card" data-sc-tap-edit="${idx}" data-sc-order="${idx}" role="button" tabindex="0" style="gap:4px; cursor:pointer;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                <div style="display:flex; align-items:center; gap:4px; min-width:0; flex:1;">
                  ${scriptSelectedIdx === -1 && list.length > 1 ? scDragGrip(idx) : ""}
                  <span style="font-size:0.74rem; font-weight:800; color:var(--muted); text-transform:uppercase; letter-spacing:0.04em; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(applyScriptVars(item.title || "Untitled", lead))}</span>
                </div>
                <span style="color:var(--muted); opacity:0.65; display:inline-flex; flex-shrink:0;" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg></span>
              </div>
              <div style="font-size:0.86rem; line-height:1.42; color:var(--text); white-space:pre-wrap;">${esc(applyScriptVars(item.body || "", lead))}</div>
            </div>
          `;
        }).join("");
      }
    }
    function openScriptSheetModal() {
      scriptEditMode = false;
      scriptSelectedIdx = -1;
      scriptInlineEditIdx = -1;
      renderScriptCards();
      document.getElementById("script-sheet-backdrop")?.classList.remove("hidden");
    }
    document.getElementById("script-quick-tabs")?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-sc-pick]");
      if (!b) return;
      scriptSelectedIdx = Number(b.getAttribute("data-sc-pick"));
      scriptInlineEditIdx = -1;
      renderScriptCards();
    });
    document.getElementById("script-mode-toggle")?.addEventListener("click", () => {
      scriptEditMode = !scriptEditMode;
      scriptInlineEditIdx = -1;
      renderScriptCards();
    });
    document.getElementById("script-sheet-close")?.addEventListener("click", () => {
      if (scriptSyncTimer) {
        clearTimeout(scriptSyncTimer);
        scriptSyncTimer = null;
        if (typeof pushOsModule === "function") pushOsModule("scripts", loadScriptsData()).catch(() => {});
      }
      document.getElementById("script-sheet-backdrop")?.classList.add("hidden");
    });
    document.getElementById("script-sheet-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "script-sheet-backdrop") e.target.classList.add("hidden");
    });
    document.getElementById("script-tab-seg")?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-script-tab]");
      if (!b) return;
      scriptActiveTab = b.getAttribute("data-script-tab") || "gatekeeper";
      scriptSelectedIdx = -1;
      scriptInlineEditIdx = -1;
      renderScriptCards();
    });
    document.getElementById("script-cards-list")?.addEventListener("input", (e) => {
      const card = e.target.closest("[data-sc-idx]");
      const field = e.target.getAttribute("data-sc-field");
      if (!card || !field) return;
      const idx = Number(card.getAttribute("data-sc-idx"));
      const data = loadScriptsData();
      if (!data[scriptActiveTab] || !data[scriptActiveTab][idx]) return;
      data[scriptActiveTab][idx][field] = e.target.value;
      saveScriptsData(data);
    });
    document.getElementById("script-cards-list")?.addEventListener("click", (e) => {
      if (e.target.closest("[data-sc-drag]")) {
        e.stopPropagation();
        return;
      }
      const cancelBtn = e.target.closest("[data-sc-inline-cancel]");
      if (cancelBtn) {
        scriptInlineEditIdx = -1;
        renderScriptCards();
        return;
      }
      const saveBtn = e.target.closest("[data-sc-inline-save]");
      if (saveBtn) {
        const idx = Number(saveBtn.getAttribute("data-sc-inline-save"));
        const card = saveBtn.closest("[data-sc-inline-idx]");
        const tInp = card ? card.querySelector('[data-sc-inline-field="title"]') : null;
        const bInp = card ? card.querySelector('[data-sc-inline-field="body"]') : null;
        const data = loadScriptsData();
        if (data[scriptActiveTab] && data[scriptActiveTab][idx]) {
          data[scriptActiveTab][idx].title = tInp ? tInp.value : data[scriptActiveTab][idx].title;
          data[scriptActiveTab][idx].body = bInp ? bInp.value : data[scriptActiveTab][idx].body;
          saveScriptsData(data, true);
        }
        scriptInlineEditIdx = -1;
        renderScriptCards();
        return;
      }
      const tapCard = e.target.closest("[data-sc-tap-edit]");
      if (tapCard) {
        scriptInlineEditIdx = Number(tapCard.getAttribute("data-sc-tap-edit"));
        renderScriptCards();
        const ta = document.querySelector(`[data-sc-inline-idx="${scriptInlineEditIdx}"] [data-sc-inline-field="body"]`);
        if (ta) {
          ta.focus();
          try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (_e) {}
        }
        return;
      }
      const del = e.target.closest("[data-sc-del]");
      if (!del) return;
      const idx = Number(del.getAttribute("data-sc-del"));
      const data = loadScriptsData();
      if (data[scriptActiveTab]) {
        data[scriptActiveTab].splice(idx, 1);
        saveScriptsData(data, true);
        scriptInlineEditIdx = -1;
        scriptSelectedIdx = -1;
        renderScriptCards();
      }
    });
    // --- Drag-to-reorder Script cards ---
    (() => {
      const container = document.getElementById("script-cards-list");
      if (!container) return;
      let dragCard = null;
      let startY = 0;
      let curIdx = -1;
      let startIdx = -1;
      let cardRects = [];

      const getCards = () => Array.from(container.querySelectorAll(".script-card[data-sc-order]"));
      const startDrag = (handle, clientY) => {
        const card = handle.closest(".script-card[data-sc-order]");
        if (!card) return;
        const cards = getCards();
        if (cards.length < 2) return;
        dragCard = card;
        startY = clientY;
        startIdx = cards.indexOf(card);
        curIdx = startIdx;
        cardRects = cards.map((c) => c.getBoundingClientRect());
        card.classList.add("is-dragging");
      };
      const moveDrag = (clientY) => {
        if (!dragCard) return;
        const dy = clientY - startY;
        dragCard.style.transform = `translate3d(0, ${dy}px, 0)`;
        const midY = (cardRects[startIdx].top + cardRects[startIdx].bottom) / 2 + dy;
        let nextIdx = startIdx;
        for (let i = 0; i < cardRects.length; i++) {
          const r = cardRects[i];
          const rMid = (r.top + r.bottom) / 2;
          if (i < startIdx && midY < rMid) { nextIdx = i; break; }
          if (i > startIdx && midY > rMid) nextIdx = i;
        }
        if (nextIdx !== curIdx) {
          curIdx = nextIdx;
          const cards = getCards();
          const shift = cardRects[startIdx].height + 8;
          cards.forEach((c, i) => {
            if (c === dragCard) return;
            if (startIdx < curIdx && i > startIdx && i <= curIdx) {
              c.style.transform = `translate3d(0, ${-shift}px, 0)`;
            } else if (startIdx > curIdx && i < startIdx && i >= curIdx) {
              c.style.transform = `translate3d(0, ${shift}px, 0)`;
            } else {
              c.style.transform = "";
            }
          });
        }
      };
      const endDrag = () => {
        if (!dragCard) return;
        const from = startIdx;
        const to = curIdx;
        const cards = getCards();
        cards.forEach((c) => {
          c.style.transform = "";
          c.classList.remove("is-dragging");
        });
        dragCard = null;
        startIdx = -1;
        curIdx = -1;
        cardRects = [];
        if (from >= 0 && to >= 0 && from !== to) {
          const data = loadScriptsData();
          const list = data[scriptActiveTab];
          if (Array.isArray(list) && from < list.length && to < list.length) {
            const [moved] = list.splice(from, 1);
            list.splice(to, 0, moved);
            saveScriptsData(data, true);
            renderScriptCards();
          }
        }
      };

      container.addEventListener("touchstart", (e) => {
        const handle = e.target.closest("[data-sc-drag]");
        if (!handle || !e.touches[0]) return;
        startDrag(handle, e.touches[0].clientY);
      }, { passive: true });
      window.addEventListener("touchmove", (e) => {
        if (!dragCard || !e.touches[0]) return;
        e.preventDefault();
        moveDrag(e.touches[0].clientY);
      }, { passive: false });
      window.addEventListener("touchend", endDrag, { passive: true });
      window.addEventListener("touchcancel", endDrag, { passive: true });

      container.addEventListener("mousedown", (e) => {
        const handle = e.target.closest("[data-sc-drag]");
        if (!handle) return;
        e.preventDefault();
        startDrag(handle, e.clientY);
      });
      window.addEventListener("mousemove", (e) => {
        if (!dragCard) return;
        moveDrag(e.clientY);
      });
      window.addEventListener("mouseup", endDrag);
    })();
    document.getElementById("script-add-card")?.addEventListener("click", () => {
      const data = loadScriptsData();
      if (!data[scriptActiveTab]) data[scriptActiveTab] = [];
      data[scriptActiveTab].push({ id: `sc_${Date.now()}`, title: "", body: "" });
      saveScriptsData(data, true);
      scriptEditMode = false;
      scriptSelectedIdx = -1;
      scriptInlineEditIdx = data[scriptActiveTab].length - 1;
      renderScriptCards();
      const box = document.getElementById("script-cards-list");
      if (box) box.scrollTop = box.scrollHeight;
      const inp = document.querySelector(`[data-sc-inline-idx="${scriptInlineEditIdx}"] [data-sc-inline-field="title"]`);
      if (inp) inp.focus();
    });

    const SPRINT_STORAGE_KEY = "northstar_call_sprint_v1";
    let callSprintSelectedMin = 45;
    let callSprintTickId = null;
    let lastCompletedSprint = null;
    let callSprintState = (() => {
      try {
        const s = JSON.parse(localStorage.getItem(SPRINT_STORAGE_KEY) || "null");
        if (s && s.active && Number(s.endMs) > Date.now()) return s;
      } catch (_e) {}
      return null;
    })();
    function saveCallSprint() {
      try {
        if (callSprintState) localStorage.setItem(SPRINT_STORAGE_KEY, JSON.stringify(callSprintState));
        else localStorage.removeItem(SPRINT_STORAGE_KEY);
      } catch (_e) {}
    }
    function formatSprintClock(msLeft) {
      const sec = Math.max(0, Math.floor(msLeft / 1000));
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    function renderCallSprintBarHtml() {
      if (!callSprintState || !callSprintState.active) return "";
      const rem = Math.max(0, callSprintState.endMs - Date.now());
      const elapsedHrs = Math.max(1 / 60, (Date.now() - callSprintState.startMs) / 3600000);
      const pace = Math.round(callSprintState.dials / elapsedHrs);
      return `<div class="focus-sprint-bar">
        <div style="display:flex; align-items:center; gap:8px; min-width:0;">
          <span class="focus-sprint-timer" id="focus-sprint-clock">${formatSprintClock(rem)}</span>
          <div class="focus-sprint-stats">
            <span><b>${callSprintState.dials}</b> dials</span>
            <span><b>${callSprintState.connects}</b> conn</span>
            <span><b>${callSprintState.followups}</b> fu</span>
            <span><b>${callSprintState.booked}</b> bk</span>
            <span>${pace}/hr</span>
          </div>
        </div>
        <button id="btn-focus-sprint-end" type="button" class="mini-btn" style="padding:3px 8px; font-size:0.68rem;">End</button>
      </div>`;
    }
    function ensureCallSprintTicker() {
      if (callSprintTickId) clearInterval(callSprintTickId);
      if (!callSprintState || !callSprintState.active) return;
      callSprintTickId = setInterval(() => {
        if (!callSprintState || !callSprintState.active) {
          clearInterval(callSprintTickId);
          callSprintTickId = null;
          return;
        }
        const rem = callSprintState.endMs - Date.now();
        if (rem <= 0) {
          endCallSprint();
          return;
        }
        const cl = document.getElementById("focus-sprint-clock");
        if (cl) cl.textContent = formatSprintClock(rem);
      }, 1000);
    }
    function recordCallSprintAction(prevStatus, nextStatus, didTouch) {
      if (!callSprintState || !callSprintState.active) return;
      const callStatuses = ["Called", "Didn't Connect", "Follow-up", "Replied", "Booked", "Won", "Lost"];
      if (!didTouch && prevStatus === nextStatus) return;
      if (!callStatuses.includes(nextStatus) && !didTouch) return;
      callSprintState.dials += 1;
      if (["Replied", "Booked", "Won"].includes(nextStatus)) callSprintState.connects += 1;
      if (nextStatus === "Follow-up") callSprintState.followups += 1;
      if (nextStatus === "Booked") callSprintState.booked += 1;
      saveCallSprint();
    }
    function openCallSprintSetupOrEnd() {
      if (callSprintState && callSprintState.active) {
        endCallSprint();
        return;
      }
      document.getElementById("sprint-setup-backdrop")?.classList.remove("hidden");
    }
    function endCallSprint() {
      if (callSprintTickId) { clearInterval(callSprintTickId); callSprintTickId = null; }
      if (!callSprintState) return;
      const s = callSprintState;
      const elapsedMin = Math.max(1, Math.round((Math.min(Date.now(), s.endMs) - s.startMs) / 60000));
      const pace = Math.round((s.dials / Math.max(1, elapsedMin)) * 60);
      lastCompletedSprint = { ...s, elapsedMin, pace };
      callSprintState = null;
      saveCallSprint();
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
      setTxt("sprint-score-dur", `${elapsedMin}m`);
      setTxt("ss-dials", s.dials);
      setTxt("ss-connects", s.connects);
      setTxt("ss-fu", s.followups);
      setTxt("ss-booked", s.booked);
      setTxt("ss-pace-line", `Pace: ${pace} dials/hr`);
      document.getElementById("sprint-score-backdrop")?.classList.remove("hidden");
      if (listViewMode === "focus") renderList();
    }
    document.querySelectorAll("[data-sprint-min]").forEach((b) => {
      b.addEventListener("click", () => {
        callSprintSelectedMin = Number(b.getAttribute("data-sprint-min") || 45);
        document.querySelectorAll("[data-sprint-min]").forEach((x) => x.classList.toggle("active", x === b));
      });
    });
    document.getElementById("sprint-setup-close")?.addEventListener("click", () => document.getElementById("sprint-setup-backdrop")?.classList.add("hidden"));
    document.getElementById("sprint-setup-cancel")?.addEventListener("click", () => document.getElementById("sprint-setup-backdrop")?.classList.add("hidden"));
    document.getElementById("sprint-setup-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "sprint-setup-backdrop") e.target.classList.add("hidden");
    });
    document.getElementById("sprint-score-backdrop")?.addEventListener("click", (e) => {
      if (e.target && e.target.id === "sprint-score-backdrop") e.target.classList.add("hidden");
    });
    document.getElementById("os-num-close-x")?.addEventListener("click", () => {
      if (typeof closeOsNumModal === "function") closeOsNumModal();
      else document.getElementById("os-num-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-hb-close-x")?.addEventListener("click", () => {
      document.getElementById("os-habit-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-gl-close-x")?.addEventListener("click", () => {
      document.getElementById("os-goal-backdrop")?.classList.add("hidden");
    });
    document.getElementById("os-sn-close-x")?.addEventListener("click", () => {
      document.getElementById("os-snap-note-backdrop")?.classList.add("hidden");
    });
    document.getElementById("sprint-setup-start")?.addEventListener("click", () => {
      const now = Date.now();
      callSprintState = {
        active: true,
        targetMin: callSprintSelectedMin,
        startMs: now,
        endMs: now + callSprintSelectedMin * 60000,
        dials: 0,
        connects: 0,
        followups: 0,
        booked: 0,
      };
      saveCallSprint();
      document.getElementById("sprint-setup-backdrop")?.classList.add("hidden");
      ensureCallSprintTicker();
      if (listViewMode === "focus") renderList();
      showGlobalToast(`Call Sprint started (${callSprintSelectedMin}m)`);
    });
    document.getElementById("sprint-score-close")?.addEventListener("click", () => document.getElementById("sprint-score-backdrop")?.classList.add("hidden"));
    document.getElementById("sprint-score-log")?.addEventListener("click", async () => {
      if (!lastCompletedSprint) return;
      const sp = lastCompletedSprint;
      lastCompletedSprint = null;
      document.getElementById("sprint-score-backdrop")?.classList.add("hidden");
      if (typeof logFocusSession === "function") {
        await logFocusSession(sp.elapsedMin, `Call Sprint (${sp.dials} dials, ${sp.booked} booked)`, "Outreach");
      }
      showGlobalToast(`Logged ${sp.elapsedMin}m Call Sprint to Focus`);
    });
    if (callSprintState && callSprintState.active) ensureCallSprintTicker();

