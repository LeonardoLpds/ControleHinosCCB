


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."access_role" AS ENUM (
    'read',
    'write',
    'admin'
);


ALTER TYPE "public"."access_role" OWNER TO "postgres";


CREATE TYPE "public"."liturgical_position" AS ENUM (
    'silence',
    'hymn_1',
    'hymn_2',
    'hymn_3',
    'hymn_4',
    'hymn_5',
    'hymn_6',
    'closing',
    'extra'
);


ALTER TYPE "public"."liturgical_position" OWNER TO "postgres";


CREATE TYPE "public"."service_type" AS ENUM (
    'official',
    'youth',
    'communion'
);


ALTER TYPE "public"."service_type" OWNER TO "postgres";


CREATE TYPE "public"."song_kind" AS ENUM (
    'hymn',
    'chorus'
);


ALTER TYPE "public"."song_kind" OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."performances" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "service_id" "uuid" NOT NULL,
    "kind" "public"."song_kind" NOT NULL,
    "number" integer NOT NULL,
    "position" "public"."liturgical_position" NOT NULL,
    "ordinal" integer NOT NULL,
    "created_by" "uuid" NOT NULL,
    "idempotency_key" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone,
    "updated_by" "uuid",
    CONSTRAINT "performances_check" CHECK (((("kind" = 'hymn'::"public"."song_kind") AND (("number" >= 1) AND ("number" <= 480))) OR (("kind" = 'chorus'::"public"."song_kind") AND (("number" >= 1) AND ("number" <= 6))))),
    CONSTRAINT "performances_ordinal_check" CHECK (("ordinal" > 0))
);


ALTER TABLE "public"."performances" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."append_performance"("target_date" "date", "target_type" "public"."service_type", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position", "submission_id" "uuid") RETURNS "public"."performances"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."append_performance"("target_date" "date", "target_type" "public"."service_type", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position", "submission_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."assert_another_admin"("target_congregation" "uuid", "target_user" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not exists (
    select 1 from public.memberships m
    where m.congregation_id = target_congregation and m.user_id <> target_user and m.role = 'admin'
  ) then raise exception 'transfer_last_confirmed_admin_first'; end if;
end $$;


