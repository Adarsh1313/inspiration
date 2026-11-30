-- Last 4 characters of each token, so a token on screen can be matched to its row in the list.
alter table public.extension_tokens add column if not exists hint text;
alter table public.agent_tokens add column if not exists hint text;
