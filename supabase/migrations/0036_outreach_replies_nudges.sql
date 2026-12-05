-- Hub revamp slice B: real replies from the Gmail thread check, and two nudge steps. Gone quiet is derived, not stored.
alter table public.outreach_emails add column if not exists reply_from text;
alter table public.outreach_emails add column if not exists reply_snippet text;
alter table public.outreach_emails add column if not exists reply_checked_at timestamptz;
alter table public.outreach_emails add column if not exists nudge1_at timestamptz;
alter table public.outreach_emails add column if not exists nudge2_at timestamptz;
-- A follow-up drafted under the old single-nudge rule counts as nudge 1.
update public.outreach_emails set nudge1_at = nudged_at where nudge_status = 'drafted' and nudged_at is not null and nudge1_at is null;
