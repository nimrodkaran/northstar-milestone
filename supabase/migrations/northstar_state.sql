-- Run this once in Supabase Dashboard -> SQL Editor
-- Creates a tiny, RLS-locked state table for Goal, Net Worth, Habits & Focus (~5 KB total).

create table if not exists public.northstar_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  module text not null check (module in ('goal', 'net_worth', 'habits', 'focus', 'scripts')),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, module)
);

alter table public.northstar_state enable row level security;

drop policy if exists "northstar_state_owner_select" on public.northstar_state;
create policy "northstar_state_owner_select" on public.northstar_state
  for select using (auth.uid() = user_id);

drop policy if exists "northstar_state_owner_insert" on public.northstar_state;
create policy "northstar_state_owner_insert" on public.northstar_state
  for insert with check (auth.uid() = user_id);

drop policy if exists "northstar_state_owner_update" on public.northstar_state;
create policy "northstar_state_owner_update" on public.northstar_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "northstar_state_owner_delete" on public.northstar_state;
create policy "northstar_state_owner_delete" on public.northstar_state
  for delete using (auth.uid() = user_id);

create or replace function public.touch_northstar_state_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_northstar_state_updated_at on public.northstar_state;
create trigger trg_northstar_state_updated_at
  before update on public.northstar_state
  for each row execute function public.touch_northstar_state_updated_at();
