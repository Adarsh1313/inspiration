-- A shared queue of work handed to Claude from the hub. Rows start pending; nothing runs until a request is
-- approved (the projects-agent spec turns approved rows into issues and PRs). Thoughts v2 is the first source.
create table if not exists public.claude_requests (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('thoughts')),
  project_id uuid references public.projects (id) on delete set null,
  ask text check (ask is null or length(ask) <= 500),
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists claude_requests_status_idx on public.claude_requests (status, created_at desc);

alter table public.claude_requests enable row level security;
drop policy if exists owner_all on public.claude_requests;
create policy owner_all on public.claude_requests for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- hub_worker (hub CLI / nightly routine): read requests and move their status. Nothing else.
grant select on public.claude_requests to hub_worker;
grant update (status) on public.claude_requests to hub_worker;
drop policy if exists worker_read on public.claude_requests;
create policy worker_read on public.claude_requests for select to hub_worker using (true);
drop policy if exists worker_update on public.claude_requests;
create policy worker_update on public.claude_requests for update to hub_worker using (true) with check (true);
