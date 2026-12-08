begin;
select plan(59);
select has_table('public', 'congregations', 'congregations table exists');
select has_table('public', 'memberships', 'single membership table exists');
select has_table('public', 'performances', 'performances table exists');
select hasnt_table('public', 'audit_log', 'removal audit table is gone');
select hasnt_column('public', 'services', 'removed_at', 'services no longer keep removed_at');
select hasnt_column('public', 'services', 'removed_by', 'services no longer keep removed_by');
select hasnt_column('public', 'services', 'restored_at', 'services no longer keep restored_at');
select hasnt_column('public', 'services', 'restored_by', 'services no longer keep restored_by');
select hasnt_column('public', 'performances', 'removed_at', 'performances no longer keep removed_at');
select hasnt_column('public', 'performances', 'removed_by', 'performances no longer keep removed_by');
select hasnt_column('public', 'performances', 'restored_at', 'performances no longer keep restored_at');
select hasnt_column('public', 'performances', 'restored_by', 'performances no longer keep restored_by');
select hasnt_function('public', 'restore_performance', array['uuid'], 'restore_performance RPC is gone');
select hasnt_function('public', 'set_service_removed', array['uuid', 'boolean'], 'set_service_removed RPC is gone');
select hasnt_trigger('public', 'services', 'audit_service_removals', 'service removal trigger is gone');
select hasnt_trigger('public', 'performances', 'audit_performance_removals', 'performance removal trigger is gone');

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001','authenticated','authenticated','one@example.test','',now(),now(),now()),
  ('20000000-0000-0000-0000-000000000002','authenticated','authenticated','two@example.test','',now(),now(),now()),
  ('40000000-0000-0000-0000-000000000004','authenticated','authenticated','four@example.test','',now(),now(),now()),
  ('60000000-0000-0000-0000-000000000006','authenticated','authenticated','six@example.test','',now(),now(),now());
insert into auth.users (id, aud, role, email, encrypted_password, is_anonymous, created_at, updated_at)
values
  ('30000000-0000-0000-0000-000000000003','authenticated','authenticated',null,'',true,now(),now()),
  ('50000000-0000-0000-0000-000000000005','authenticated','authenticated',null,'',true,now(),now()),
  ('70000000-0000-0000-0000-000000000007','authenticated','authenticated',null,'',true,now(),now());
insert into public.congregations (id, name, city) values
  ('a0000000-0000-0000-0000-000000000001','Comum Um','São Paulo'),
  ('b0000000-0000-0000-0000-000000000002','Comum Dois','Campinas'),
  ('d0000000-0000-0000-0000-000000000004','Brás','São Paulo'),
  ('e0000000-0000-0000-0000-000000000005','Jardim das Flores','São Paulo');
insert into public.memberships (user_id, congregation_id, role) values
  ('10000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','read'),
  ('20000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000002','admin'),
  ('40000000-0000-0000-0000-000000000004','a0000000-0000-0000-0000-000000000001','admin');
insert into public.services (id, congregation_id, service_date, service_type, created_by) values
  ('c0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000002',current_date,'official','20000000-0000-0000-0000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select is((select count(*)::integer from public.services),0,'member cannot read another congregation service');
select throws_ok(
  $$ select public.append_performance(current_date,'official','hymn',12,'silence','30000000-0000-0000-0000-000000000003') $$,
  'P0001','write_access_required','read-only member cannot append an execution'
);
select throws_ok($$ select * from public.list_members() $$,'P0001','admin_required','read-only member cannot inspect admin identity status');
select throws_ok(
  $$ insert into public.services(congregation_id,service_date,service_type,created_by) values('a0000000-0000-0000-0000-000000000001',current_date,'official','10000000-0000-0000-0000-000000000001') $$,
  '42501','permission denied for table services','clients cannot bypass recording RPCs with direct inserts'
);
select lives_ok($$ select public.request_writing_access() $$,'read member can submit a writing request');
select set_config('request.jwt.claim.sub','40000000-0000-0000-0000-000000000004',true);
select lives_ok($$ select public.review_write_request((select id from public.write_requests where user_id='10000000-0000-0000-0000-000000000001'),true) $$,'admin can approve a request in their congregation');
select is((select identity_confirmed from public.list_members() where user_id='10000000-0000-0000-0000-000000000001'),true,'admin can identify confirmed admin transfer candidates');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select is(public.current_role()::text,'write','approved member now has writing role');
select is(
  (select id::text from public.append_performance(current_date,'official','hymn',12,'silence','30000000-0000-0000-0000-000000000003')),
  (select id::text from public.append_performance(current_date,'official','hymn',12,'silence','30000000-0000-0000-0000-000000000003')),
  'retry with the same idempotency key returns the same execution'
);
select lives_ok($$ select public.append_performance(current_date,'official','hymn',12,'hymn_1','30000000-0000-0000-0000-000000000006') $$,'a repeated hymn with a new submission creates another execution');
select is((select count(*)::integer from public.performances),2,'distinct submissions keep separate ordered records');
select is((select array_agg(ordinal order by ordinal) from public.performances),array[1,2],'append operations assign a monotonic order');
select lives_ok($$ select public.remove_performance((select id from public.performances where idempotency_key='30000000-0000-0000-0000-000000000003')) $$,'writer can remove an execution');
select is((select count(*)::integer from public.performances),1,'removal deletes the execution instead of flagging it');
create temporary table performance_a_test(id uuid);
insert into performance_a_test select id from public.performances;

select set_config('request.jwt.claim.sub','50000000-0000-0000-0000-000000000005',true);
select lives_ok($$ select public.join_congregation('a0000000-0000-0000-0000-000000000001','Reader') $$,'anonymous participant can join with read access');
select is(public.current_role()::text,'read','direct congregation join receives read role');
select throws_ok($$ select public.remove_performance((select id from performance_a_test)) $$,'P0001','write_access_required','read role cannot call the removal RPC');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
create temporary table invitation_code_test(code text);
select lives_ok($$ insert into invitation_code_test select public.issue_invitation('write') $$,'admin can issue a single-use invitation');
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);
select lives_ok($$ select public.redeem_invitation((select code from invitation_code_test),'Invitee') $$,'invite can be redeemed once');
select is(public.current_role()::text,'write','redeemed invitation grants its assigned role');
select throws_ok($$ select public.redeem_invitation((select code from invitation_code_test),'Invitee') $$,'P0001','invalid_or_used_invitation','reused invitation is rejected');

