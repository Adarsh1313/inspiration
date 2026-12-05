-- Hub revamp slice G: Haiku suggests Interview or Rejected from a real reply; the user confirms or dismisses it.
alter table public.outreach_emails add column if not exists reply_suggestion text;
alter table public.outreach_emails drop constraint if exists outreach_emails_reply_suggestion_check;
alter table public.outreach_emails add constraint outreach_emails_reply_suggestion_check check (reply_suggestion is null or reply_suggestion in ('interview', 'rejected', 'replied'));
alter table public.outreach_emails add column if not exists reply_suggestion_reason text;
alter table public.outreach_emails add column if not exists reply_suggestion_state text;
alter table public.outreach_emails drop constraint if exists outreach_emails_reply_suggestion_state_check;
alter table public.outreach_emails add constraint outreach_emails_reply_suggestion_state_check check (reply_suggestion_state is null or reply_suggestion_state in ('confirmed', 'dismissed'));
alter table public.job_postings drop constraint if exists job_postings_reject_reason_check;
alter table public.job_postings add constraint job_postings_reject_reason_check check (reject_reason is null or reject_reason in ('too-senior', 'wrong-domain', 'other', 'rejected'));
