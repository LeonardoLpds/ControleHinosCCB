-- Issue #17: access requests for write/admin, in-app approval, and the
-- last-admin guard from ADR 0001.
begin;
select plan(21);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('17000000-0000-0000-0000-000000000001','authenticated','authenticated','access-admin@example.test','',now(),now(),now()),
  ('17000000-0000-0000-0000-000000000002','authenticated','authenticated','access-writer@example.test','',now(),now(),now()),
  ('17000000-0000-0000-0000-000000000003','authenticated','authenticated','access-reader@example.test','',now(),now(),now()),
  ('17000000-0000-0000-0000-000000000004','authenticated','authenticated','access-solo-admin@example.test','',now(),now(),now()),
  ('17000000-0000-0000-0000-000000000005','authenticated','authenticated','access-admin-three@example.test','',now(),now(),now()),
  ('17000000-0000-0000-0000-000000000006','authenticated','authenticated','access-admin-four@example.test','',now(),now(),now()),
  ('17000000-0000-0000-0000-000000000007','authenticated','authenticated','access-legacy-reader@example.test','',now(),now(),now());

insert into public.congregations (id, name, city) values
  ('b1000000-0000-0000-0000-000000000001','Comum Solicitações','São Paulo'),
  ('b2000000-0000-0000-0000-000000000002','Comum Único Admin','Campinas'),
  ('b3000000-0000-0000-0000-000000000003','Comum Dois Admins','Santos');

insert into public.memberships (user_id, congregation_id, role) values
  ('17000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001','admin'),
  ('17000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000001','write'),
  ('17000000-0000-0000-0000-000000000003','b1000000-0000-0000-0000-000000000001','read'),
  ('17000000-0000-0000-0000-000000000007','b1000000-0000-0000-0000-000000000001','read'),
  ('17000000-0000-0000-0000-000000000004','b2000000-0000-0000-0000-000000000002','admin'),
  ('17000000-0000-0000-0000-000000000005','b3000000-0000-0000-0000-000000000003','admin'),
  ('17000000-0000-0000-0000-000000000006','b3000000-0000-0000-0000-000000000003','admin');

set local role authenticated;

-- read can request write, then switch the pending request to admin.
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000003',true);
select lives_ok($$ select public.request_access('write') $$,'read member can request write access');
select is(
  (select requested_role::text from public.write_requests where user_id='17000000-0000-0000-0000-000000000003'),
  'write','the request stores the requested write role'
);
select lives_ok($$ select public.request_access('admin') $$,'read member can request admin access');
select is(
  (select requested_role::text from public.write_requests where user_id='17000000-0000-0000-0000-000000000003'),
  'admin','the pending request is updated to the requested admin role'
);
select is(
  (select count(*)::integer from public.write_requests where user_id='17000000-0000-0000-0000-000000000003'),
  1,'a new request upserts the existing pending row'
);

-- write can request admin, but not write again.
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000002',true);
select lives_ok($$ select public.request_access('admin') $$,'write member can request admin access');
select is(
  (select requested_role::text from public.write_requests where user_id='17000000-0000-0000-0000-000000000002'),
  'admin','the write member request stores the admin role'
);
select throws_ok($$ select public.request_access('write') $$,'P0001','access_already_granted','write member cannot request write access');

-- admins and invalid roles are rejected.
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000001',true);
select throws_ok($$ select public.request_access('admin') $$,'P0001','access_already_granted','admin cannot request access');
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000003',true);
select throws_ok($$ select public.request_access('read') $$,'P0001','invalid_requested_role','read cannot be requested');

-- approving an admin request promotes the member to admin.
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000001',true);
select lives_ok(
  $$ select public.review_write_request((select id from public.write_requests where user_id='17000000-0000-0000-0000-000000000002'),true) $$,
  'admin approves the pending admin request'
);
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000002',true);
select is(public.current_role()::text,'admin','approved admin request promotes the member to admin');

-- the last admin cannot leave, be demoted or be removed.
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000004',true);
select throws_ok($$ select public.leave_congregation() $$,'P0001','transfer_last_confirmed_admin_first','last admin cannot leave the congregation');
select throws_ok(
  $$ select public.set_member_role('17000000-0000-0000-0000-000000000004','write') $$,
  'P0001','transfer_last_confirmed_admin_first','last admin cannot demote themselves'
);
select throws_ok(
  $$ select public.remove_member('17000000-0000-0000-0000-000000000004') $$,
  'P0001','transfer_last_confirmed_admin_first','last admin cannot be removed'
);

-- with another admin in the congregation, leaving is allowed.
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000005',true);
select lives_ok($$ select public.leave_congregation() $$,'admin can leave when another admin remains');
select is(
  (select count(*)::integer from public.memberships where user_id='17000000-0000-0000-0000-000000000005'),
  0,'leaving removes the membership'
);

-- the legacy RPC keeps requesting write access.
select set_config('request.jwt.claim.sub','17000000-0000-0000-0000-000000000007',true);
select lives_ok($$ select public.request_writing_access() $$,'request_writing_access still works for read members');
select is(
  (select requested_role::text from public.write_requests where user_id='17000000-0000-0000-0000-000000000007'),
  'write','request_writing_access stores a write request'
);

select ok(
  not has_function_privilege('anon','public.request_access(public.access_role)','execute'),
  'anonymous role cannot execute request_access'
);
select ok(
  has_function_privilege('authenticated','public.request_access(public.access_role)','execute'),
  'authenticated role can execute request_access'
);

select * from finish();
rollback;
