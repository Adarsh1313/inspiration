-- Watch capture: the hub extension saves any page (new `page` type) and writes through scoped tokens.

alter table public.watch_items drop constraint if exists watch_items_source_type_check;
alter table public.watch_items add constraint watch_items_source_type_check check (source_type in ('youtube', 'x-post', 'page'));
alter table public.watch_items add column if not exists site_name text;

-- Extension tokens: only the sha-256 hash is stored. The /api/ext routes read this with the service role.
create table if not exists public.extension_tokens (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Chrome',
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
alter table public.extension_tokens enable row level security;
drop policy if exists owner_all on public.extension_tokens;
create policy owner_all on public.extension_tokens for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Append one line to an item's notes under a row lock, bumping rev so open drawers resync. Never conflicts.
create or replace function public.append_watch_note(p_id uuid, p_line text)
returns table (new_text text, new_rev int)
language plpgsql security invoker as $$
declare r public.watch_items;
begin
  update public.watch_items w
     set notes = case when w.notes = '' then p_line
                      when right(w.notes, 1) = E'\n' then w.notes || p_line
                      else w.notes || E'\n' || p_line end,
         rev = w.rev + 1,
         updated_at = now()
   where w.id = p_id
   returning * into r;
  if found then
    return query select r.notes, r.rev;
  end if;
end $$;
