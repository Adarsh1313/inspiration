-- Thoughts v2: notes can be resized (null = base size) and marked as sent to Claude.
alter table public.notes add column if not exists w real check (w is null or w > 0);
alter table public.notes add column if not exists h real check (h is null or h > 0);
alter table public.notes add column if not exists sent_at timestamptz;
