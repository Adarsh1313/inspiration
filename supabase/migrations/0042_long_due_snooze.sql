-- Slice H: Long due rail on Today. Snooze a loop or a project's ideas for a day; mark a project note done.
alter table public.loops add column if not exists snoozed_until timestamptz;
alter table public.projects add column if not exists idea_snoozed_until timestamptz;
alter table public.project_entries add column if not exists done_at timestamptz;
