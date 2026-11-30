-- Cold email: summaries pushed by the email-tracker extension, linked to roles and contacts, with nudge state.
create table if not exists public.outreach_emails (
  id uuid primary key default gen_random_uuid(),
  tracker_id text not null unique,
  recipient text not null,
  recipient_name text,
  company text,
  subject text not null default '',
  thread_id text,
  sent_at timestamptz not null,
  first_open_at timestamptz,
  last_activity_at timestamptz,
  opens int not null default 0,
  replied boolean not null default false,
  bounced boolean not null default false,
  job_id uuid references public.job_postings (id) on delete set null,
  contact_id uuid references public.contacts (id) on delete set null,
  nudge_status text not null default 'none' check (nudge_status in ('none', 'queued', 'drafted')),
  nudged_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists outreach_emails_sent_idx on public.outreach_emails (sent_at desc);
alter table public.outreach_emails enable row level security;
drop policy if exists owner_all on public.outreach_emails;
create policy owner_all on public.outreach_emails for all to authenticated using (public.is_owner()) with check (public.is_owner());
