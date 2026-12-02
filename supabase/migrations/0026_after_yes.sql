-- Jobs D: a Yes queues people + drafts on its own, delayed so several Yeses share one run.
alter table public.run_requests add column if not exists not_before timestamptz;
alter table public.run_requests drop constraint if exists run_requests_kind_check;
alter table public.run_requests add constraint run_requests_kind_check
  check (kind in ('find-jobs', 'find-people', 'draft-all', 'run-all', 'after-yes', 'send-now', 'nudge'));
alter table public.run_requests drop constraint if exists run_requests_trigger_check;
alter table public.run_requests add constraint run_requests_trigger_check check (trigger in ('manual', 'schedule', 'cloud', 'auto'));
