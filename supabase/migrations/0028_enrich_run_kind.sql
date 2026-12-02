-- Design health: "Fix with Claude" queues an enrich-cards run for the laptop runner.
alter table public.run_requests drop constraint if exists run_requests_kind_check;
alter table public.run_requests add constraint run_requests_kind_check
  check (kind in ('find-jobs', 'find-people', 'draft-all', 'run-all', 'after-yes', 'send-now', 'nudge', 'enrich-cards'));
