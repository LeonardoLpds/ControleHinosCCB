-- Fase 3D: atomic congregation switch.
--
-- Leaving and joining in two separate calls could strand the user with no
-- congregation when the second call failed. This RPC composes the same rules
-- inside one transaction: either the old membership is replaced or nothing
-- changes.
--
-- Rollback (forward-only migration):
--   drop function if exists public.switch_congregation(uuid, text);

create function public.switch_congregation(target_congregation uuid, member_name text default 'Participante')
returns void language plpgsql security definer set search_path = ''
as $$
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

revoke all on function public.switch_congregation(uuid, text) from public, anon, authenticated;
grant execute on function public.switch_congregation(uuid, text) to authenticated;
