-- Thoughts: a group remembers the project it sends to (set the first time, matched by name until then).
alter table public.note_groups add column if not exists project_id uuid references public.projects (id) on delete set null;
