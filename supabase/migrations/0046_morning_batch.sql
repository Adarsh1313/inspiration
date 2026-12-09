-- Hub v5 slice 1: the 6:00 morning batch writes one run_requests row per step (trigger 'morning'), the last step is the brief.
alter table public.run_requests drop constraint if exists run_requests_trigger_check;
alter table public.run_requests add constraint run_requests_trigger_check check (trigger in ('manual', 'schedule', 'cloud', 'morning'));
alter table public.run_requests drop constraint if exists run_requests_kind_check;
alter table public.run_requests add constraint run_requests_kind_check check (kind in (
  'find-jobs', 'fetch-jobs', 'find-people', 'draft-all', 'run-all', 'after-yes', 'send-now', 'nudge', 'enrich-cards',
  'loops-sync', 'loop-summary', 'project-run', 'project-sync', 'gmail-import', 'sync-tracking', 'brief'));
