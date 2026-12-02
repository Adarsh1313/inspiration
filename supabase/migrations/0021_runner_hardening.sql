-- Runner hardening (hub v3 R4): heartbeat, lease recovery, usage-limit wait, per-step status.
alter table public.run_requests drop constraint if exists run_requests_status_check;
alter table public.run_requests add constraint run_requests_status_check
  check (status in ('queued', 'running', 'done', 'failed', 'skipped', 'waiting-limit'));
alter table public.run_requests add column if not exists retry_after timestamptz;
alter table public.run_requests add column if not exists heartbeat_at timestamptz;
alter table public.run_requests add column if not exists attempts int not null default 0;
-- { "<step>": "done" | "failed" } so a retry resumes from the failed step.
alter table public.run_requests add column if not exists steps jsonb not null default '{}'::jsonb;
