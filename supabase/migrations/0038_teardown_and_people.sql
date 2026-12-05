-- Hub revamp slice E: one founder teardown per company, and which drafts carry it.
alter table public.companies add column if not exists teardown_md text;
alter table public.companies add column if not exists teardown_at timestamptz;
alter table public.drafts add column if not exists teardown boolean not null default false;
