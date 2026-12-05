create extension if not exists pgcrypto with schema extensions;

create type public.access_role as enum ('read', 'write', 'admin');
create type public.service_type as enum ('official', 'youth', 'communion');
create type public.song_kind as enum ('hymn', 'chorus');
create type public.liturgical_position as enum ('silence', 'hymn_1', 'hymn_2', 'hymn_3', 'hymn_4', 'hymn_5', 'hymn_6', 'closing', 'extra');

create table public.congregations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 100),
  city text not null check (length(trim(city)) between 2 and 100),
  created_at timestamptz not null default now()
);

create table public.memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  congregation_id uuid not null references public.congregations(id) on delete cascade,
  role public.access_role not null default 'read',
  display_name text not null default 'Participante',
  created_at timestamptz not null default now()
);
create index memberships_congregation_idx on public.memberships(congregation_id);

create table public.write_requests (
  id uuid primary key default gen_random_uuid(),
  congregation_id uuid not null references public.congregations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','refused')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (congregation_id, user_id)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  congregation_id uuid not null references public.congregations(id) on delete cascade,
  code_hash bytea not null unique,
  role public.access_role not null check (role in ('read','write')),
  expires_at timestamptz not null default (now() + interval '48 hours'),
  used_by uuid references auth.users(id),
  used_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  congregation_id uuid not null references public.congregations(id) on delete cascade,
  service_date date not null,
  service_type public.service_type not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references auth.users(id),
  restored_at timestamptz,
  restored_by uuid references auth.users(id)
);
create index services_congregation_date_idx on public.services(congregation_id, service_date desc, service_type);

create table public.performances (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete cascade,
  kind public.song_kind not null,
  number integer not null,
  position public.liturgical_position not null,
  ordinal integer not null,
  created_by uuid not null references auth.users(id),
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  removed_at timestamptz,
  removed_by uuid references auth.users(id),
  restored_at timestamptz,
  restored_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  unique (service_id, idempotency_key),
  check ((kind = 'hymn' and number between 1 and 480) or (kind = 'chorus' and number between 1 and 6)),
  check (ordinal > 0)
);
create index performances_service_order_idx on public.performances(service_id, ordinal);

create table public.audit_log (
  id bigint generated always as identity primary key,
  congregation_id uuid not null references public.congregations(id) on delete cascade,
  entity_type text not null check(entity_type in ('service','performance')),
  entity_id uuid not null,
  action text not null check(action in ('removed','restored')),
  actor_id uuid not null references auth.users(id),
  occurred_at timestamptz not null default now()
);
create index audit_log_congregation_time_idx on public.audit_log(congregation_id, occurred_at desc);

create function public.audit_soft_delete() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare cid uuid; entity_kind text;
begin
  if old.removed_at is not distinct from new.removed_at then return new; end if;
  entity_kind := case when tg_table_name = 'services' then 'service' else 'performance' end;
  if entity_kind = 'service' then cid := new.congregation_id;
  else select congregation_id into cid from public.services where id=new.service_id; end if;
  insert into public.audit_log(congregation_id,entity_type,entity_id,action,actor_id)
  values(cid,entity_kind,new.id,case when new.removed_at is null then 'restored' else 'removed' end,auth.uid());
  return new;
end $$;
create trigger audit_service_removals after update of removed_at on public.services for each row execute function public.audit_soft_delete();
create trigger audit_performance_removals after update of removed_at on public.performances for each row execute function public.audit_soft_delete();

create function public.current_congregation_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select congregation_id from public.memberships where user_id = (select auth.uid()) $$;

create function public.current_role() returns public.access_role
language sql stable security definer set search_path = ''
as $$ select role from public.memberships where user_id = (select auth.uid()) $$;

create function public.is_confirmed_user(target uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = target and u.is_anonymous = false
      and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  )
$$;

