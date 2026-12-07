-- Issue #13: invitations for read, write and admin roles.
begin;
select plan(12);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('91000000-0000-0000-0000-000000000001','authenticated','authenticated','invite-admin@example.test','',now(),now(),now()),
  ('92000000-0000-0000-0000-000000000002','authenticated','authenticated','invite-writer@example.test','',now(),now(),now()),
  ('93000000-0000-0000-0000-000000000003','authenticated','authenticated','invite-reader@example.test','',now(),now(),now()),
  ('94000000-0000-0000-0000-000000000004','authenticated','authenticated','invitee-admin@example.test','',now(),now(),now()),
  ('95000000-0000-0000-0000-000000000005','authenticated','authenticated','invitee-read@example.test','',now(),now(),now());

insert into public.congregations (id, name, city)
values ('a1000000-0000-0000-0000-000000000001','Comum Convites','São Paulo');

insert into public.memberships (user_id, congregation_id, role) values
  ('91000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001','admin'),
  ('92000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001','write'),
  ('93000000-0000-0000-0000-000000000003','a1000000-0000-0000-0000-000000000001','read');

set local role authenticated;

select set_config('request.jwt.claim.sub','91000000-0000-0000-0000-000000000001',true);
create temporary table admin_invite_code_test(code text);
select lives_ok(
  $$ insert into admin_invite_code_test select public.issue_invitation('admin') $$,
  'admin can issue an admin invitation'
);
select matches(
  (select code from admin_invite_code_test),
  '^[0-9a-f]{48}$',
  'invitation code is a random hex token'
);
select is(
  (select role::text from public.invitations),
  'admin',
  'admin invitation stores the admin role'
);

select set_config('request.jwt.claim.sub','94000000-0000-0000-0000-000000000004',true);
select lives_ok(
  $$ select public.redeem_invitation((select code from admin_invite_code_test), 'Novo Admin') $$,
  'invitee can redeem the admin invitation'
);
select is(public.current_role()::text, 'admin', 'redeemed admin invitation grants the admin role');
select throws_ok(
  $$ select public.redeem_invitation((select code from admin_invite_code_test), 'Outro') $$,
  'P0001','invalid_or_used_invitation','admin invitation is single use'
);

select set_config('request.jwt.claim.sub','91000000-0000-0000-0000-000000000001',true);
create temporary table read_invite_code_test(code text);
select lives_ok(
  $$ insert into read_invite_code_test select public.issue_invitation('read') $$,
  'admin can issue a read invitation'
);
select set_config('request.jwt.claim.sub','95000000-0000-0000-0000-000000000005',true);
select lives_ok(
  $$ select public.redeem_invitation((select code from read_invite_code_test), 'Novo Leitor') $$,
  'invitee can redeem the read invitation'
);
select is(public.current_role()::text, 'read', 'redeemed read invitation grants the read role');

select set_config('request.jwt.claim.sub','92000000-0000-0000-0000-000000000002',true);
select throws_ok(
  $$ select public.issue_invitation('write') $$,
  'P0001','admin_required','write member cannot issue invitations'
);
select set_config('request.jwt.claim.sub','93000000-0000-0000-0000-000000000003',true);
select throws_ok(
  $$ select public.issue_invitation('admin') $$,
  'P0001','admin_required','read member cannot issue invitations'
);
select ok(
  not has_function_privilege('anon','public.issue_invitation(public.access_role)','execute'),
  'anonymous role cannot execute the invitation RPC'
);

select * from finish();
rollback;
