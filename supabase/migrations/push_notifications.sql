-- Run this in Supabase Dashboard -> SQL Editor
-- Replace YOUR-USER-UID-HERE with your User UID from Authentication -> Users.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device_label text default '',
  daily_digest boolean not null default true,
  digest_time text not null default '09:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "owner_all_push_subscriptions" on public.push_subscriptions;
create policy "owner_all_push_subscriptions"
  on public.push_subscriptions
  for all
  to authenticated
  using (auth.uid() = 'YOUR-USER-UID-HERE'::uuid)
  with check (auth.uid() = 'YOUR-USER-UID-HERE'::uuid);

-- Optional: Schedule daily 9:00 AM IST (03:30 UTC) digest via pg_cron + pg_net
-- 1. Enable pg_cron and pg_net extensions in Database -> Extensions.
-- 2. Replace YOUR-CRON-SECRET below with the same value you set for PUSH_CRON_SECRET in Edge Function secrets.
/*
select cron.schedule(
  'northstar-daily-digest',
  '30 3 * * *',
  $$
  select net.http_post(
    url := 'https://avyvdcggmhumnxxkhlla.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR-CRON-SECRET'
    ),
    body := '{"mode":"digest"}'::jsonb
  );
  $$
);
*/
