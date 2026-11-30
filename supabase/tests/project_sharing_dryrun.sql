-- Behaviour check for 20261201010000_project_sharing.sql (needs 20261201000000_workspace_roles.sql
-- first). Same style as workspace_roles_dryrun.sql: run both migrations and this in one query on a
-- database you can afford to roll back; it ends with an exception carrying DRYRUN_RESULT {...}.
-- Keys ending _ok must be true; keys ending _denied must hold a refusal message, not "NO ERROR".
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  wa uuid; wb uuid; pa uuid; pa2 uuid; pc uuid; pb uuid;
  conn uuid; ds uuid; dr uuid;
  msg text; n int; res jsonb := '{}'::jsonb;
  ra record;
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
    (a, 'a@t.invalid', now(), '{"full_name":"Alice Creator"}'),
    (b, 'b@t.invalid', now(), '{"full_name":"Bob Outsider"}'),
    (c, 'c@t.invalid', now(), '{"full_name":"Carol Member"}');

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated; wa := public.ensure_my_workspace();
  perform public.invite_to_workspace(wa, 'c@t.invalid', '{fabricator}'); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated; perform public.claim_my_invitations(); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated; wb := public.ensure_my_workspace(); reset role;

  -- A's data: one project to be shared (pa), one that stays private (pa2), with rows below pa.
  insert into public.projects (user_id, name) values (a, 'PA') returning id into pa;
  insert into public.projects (user_id, name) values (a, 'PA2') returning id into pa2;
  insert into public.projects (user_id, name) values (c, 'PC') returning id into pc;
  insert into public.projects (user_id, name) values (b, 'PB') returning id into pb;
  insert into public.steel_members (project_id) values (pa), (pa2);
  insert into public.review_items (project_id) values (pa), (pa2);
  insert into public.connections (project_id) values (pa) returning id into conn;
  insert into public.connection_members (connection_id) values (conn);
  insert into public.connection_plates (connection_id) values (conn);
  insert into public.bolt_groups (connection_id) values (conn);
  insert into public.weld_details (connection_id) values (conn);
  insert into public.drawing_sets (project_id) values (pa) returning id into ds;
  insert into public.drawings (drawing_set_id) values (ds) returning id into dr;
  insert into public.drawing_pages (drawing_id) values (dr);
  insert into public.analysis_runs (drawing_set_id) values (ds);
  insert into storage.objects (bucket_id, name) values
    ('uploads', a || '/' || pa || '/plan.pdf'), ('uploads', a || '/' || pa2 || '/private.pdf'),
    ('reports', a || '/' || pa || '/report.pdf'),
    -- someone else's folder carrying a shared project's id: must never be visible
    ('uploads', b || '/' || pa || '/forged.pdf');

  -- Before sharing: C (a workspace member) sees nothing of A's.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object(
    'c_before_sees_only_own_project_ok', (select count(*) from public.projects) = 1,
    'c_before_no_members_ok', (select count(*) from public.steel_members) = 0,
    'c_before_no_files_ok', (select count(*) from storage.objects) = 0);
  reset role;

  -- A shares PA.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.share_project(pa, wa);
  res := res || jsonb_build_object('a_still_sees_both_ok', (select count(*) from public.projects where user_id = a) = 2);
  reset role;

  -- C now sees PA and everything under it, but not PA2.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object(
    'c_sees_shared_project_ok', (select count(*) from public.projects where id = pa) = 1,
    'c_does_not_see_private_project_ok', (select count(*) from public.projects where id = pa2) = 0,
    'c_sees_shared_members_only_ok', (select count(*) from public.steel_members) = 1,
    'c_sees_shared_review_items_only_ok', (select count(*) from public.review_items) = 1,
    'c_sees_connection_ok', (select count(*) from public.connections) = 1,
    'c_sees_connection_children_ok',
      (select count(*) from public.connection_members) = 1 and (select count(*) from public.connection_plates) = 1
      and (select count(*) from public.bolt_groups) = 1 and (select count(*) from public.weld_details) = 1,
    'c_sees_drawing_chain_ok',
      (select count(*) from public.drawing_sets) = 1 and (select count(*) from public.drawings) = 1
      and (select count(*) from public.drawing_pages) = 1 and (select count(*) from public.analysis_runs) = 1,
    'c_sees_only_shared_project_files_ok',
      (select count(*) from storage.objects) = 2 and (select count(*) from storage.objects where name like '%private.pdf') = 0
      and (select count(*) from storage.objects where name like '%forged.pdf') = 0);

  -- Read only: C cannot change or delete what was shared.
  update public.steel_members set project_id = project_id;
  get diagnostics n = row_count; res := res || jsonb_build_object('c_cannot_update_members_ok', n = 0);
  update public.review_items set project_id = project_id;
  get diagnostics n = row_count; res := res || jsonb_build_object('c_cannot_update_review_items_ok', n = 0);
  update public.projects set name = 'changed' where id = pa;
  get diagnostics n = row_count; res := res || jsonb_build_object('c_cannot_rename_shared_project_ok', n = 0);
  delete from public.projects where id = pa;
  get diagnostics n = row_count; res := res || jsonb_build_object('c_cannot_delete_shared_project_ok', n = 0);

  msg := 'NO ERROR';
  begin perform public.unshare_project(pa); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('c_unshare_a_project_denied', msg);
  msg := 'NO ERROR';
  begin perform public.share_project(pa2, wa); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('c_share_someone_elses_project_denied', msg);
  msg := 'NO ERROR';
  begin perform public.project_access(c, pa); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('c_call_engine_function_denied', msg);
  msg := 'NO ERROR';
  begin update public.projects set workspace_id = wa where id = pc; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('c_edit_workspace_directly_denied', msg);
  reset role;

  -- B (other workspace) sees nothing of A's, and cannot be handed A's.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object(
    'b_sees_only_own_project_ok', (select count(*) from public.projects) = 1,
    'b_sees_only_own_files_ok', (select count(*) from storage.objects) = 1 and (select count(*) from storage.objects where name like '%forged.pdf') = 1,
    'b_sees_no_children_ok', (select count(*) from public.steel_members) = 0 and (select count(*) from public.connections) = 0);
  reset role;

  -- A cannot share into a workspace A is not in, and cannot edit the column by hand (update or insert).
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := 'NO ERROR';
  begin perform public.share_project(pa2, wb); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('a_share_into_foreign_workspace_denied', msg);
  msg := 'NO ERROR';
  begin update public.projects set workspace_id = wb where id = pa2; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('a_direct_update_to_foreign_workspace_denied', msg);
  msg := 'NO ERROR';
  begin insert into public.projects (user_id, name, workspace_id) values (a, 'sneaky', wb); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('a_direct_insert_with_workspace_denied', msg);
  reset role;

  -- The engine's server (service role) asks who may open what.
  set local role service_role;
  select * into ra from public.project_access(a, pa);
  res := res || jsonb_build_object('engine_creator_allowed_ok', ra.allowed and ra.is_creator and ra.workspace_id = wa and ra.roles = '{owner}');
  select * into ra from public.project_access(c, pa);
  res := res || jsonb_build_object('engine_member_allowed_with_roles_ok', ra.allowed and not ra.is_creator and ra.roles = '{fabricator}');
  select * into ra from public.project_access(b, pa);
  res := res || jsonb_build_object('engine_outsider_refused_ok', ra.allowed = false and ra.roles = '{}');
  select * into ra from public.project_access(c, pa2);
  res := res || jsonb_build_object('engine_unshared_refused_to_member_ok', ra.allowed = false);
  res := res || jsonb_build_object('engine_unknown_project_no_row_ok', (select count(*) from public.project_access(a, gen_random_uuid())) = 0);
  reset role;

  -- Stopping sharing: the creator can, and a workspace owner can for a member's project.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.share_project(pc, wa);
  res := res || jsonb_build_object('c_can_share_own_ok', (select workspace_id from public.projects where id = pc) = wa);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object('a_sees_cs_shared_project_ok', (select count(*) from public.projects where id = pc) = 1);
  perform public.unshare_project(pc);
  res := res || jsonb_build_object('workspace_owner_can_unshare_ok', (select workspace_id from public.projects where id = pc) is null);
  perform public.unshare_project(pa);
  res := res || jsonb_build_object('creator_unshare_ok', (select workspace_id from public.projects where id = pa) is null);
  msg := 'NO ERROR';
  begin perform public.unshare_project(pa); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('unshare_twice_denied', msg);
  res := res || jsonb_build_object('history_visible_to_actor_ok', (select count(*) from public.project_share_audit) = 4, 'history_count', (select count(*) from public.project_share_audit));
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object('c_loses_access_after_unshare_ok', (select count(*) from public.projects where id = pa) = 0
     and (select count(*) from public.steel_members) = 0 and (select count(*) from storage.objects) = 0);
  reset role;

  -- Re-share, then take C out of the workspace: access ends at once.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.share_project(pa, wa);
  perform public.set_member_roles(wa, c, '{}');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object('removed_member_loses_access_ok', (select count(*) from public.projects where id = pa) = 0);
  reset role;
  set local role service_role;
  select * into ra from public.project_access(c, pa);
  res := res || jsonb_build_object('engine_removed_member_refused_ok', ra.allowed = false);
  reset role;

  -- Sharing history cannot be rewritten; anonymous callers cannot share.
  msg := 'NO ERROR';
  begin update public.project_share_audit set action = 'shared'; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('history_update_denied', msg);
  msg := 'NO ERROR';
  begin delete from public.project_share_audit; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('history_delete_denied', msg);
  set local role anon;
  msg := 'NO ERROR';
  begin perform public.share_project(pa, wa); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('anon_share_denied', msg);
  reset role;

  res := res || jsonb_build_object('signed_out_roles_cannot_execute_functions_ok', not (
    has_function_privilege('anon', 'public.share_project(uuid,uuid)', 'execute')
    or has_function_privilege('anon', 'public.unshare_project(uuid)', 'execute')
    or has_function_privilege('anon', 'public.project_access(uuid,uuid)', 'execute')
    or has_function_privilege('anon', 'public.can_view_project(uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.project_access(uuid,uuid)', 'execute')));

  raise exception 'DRYRUN_RESULT %', res::text;
end;
$$;
