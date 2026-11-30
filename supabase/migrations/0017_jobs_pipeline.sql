-- Jobs pipeline: companies, roles with triage and stage, contacts, drafts, laptop runs, settings and agent tokens.

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_key text not null unique,
  domain text,
  sources text[] not null default '{}',
  yc boolean not null default false,
  yc_batch text,
  size text,
  linkedin_url text,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.job_postings add column if not exists company_id uuid references public.companies (id) on delete set null;
alter table public.job_postings add column if not exists source text not null default 'manual';
alter table public.job_postings add column if not exists fit text check (fit is null or fit in ('high', 'medium', 'low'));
alter table public.job_postings add column if not exists fit_note text;
alter table public.job_postings add column if not exists jd_text text;
alter table public.job_postings add column if not exists triage text not null default 'yes' check (triage in ('new', 'yes', 'no'));
alter table public.job_postings add column if not exists stage text not null default 'people' check (stage in ('people', 'ready', 'drafted', 'reached-out', 'replied', 'closed'));
alter table public.job_postings add column if not exists found_at timestamptz not null default now();
create index if not exists job_postings_triage_idx on public.job_postings (triage, found_at desc);

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null default '',
  title text,
  linkedin_url text,
  email text,
  email_source text check (email_source is null or email_source in ('apollo', 'manual', 'import')),
  notes text,
  created_at timestamptz not null default now(),
  unique (company_id, linkedin_url),
  unique (company_id, email)
);

create table if not exists public.drafts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.job_postings (id) on delete cascade,
  contact_id uuid references public.contacts (id) on delete set null,
  subject text not null default '',
  body text not null default '',
  brief jsonb,
  model text,
  gmail_draft_id text,
  gmail_url text,
  status text not null default 'drafted' check (status in ('drafted', 'send-queued', 'sent', 'failed')),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.run_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('find-jobs', 'find-people', 'draft-all', 'run-all', 'send-now', 'nudge')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'skipped')),
  trigger text not null default 'manual' check (trigger in ('manual', 'schedule', 'cloud')),
  log text not null default '',
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists run_requests_status_idx on public.run_requests (status, created_at);

create table if not exists public.hub_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.agent_tokens (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'agent',
  token_hash text not null unique,
  scopes text[] not null default '{}',
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

do $$
declare t text;
begin
  foreach t in array array['companies', 'contacts', 'drafts', 'run_requests', 'hub_settings', 'agent_tokens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
  end loop;
  -- The local runner (hub_worker): read, add and update pipeline rows. No deletes, no tokens.
  foreach t in array array['companies', 'contacts', 'drafts', 'run_requests', 'job_postings', 'hub_settings'] loop
    execute format('grant select, insert, update on public.%I to hub_worker', t);
    execute format('drop policy if exists worker_all on public.%I', t);
    execute format('create policy worker_all on public.%I for all to hub_worker using (true) with check (true)', t);
  end loop;
end $$;
