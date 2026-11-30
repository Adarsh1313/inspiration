-- Today: one categorised event per hub write, and the stored morning briefs.
create table if not exists public.action_events (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  day date not null default (now() at time zone 'Asia/Kolkata')::date,
  category text not null check (category in ('jobs', 'cold-email', 'projects', 'design', 'watch', 'thoughts', 'runs')),
  kind text not null default '',
  title text not null,
  detail text,
  status text not null default 'done' check (status in ('done', 'queued', 'pending', 'failed')),
  url text,
  ref_id text
);
create index if not exists action_events_day_idx on public.action_events (day, at);
alter table public.action_events enable row level security;
drop policy if exists owner_all on public.action_events;
create policy owner_all on public.action_events for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert on public.action_events to hub_worker;
drop policy if exists worker_read on public.action_events;
create policy worker_read on public.action_events for select to hub_worker using (true);
drop policy if exists worker_insert on public.action_events;
create policy worker_insert on public.action_events for insert to hub_worker with check (true);

create table if not exists public.briefs (
  day date primary key,
  built_at timestamptz not null default now(),
  sections jsonb not null default '[]'::jsonb,
  emailed_at timestamptz,
  email_error text
);
alter table public.briefs enable row level security;
drop policy if exists owner_all on public.briefs;
create policy owner_all on public.briefs for all to authenticated using (public.is_owner()) with check (public.is_owner());
