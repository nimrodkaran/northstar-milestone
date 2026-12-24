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

function todayIsoIST(): string {
  // Format current date in Asia/Kolkata (YYYY-MM-DD)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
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
    } else if (mode === "digest") {
      const today = todayIsoIST();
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
