-- The email tracker now says whether an email is job outreach or general. Existing rows with no linked role start as general.
alter table public.outreach_emails add column if not exists kind text not null default 'job' check (kind in ('job', 'general'));
alter table public.outreach_emails add column if not exists archived_at timestamptz;
update public.outreach_emails set kind = 'general' where job_id is null and kind = 'job';
