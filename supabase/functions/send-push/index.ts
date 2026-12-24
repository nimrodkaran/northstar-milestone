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

      const dueNow: { brand: string; timeStr: string }[] = [];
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
          dueNow.push({ brand: String(l.brand_name || "Lead"), timeStr: formatTime12h(ft) });
        }
      }

      if (!dueNow.length) {
        return new Response(
          JSON.stringify({ ok: true, skipped: true, reason: "No callbacks due in window" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      if (dueNow.length === 1) {
        title = `Call Back: ${dueNow[0].brand}`;
        message = `Scheduled for ${dueNow[0].timeStr}. Tap to open Northstar CRM.`;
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

    const payload = JSON.stringify({ title, body: message, url, tag: mode === "test" ? "northstar-test" : "northstar-digest" });
    let sent = 0;
    let removed = 0;
    const errors: string[] = [];

    for (const s of subs ?? []) {
      const subscription = {
        endpoint: s.endpoint,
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