ALTER FUNCTION "public"."assert_another_admin"("target_congregation" "uuid", "target_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_congregation"("congregation_name" "text", "congregation_city" "text" DEFAULT NULL::"text", "member_name" "text" DEFAULT 'Admin'::"text", "member_email" "text" DEFAULT NULL::"text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  new_id uuid;
  effective_email text;
  account_email text;
  account_confirmed boolean;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select u.email, (u.email_confirmed_at is not null and coalesce(u.is_anonymous, false) = false)
    into account_email, account_confirmed
    from auth.users u where u.id = auth.uid();
  effective_email := lower(trim(coalesce(member_email, '')));
  -- Backward compatibility for legacy 3-argument callers: a confirmed account
  -- already has a usable e-mail even when the caller omits member_email.
  if effective_email = '' and coalesce(account_confirmed, false) then
    effective_email := lower(trim(coalesce(account_email, '')));
  end if;
  if effective_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    if member_email is null and not coalesce(account_confirmed, false) then
      raise exception 'confirmed_identity_required';
    end if;
    raise exception 'invalid_member_email';
  end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'already_in_congregation';
  end if;
  insert into public.congregations(name, city)
    values (trim(congregation_name), nullif(trim(congregation_city), ''))
    returning id into new_id;
  insert into public.memberships(user_id, congregation_id, role, display_name, email)
    values (auth.uid(), new_id, 'admin', coalesce(nullif(trim(member_name), ''), 'Admin'), effective_email);
  return new_id;
end $_$;


ALTER FUNCTION "public"."create_congregation"("congregation_name" "text", "congregation_city" "text", "member_name" "text", "member_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_congregation_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$ select congregation_id from public.memberships where user_id = (select auth.uid()) $$;


ALTER FUNCTION "public"."current_congregation_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_role"() RETURNS "public"."access_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$ select role from public.memberships where user_id = (select auth.uid()) $$;


ALTER FUNCTION "public"."current_role"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."find_exact_congregation"("query_text" "text") RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select c.id
  from public.congregations c
  where public.normalize_congregation_name(c.name) = public.normalize_congregation_name(query_text)
  order by c.created_at
  limit 1
$$;


ALTER FUNCTION "public"."find_exact_congregation"("query_text" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_confirmed_user"("target" "uuid" DEFAULT "auth"."uid"()) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1 from auth.users u
    where u.id = target and u.is_anonymous = false
      and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  )
$$;


ALTER FUNCTION "public"."is_confirmed_user"("target" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."issue_invitation"("invite_role" "public"."access_role" DEFAULT 'write'::"public"."access_role") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare code text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  if invite_role not in ('read','write','admin') then raise exception 'invalid_invite_role'; end if;
  insert into public.invitations(congregation_id,code_hash,role,expires_at,created_by)
  values(public.current_congregation_id(),extensions.digest(code,'sha256'),invite_role,now()+interval '48 hours',auth.uid());
  return code;
end $$;


ALTER FUNCTION "public"."issue_invitation"("invite_role" "public"."access_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."join_congregation"("target_congregation" "uuid", "member_name" "text" DEFAULT 'Participante'::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  insert into public.memberships(user_id, congregation_id, role, display_name)
  values (auth.uid(), target_congregation, 'read', coalesce(nullif(trim(member_name),''), 'Participante'));
end $$;


ALTER FUNCTION "public"."join_congregation"("target_congregation" "uuid", "member_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."leave_congregation"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare m public.memberships;
begin
  select * into m from public.memberships where user_id = auth.uid() for update;
  if not found then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(m.congregation_id::text,2));
  if m.role = 'admin' then perform public.assert_another_admin(m.congregation_id, auth.uid()); end if;
  delete from public.memberships where user_id = auth.uid();
end $$;


ALTER FUNCTION "public"."leave_congregation"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."list_members"() RETURNS TABLE("user_id" "uuid", "display_name" "text", "role" "public"."access_role", "identity_confirmed" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  return query select m.user_id,m.display_name,m.role,public.is_confirmed_user(m.user_id)
    from public.memberships m where m.congregation_id=public.current_congregation_id() order by m.created_at;
end $$;


ALTER FUNCTION "public"."list_members"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."mark_for_rehearsal"("song_kind" "public"."song_kind", "song_number" integer, "item_reason" "text", "target_performance" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."mark_for_rehearsal"("song_kind" "public"."song_kind", "song_number" integer, "item_reason" "text", "target_performance" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."normalize_congregation_name"("input" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select lower(trim(regexp_replace(extensions.unaccent(coalesce(input, '')), '\s+', ' ', 'g')))
$$;


ALTER FUNCTION "public"."normalize_congregation_name"("input" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."recover_membership_by_verified_email"() RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  account_id uuid := auth.uid();
  account_email text;
  account_confirmed_at timestamptz;
  existing_congregation uuid;
  recovered public.memberships;
begin
  if account_id is null then raise exception 'authentication_required'; end if;

  select m.congregation_id into existing_congregation
    from public.memberships m where m.user_id = account_id;
  if existing_congregation is not null then return existing_congregation; end if;

  select lower(trim(u.email)), u.email_confirmed_at
    into account_email, account_confirmed_at
    from auth.users u where u.id = account_id;
  if account_email is null or account_email = '' or account_confirmed_at is null then
    raise exception 'confirmed_identity_required';
  end if;

  -- Serialize recoveries for the same verified e-mail so two devices cannot
  -- move the same membership twice.
  perform pg_advisory_xact_lock(hashtextextended(account_email, 3));

  select m.congregation_id into existing_congregation
    from public.memberships m where m.user_id = account_id;
  if existing_congregation is not null then return existing_congregation; end if;

  select m.* into recovered
    from public.memberships m
    where lower(m.email) = account_email
    order by m.created_at desc
    limit 1
    for update;
  if not found then return null; end if;

  update public.memberships m set user_id = account_id where m.user_id = recovered.user_id;
  return recovered.congregation_id;
end $$;


ALTER FUNCTION "public"."recover_membership_by_verified_email"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."redeem_invitation"("invite_code" "text", "member_name" "text" DEFAULT 'Participante'::"text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."redeem_invitation"("invite_code" "text", "member_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."remove_member"("target_user" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."remove_member"("target_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."remove_performance"("target_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  delete from public.performances p using public.services s
  where p.id=target_id and p.service_id=s.id and s.congregation_id=public.current_congregation_id();
  if not found then raise exception 'performance_not_found'; end if;
end $$;


ALTER FUNCTION "public"."remove_performance"("target_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reopen_rehearsal_item"("item_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare cid uuid := public.current_congregation_id();
begin
  if cid is null or public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  update public.rehearsal_items
  set status = 'pending', done_by = null, done_at = null
  where id = item_id and congregation_id = cid;
  if not found then raise exception 'rehearsal_item_not_found'; end if;
end $$;


ALTER FUNCTION "public"."reopen_rehearsal_item"("item_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."request_access"("target_role" "public"."access_role" DEFAULT 'write'::"public"."access_role") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."request_access"("target_role" "public"."access_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."request_writing_access"() RETURNS "uuid"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$ select public.request_access('write') $$;


ALTER FUNCTION "public"."request_writing_access"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."resolve_rehearsal_item"("item_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare cid uuid := public.current_congregation_id();
begin
  if cid is null or public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  update public.rehearsal_items
  set status = 'done', done_by = auth.uid(), done_at = now()
  where id = item_id and congregation_id = cid;
  if not found then raise exception 'rehearsal_item_not_found'; end if;
end $$;


ALTER FUNCTION "public"."resolve_rehearsal_item"("item_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."review_write_request"("request_id" "uuid", "approve" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."review_write_request"("request_id" "uuid", "approve" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_congregations"("query_text" "text") RETURNS TABLE("id" "uuid", "name" "text", "city" "text", "score" real)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select
    c.id,
    c.name,
    c.city,
    extensions.similarity(public.normalize_congregation_name(c.name), public.normalize_congregation_name(query_text))::real as score
  from public.congregations c
  where length(trim(query_text)) >= 2
    and (
      extensions.similarity(public.normalize_congregation_name(c.name), public.normalize_congregation_name(query_text)) > 0.15
      or public.normalize_congregation_name(c.name) like '%' || public.normalize_congregation_name(query_text) || '%'
    )
  order by score desc, c.name asc
  limit 8
$$;


ALTER FUNCTION "public"."search_congregations"("query_text" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_member_role"("target_user" "uuid", "new_role" "public"."access_role") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."set_member_role"("target_user" "uuid", "new_role" "public"."access_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."switch_congregation"("target_congregation" "uuid", "member_name" "text" DEFAULT 'Participante'::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare m public.memberships;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select * into m from public.memberships where user_id = auth.uid() for update;
  -- No membership yet: the same behavior as join_congregation.
  if not found then
    insert into public.memberships(user_id, congregation_id, role, display_name)
    values (auth.uid(), target_congregation, 'read', coalesce(nullif(trim(member_name), ''), 'Participante'));
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(m.congregation_id::text, 2));
  if target_congregation = m.congregation_id then return; end if;
  if m.role = 'admin' then perform public.assert_another_admin(m.congregation_id, auth.uid()); end if;
  delete from public.memberships where user_id = auth.uid() and congregation_id = m.congregation_id;
  -- A missing congregation fails the foreign key here and rolls back the delete.
  insert into public.memberships(user_id, congregation_id, role, display_name)
  values (auth.uid(), target_congregation, 'read', coalesce(nullif(trim(member_name), ''), 'Participante'));
end $$;


ALTER FUNCTION "public"."switch_congregation"("target_congregation" "uuid", "member_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_performance"("target_id" "uuid", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if public.current_role() not in ('write','admin') then raise exception 'write_access_required'; end if;
  if (song_kind='hymn' and song_number not between 1 and 480) or (song_kind='chorus' and song_number not between 1 and 6) then raise exception 'invalid_song_number'; end if;
  update public.performances p set kind=song_kind,number=song_number,position=liturgical_position,updated_at=now(),updated_by=auth.uid()
  from public.services s where p.id=target_id and p.service_id=s.id and s.congregation_id=public.current_congregation_id();
  if not found then raise exception 'performance_not_found'; end if;
end $$;


ALTER FUNCTION "public"."update_performance"("target_id" "uuid", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."congregations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "city" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "congregations_city_check" CHECK ((("length"(TRIM(BOTH FROM "city")) >= 2) AND ("length"(TRIM(BOTH FROM "city")) <= 100))),
    CONSTRAINT "congregations_name_check" CHECK ((("length"(TRIM(BOTH FROM "name")) >= 2) AND ("length"(TRIM(BOTH FROM "name")) <= 100)))
);


ALTER TABLE "public"."congregations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."invitations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "congregation_id" "uuid" NOT NULL,
    "code_hash" "bytea" NOT NULL,
    "role" "public"."access_role" NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '48:00:00'::interval) NOT NULL,
    "used_by" "uuid",
    "used_at" timestamp with time zone,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "invitations_role_check" CHECK (("role" = ANY (ARRAY['read'::"public"."access_role", 'write'::"public"."access_role", 'admin'::"public"."access_role"])))
);


ALTER TABLE "public"."invitations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."memberships" (
    "user_id" "uuid" NOT NULL,
    "congregation_id" "uuid" NOT NULL,
    "role" "public"."access_role" DEFAULT 'read'::"public"."access_role" NOT NULL,
    "display_name" "text" DEFAULT 'Participante'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "email" "text"
);


ALTER TABLE "public"."memberships" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rehearsal_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "congregation_id" "uuid" NOT NULL,
    "performance_id" "uuid",
    "kind" "public"."song_kind" NOT NULL,
    "number" integer NOT NULL,
    "reason" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "done_by" "uuid",
    "done_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "rehearsal_items_check" CHECK (((("kind" = 'hymn'::"public"."song_kind") AND (("number" >= 1) AND ("number" <= 480))) OR (("kind" = 'chorus'::"public"."song_kind") AND (("number" >= 1) AND ("number" <= 6))))),
    CONSTRAINT "rehearsal_items_reason_check" CHECK (("length"(TRIM(BOTH FROM "reason")) > 0)),
    CONSTRAINT "rehearsal_items_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'done'::"text"])))
);


ALTER TABLE "public"."rehearsal_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."services" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "congregation_id" "uuid" NOT NULL,
    "service_date" "date" NOT NULL,
    "service_type" "public"."service_type" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."services" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."write_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "congregation_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "requested_role" "public"."access_role" DEFAULT 'write'::"public"."access_role" NOT NULL,
    CONSTRAINT "write_requests_requested_role_check" CHECK (("requested_role" = ANY (ARRAY['write'::"public"."access_role", 'admin'::"public"."access_role"]))),
    CONSTRAINT "write_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'refused'::"text"])))
);


ALTER TABLE "public"."write_requests" OWNER TO "postgres";


ALTER TABLE ONLY "public"."congregations"
    ADD CONSTRAINT "congregations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_code_hash_key" UNIQUE ("code_hash");



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."memberships"
    ADD CONSTRAINT "memberships_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."performances"
    ADD CONSTRAINT "performances_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."performances"
    ADD CONSTRAINT "performances_service_id_idempotency_key_key" UNIQUE ("service_id", "idempotency_key");



ALTER TABLE ONLY "public"."rehearsal_items"
    ADD CONSTRAINT "rehearsal_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."write_requests"
    ADD CONSTRAINT "write_requests_congregation_id_user_id_key" UNIQUE ("congregation_id", "user_id");



ALTER TABLE ONLY "public"."write_requests"
    ADD CONSTRAINT "write_requests_pkey" PRIMARY KEY ("id");



CREATE INDEX "congregations_name_trgm_idx" ON "public"."congregations" USING "gin" ("name" "extensions"."gin_trgm_ops");



CREATE INDEX "congregations_normalized_name_trgm_idx" ON "public"."congregations" USING "gin" ("public"."normalize_congregation_name"("name") "extensions"."gin_trgm_ops");



CREATE INDEX "memberships_congregation_idx" ON "public"."memberships" USING "btree" ("congregation_id");



CREATE INDEX "memberships_email_lower_idx" ON "public"."memberships" USING "btree" ("lower"("email")) WHERE ("email" IS NOT NULL);



CREATE INDEX "performances_service_order_idx" ON "public"."performances" USING "btree" ("service_id", "ordinal");



CREATE INDEX "rehearsal_items_congregation_status_idx" ON "public"."rehearsal_items" USING "btree" ("congregation_id", "status", "created_at" DESC);



CREATE INDEX "services_congregation_date_idx" ON "public"."services" USING "btree" ("congregation_id", "service_date" DESC, "service_type");



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_congregation_id_fkey" FOREIGN KEY ("congregation_id") REFERENCES "public"."congregations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_used_by_fkey" FOREIGN KEY ("used_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."memberships"
    ADD CONSTRAINT "memberships_congregation_id_fkey" FOREIGN KEY ("congregation_id") REFERENCES "public"."congregations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."memberships"
    ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."performances"
    ADD CONSTRAINT "performances_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."performances"
    ADD CONSTRAINT "performances_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."performances"
    ADD CONSTRAINT "performances_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."rehearsal_items"
    ADD CONSTRAINT "rehearsal_items_congregation_id_fkey" FOREIGN KEY ("congregation_id") REFERENCES "public"."congregations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rehearsal_items"
    ADD CONSTRAINT "rehearsal_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."rehearsal_items"
    ADD CONSTRAINT "rehearsal_items_done_by_fkey" FOREIGN KEY ("done_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."rehearsal_items"
    ADD CONSTRAINT "rehearsal_items_performance_id_fkey" FOREIGN KEY ("performance_id") REFERENCES "public"."performances"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_congregation_id_fkey" FOREIGN KEY ("congregation_id") REFERENCES "public"."congregations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."services"
    ADD CONSTRAINT "services_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."write_requests"
    ADD CONSTRAINT "write_requests_congregation_id_fkey" FOREIGN KEY ("congregation_id") REFERENCES "public"."congregations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."write_requests"
    ADD CONSTRAINT "write_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."write_requests"
    ADD CONSTRAINT "write_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "congregation_discovery" ON "public"."congregations" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."congregations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."invitations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "invitations_admin_read" ON "public"."invitations" FOR SELECT TO "authenticated" USING ((("congregation_id" = "public"."current_congregation_id"()) AND ("public"."current_role"() = 'admin'::"public"."access_role")));



CREATE POLICY "members_read" ON "public"."memberships" FOR SELECT TO "authenticated" USING (("congregation_id" = "public"."current_congregation_id"()));



ALTER TABLE "public"."memberships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."performances" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "performances_delete" ON "public"."performances" FOR DELETE TO "authenticated" USING ((("public"."current_role"() = ANY (ARRAY['write'::"public"."access_role", 'admin'::"public"."access_role"])) AND (EXISTS ( SELECT 1
   FROM "public"."services" "s"
  WHERE (("s"."id" = "performances"."service_id") AND ("s"."congregation_id" = "public"."current_congregation_id"()))))));



CREATE POLICY "performances_read" ON "public"."performances" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."services" "s"
  WHERE (("s"."id" = "performances"."service_id") AND ("s"."congregation_id" = "public"."current_congregation_id"())))));



ALTER TABLE "public"."rehearsal_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "rehearsal_items_read" ON "public"."rehearsal_items" FOR SELECT TO "authenticated" USING (("congregation_id" = "public"."current_congregation_id"()));



CREATE POLICY "requests_read" ON "public"."write_requests" FOR SELECT TO "authenticated" USING (("congregation_id" = "public"."current_congregation_id"()));



ALTER TABLE "public"."services" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "services_delete" ON "public"."services" FOR DELETE TO "authenticated" USING ((("congregation_id" = "public"."current_congregation_id"()) AND ("public"."current_role"() = 'admin'::"public"."access_role")));



CREATE POLICY "services_read" ON "public"."services" FOR SELECT TO "authenticated" USING (("congregation_id" = "public"."current_congregation_id"()));



ALTER TABLE "public"."write_requests" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON TYPE "public"."access_role" TO "authenticated";



GRANT ALL ON TYPE "public"."liturgical_position" TO "authenticated";



GRANT ALL ON TYPE "public"."service_type" TO "authenticated";



GRANT ALL ON TYPE "public"."song_kind" TO "authenticated";



GRANT ALL ON TABLE "public"."performances" TO "service_role";
GRANT SELECT,DELETE ON TABLE "public"."performances" TO "authenticated";



REVOKE ALL ON FUNCTION "public"."append_performance"("target_date" "date", "target_type" "public"."service_type", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position", "submission_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."append_performance"("target_date" "date", "target_type" "public"."service_type", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position", "submission_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."append_performance"("target_date" "date", "target_type" "public"."service_type", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position", "submission_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."assert_another_admin"("target_congregation" "uuid", "target_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."assert_another_admin"("target_congregation" "uuid", "target_user" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_congregation"("congregation_name" "text", "congregation_city" "text", "member_name" "text", "member_email" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_congregation"("congregation_name" "text", "congregation_city" "text", "member_name" "text", "member_email" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_congregation"("congregation_name" "text", "congregation_city" "text", "member_name" "text", "member_email" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."current_congregation_id"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."current_congregation_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_congregation_id"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."current_role"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."current_role"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_role"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."find_exact_congregation"("query_text" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."find_exact_congregation"("query_text" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."find_exact_congregation"("query_text" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."find_exact_congregation"("query_text" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."is_confirmed_user"("target" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_confirmed_user"("target" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_confirmed_user"("target" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."issue_invitation"("invite_role" "public"."access_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."issue_invitation"("invite_role" "public"."access_role") TO "authenticated";
GRANT ALL ON FUNCTION "public"."issue_invitation"("invite_role" "public"."access_role") TO "service_role";



REVOKE ALL ON FUNCTION "public"."join_congregation"("target_congregation" "uuid", "member_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."join_congregation"("target_congregation" "uuid", "member_name" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."join_congregation"("target_congregation" "uuid", "member_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."leave_congregation"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."leave_congregation"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."leave_congregation"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_members"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_members"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."list_members"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."mark_for_rehearsal"("song_kind" "public"."song_kind", "song_number" integer, "item_reason" "text", "target_performance" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."mark_for_rehearsal"("song_kind" "public"."song_kind", "song_number" integer, "item_reason" "text", "target_performance" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."mark_for_rehearsal"("song_kind" "public"."song_kind", "song_number" integer, "item_reason" "text", "target_performance" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."normalize_congregation_name"("input" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."normalize_congregation_name"("input" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."recover_membership_by_verified_email"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."recover_membership_by_verified_email"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."recover_membership_by_verified_email"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."redeem_invitation"("invite_code" "text", "member_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."redeem_invitation"("invite_code" "text", "member_name" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."redeem_invitation"("invite_code" "text", "member_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."remove_member"("target_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_member"("target_user" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."remove_member"("target_user" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."remove_performance"("target_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_performance"("target_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."remove_performance"("target_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."reopen_rehearsal_item"("item_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reopen_rehearsal_item"("item_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."reopen_rehearsal_item"("item_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."request_access"("target_role" "public"."access_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."request_access"("target_role" "public"."access_role") TO "service_role";
GRANT ALL ON FUNCTION "public"."request_access"("target_role" "public"."access_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."request_writing_access"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."request_writing_access"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."request_writing_access"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."resolve_rehearsal_item"("item_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."resolve_rehearsal_item"("item_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."resolve_rehearsal_item"("item_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."review_write_request"("request_id" "uuid", "approve" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."review_write_request"("request_id" "uuid", "approve" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."review_write_request"("request_id" "uuid", "approve" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."search_congregations"("query_text" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_congregations"("query_text" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."search_congregations"("query_text" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."search_congregations"("query_text" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_member_role"("target_user" "uuid", "new_role" "public"."access_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_member_role"("target_user" "uuid", "new_role" "public"."access_role") TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_member_role"("target_user" "uuid", "new_role" "public"."access_role") TO "service_role";



REVOKE ALL ON FUNCTION "public"."switch_congregation"("target_congregation" "uuid", "member_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."switch_congregation"("target_congregation" "uuid", "member_name" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."switch_congregation"("target_congregation" "uuid", "member_name" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."update_performance"("target_id" "uuid", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_performance"("target_id" "uuid", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position") TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_performance"("target_id" "uuid", "song_kind" "public"."song_kind", "song_number" integer, "liturgical_position" "public"."liturgical_position") TO "service_role";



GRANT ALL ON TABLE "public"."congregations" TO "service_role";
GRANT SELECT ON TABLE "public"."congregations" TO "authenticated";



GRANT ALL ON TABLE "public"."invitations" TO "service_role";
GRANT SELECT ON TABLE "public"."invitations" TO "authenticated";



GRANT ALL ON TABLE "public"."memberships" TO "service_role";
GRANT SELECT ON TABLE "public"."memberships" TO "authenticated";



GRANT ALL ON TABLE "public"."rehearsal_items" TO "service_role";
GRANT SELECT ON TABLE "public"."rehearsal_items" TO "authenticated";



GRANT ALL ON TABLE "public"."services" TO "service_role";
GRANT SELECT,DELETE ON TABLE "public"."services" TO "authenticated";



GRANT ALL ON TABLE "public"."write_requests" TO "service_role";
GRANT SELECT ON TABLE "public"."write_requests" TO "authenticated";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







