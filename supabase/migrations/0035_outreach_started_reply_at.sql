-- Hub revamp slice A: the cumulative funnel needs when outreach started per job and when a real reply came in.
alter table public.job_postings add column if not exists outreach_started_at timestamptz;
alter table public.outreach_emails add column if not exists reply_at timestamptz;
-- Jobs already said yes to started outreach under the old flow; date them by their first draft, else when found.
update public.job_postings j
   set outreach_started_at = coalesce((select min(d.created_at) from public.drafts d where d.job_id = j.id), j.found_at)
 where j.triage = 'yes' and j.outreach_started_at is null;
