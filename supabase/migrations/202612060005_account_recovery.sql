-- Issue #15: recover a membership on another device after a verified sign-in.
-- The membership row keeps its congregation, role, display name and e-mail;
-- only its auth user_id moves to the freshly authenticated account.
--
-- Rollback (forward-only migration):
--   drop function if exists public.recover_membership_by_verified_email();

create function public.recover_membership_by_verified_email()
returns uuid language plpgsql security definer set search_path = ''
as $$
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

revoke all on function public.recover_membership_by_verified_email() from public, anon;
grant execute on function public.recover_membership_by_verified_email() to authenticated;
