-- Hub revamp slice F: sent mail read straight from Gmail (no tracker row), drafts matched to their sent thread,
-- and the Re-import Gmail / Sync tracking controls as run kinds.
alter table public.outreach_emails add column if not exists source text not null default 'tracker';
alter table public.outreach_emails drop constraint if exists outreach_emails_source_check;
alter table public.outreach_emails add constraint outreach_emails_source_check check (source in ('tracker', 'gmail'));
create index if not exists outreach_emails_thread_idx on public.outreach_emails (thread_id);
alter table public.drafts add column if not exists thread_id text;
alter table public.run_requests drop constraint if exists run_requests_kind_check;
alter table public.run_requests add constraint run_requests_kind_check check (kind in (
  'find-jobs', 'fetch-jobs', 'find-people', 'draft-all', 'run-all', 'after-yes', 'send-now', 'nudge', 'enrich-cards',
  'loops-sync', 'loop-summary', 'project-run', 'project-sync', 'gmail-import', 'sync-tracking'));
