-- Issue #15: recover a membership on another device after a verified sign-in.
begin;
select plan(17);

insert into auth.users (id, aud, role, email, encrypted_password, is_anonymous, email_confirmed_at, created_at, updated_at)
values
  -- Previous device: anonymous session that owns the membership.
  ('c1000000-0000-0000-0000-000000000001','authenticated','authenticated',null,'',true,null,now(),now()),
  -- New device: verified e-mail matching the stored membership e-mail.
  ('c1000000-0000-0000-0000-000000000002','authenticated','authenticated','Recover-Admin@Example.test','',false,now(),now(),now()),
  ('c1000000-0000-0000-0000-000000000003','authenticated','authenticated',null,'',true,null,now(),now()),
  ('c1000000-0000-0000-0000-000000000004','authenticated','authenticated','recover-write@example.test','',false,now(),now(),now()),
  -- Previous device owning the membership of an e-mail that is not confirmed yet.
  ('c1000000-0000-0000-0000-000000000005','authenticated','authenticated',null,'',true,null,now(),now()),
  ('c1000000-0000-0000-0000-000000000006','authenticated','authenticated','recover-unconfirmed@example.test','',false,null,now(),now()),
  -- Confirmed account without any matching membership.
  ('c1000000-0000-0000-0000-000000000007','authenticated','authenticated','recover-none@example.test','',false,now(),now(),now()),
  -- Account that already has a membership.
  ('c1000000-0000-0000-0000-000000000008','authenticated','authenticated','existing@example.test','',false,now(),now(),now()),
  -- Previous device and new device for a read membership.
  ('c1000000-0000-0000-0000-000000000009','authenticated','authenticated',null,'',true,null,now(),now()),
  ('c1000000-0000-0000-0000-000000000010','authenticated','authenticated','recover-read@example.test','',false,now(),now(),now());

insert into public.congregations (id, name, city) values
  ('d1000000-0000-0000-0000-000000000001','Comum Recuperação Admin','São Paulo'),
  ('d1000000-0000-0000-0000-000000000002','Comum Recuperação Escrita','Rio de Janeiro'),
  ('d1000000-0000-0000-0000-000000000003','Comum Existente','Belo Horizonte');

insert into public.memberships (user_id, congregation_id, role, display_name, email) values
  ('c1000000-0000-0000-0000-000000000001','d1000000-0000-0000-0000-000000000001','admin','Irmão Admin','Recover-Admin@Example.TEST'),
  ('c1000000-0000-0000-0000-000000000003','d1000000-0000-0000-0000-000000000002','write','Irmão Escrita','Recover-Write@Example.test'),
  ('c1000000-0000-0000-0000-000000000005','d1000000-0000-0000-0000-000000000002','read','Irmão Não Confirmado','recover-unconfirmed@example.test'),
  ('c1000000-0000-0000-0000-000000000008','d1000000-0000-0000-0000-000000000003','read','Irmão Existente','existing@example.test'),
  ('c1000000-0000-0000-0000-000000000009','d1000000-0000-0000-0000-000000000002','read','Irmão Leitor','recover-read@example.test');

set local role authenticated;

select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000006',true);
select throws_ok(
  $$ select public.recover_membership_by_verified_email() $$,
  'P0001','confirmed_identity_required',
  'unconfirmed e-mail cannot recover a membership'
);

select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000002',true);
create temporary table recovered_admin_test(congregation_id uuid);
select lives_ok(
  $$ insert into recovered_admin_test select public.recover_membership_by_verified_email() $$,
  'confirmed e-mail recovers the membership'
);
select is(
  (select congregation_id from recovered_admin_test),
  'd1000000-0000-0000-0000-000000000001'::uuid,
  'recovery returns the original congregation'
);
select is(
  (select role::text from public.memberships where user_id='c1000000-0000-0000-0000-000000000002'),
  'admin',
  'recovered membership keeps the admin role'
);
select is(
  (select email from public.memberships where user_id='c1000000-0000-0000-0000-000000000002'),
  'Recover-Admin@Example.TEST',
  'recovered membership keeps the stored e-mail'
);
select ok(
  not exists(select 1 from public.memberships where user_id='c1000000-0000-0000-0000-000000000001'),
  'membership is transferred away from the previous device'
);
select is(
  public.recover_membership_by_verified_email(),
  'd1000000-0000-0000-0000-000000000001'::uuid,
  'recovery retry is idempotent'
);

select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000004',true);
create temporary table recovered_write_test(congregation_id uuid);
select lives_ok(
  $$ insert into recovered_write_test select public.recover_membership_by_verified_email() $$,
  'second verified account recovers its membership'
);
select is(
  (select congregation_id from recovered_write_test),
  'd1000000-0000-0000-0000-000000000002'::uuid,
  'recovery returns the congregation of the matching e-mail'
);
select is(
  (select role::text from public.memberships where user_id='c1000000-0000-0000-0000-000000000004'),
  'write',
  'recovered membership keeps the write role'
);

select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000010',true);
create temporary table recovered_read_test(congregation_id uuid);
select lives_ok(
  $$ insert into recovered_read_test select public.recover_membership_by_verified_email() $$,
  'read account recovers its membership'
);
select is(
  (select congregation_id from recovered_read_test),
  'd1000000-0000-0000-0000-000000000002'::uuid,
  'read recovery returns the matching congregation'
);
select is(
  (select role::text from public.memberships where user_id='c1000000-0000-0000-0000-000000000010'),
  'read',
  'recovered membership keeps the read role'
);

select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000007',true);
select is(
  public.recover_membership_by_verified_email(),
  null::uuid,
  'confirmed e-mail without membership returns null'
);

select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000008',true);
select is(
  public.recover_membership_by_verified_email(),
  'd1000000-0000-0000-0000-000000000003'::uuid,
  'account with membership returns its own congregation'
);

select set_config('request.jwt.claim.sub','',true);
select throws_ok(
  $$ select public.recover_membership_by_verified_email() $$,
  'P0001','authentication_required',
  'recovery requires an authenticated user'
);

select ok(
  not has_function_privilege('anon','public.recover_membership_by_verified_email()','execute'),
  'anonymous role cannot execute the recovery RPC'
);

select * from finish();
rollback;
