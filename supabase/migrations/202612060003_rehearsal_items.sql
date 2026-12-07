-- Issue #14: post-performance rehearsal flagging and the Ensaio Mensal screen.
--
-- Rollback (forward-only migration):
--   drop function if exists public.reopen_rehearsal_item(uuid);
--   drop function if exists public.resolve_rehearsal_item(uuid);
--   drop function if exists public.mark_for_rehearsal(public.song_kind, integer, text, uuid);
--   alter publication supabase_realtime drop table if exists public.rehearsal_items;
--   drop table if exists public.rehearsal_items;

create table public.rehearsal_items (
  id uuid primary key default gen_random_uuid(),
  congregation_id uuid not null references public.congregations(id) on delete cascade,
  performance_id uuid references public.performances(id) on delete set null,
  kind public.song_kind not null,
  number integer not null,
  reason text not null check (length(trim(reason)) > 0),
  status text not null default 'pending' check (status in ('pending', 'done')),
  created_by uuid not null references auth.users(id),
  done_by uuid references auth.users(id),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'hymn' and number between 1 and 480) or (kind = 'chorus' and number between 1 and 6))
);

create index rehearsal_items_congregation_status_idx
  on public.rehearsal_items(congregation_id, status, created_at desc);

alter table public.rehearsal_items enable row level security;

revoke all on public.rehearsal_items from anon, authenticated;
grant select on public.rehearsal_items to authenticated;

create policy rehearsal_items_read on public.rehearsal_items
  for select to authenticated
  using (congregation_id = public.current_congregation_id());

create function public.mark_for_rehearsal(
  song_kind public.song_kind,
  song_number integer,
  item_reason text,
  target_performance uuid default null
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare cid uuid := public.current_congregation_id(); new_id uuid;
begin
  if cid is null or public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  if (song_kind = 'hymn' and song_number not between 1 and 480)
     or (song_kind = 'chorus' and song_number not between 1 and 6) then
    raise exception 'invalid_song_number';
  end if;
  if trim(coalesce(item_reason,'')) = '' then raise exception 'reason_required'; end if;
  if target_performance is not null and not exists (
    select 1 from public.performances p
    join public.services s on s.id = p.service_id
    where p.id = target_performance and s.congregation_id = cid
  ) then
    raise exception 'performance_not_found';
  end if;
  insert into public.rehearsal_items(congregation_id, performance_id, kind, number, reason, created_by)
  values (cid, target_performance, song_kind, song_number, trim(item_reason), auth.uid())
  returning id into new_id;
  return new_id;
end $$;

create function public.resolve_rehearsal_item(item_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare cid uuid := public.current_congregation_id();
begin
  if cid is null or public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  update public.rehearsal_items
  set status = 'done', done_by = auth.uid(), done_at = now()
  where id = item_id and congregation_id = cid;
  if not found then raise exception 'rehearsal_item_not_found'; end if;
end $$;

create function public.reopen_rehearsal_item(item_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare cid uuid := public.current_congregation_id();
begin
  if cid is null or public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  update public.rehearsal_items
  set status = 'pending', done_by = null, done_at = null
  where id = item_id and congregation_id = cid;
  if not found then raise exception 'rehearsal_item_not_found'; end if;
end $$;

revoke all on function public.mark_for_rehearsal(public.song_kind, integer, text, uuid),
  public.resolve_rehearsal_item(uuid),
  public.reopen_rehearsal_item(uuid) from public, anon, authenticated;
grant execute on function public.mark_for_rehearsal(public.song_kind, integer, text, uuid),
  public.resolve_rehearsal_item(uuid),
  public.reopen_rehearsal_item(uuid) to authenticated;

alter publication supabase_realtime add table public.rehearsal_items;
