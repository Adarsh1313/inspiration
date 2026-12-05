-- New run kinds for the redesign (fetch-jobs, loops, projects) and the per-source funnel of each fetch run.
alter table public.run_requests drop constraint if exists run_requests_kind_check;
alter table public.run_requests add constraint run_requests_kind_check
  check (kind in ('find-jobs', 'fetch-jobs', 'find-people', 'draft-all', 'run-all', 'after-yes', 'send-now', 'nudge', 'enrich-cards', 'loops-sync', 'loop-summary', 'project-run', 'project-sync'));

create table if not exists public.source_runs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.run_requests (id) on delete cascade,
  source text not null,
  seen int not null default 0,
  opened int not null default 0,
  blocked int not null default 0,
  has_date int not null default 0,
  has_experience int not null default 0,
  passed int not null default 0,
  shortlisted int not null default 0,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists source_runs_created_idx on public.source_runs (source, created_at desc);
alter table public.source_runs enable row level security;
drop policy if exists owner_all on public.source_runs;
create policy owner_all on public.source_runs for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update on public.source_runs to hub_worker;
drop policy if exists worker_all on public.source_runs;
create policy worker_all on public.source_runs for all to hub_worker using (true) with check (true);
