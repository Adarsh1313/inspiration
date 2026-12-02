-- Jobs B: each person has a role (picks the email skill) and can be marked reached out (no details needed).
alter table public.contacts add column if not exists person_role text check (person_role is null or person_role in ('founder', 'hr', 'pm', 'other'));
alter table public.contacts add column if not exists reached_out boolean not null default false;
