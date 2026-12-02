-- Projects: the public landing page (labelled "Live site" on the card).
alter table public.projects add column if not exists live_url text check (live_url is null or live_url ~* '^https?://');