create function public.create_congregation(congregation_name text, congregation_city text, member_name text default 'Admin')
returns uuid language plpgsql security definer set search_path = ''
as $$
declare new_id uuid;
begin
  if auth.uid() is null or not public.is_confirmed_user() then raise exception 'confirmed_identity_required'; end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then raise exception 'already_in_congregation'; end if;
  insert into public.congregations(name, city) values (trim(congregation_name), trim(congregation_city)) returning id into new_id;
  insert into public.memberships(user_id, congregation_id, role, display_name)
    values (auth.uid(), new_id, 'admin', coalesce(nullif(trim(member_name),''), 'Admin'));
  return new_id;
end $$;

create function public.join_congregation(target_congregation uuid, member_name text default 'Participante')
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  insert into public.memberships(user_id, congregation_id, role, display_name)
  values (auth.uid(), target_congregation, 'read', coalesce(nullif(trim(member_name),''), 'Participante'));
end $$;

create function public.leave_congregation()
returns void language plpgsql security definer set search_path = ''
as $$
declare m public.memberships;
begin
  select * into m from public.memberships where user_id = auth.uid() for update;
  if not found then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(m.congregation_id::text,2));
  if m.role = 'admin' and public.is_confirmed_user() and
    not exists (select 1 from public.memberships other where other.congregation_id=m.congregation_id and other.role='admin' and other.user_id<>auth.uid() and public.is_confirmed_user(other.user_id))
  then raise exception 'transfer_last_confirmed_admin_first'; end if;
  delete from public.memberships where user_id = auth.uid();
end $$;

create function public.request_writing_access()
returns uuid language plpgsql security definer set search_path = ''
as $$
declare cid uuid; rid uuid;
begin
  cid := public.current_congregation_id();
  if cid is null or public.current_role() <> 'read' then raise exception 'read_membership_required'; end if;
  insert into public.write_requests(congregation_id,user_id) values(cid,auth.uid())
  on conflict (congregation_id,user_id) do update set status='pending', reviewed_by=null, reviewed_at=null
  returning id into rid;
  return rid;
end $$;

