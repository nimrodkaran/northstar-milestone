// Supabase Edge Function: send-push
// Sends Web Push notifications to all saved push_subscriptions for the user.
// Required secrets (set via Supabase Dashboard -> Edge Functions -> Secrets):
//   VAPID_PUBLIC_KEY
//   VAPID_PRIVATE_KEY
//   VAPID_SUBJECT (e.g. "mailto:nimrodkaran2@gmail.com")
//   PUSH_CRON_SECRET (optional secret header for pg_cron calls)
// Automatically provided by Supabase:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function nowMinutesIST(): { today: string; mins: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return { today: `${y}-${m}-${d}`, mins: hh * 60 + mm };
}

function formatTime12h(hhmm: string): string {
  const m = String(hhmm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return hhmm;
  const h = Number(m[1]);
  const min = m[2];
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${min} ${ampm}`;
}

function hhmmToMins(hhmm: string): number | null {
  const m = String(hhmm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function b64url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem.replace(/-----BEGIN [^-]+-----/g, "").replace(/-----END [^-]+-----/g, "").replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function getFcmAccessToken(saJsonRaw: string): Promise<{ token: string; projectId: string } | null> {
  if (!saJsonRaw) return null;
  const sa = JSON.parse(saJsonRaw);
  const clientEmail = String(sa.client_email || "").trim();
  const privateKeyPem = String(sa.private_key || "").replace(/\\n/g, "\n").trim();
  const projectId = String(sa.project_id || "").trim();
  if (!clientEmail || !privateKeyPem || !projectId) return null;

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: clientEmail,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const jwt = `${unsigned}.${b64url(sig)}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(jwt)}`,
  });
  if (!res.ok) throw new Error(`FCM OAuth failed (${res.status}): ${await res.text()}`);
  const data = await res.json();
  return { token: String(data.access_token || ""), projectId };
}

async function sendFcmNotification(
  fcmAuth: { token: string; projectId: string },
  deviceToken: string,
  title: string,
  body: string,
  tag: string,
  leadId: string = "",
): Promise<{ ok: boolean; dead?: boolean; error?: string }> {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${fcmAuth.projectId}/messages:send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${fcmAuth.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: {
        token: deviceToken,
        notification: { title, body },
        data: { title, body, tag, lead_id: String(leadId || "") },
        android: {
          priority: "HIGH",
          notification: { sound: "default", tag },
        },
      },
    }),
  });
  if (res.ok) return { ok: true };
  const errText = await res.text();
  const isDead = res.status === 404 || errText.includes("UNREGISTERED") || errText.includes("INVALID_ARGUMENT");
  return { ok: false, dead: isDead, error: `FCM ${res.status}: ${errText.slice(0, 160)}` };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").trim();
    const serviceKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
    const vapidPub = (Deno.env.get("VAPID_PUBLIC_KEY") ?? "").trim().replace(/^["']|["']$/g, "").replace(/=+$/g, "");
    const vapidPriv = (Deno.env.get("VAPID_PRIVATE_KEY") ?? "").trim().replace(/^["']|["']$/g, "").replace(/=+$/g, "");
    const vapidSub = (Deno.env.get("VAPID_SUBJECT") ?? "mailto:nimrodkaran2@gmail.com").trim();
    const cronSecret = (Deno.env.get("PUSH_CRON_SECRET") ?? "").trim();

    if (!supabaseUrl || !serviceKey || !vapidPub || !vapidPriv) {
      return new Response(
        JSON.stringify({ error: "Missing required Edge Function secrets" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    webpush.setVapidDetails(vapidSub, vapidPub, vapidPriv);
    const admin = createClient(supabaseUrl, serviceKey);

    // Auth check: either valid Supabase user JWT OR matching x-cron-secret header
    const authHeader = req.headers.get("authorization") ?? "";
    const providedCron = req.headers.get("x-cron-secret") ?? "";
    let isAuthorized = Boolean(cronSecret && providedCron && providedCron === cronSecret);
    let userIdFilter: string | null = null;

    if (!isAuthorized && authHeader.startsWith("Bearer ")) {
      const jwt = authHeader.slice(7);
      const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
      if (!userErr && userData?.user?.id) {
        isAuthorized = true;
        userIdFilter = userData.user.id;
      }
    }

    if (!isAuthorized) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const mode = String(body?.mode || "digest");

    let title = String(body?.title || "Northstar CRM");
    let message = String(body?.body || "");
    let leadId = String(body?.lead_id || "").trim();
    const url = String(body?.url || "./");

    if (mode === "test") {
      title = title || "Northstar CRM";
      message = message || "Push notifications are working!";
    } else if (mode === "reminders") {
      const { today, mins: nowMins } = nowMinutesIST();
      const windowMins = Math.max(1, Math.min(30, Number(body?.window_minutes || 5)));
      const { data: leads, error: leadsErr } = await admin
        .from("leads")
        .select("id, brand_name, status, follow_up_date, follow_up_time");
      if (leadsErr) throw leadsErr;

      const dueNow: { id: string; brand: string; timeStr: string }[] = [];
      for (const l of leads ?? []) {
        const st = String(l.status || "");
        if (st === "Won" || st === "Lost") continue;
        const fu = String(l.follow_up_date || "").slice(0, 10);
        const ft = String(l.follow_up_time || "").trim().slice(0, 5);
        if (fu !== today || !ft) continue;
        const leadMins = hhmmToMins(ft);
        if (leadMins === null) continue;
        const diff = nowMins - leadMins;
        if (diff >= 0 && diff < windowMins) {
          dueNow.push({ id: String(l.id || ""), brand: String(l.brand_name || "Lead"), timeStr: formatTime12h(ft) });
        }
      }

      if (!dueNow.length) {
        return new Response(
          JSON.stringify({ ok: true, skipped: true, reason: "No callbacks due in window" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (dueNow.length === 1) {
        leadId = dueNow[0].id;
        title = `Call Back: ${dueNow[0].brand}`;
        message = `Scheduled for ${dueNow[0].timeStr}. Tap to open lead.`;
      } else {
        title = `${dueNow.length} Call-Backs Due Now`;
        message = dueNow.map((x) => `${x.brand} (${x.timeStr})`).join(" · ");
      }
    } else if (mode === "digest") {
      const { today } = nowMinutesIST();
      const { data: leads, error: leadsErr } = await admin
        .from("leads")
        .select("status, follow_up_date, date_contacted");
      if (leadsErr) throw leadsErr;

      let toCall = 0;
      let fuDue = 0;
      let overdue = 0;
      for (const l of leads ?? []) {
        const st = String(l.status || "");
        if (st === "Won" || st === "Lost") continue;
        const dc = String(l.date_contacted || "").slice(0, 10);
        const fu = String(l.follow_up_date || "").slice(0, 10);
        if (st === "To Call" && (!dc || dc <= today)) {
          toCall += 1;
        }
        if (fu && fu <= today) {
          fuDue += 1;
          if (fu < today) overdue += 1;
        }
      }

      if (toCall === 0 && fuDue === 0 && !body?.force) {
        return new Response(
          JSON.stringify({ ok: true, skipped: true, reason: "Nothing due today" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      title = "Northstar CRM · Today's Focus";
      const parts: string[] = [];
      if (toCall > 0) parts.push(`${toCall} To Call`);
      if (fuDue > 0) parts.push(`${fuDue} Follow-up${fuDue === 1 ? "" : "s"}${overdue > 0 ? ` (${overdue} overdue)` : ""}`);
      message = parts.length ? `${parts.join(" · ")} due today.` : "All caught up for today!";
    }

    let subQuery = admin.from("push_subscriptions").select("id, endpoint, p256dh, auth, user_id");
    if (userIdFilter) subQuery = subQuery.eq("user_id", userIdFilter);
    const { data: subs, error: subErr } = await subQuery;
    if (subErr) throw subErr;

    const nowTs = Date.now();
    const payloadObj = {
      title,
      body: message,
      url,
      tag: mode === "test"
        ? `northstar-test-${nowTs}`
        : (mode === "custom" ? `northstar-dial-${nowTs}` : `northstar-digest-${nowTs}`),
    };
    const payload = JSON.stringify(payloadObj);
    const fcmSaRaw = (Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") ?? "").trim();
    const hasFcmSub = (subs ?? []).some((s) => String(s.endpoint || "").startsWith("fcm:"));
    let fcmAuth: { token: string; projectId: string } | null = null;
    const errors: string[] = [];
    if (hasFcmSub && fcmSaRaw) {
      try {
        fcmAuth = await getFcmAccessToken(fcmSaRaw);
      } catch (err: unknown) {
        errors.push(String(err));
      }
    }
    let sent = 0;
    let removed = 0;

    for (const s of subs ?? []) {
      const ep = String(s.endpoint || "");
      if (ep.startsWith("fcm:")) {
        if (!fcmAuth) {
          errors.push("FCM subscription found but FIREBASE_SERVICE_ACCOUNT_JSON secret is missing");
          continue;
        }
        const deviceToken = ep.slice(4).trim();
        const r = await sendFcmNotification(fcmAuth, deviceToken, title, message, payloadObj.tag, leadId);
        if (r.ok) {
          sent += 1;
        } else if (r.dead) {
          await admin.from("push_subscriptions").delete().eq("id", s.id);
          removed += 1;
        } else if (r.error) {
          errors.push(r.error);
        }
        continue;
      }
      const subscription = {
        endpoint: ep,
        keys: { p256dh: s.p256dh, auth: s.auth },
      };
      try {
        await webpush.sendNotification(subscription, payload);
        sent += 1;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          // Subscription expired or unsubscribed — clean it up
          await admin.from("push_subscriptions").delete().eq("id", s.id);
          removed += 1;
        } else {
          errors.push(String(err));
        }
      }
    }

    return new Response(
      JSON.stringify({ ok: true, sent, removed, total: (subs ?? []).length, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: unknown) {
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
