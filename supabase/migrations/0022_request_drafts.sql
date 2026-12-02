-- Send to Claude (hub v3 R3): a request is first drafted into a structured issue (laptop Haiku or the 12 am cloud routine),
-- the owner approves the draft, and only then does the hub create the GitHub issue.
alter table public.claude_requests drop constraint if exists claude_requests_status_check;
alter table public.claude_requests add constraint claude_requests_status_check
  check (status in ('pending', 'drafting', 'drafted', 'approved', 'rejected', 'done'));
alter table public.claude_requests add column if not exists draft_title text;
alter table public.claude_requests add column if not exists draft_body text;
alter table public.claude_requests add column if not exists draft_error text;
alter table public.claude_requests add column if not exists claimed_by text;
alter table public.claude_requests add column if not exists lease_until timestamptz;

-- Where the project lives on the laptop. Null means cloud only.
alter table public.projects add column if not exists local_path text;

-- hub_worker (laptop runner): claim and write drafts.
grant update (status, draft_title, draft_body, draft_error, claimed_by, lease_until) on public.claude_requests to hub_worker;
