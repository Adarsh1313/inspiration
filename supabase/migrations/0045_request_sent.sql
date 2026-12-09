-- Hub v4 slice 6: "Send N to Claude" marks approved requests as handed to Claude (the issue gets its hub-agent label then).
alter table public.claude_requests add column if not exists sent_at timestamptz;
grant update (status, session_url, sent_at) on public.claude_requests to hub_worker;
