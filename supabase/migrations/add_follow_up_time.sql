-- Run this in Supabase Dashboard -> SQL Editor
alter table public.leads
  add column if not exists follow_up_time text default '';

-- Optional: Check for exact-time call-back reminders every 5 minutes via pg_cron + pg_net.
-- (Requires pg_cron & pg_net enabled in Database -> Extensions, and Verify JWT turned OFF on send-push.)
-- Replace YOUR-CRON-SECRET with the same value as PUSH_CRON_SECRET in Edge Function secrets.
/*
select cron.schedule(
  'northstar-callback-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://avyvdcggmhumnxxkhlla.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR-CRON-SECRET'
    ),
    body := '{"mode":"reminders"}'::jsonb
  );
  $$
);
*/
