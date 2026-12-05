-- Projects revamp: run a project's dev server from its card, and cache its open GitHub issues.
create table if not exists public.project_servers (
  project_id uuid primary key references public.projects (id) on delete cascade,
  status text not null default 'stopped' check (status in ('starting', 'running', 'stopping', 'stopped', 'failed')),
  pid int,
  port int,
  url text,
  note text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.project_servers enable row level security;
drop policy if exists owner_all on public.project_servers;
create policy owner_all on public.project_servers for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update on public.project_servers to hub_worker;
drop policy if exists worker_all on public.project_servers;
create policy worker_all on public.project_servers for all to hub_worker using (true) with check (true);

alter table public.projects add column if not exists issues jsonb not null default '[]'::jsonb;
alter table public.projects add column if not exists issues_synced_at timestamptz;
grant update (issues, issues_synced_at) on public.projects to hub_worker;
alter publication supabase_realtime add table public.project_servers;
