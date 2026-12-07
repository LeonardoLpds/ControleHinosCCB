-- Issue #17: access requests for write/admin, approval with the requested role,
-- and the last-admin guard from ADR 0001 (no identity-confirmation exception).
--
-- Rollback (forward-only migration; restore the function bodies from
-- 202612040001_pilot.sql and 202612060004_admin_invites.sql):
--   drop function if exists public.request_access(public.access_role);
--   alter table public.write_requests drop constraint if exists write_requests_requested_role_check;
--   alter table public.write_requests drop column if exists requested_role;
--   drop function if exists public.assert_another_admin(uuid, uuid);
--   -- then create or replace request_writing_access, review_write_request,
--   -- leave_congregation, set_member_role and remove_member with the old bodies.

-- Existing requests were all for writing access, so the default preserves them.
alter table public.write_requests
  add column if not exists requested_role public.access_role not null default 'write';
alter table public.write_requests
  drop constraint if exists write_requests_requested_role_check;
alter table public.write_requests
  add constraint write_requests_requested_role_check check (requested_role in ('write','admin'));

create function public.request_access(target_role public.access_role default 'write')
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  cid uuid := public.current_congregation_id();
  caller_role public.access_role := public.current_role();
  rid uuid;
begin
  if cid is null then raise exception 'membership_required'; end if;
  if target_role is null or target_role not in ('write','admin') then raise exception 'invalid_requested_role'; end if;
  if caller_role = 'admin' or (caller_role = 'write' and target_role = 'write') then
    raise exception 'access_already_granted';
  end if;
  insert into public.write_requests(congregation_id,user_id,requested_role)
  values(cid,auth.uid(),target_role)
  on conflict (congregation_id,user_id) do update
    set status='pending', requested_role=excluded.requested_role, reviewed_by=null, reviewed_at=null
  returning id into rid;
  return rid;
end $$;

revoke all on function public.request_access(public.access_role) from public, anon, authenticated;
grant execute on function public.request_access(public.access_role) to authenticated;

-- Backward compatibility: the old RPC still requests writing access.
create or replace function public.request_writing_access()
returns uuid language sql security definer set search_path = ''
as $$ select public.request_access('write') $$;

-- Approval now grants the role the member actually asked for.
create or replace function public.review_write_request(request_id uuid, approve boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.write_requests;
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  select * into r from public.write_requests where id=request_id and congregation_id=public.current_congregation_id() for update;
  if not found or r.status <> 'pending' then raise exception 'pending_request_not_found'; end if;
  update public.write_requests set status=case when approve then 'approved' else 'refused' end, reviewed_by=auth.uid(), reviewed_at=now() where id=request_id;
  if approve then
    update public.memberships set role=r.requested_role where user_id=r.user_id and congregation_id=r.congregation_id;
  end if;
end $$;

-- ADR 0001: the last admin must transfer the responsibility before leaving.
-- Identity confirmation no longer matters (ADR 0004).
-- One guard shared by leave, demotion and removal keeps the rule identical.
create or replace function public.assert_another_admin(target_congregation uuid, target_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.memberships m
    where m.congregation_id = target_congregation and m.user_id <> target_user and m.role = 'admin'
  ) then raise exception 'transfer_last_confirmed_admin_first'; end if;
end $$;

revoke all on function public.assert_another_admin(uuid, uuid) from public, anon, authenticated;

create or replace function public.leave_congregation()
returns void language plpgsql security definer set search_path = ''
as $$
declare m public.memberships;
begin
  select * into m from public.memberships where user_id = auth.uid() for update;
  if not found then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(m.congregation_id::text,2));
  if m.role = 'admin' then perform public.assert_another_admin(m.congregation_id, auth.uid()); end if;
  delete from public.memberships where user_id = auth.uid();
end $$;

-- The same guard protects demotion and removal of the last admin.
create or replace function public.set_member_role(target_user uuid, new_role public.access_role)
returns void language plpgsql security definer set search_path = ''
as $$
declare target public.memberships;
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  if new_role not in ('read','write','admin') then raise exception 'invalid_role'; end if;
  select * into target from public.memberships where user_id=target_user and congregation_id=public.current_congregation_id() for update;
  if not found then raise exception 'member_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target.congregation_id::text,2));
  if target.role='admin' and new_role<>'admin'
  then perform public.assert_another_admin(target.congregation_id, target_user); end if;
  update public.memberships set role=new_role where user_id=target_user;
end $$;

create or replace function public.remove_member(target_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare target public.memberships;
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  select * into target from public.memberships where user_id=target_user and congregation_id=public.current_congregation_id() for update;
  if not found then raise exception 'member_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target.congregation_id::text,2));
  if target.role='admin'
  then perform public.assert_another_admin(target.congregation_id, target_user); end if;
  delete from public.memberships where user_id=target_user and congregation_id=target.congregation_id;
end $$;
