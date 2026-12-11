-- Fase 3D: switch_congregation is atomic and keeps the last-admin guard.
begin;
select plan(15);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('18000000-0000-0000-0000-000000000001','authenticated','authenticated','switch-member@example.test','',now(),now(),now()),
  ('18000000-0000-0000-0000-000000000002','authenticated','authenticated','switch-last-admin@example.test','',now(),now(),now()),
  ('18000000-0000-0000-0000-000000000003','authenticated','authenticated','switch-mover@example.test','',now(),now(),now()),
  ('18000000-0000-0000-0000-000000000004','authenticated','authenticated','switch-anonymous@example.test','',now(),now(),now());

insert into public.congregations (id, name, city) values
  ('e1000000-0000-0000-0000-000000000001','Comum Origem','São Paulo'),
  ('e2000000-0000-0000-0000-000000000002','Comum Destino','Campinas');

insert into public.memberships (user_id, congregation_id, role) values
  ('18000000-0000-0000-0000-000000000001','e1000000-0000-0000-0000-000000000001','read'),
  ('18000000-0000-0000-0000-000000000002','e1000000-0000-0000-0000-000000000001','admin'),
  ('18000000-0000-0000-0000-000000000003','e1000000-0000-0000-0000-000000000001','read');

set local role authenticated;

-- Successful switch: one membership, now in the target congregation.
select set_config('request.jwt.claim.sub','18000000-0000-0000-0000-000000000001',true);
select lives_ok(
  $$ select public.switch_congregation('e2000000-0000-0000-0000-000000000002', '  Irmã Nova  ') $$,
  'member can switch congregations'
);
select is(
  (select congregation_id from public.memberships where user_id='18000000-0000-0000-0000-000000000001'),
  'e2000000-0000-0000-0000-000000000002'::uuid,
  'the membership points to the target congregation'
);
select is(
  (select role::text from public.memberships where user_id='18000000-0000-0000-0000-000000000001'),
  'read',
  'the switched membership gets the read role'
);
select is(
  (select display_name from public.memberships where user_id='18000000-0000-0000-0000-000000000001'),
  'Irmã Nova',
  'the member name is normalized'
);
select is(
  (select count(*)::integer from public.memberships where user_id='18000000-0000-0000-0000-000000000001'),
  1,
  'the switch leaves a single membership'
);

-- Same congregation: no-op, the member name is not rewritten.
select lives_ok(
  $$ select public.switch_congregation('e2000000-0000-0000-0000-000000000002', 'Outro Nome') $$,
  'switching to the current congregation succeeds'
);
select is(
  (select display_name from public.memberships where user_id='18000000-0000-0000-0000-000000000001'),
  'Irmã Nova',
  'switching to the current congregation changes nothing'
);
select is(
  (select count(*)::integer from public.memberships where user_id='18000000-0000-0000-0000-000000000001'),
  1,
  'switching to the current congregation keeps one membership'
);

-- The last admin cannot switch away.
select set_config('request.jwt.claim.sub','18000000-0000-0000-0000-000000000002',true);
select throws_ok(
  $$ select public.switch_congregation('e2000000-0000-0000-0000-000000000002') $$,
  'P0001','transfer_last_confirmed_admin_first',
  'last admin cannot switch congregations'
);
select is(
  (select congregation_id from public.memberships where user_id='18000000-0000-0000-0000-000000000002'),
  'e1000000-0000-0000-0000-000000000001'::uuid,
  'the last admin keeps the original membership'
);
select is(
  (select role::text from public.memberships where user_id='18000000-0000-0000-0000-000000000002'),
  'admin',
  'the last admin keeps the admin role'
);

-- Missing target: the foreign key fails and the delete rolls back.
select set_config('request.jwt.claim.sub','18000000-0000-0000-0000-000000000003',true);
select throws_ok(
  $$ select public.switch_congregation('ffffffff-ffff-ffff-ffff-ffffffffffff') $$,
  '23503', null,
  'switching to a missing congregation fails'
);
select is(
  (select congregation_id from public.memberships where user_id='18000000-0000-0000-0000-000000000003'),
  'e1000000-0000-0000-0000-000000000001'::uuid,
  'a failed switch keeps the original membership'
);

-- Unauthenticated callers are rejected before anything changes.
select set_config('request.jwt.claim.sub','',true);
select throws_ok(
  $$ select public.switch_congregation('e2000000-0000-0000-0000-000000000002') $$,
  'P0001','authentication_required',
  'switch requires an authenticated user'
);
select is(
  (select count(*)::integer from public.memberships where user_id='18000000-0000-0000-0000-000000000004'),
  0,
  'an unauthenticated switch creates no membership'
);

select * from finish();
rollback;
