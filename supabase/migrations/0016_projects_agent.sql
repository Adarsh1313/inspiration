-- Projects agent: day blocks can be sent to Claude too, and approved requests remember their GitHub issue.
alter table public.claude_requests drop constraint if exists claude_requests_source_check;
alter table public.claude_requests add constraint claude_requests_source_check check (source in ('thoughts', 'projects'));
alter table public.claude_requests add column if not exists entry_id uuid references public.project_entries (id) on delete set null;
alter table public.claude_requests add column if not exists issue_url text;
alter table public.claude_requests add column if not exists issue_number int;
alter table public.claude_requests add column if not exists decided_at timestamptz;