create function public.review_write_request(request_id uuid, approve boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.write_requests;
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  select * into r from public.write_requests where id=request_id and congregation_id=public.current_congregation_id() for update;
  if not found or r.status <> 'pending' then raise exception 'pending_request_not_found'; end if;
  update public.write_requests set status=case when approve then 'approved' else 'refused' end, reviewed_by=auth.uid(), reviewed_at=now() where id=request_id;
  if approve then update public.memberships set role='write' where user_id=r.user_id and congregation_id=r.congregation_id; end if;
end $$;

create function public.set_member_role(target_user uuid, new_role public.access_role)
returns void language plpgsql security definer set search_path = ''
as $$
declare target public.memberships;
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  if new_role not in ('read','write','admin') then raise exception 'invalid_role'; end if;
  select * into target from public.memberships where user_id=target_user and congregation_id=public.current_congregation_id() for update;
  if not found then raise exception 'member_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target.congregation_id::text,2));
  if target.role='admin' and new_role<>'admin' and public.is_confirmed_user(target_user) and
    not exists(select 1 from public.memberships m where m.congregation_id=target.congregation_id and m.user_id<>target_user and m.role='admin' and public.is_confirmed_user(m.user_id))
  then raise exception 'transfer_last_confirmed_admin_first'; end if;
  update public.memberships set role=new_role where user_id=target_user;
end $$;

create function public.list_members()
returns table(user_id uuid, display_name text, role public.access_role, identity_confirmed boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  return query select m.user_id,m.display_name,m.role,public.is_confirmed_user(m.user_id)
    from public.memberships m where m.congregation_id=public.current_congregation_id() order by m.created_at;
end $$;

create function public.remove_member(target_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare target public.memberships;
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  select * into target from public.memberships where user_id=target_user and congregation_id=public.current_congregation_id() for update;
  if not found then raise exception 'member_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target.congregation_id::text,2));
  if target.role='admin' and public.is_confirmed_user(target_user) and
    not exists(select 1 from public.memberships m where m.congregation_id=target.congregation_id and m.user_id<>target_user and m.role='admin' and public.is_confirmed_user(m.user_id))
  then raise exception 'transfer_last_confirmed_admin_first'; end if;
  delete from public.memberships where user_id=target_user and congregation_id=target.congregation_id;
end $$;

create function public.issue_invitation(invite_role public.access_role default 'write')
returns text language plpgsql security definer set search_path = ''
as $$
declare code text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  if invite_role not in ('read','write') then raise exception 'invalid_invite_role'; end if;
  insert into public.invitations(congregation_id,code_hash,role,expires_at,created_by)
  values(public.current_congregation_id(),extensions.digest(code,'sha256'),invite_role,now()+interval '48 hours',auth.uid());
  return code;
end $$;

create function public.redeem_invitation(invite_code text, member_name text default 'Participante')
returns uuid language plpgsql security definer set search_path = ''
as $$
declare i public.invitations; mid uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select * into i from public.invitations where code_hash=extensions.digest(invite_code,'sha256') for update;
  if not found or i.used_at is not null or i.expires_at <= now() then raise exception 'invalid_or_used_invitation'; end if;
  if exists(select 1 from public.memberships where user_id=auth.uid()) then raise exception 'already_in_congregation'; end if;
  insert into public.memberships(user_id,congregation_id,role,display_name) values(auth.uid(),i.congregation_id,i.role,coalesce(nullif(trim(member_name),''),'Participante')) returning user_id into mid;
  update public.invitations set used_by=auth.uid(), used_at=now() where id=i.id;
  return i.congregation_id;
end $$;

create function public.append_performance(
  target_date date, target_type public.service_type, song_kind public.song_kind, song_number integer,
  liturgical_position public.liturgical_position, submission_id uuid
) returns public.performances language plpgsql security definer set search_path = ''
as $$
declare cid uuid := public.current_congregation_id(); sid uuid; result public.performances;
begin
  if cid is null or public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  if (song_kind='hymn' and song_number not between 1 and 480) or (song_kind='chorus' and song_number not between 1 and 6) then raise exception 'invalid_song_number'; end if;
  perform pg_advisory_xact_lock(hashtextextended(cid::text || target_date::text || target_type::text,0));
  select id into sid from public.services where congregation_id=cid and service_date=target_date and service_type=target_type and removed_at is null order by created_at limit 1 for update;
  if sid is null then insert into public.services(congregation_id,service_date,service_type,created_by) values(cid,target_date,target_type,auth.uid()) returning id into sid; end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text,1));
  select * into result from public.performances where service_id=sid and idempotency_key=submission_id;
  if found then return result; end if;
  insert into public.performances(service_id,kind,number,position,ordinal,created_by,idempotency_key)
  select sid,song_kind,song_number,liturgical_position,coalesce(max(ordinal),0)+1,auth.uid(),submission_id from public.performances where service_id=sid
  returning * into result;
  return result;
end $$;

create function public.update_performance(target_id uuid, song_kind public.song_kind, song_number integer, liturgical_position public.liturgical_position)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  if (song_kind='hymn' and song_number not between 1 and 480) or (song_kind='chorus' and song_number not between 1 and 6) then raise exception 'invalid_song_number'; end if;
  update public.performances p set kind=song_kind,number=song_number,position=liturgical_position,updated_at=now(),updated_by=auth.uid()
  from public.services s where p.id=target_id and p.service_id=s.id and s.congregation_id=public.current_congregation_id() and p.removed_at is null;
  if not found then raise exception 'performance_not_found'; end if;
end $$;

create function public.remove_performance(target_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  update public.performances p set removed_at=now(),removed_by=auth.uid() from public.services s
  where p.id=target_id and p.service_id=s.id and s.congregation_id=public.current_congregation_id() and p.removed_at is null;
  if not found then raise exception 'performance_not_found'; end if;
end $$;

create function public.restore_performance(target_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  update public.performances p set removed_at=null, restored_at=now(), restored_by=auth.uid() from public.services s
  where p.id=target_id and p.service_id=s.id and s.congregation_id=public.current_congregation_id() and p.removed_at is not null;
  if not found then raise exception 'removed_performance_not_found'; end if;
end $$;

create function public.set_service_removed(target_id uuid, restore boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  update public.services set removed_at=case when restore then null else now() end,
    removed_by=case when restore then removed_by else auth.uid() end,
    restored_at=case when restore then now() else restored_at end,
    restored_by=case when restore then auth.uid() else restored_by end
  where id=target_id and congregation_id=public.current_congregation_id();
  if not found then raise exception 'service_not_found'; end if;
end $$;

alter table public.congregations enable row level security;
alter table public.memberships enable row level security;
alter table public.write_requests enable row level security;
alter table public.invitations enable row level security;
alter table public.services enable row level security;
alter table public.performances enable row level security;
alter table public.audit_log enable row level security;

create policy congregation_discovery on public.congregations for select to authenticated using (true);
create policy members_read on public.memberships for select to authenticated using (congregation_id=public.current_congregation_id());
create policy requests_read on public.write_requests for select to authenticated using (congregation_id=public.current_congregation_id());
create policy invitations_admin_read on public.invitations for select to authenticated using (congregation_id=public.current_congregation_id() and public.current_role()='admin');
create policy services_read on public.services for select to authenticated using (congregation_id=public.current_congregation_id());
create policy performances_read on public.performances for select to authenticated using (exists(select 1 from public.services s where s.id=service_id and s.congregation_id=public.current_congregation_id()));
create policy audit_read on public.audit_log for select to authenticated using (congregation_id=public.current_congregation_id());

revoke all on public.congregations, public.memberships, public.write_requests, public.invitations, public.services, public.performances, public.audit_log from anon, authenticated;
grant select on public.congregations, public.memberships, public.write_requests, public.invitations, public.services, public.performances, public.audit_log to authenticated;
grant usage on type public.access_role, public.service_type, public.song_kind, public.liturgical_position to authenticated;

revoke all on function public.current_congregation_id(), public.current_role(), public.is_confirmed_user(uuid) from public, anon;
grant execute on function public.current_congregation_id(), public.current_role() to authenticated;
revoke all on function public.create_congregation(text,text,text), public.join_congregation(uuid,text), public.leave_congregation(), public.request_writing_access(), public.review_write_request(uuid,boolean), public.set_member_role(uuid,public.access_role), public.list_members(), public.remove_member(uuid), public.issue_invitation(public.access_role), public.redeem_invitation(text,text), public.append_performance(date,public.service_type,public.song_kind,integer,public.liturgical_position,uuid), public.update_performance(uuid,public.song_kind,integer,public.liturgical_position), public.remove_performance(uuid), public.restore_performance(uuid), public.set_service_removed(uuid,boolean) from public, anon;
grant execute on function public.create_congregation(text,text,text), public.join_congregation(uuid,text), public.leave_congregation(), public.request_writing_access(), public.review_write_request(uuid,boolean), public.set_member_role(uuid,public.access_role), public.list_members(), public.remove_member(uuid), public.issue_invitation(public.access_role), public.redeem_invitation(text,text), public.append_performance(date,public.service_type,public.song_kind,integer,public.liturgical_position,uuid), public.update_performance(uuid,public.song_kind,integer,public.liturgical_position), public.remove_performance(uuid), public.restore_performance(uuid), public.set_service_removed(uuid,boolean) to authenticated;

alter publication supabase_realtime add table public.memberships;
alter publication supabase_realtime add table public.write_requests;
alter publication supabase_realtime add table public.services;
alter publication supabase_realtime add table public.performances;
