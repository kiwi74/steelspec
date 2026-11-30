-- Behaviour check for 20261201000000_workspace_roles.sql.
--
-- Run it AFTER the migration text, in the same single query, against a database you can afford to
-- roll back: it creates four throwaway accounts, exercises the functions and row level security as
-- each of them, then deliberately raises an exception that carries the results, so the whole
-- transaction (migration included) is rolled back and nothing is kept.
--
-- Read the result from the error text: "DRYRUN_RESULT {...}". Every key ending in _ok must be true;
-- every key ending in _denied must hold the refusal message (not "NO ERROR").
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  d uuid := gen_random_uuid();
  e uuid := gen_random_uuid();
  f uuid := gen_random_uuid();
  inv_e uuid;
  wa uuid; wb uuid; wc uuid;
  inv_d uuid;
  n integer;
  msg text;
  res jsonb := '{}'::jsonb;
begin
  res := res || jsonb_build_object(
    'backfill_profiles', (select count(*) from public.profiles),
    'backfill_workspaces', (select count(*) from public.workspaces),
    'backfill_owner_rows', (select count(*) from public.workspace_members where role = 'owner'));

  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
    (a, 'a@test.invalid', now(), '{"full_name":"Alice Owner"}'),
    (b, 'b@test.invalid', now(), '{"full_name":"Bob Other"}'),
    (c, 'c@test.invalid', now(), '{"full_name":"Carol Fab"}'),
    (d, 'd@test.invalid', null,  '{"full_name":"Dan Unconfirmed"}'),
    (e, 'e@test.invalid', now(), '{"full_name":"Eve Revoked"}'),
    (f, 'f@test.invalid', now(), '{"full_name":"Fay Expired"}');

  -- A: first visit creates a workspace and makes A its owner; calling again changes nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  wa := public.ensure_my_workspace();
  res := res || jsonb_build_object('a_ensure_idempotent_ok', wa = public.ensure_my_workspace(),
    'a_is_owner_ok', public.has_workspace_role(wa, 'owner'));
  reset role;

  -- B: separate workspace; cannot see A's.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  wb := public.ensure_my_workspace();
  res := res || jsonb_build_object(
    'b_own_workspace_ok', wb <> wa,
    'b_sees_only_own_workspace_ok', (select count(*) from public.workspaces) = 1,
    'b_sees_no_rows_of_a_ok', (select count(*) from public.workspace_members where workspace_id = wa) = 0);
  msg := 'NO ERROR';
  begin perform public.invite_to_workspace(wa, 'x@test.invalid', '{fabricator}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('b_invite_into_a_denied', msg);
  msg := 'NO ERROR';
  begin perform public.set_member_roles(wa, a, '{}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('b_change_a_roles_denied', msg);
  msg := 'NO ERROR';
  begin insert into public.workspace_members (workspace_id, user_id, role) values (wa, b, 'owner'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('b_direct_insert_denied', msg);
  msg := 'NO ERROR';
  begin perform public.list_workspace_people(wa); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('b_list_a_people_denied', msg);
  reset role;

  -- A invites C (two roles) and D (unconfirmed account).
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.invite_to_workspace(wa, '  C@Test.Invalid ', '{fabricator,checker,checker}');
  inv_d := public.invite_to_workspace(wa, 'd@test.invalid', '{approver}');
  msg := 'NO ERROR';
  begin perform public.invite_to_workspace(wa, 'c@test.invalid', '{approver}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('a_duplicate_invite_denied', msg);
  msg := 'NO ERROR';
  begin perform public.invite_to_workspace(wa, 'not-an-email', '{approver}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('a_bad_email_denied', msg);
  msg := 'NO ERROR';
  begin perform public.invite_to_workspace(wa, 'e@test.invalid', '{}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('a_no_roles_denied', msg);
  res := res || jsonb_build_object('a_open_invitations_ok', (select count(*) from public.list_workspace_invitations(wa)) = 2);
  perform public.revoke_invitation(inv_d);
  res := res || jsonb_build_object('a_revoke_ok', (select count(*) from public.list_workspace_invitations(wa)) = 1);
  reset role;

  -- C: claims the invitation, then is a member with exactly the invited roles.
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  n := public.claim_my_invitations();
  wc := public.ensure_my_workspace();
  res := res || jsonb_build_object(
    'c_claimed_one_ok', n = 1,
    'c_joined_a_not_new_workspace_ok', wc = wa,
    'c_roles_ok', (select roles = '{fabricator,checker}'::public.workspace_role[] from public.my_workspaces() where workspace_id = wa),
    'c_second_claim_zero_ok', public.claim_my_invitations() = 0,
    'c_sees_people_ok', (select count(*) from public.list_workspace_people(wa)) = 2,
    'c_cannot_read_invitation_rows_ok', (select count(*) from public.workspace_invitations) = 0);
  msg := 'NO ERROR';
  begin perform public.invite_to_workspace(wa, 'y@test.invalid', '{approver}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('c_invite_denied', msg);
  msg := 'NO ERROR';
  begin perform public.list_workspace_invitations(wa); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('c_list_invitations_denied', msg);
  msg := 'NO ERROR';
  begin perform public.set_member_roles(wa, c, '{owner}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('c_self_promote_denied', msg);
  reset role;

  -- D: unconfirmed address cannot claim (a new open invitation is made first).
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.invite_to_workspace(wa, 'd@test.invalid', '{approver}');
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object('d_unconfirmed_claims_nothing_ok', public.claim_my_invitations() = 0);
  reset role;

  -- A revoked invitation and an expired one cannot be claimed, even by a confirmed address.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  inv_e := public.invite_to_workspace(wa, 'e@test.invalid', '{approver}');
  perform public.revoke_invitation(inv_e);
  perform public.invite_to_workspace(wa, 'f@test.invalid', '{approver}');
  reset role;
  update public.workspace_invitations set expires_at = now() - interval '1 day' where email = 'f@test.invalid';
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object('e_revoked_claims_nothing_ok', public.claim_my_invitations() = 0);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object('f_expired_claims_nothing_ok', public.claim_my_invitations() = 0);
  reset role;

  -- Owner rules: the last owner cannot step down; ownership can be handed on.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := 'NO ERROR';
  begin perform public.set_member_roles(wa, a, '{fabricator}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('a_last_owner_step_down_denied', msg);
  perform public.set_member_roles(wa, c, '{owner,fabricator}');
  perform public.set_member_roles(wa, a, '{fabricator}');
  msg := 'NO ERROR';
  begin perform public.set_member_roles(wa, c, '{approver}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('a_no_longer_owner_denied', msg);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.set_member_roles(wa, a, '{}');
  res := res || jsonb_build_object('c_removed_a_ok', (select count(*) from public.list_workspace_people(wa)) = 1);
  msg := 'NO ERROR';
  begin perform public.set_member_roles(wa, c, '{}'); exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('c_remove_self_last_owner_denied', msg);
  res := res || jsonb_build_object('c_sees_history_ok', (select count(*) from public.list_workspace_activity(wa)) > 5,
    'c_history_has_names_ok', (select bool_and(actor_name <> 'Unknown') from public.list_workspace_activity(wa)));
  reset role;

  -- History is append-only and invisible to outsiders.
  msg := 'NO ERROR';
  begin update public.workspace_role_audit set action = 'invited' where workspace_id = wa; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('audit_update_denied', msg);
  msg := 'NO ERROR';
  begin delete from public.workspace_role_audit where workspace_id = wa; exception when others then msg := sqlerrm; end;
  res := res || jsonb_build_object('audit_delete_denied', msg);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || jsonb_build_object('b_cannot_see_a_history_ok', (select count(*) from public.workspace_role_audit where workspace_id = wa) = 0);
  reset role;

  raise exception 'DRYRUN_RESULT %', res::text;
end;
$$;
