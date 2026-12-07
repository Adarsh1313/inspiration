-- Fresh start (7 Dec 2026): roles found before 25 Nov leave New and Pipeline for a manual "To be filtered" review,
-- and every tracked cold email is cleared so tracking restarts from today's sends.
alter table public.job_postings add column if not exists parked text check (parked is null or parked in ('new', 'pipeline'));
alter table public.job_postings add column if not exists parked_at timestamptz;
create index if not exists job_postings_parked_idx on public.job_postings (parked) where parked is not null;

update public.job_postings
set parked = case when triage = 'yes' then 'pipeline' else 'new' end, parked_at = now()
where found_at < '2026-11-25T00:00:00+05:30' and triage in ('new', 'yes') and parked is null;

delete from public.outreach_emails;
