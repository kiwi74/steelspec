-- Behaviour check for 20261202020000_review_answers.sql (needs the workspace_roles migration, and
-- public.projects with workspace_id and public.can_view_project from the project_sharing migration).
-- Run it AFTER the migration text, in one query, on a database you can afford to roll back; it ends with an
-- exception carrying DRYRUN_RESULT {...}. Keys ending _ok must be true; keys ending _denied must hold a
-- refusal message, not "NO ERROR".
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
  wa uuid; pa uuid; pp uuid; id1 bigint; id2 bigint; id3 bigint;
  msg text; n int; r record; res jsonb := '{}'::jsonb;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
    (a, 'a@t.invalid', now(), '{"full_name":"Alice Creator"}'),
    (b, 'b@t.invalid', now(), '{"full_name":"Blair Fabricator"}'),
    (c, 'c@t.invalid', now(), '{"full_name":"Carol Ownerrole"}'),
    (d, 'd@t.invalid', now(), '{"full_name":"Dan Outsider"}');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated; wa := public.ensure_my_workspace();
  perform public.invite_to_workspace(wa, 'b@t.invalid', '{fabricator,checker}');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated; perform public.claim_my_invitations(); reset role;
  -- Carol is a plain owner-role member (administrator only)
  insert into public.workspace_members (workspace_id, user_id, role) values (wa, c, 'owner');
  insert into public.projects (id, user_id, workspace_id) values (gen_random_uuid(), a, wa) returning id into pa;
  insert into public.projects (id, user_id, workspace_id) values (gen_random_uuid(), a, null) returning id into pp;

  -- creator answers
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated; id1 := public.submit_review_answer(pa, 'seat-e27', 'd', 'my note'); reset role;
  select * into r from public.review_answers where id = id1;
  res := res || jsonb_build_object('creator_row_ok', r.user_id = a and r.is_creator and r.workspace_id = wa and r.supersedes_id is null);

  -- Blair (fabricator+checker) answers, roles come from the database
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated; id2 := public.submit_review_answer(pa, 'seat-e27', 'a', ''); reset role;
  select * into r from public.review_answers where id = id2;
  res := res || jsonb_build_object('member_row_ok', r.user_id = b and not r.is_creator and r.roles = '{fabricator,checker}'::public.workspace_role[]);

  -- a second answer by the same person points at their first
  set local role authenticated; id3 := public.submit_review_answer(pa, 'seat-e27', 'b', 'changed my mind'); reset role;
  select * into r from public.review_answers where id = id3;
  res := res || jsonb_build_object('supersedes_ok', r.supersedes_id = id2);

  -- owner-role-only member, and an outsider, are refused
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.submit_review_answer(pa, 'seat-e27', 'a', ''); msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;
  reset role; res := res || jsonb_build_object('owner_only_denied', msg);
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.submit_review_answer(pa, 'seat-e27', 'a', ''); msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('outsider_denied', msg);
  -- a private project: even a workspace member cannot answer, and cannot read
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.submit_review_answer(pp, 'seat-e27', 'a', ''); msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('private_project_denied', msg);
  reset role;

  -- reading: members see answers on the shared project; the outsider sees none; no direct writes
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated; select count(*) into n from public.review_answers where project_id = pa; reset role;
  res := res || jsonb_build_object('member_reads_ok', n = 3);
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  set local role authenticated; select count(*) into n from public.review_answers; reset role;
  res := res || jsonb_build_object('outsider_reads_ok', n = 0);
  set local role authenticated;
  begin insert into public.review_answers (project_id, question_id, choice, user_id) values (pa, 'x', 'a', a); msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('direct_insert_denied', msg);
  reset role;
  -- the browser cannot choose who it is: the function has no user argument, and anon cannot call it
  set local role anon;
  begin perform public.submit_review_answer(pa, 'seat-e27', 'a', ''); msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;
  reset role; res := res || jsonb_build_object('anon_denied', msg);

  -- append-only, for everyone including the table owner
  begin update public.review_answers set note = 'edited' where id = id1; msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('update_denied', msg);
  begin delete from public.review_answers where id = id1; msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('delete_denied', msg);

  -- a legacy row needs an account id and no verified person
  insert into public.review_answers (project_id, question_id, choice, note, legacy_account)
    values (pa, 'title-order', 'b', '', 'u_9vsyqxH4_V8f1EcQwbvGXw');
  begin insert into public.review_answers (project_id, question_id, choice) values (pa, 'x', 'a'); msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('legacy_ok', true, 'nobody_row_denied', msg);
  begin perform public.submit_review_answer(pa, 'Bad Id!', 'a', ''); msg := 'NO ERROR'; exception when others then msg := sqlerrm; end;

  raise exception 'DRYRUN_RESULT %', res::text;
end $$;