select set_config('request.jwt.claim.sub','50000000-0000-0000-0000-000000000005',true);
create temporary table service_a_test(id uuid);
insert into service_a_test select id from public.services where congregation_id='a0000000-0000-0000-0000-000000000001';
with deleted as (delete from public.services where congregation_id='a0000000-0000-0000-0000-000000000001' returning id)
select is((select count(*)::integer from deleted),0,'read role cannot remove a Culto');
with deleted as (delete from public.performances returning id)
select is((select count(*)::integer from deleted),0,'read role cannot remove an Execução');
select is((select count(*)::integer from public.services where congregation_id='a0000000-0000-0000-0000-000000000001'),1,'Culto remains after read removal attempt');
select is((select count(*)::integer from public.performances),1,'Execução remains after read removal attempt');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
with deleted as (delete from public.services where congregation_id='a0000000-0000-0000-0000-000000000001' returning id)
select is((select count(*)::integer from deleted),0,'write role cannot remove a Culto');
select is((select count(*)::integer from public.services where congregation_id='a0000000-0000-0000-0000-000000000001'),1,'Culto remains after write removal attempt');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
with deleted as (delete from public.services where id=(select id from service_a_test) returning id)
select is((select count(*)::integer from deleted),0,'another congregation admin cannot remove this Culto');

select set_config('request.jwt.claim.sub','40000000-0000-0000-0000-000000000004',true);
select is((select count(*)::integer from public.services where id=(select id from service_a_test)),1,'Culto still exists after cross-congregation attempt');
with deleted as (delete from public.performances where id=(select id from performance_a_test) returning id)
select is((select count(*)::integer from deleted),1,'admin can remove an Execução');
select lives_ok($$ select public.append_performance(current_date,'official','hymn',99,'extra','30000000-0000-0000-0000-000000000009') $$,'admin can append an execution after removal');
with deleted as (delete from public.services where id=(select id from service_a_test) returning id)
select is((select count(*)::integer from deleted),1,'admin can remove a Culto');
select is((select count(*)::integer from public.services where congregation_id='a0000000-0000-0000-0000-000000000001'),0,'removed Culto is gone');
select is((select count(*)::integer from public.performances),0,'Culto removal cascades to its Execuções');
select throws_ok($$ select public.leave_congregation() $$,'P0001','transfer_last_confirmed_admin_first','last confirmed admin cannot leave without transfer');
create temporary table created_congregation_test(id uuid);
select set_config('request.jwt.claim.sub','60000000-0000-0000-0000-000000000006',true);
select lives_ok($$ insert into created_congregation_test select public.create_congregation('Congregação E2E','São Paulo','Owner') $$,'confirmed email user can create the first congregation');
select is((select m.role::text from public.memberships m join created_congregation_test c on c.id=m.congregation_id),'admin','creator receives the first admin role');
select set_config('request.jwt.claim.sub','70000000-0000-0000-0000-000000000007',true);
select throws_ok($$ select public.create_congregation('Anonymous','Campinas','Guest') $$,'P0001','confirmed_identity_required','anonymous user cannot create a congregation');
select is(
  public.find_exact_congregation('  BRAS '),
  'd0000000-0000-0000-0000-000000000004'::uuid,
  'exact match ignores case, accents and surrounding spaces'
);
select is(
  (select count(*)::integer from public.search_congregations('jardin das flores') where id='e0000000-0000-0000-0000-000000000005'),
  1,
  'trigram search finds a typo-similar congregation'
);
select is(
  (select count(*)::integer from public.search_congregations('b')),
  0,
  'trigram search ignores queries shorter than two characters'
);
select ok(
  has_function_privilege('anon','public.search_congregations(text)','execute')
  and has_function_privilege('authenticated','public.search_congregations(text)','execute'),
  'anonymous and authenticated roles can search congregations before sign-in'
);
select ok(
  has_function_privilege('anon','public.find_exact_congregation(text)','execute')
  and has_function_privilege('authenticated','public.find_exact_congregation(text)','execute'),
  'anonymous and authenticated roles can resolve an exact congregation before sign-in'
);
select * from finish();
rollback;
