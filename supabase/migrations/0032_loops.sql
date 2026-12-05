-- Loops: what is done and what is left, per project (nightly from Claude Code transcripts, or added by hand).
create table if not exists public.loops (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete set null,
  project_label text not null default '',
  key text unique,
  title text not null,
  done text not null default '',
  left_text text not null default '',
  tag text not null default '' check (tag in ('', 'review', 'decide', 'next step')),
  source text not null default 'manual' check (source in ('claude-code', 'manual')),
  chat_url text,
  note text not null default '',
  remind_on date,
  status text not null default 'open' check (status in ('open', 'waiting', 'closed')),
  sessions int not null default 0,
  last_session_at timestamptz,
  closed_at timestamptz,
  summary_state text not null default 'none' check (summary_state in ('none', 'queued', 'done', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists loops_status_idx on public.loops (status, updated_at desc);
create table if not exists public.loop_days (
  day date primary key,
  line text not null default '',
  created_at timestamptz not null default now()
);
alter table public.loops enable row level security;
alter table public.loop_days enable row level security;
drop policy if exists owner_all on public.loops;
create policy owner_all on public.loops for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists owner_all on public.loop_days;
create policy owner_all on public.loop_days for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update on public.loops, public.loop_days to hub_worker;
drop policy if exists worker_all on public.loops;
create policy worker_all on public.loops for all to hub_worker using (true) with check (true);
drop policy if exists worker_all on public.loop_days;
create policy worker_all on public.loop_days for all to hub_worker using (true) with check (true);
