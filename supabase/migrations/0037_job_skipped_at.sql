-- Hub revamp slice D: Skipped is triage 'no' plus when it was skipped. Undo clears both. Skips older than 30 days are hidden, not deleted.
alter table public.job_postings add column if not exists skipped_at timestamptz;
update public.job_postings set skipped_at = found_at where triage = 'no' and skipped_at is null;
