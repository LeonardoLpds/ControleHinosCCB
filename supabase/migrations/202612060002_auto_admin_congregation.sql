-- Issue #12: Auto-Admin without prior e-mail confirmation (ADR 0004).
-- City becomes optional, the creating admin's e-mail is stored in memberships,
-- and create_congregation accepts anonymous sessions.
--
-- Rollback (forward-only migration):
--   drop function if exists public.create_congregation(text,text,text,text);
--   drop index if exists public.memberships_email_lower_idx;
--   alter table public.memberships drop column if exists email;
--   alter table public.congregations alter column city set not null;

alter table public.congregations alter column city drop not null;
alter table public.memberships add column if not exists email text;

create index if not exists memberships_email_lower_idx
  on public.memberships (lower(email))
  where email is not null;

-- The old 3-argument version required a confirmed identity. Drop it so every
-- caller reaches the Auto-Admin implementation below.
drop function if exists public.create_congregation(text, text, text);

create function public.create_congregation(
  congregation_name text,
  congregation_city text default null,
  member_name text default 'Admin',
  member_email text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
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
end $$;

revoke all on function public.create_congregation(text, text, text, text) from public, anon;
grant execute on function public.create_congregation(text, text, text, text) to authenticated;
