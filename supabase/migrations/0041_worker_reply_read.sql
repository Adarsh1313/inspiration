-- Hub revamp slice G: the laptop runner (hub_worker) reads real replies and writes only Haiku's suggestion.
grant select on public.outreach_emails to hub_worker;
grant update (reply_suggestion, reply_suggestion_reason) on public.outreach_emails to hub_worker;
drop policy if exists worker_read on public.outreach_emails;
create policy worker_read on public.outreach_emails for select to hub_worker using (true);
drop policy if exists worker_suggest on public.outreach_emails;
create policy worker_suggest on public.outreach_emails for update to hub_worker using (reply_at is not null) with check (reply_at is not null);
