-- Jobs C: structured run results (roles found, coverage, Inbox adds, cost) and a one-line description + site per company.
alter table public.run_requests add column if not exists result jsonb;
alter table public.companies add column if not exists about text;
alter table public.companies add column if not exists site text;
