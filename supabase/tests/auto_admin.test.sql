-- Issue #12: Auto-Admin without prior e-mail confirmation (ADR 0004).
begin;
select plan(10);

select has_column('public', 'memberships', 'email', 'memberships stores the admin email');
select col_is_null('public', 'congregations', 'city', 'congregation city is optional');
select has_index(
  'public',
  'memberships',
  'memberships_email_lower_idx',
  'memberships email is indexed for recovery lookups'
);

insert into auth.users (id, aud, role, email, encrypted_password, is_anonymous, created_at, updated_at)
values
  ('81000000-0000-0000-0000-000000000001','authenticated','authenticated',null,'',true,now(),now()),
  ('82000000-0000-0000-0000-000000000002','authenticated','authenticated',null,'',true,now(),now());

set local role authenticated;
select set_config('request.jwt.claim.sub','81000000-0000-0000-0000-000000000001',true);

create temporary table created_auto_admin_test(id uuid);

select lives_ok(
  $$ insert into created_auto_admin_test
     select public.create_congregation('Comum Nova', '', 'Irmão Admin', '  Admin@Example.COM  ') $$,
  'anonymous session can create a congregation with Auto-Admin access'
);
select is(
  (select m.role::text from public.memberships m join created_auto_admin_test c on c.id = m.congregation_id),
  'admin',
  'creator receives the admin role without a confirmed identity'
);
select is(
  (select m.email from public.memberships m join created_auto_admin_test c on c.id = m.congregation_id),
  'admin@example.com',
  'membership email is stored trimmed and lowercase'
);
select is(
  (select c.city from public.congregations c join created_auto_admin_test t on t.id = c.id),
  null::text,
  'empty city is stored as null'
);

select set_config('request.jwt.claim.sub','82000000-0000-0000-0000-000000000002',true);

select throws_ok(
  $$ select public.create_congregation('Comum Inválida', null, 'Admin', 'sem-arroba') $$,
  'P0001',
  'invalid_member_email',
  'invalid email is rejected'
);
select throws_ok(
  $$ select public.create_congregation('Comum Vazia', null, 'Admin', '') $$,
  'P0001',
  'invalid_member_email',
  'empty email is rejected'
);
select throws_ok(
  $$ select public.create_congregation('Comum Sem Email', null, 'Admin', null) $$,
  'P0001',
  'confirmed_identity_required',
  'missing email is rejected for an anonymous session'
);

select * from finish();
rollback;
