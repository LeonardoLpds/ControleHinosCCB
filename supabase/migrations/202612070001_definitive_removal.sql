-- Issue #28: removals are definitive (ADR 0005 supersedes ADR 0003).
--
-- Removing a Culto or an Execução now deletes the row. The removed/restored
-- columns, the restore RPCs, the audit trigger and the audit table are gone.
-- RLS keeps the previous permissions for direct deletes: admin removes a
-- Culto, write/admin removes an Execução, read removes nothing.
--
-- Rollback (forward-only migration): recreate the soft-delete columns, audit
-- table and triggers from 202612040001_pilot.sql, then restore the original
-- bodies of remove_performance, restore_performance and set_service_removed.
-- The purge of logically removed rows cannot be rolled back.

-- The removal RPC stays for existing clients, but it deletes instead of
-- flagging the row.
create or replace function public.remove_performance(target_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  delete from public.performances p using public.services s
  where p.id=target_id and p.service_id=s.id and s.congregation_id=public.current_congregation_id();
  if not found then raise exception 'performance_not_found'; end if;
end $$;

drop function if exists public.restore_performance(uuid);
drop function if exists public.set_service_removed(uuid, boolean);

-- No row is logically removed anymore, so the active-service lookup and the
-- correction guard no longer filter on removed_at.
create or replace function public.append_performance(
  target_date date, target_type public.service_type, song_kind public.song_kind, song_number integer,
  liturgical_position public.liturgical_position, submission_id uuid
) returns public.performances language plpgsql security definer set search_path = ''
as $$
declare cid uuid := public.current_congregation_id(); sid uuid; result public.performances;
begin
  if cid is null or public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  if (song_kind='hymn' and song_number not between 1 and 480) or (song_kind='chorus' and song_number not between 1 and 6) then raise exception 'invalid_song_number'; end if;
  perform pg_advisory_xact_lock(hashtextextended(cid::text || target_date::text || target_type::text,0));
  select id into sid from public.services where congregation_id=cid and service_date=target_date and service_type=target_type order by created_at limit 1 for update;
  if sid is null then insert into public.services(congregation_id,service_date,service_type,created_by) values(cid,target_date,target_type,auth.uid()) returning id into sid; end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text,1));
  select * into result from public.performances where service_id=sid and idempotency_key=submission_id;
  if found then return result; end if;
  insert into public.performances(service_id,kind,number,position,ordinal,created_by,idempotency_key)
  select sid,song_kind,song_number,liturgical_position,coalesce(max(ordinal),0)+1,auth.uid(),submission_id from public.performances where service_id=sid
  returning * into result;
  return result;
end $$;

create or replace function public.update_performance(target_id uuid, song_kind public.song_kind, song_number integer, liturgical_position public.liturgical_position)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  if (song_kind='hymn' and song_number not between 1 and 480) or (song_kind='chorus' and song_number not between 1 and 6) then raise exception 'invalid_song_number'; end if;
  update public.performances p set kind=song_kind,number=song_number,position=liturgical_position,updated_at=now(),updated_by=auth.uid()
  from public.services s where p.id=target_id and p.service_id=s.id and s.congregation_id=public.current_congregation_id();
  if not found then raise exception 'performance_not_found'; end if;
end $$;

-- The audit table only recorded removals and restorations (whole-repo search),
-- so it goes away with the trigger that fed it.
drop trigger if exists audit_service_removals on public.services;
drop trigger if exists audit_performance_removals on public.performances;
drop function if exists public.audit_soft_delete();
drop table if exists public.audit_log;

-- Rows that were logically removed must not reappear as active records.
-- Triggers are already gone, so this purge is not audited. Performances go
-- first; deleting a service then cascades to its remaining performances.
delete from public.performances where removed_at is not null;
delete from public.services where removed_at is not null;

alter table public.services
  drop column if exists removed_at,
  drop column if exists removed_by,
  drop column if exists restored_at,
  drop column if exists restored_by;

alter table public.performances
  drop column if exists removed_at,
  drop column if exists removed_by,
  drop column if exists restored_at,
  drop column if exists restored_by;

-- Deletion is a plain DELETE, so RLS carries the same permissions the
-- removal RPCs had.
drop policy if exists services_delete on public.services;
create policy services_delete on public.services for delete to authenticated
  using (congregation_id = public.current_congregation_id() and public.current_role() = 'admin');

drop policy if exists performances_delete on public.performances;
create policy performances_delete on public.performances for delete to authenticated
  using (
    public.current_role() in ('write','admin')
    and exists (
      select 1 from public.services s
      where s.id = service_id and s.congregation_id = public.current_congregation_id()
    )
  );

grant delete on public.services, public.performances to authenticated;
