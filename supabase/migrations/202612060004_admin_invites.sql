-- Issue #13: invitations can grant the admin role.
alter table public.invitations drop constraint if exists invitations_role_check;
alter table public.invitations
  add constraint invitations_role_check check (role in ('read','write','admin'));

create or replace function public.issue_invitation(invite_role public.access_role default 'write')
returns text language plpgsql security definer set search_path = ''
as $$
declare code text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if public.current_role() <> 'admin' then raise exception 'admin_required'; end if;
  if invite_role not in ('read','write','admin') then raise exception 'invalid_invite_role'; end if;
  insert into public.invitations(congregation_id,code_hash,role,expires_at,created_by)
  values(public.current_congregation_id(),extensions.digest(code,'sha256'),invite_role,now()+interval '48 hours',auth.uid());
  return code;
end $$;
