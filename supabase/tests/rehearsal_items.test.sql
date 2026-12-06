begin;
select plan(23);

select has_table('public', 'rehearsal_items', 'rehearsal_items table exists');
select has_index('public', 'rehearsal_items', 'rehearsal_items_congregation_status_idx', 'rehearsal items are indexed by congregation and status');
select ok(
  exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rehearsal_items'
  ),
  'rehearsal_items is published for Realtime'
);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('10000000-0000-0000-0000-000000000001','authenticated','authenticated','reader@example.test','',now(),now(),now()),
  ('20000000-0000-0000-0000-000000000002','authenticated','authenticated','writer@example.test','',now(),now(),now()),
  ('30000000-0000-0000-0000-000000000003','authenticated','authenticated','admin-a@example.test','',now(),now(),now()),
  ('40000000-0000-0000-0000-000000000004','authenticated','authenticated','admin-b@example.test','',now(),now(),now());

insert into public.congregations (id, name, city) values
  ('a0000000-0000-0000-0000-000000000001','Comum Um','São Paulo'),
  ('b0000000-0000-0000-0000-000000000002','Comum Dois','Campinas');

insert into public.memberships (user_id, congregation_id, role) values
  ('10000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','read'),
  ('20000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000001','write'),
  ('30000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000001','admin'),
  ('40000000-0000-0000-0000-000000000004','b0000000-0000-0000-0000-000000000002','admin');

insert into public.services (id, congregation_id, service_date, service_type, created_by) values
  ('c0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000001',current_date,'official','30000000-0000-0000-0000-000000000003'),
  ('d0000000-0000-0000-0000-000000000004','b0000000-0000-0000-0000-000000000002',current_date,'official','40000000-0000-0000-0000-000000000004');

insert into public.performances (id, service_id, kind, number, position, ordinal, created_by, idempotency_key) values
  ('e0000000-0000-0000-0000-000000000005','d0000000-0000-0000-0000-000000000004','hymn',12,'silence',1,'40000000-0000-0000-0000-000000000004','50000000-0000-0000-0000-000000000005');

insert into public.rehearsal_items (id, congregation_id, kind, number, reason, created_by) values
  ('f0000000-0000-0000-0000-000000000006','a0000000-0000-0000-0000-000000000001','hymn',157,'Andamento lento','30000000-0000-0000-0000-000000000003'),
  ('f0000000-0000-0000-0000-000000000007','b0000000-0000-0000-0000-000000000002','chorus',3,'Entrada atrasada','40000000-0000-0000-0000-000000000004');

set local role authenticated;

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select is((select count(*)::integer from public.rehearsal_items),1,'read member sees items from their own congregation');
select is((select count(*)::integer from public.rehearsal_items where congregation_id='b0000000-0000-0000-0000-000000000002'),0,'read member cannot see another congregation items');
select throws_ok(
  $$ select public.mark_for_rehearsal('hymn', 157, 'Andamento lento') $$,
  'P0001','write_access_required','read member cannot mark a song for rehearsal'
);
select throws_ok(
  $$ select public.resolve_rehearsal_item('f0000000-0000-0000-0000-000000000006') $$,
  'P0001','write_access_required','read member cannot resolve a rehearsal item'
);
select throws_ok(
  $$ select public.reopen_rehearsal_item('f0000000-0000-0000-0000-000000000006') $$,
  'P0001','write_access_required','read member cannot reopen a rehearsal item'
);
select throws_ok(
  $$ insert into public.rehearsal_items(congregation_id,kind,number,reason,created_by) values('a0000000-0000-0000-0000-000000000001','hymn',157,'Direct','10000000-0000-0000-0000-000000000001') $$,
  '42501','permission denied for table rehearsal_items','clients cannot insert rehearsal items directly'
);

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
create temporary table marked_rehearsal_item_test(id uuid);
select lives_ok(
  $$ insert into marked_rehearsal_item_test select public.mark_for_rehearsal('hymn', 434, 'Regência confusa') $$,
  'writer can mark a hymn for rehearsal'
);
select is(
  (select kind::text from public.rehearsal_items where id = (select id from marked_rehearsal_item_test)),
  'hymn',
  'marked item keeps its song kind'
);
select is(
  (select number from public.rehearsal_items where id = (select id from marked_rehearsal_item_test)),
  434,
  'marked item keeps its song number'
);
select is(
  (select status from public.rehearsal_items where id = (select id from marked_rehearsal_item_test)),
  'pending',
  'marked items start pending'
);
select throws_ok(
  $$ select public.mark_for_rehearsal('hymn', 10, 'Outra comum', 'e0000000-0000-0000-0000-000000000005') $$,
  'P0001','performance_not_found','a writer cannot attach a performance from another congregation'
);
select lives_ok(
  $$ select public.resolve_rehearsal_item((select id from marked_rehearsal_item_test)) $$,
  'writer can resolve a rehearsal item'
);
select is(
  (select status from public.rehearsal_items where id = (select id from marked_rehearsal_item_test)),
  'done',
  'resolved items become done'
);
select ok(
  (select done_by = '20000000-0000-0000-0000-000000000002' and done_at is not null
   from public.rehearsal_items where id = (select id from marked_rehearsal_item_test)),
  'resolving records the acting member and timestamp'
);
select lives_ok(
  $$ select public.reopen_rehearsal_item((select id from marked_rehearsal_item_test)) $$,
  'writer can reopen a rehearsal item'
);
select ok(
  (select status = 'pending' and done_by is null and done_at is null
   from public.rehearsal_items where id = (select id from marked_rehearsal_item_test)),
  'reopening clears the completion details'
);

select set_config('request.jwt.claim.sub','40000000-0000-0000-0000-000000000004',true);
select throws_ok(
  $$ select public.resolve_rehearsal_item('f0000000-0000-0000-0000-000000000006') $$,
  'P0001','rehearsal_item_not_found','another congregation admin cannot resolve this item'
);
select lives_ok(
  $$ select public.mark_for_rehearsal('chorus', 6, 'Finalizar melhor') $$,
  'admin can mark a chorus for rehearsal'
);
select ok(
  not has_function_privilege('anon','public.mark_for_rehearsal(public.song_kind,integer,text,uuid)','execute'),
  'anonymous role cannot execute the rehearsal RPCs'
);
select ok(
  has_function_privilege('authenticated','public.mark_for_rehearsal(public.song_kind,integer,text,uuid)','execute'),
  'authenticated role can execute the rehearsal RPCs'
);

select * from finish();
rollback;
