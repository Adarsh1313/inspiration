-- Hub v4 slice 6: a request sent to Claude remembers the Claude Code session that worked on it.
alter table public.claude_requests add column if not exists session_url text;
grant update (status, session_url) on public.claude_requests to hub_worker;
