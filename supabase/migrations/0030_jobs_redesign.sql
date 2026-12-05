-- Jobs redesign: experience as the main filter, unchecked links, an interview stage, archive for cold email,
-- Apollo contact ids and a jobs link per company. Additive only.
alter table public.job_postings add column if not exists years_min int;
alter table public.job_postings add column if not exists years_max int;
alter table public.job_postings add column if not exists exp_evidence text;
alter table public.job_postings add column if not exists exp_source text check (exp_source is null or exp_source in ('board', 'jd', 'llm', 'title', 'none'));
alter table public.job_postings add column if not exists exp_bucket text check (exp_bucket is null or exp_bucket in ('junior', 'unknown', 'senior'));
alter table public.job_postings add column if not exists reject_reason text check (reject_reason is null or reject_reason in ('too-senior', 'wrong-domain', 'other'));
alter table public.job_postings add column if not exists added_by_me boolean not null default false;
alter table public.job_postings add column if not exists posted_on date;
alter table public.job_postings drop constraint if exists job_postings_stage_check;
alter table public.job_postings add constraint job_postings_stage_check
  check (stage in ('people', 'ready', 'drafted', 'reached-out', 'replied', 'interview', 'closed'));

create table if not exists public.unchecked_links (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  title text not null default '',
  company text,
  source text not null default 'web',
  reason text not null default 'other' check (reason in ('blocked', 'no-jd', 'no-date', 'other')),
  status text not null default 'new' check (status in ('new', 'pulled', 'dismissed')),
  reject_reason text check (reject_reason is null or reject_reason in ('too-senior', 'wrong-domain', 'other')),
  seen_at timestamptz not null default now()
);
create index if not exists unchecked_links_status_idx on public.unchecked_links (status, seen_at desc);

alter table public.outreach_emails add column if not exists archived_at timestamptz;
alter table public.contacts add column if not exists apollo_id text unique;
alter table public.contacts add column if not exists source text;
alter table public.companies add column if not exists jobs_url text;

alter table public.unchecked_links enable row level security;
drop policy if exists owner_all on public.unchecked_links;
create policy owner_all on public.unchecked_links for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update on public.unchecked_links to hub_worker;
drop policy if exists worker_all on public.unchecked_links;
create policy worker_all on public.unchecked_links for all to hub_worker using (true) with check (true);
