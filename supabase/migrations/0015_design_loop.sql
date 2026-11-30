-- Design loop: card health runs, design picks per project, and each project's design wants / avoid lists.

create table if not exists public.design_health (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  scope text not null default 'all',  -- 'all' or one card slug
  checked int not null default 0,
  issues jsonb not null default '[]'::jsonb check (jsonb_typeof(issues) = 'array')
);
create index if not exists design_health_ran_idx on public.design_health (ran_at desc);
alter table public.design_health enable row level security;
drop policy if exists owner_all on public.design_health;
create policy owner_all on public.design_health for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert on public.design_health to hub_worker;
drop policy if exists worker_read on public.design_health;
create policy worker_read on public.design_health for select to hub_worker using (true);
drop policy if exists worker_insert on public.design_health;
create policy worker_insert on public.design_health for insert to hub_worker with check (true);

create table if not exists public.design_picks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  card_slug text not null,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (project_id, card_slug)
);
alter table public.design_picks enable row level security;
drop policy if exists owner_all on public.design_picks;
create policy owner_all on public.design_picks for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.design_picks to hub_worker;
grant insert (project_id, card_slug, reason) on public.design_picks to hub_worker;
drop policy if exists worker_read on public.design_picks;
create policy worker_read on public.design_picks for select to hub_worker using (true);
drop policy if exists worker_insert on public.design_picks;
create policy worker_insert on public.design_picks for insert to hub_worker with check (true);

alter table public.projects add column if not exists design_wants text[] not null default '{}';
alter table public.projects add column if not exists design_avoid text[] not null default '{}';
