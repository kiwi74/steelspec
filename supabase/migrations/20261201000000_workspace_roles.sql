-- Workspaces, roles and a verified record of who holds them.
--
-- Purpose: SteelSpec answers and sign-offs have so far recorded a name as free text ("authority
-- not verified"). This adds real, signed-in identities with a role in a workspace, so a later
-- change can record WHO (a verified account) and IN WHAT ROLE for each answer.
--
-- Deliberately additive and small:
--   * No existing table, policy, trigger or function is changed. Sign-up is untouched.
--   * Existing "own project" policies (projects.user_id = auth.uid()) are untouched, so who can
--     see which project does not change. Sharing projects across a workspace is a separate step.
--   * Roles are written only through the functions below (owner-only); the tables accept no
--     direct writes from the browser.
--   * Nothing here emails anyone. An invitation is claimed when the invited person signs in with
--     that (confirmed) email address.

create type public.workspace_role as enum ('owner', 'fabricator', 'checker', 'approver');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- One row per (person, role). A person may hold several roles.
create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.workspace_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (workspace_id, user_id, role)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  roles public.workspace_role[] not null check (cardinality(roles) between 1 and 4),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz
);
-- At most one open invitation per address per workspace.
create unique index workspace_invitations_open_idx
  on public.workspace_invitations (workspace_id, email)
  where accepted_at is null and revoked_at is null;

-- Append-only record of every role change. No foreign keys, so deleting an account or workspace
-- never removes history.
create table public.workspace_role_audit (
  id bigint generated always as identity primary key,
  workspace_id uuid not null,
  at timestamptz not null default now(),
  actor uuid,
  action text not null check (action in (
    'workspace_created', 'role_granted', 'role_revoked', 'member_removed',
    'invited', 'invitation_revoked', 'invitation_accepted')),
  subject_user uuid,
  subject_email text,
  role public.workspace_role
);

create function public.workspace_role_audit_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'workspace_role_audit is append-only';
end;
$$;
create trigger workspace_role_audit_append_only
  before update or delete on public.workspace_role_audit
  for each row execute function public.workspace_role_audit_append_only();

-- ---------------------------------------------------------------------------------------------
-- Helpers (security definer so policies can use them without recursing into their own table)
-- ---------------------------------------------------------------------------------------------
create function public.is_workspace_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

create function public.has_workspace_role(ws uuid, r public.workspace_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = r
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Row level security: read only, and only for people in the workspace.
-- ---------------------------------------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;
alter table public.workspace_role_audit enable row level security;

revoke all on public.workspaces, public.workspace_members,
  public.workspace_invitations, public.workspace_role_audit from anon, authenticated;
grant select on public.workspaces, public.workspace_members,
  public.workspace_invitations, public.workspace_role_audit to authenticated;

create policy "Members can view their workspaces" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
create policy "Members can view who is in their workspace" on public.workspace_members
  for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Owners can view invitations" on public.workspace_invitations
  for select to authenticated using (public.has_workspace_role(workspace_id, 'owner'));
create policy "Owners can view the role history" on public.workspace_role_audit
  for select to authenticated using (public.has_workspace_role(workspace_id, 'owner'));

-- ---------------------------------------------------------------------------------------------
-- Writes: only through these functions.
-- ---------------------------------------------------------------------------------------------

-- The signed-in person's workspace; creates a personal one (they become its owner) only if they
-- belong to none. Safe to call every time the Team page opens.
create function public.ensure_my_workspace()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  ws uuid;
  nm text;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtext('ensure_my_workspace:' || uid::text));

  select m.workspace_id into ws
  from public.workspace_members m
  where m.user_id = uid
  order by m.granted_at, m.workspace_id
  limit 1;
  if ws is not null then
    return ws;
  end if;

  select coalesce(
           nullif(btrim(p.company_name), ''),
           nullif(btrim(p.full_name), '') || '''s workspace',
           p.email)
    into nm
  from public.profiles p where p.id = uid;

  insert into public.workspaces (name, created_by)
  values (coalesce(nm, 'My workspace'), uid) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role, granted_by)
  values (ws, uid, 'owner', uid);
  insert into public.workspace_role_audit (workspace_id, actor, action, subject_user, role)
  values (ws, uid, 'workspace_created', uid, 'owner');
  return ws;
end;
$$;

-- Every workspace the signed-in person belongs to, with their own roles.
create function public.my_workspaces()
returns table (workspace_id uuid, name text, roles public.workspace_role[])
language sql stable security definer set search_path = '' as $$
  select w.id, w.name, array_agg(m.role order by m.role)
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id
  where m.user_id = (select auth.uid())
  group by w.id, w.name
  order by min(m.granted_at), w.id;
$$;

-- Who is in a workspace. Any member may see it.
create function public.list_workspace_people(ws uuid)
returns table (user_id uuid, email text, full_name text, roles public.workspace_role[], since timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_workspace_member(ws) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  return query
    select m.user_id, p.email, p.full_name, array_agg(m.role order by m.role), min(m.granted_at)
    from public.workspace_members m
    left join public.profiles p on p.id = m.user_id
    where m.workspace_id = ws
    group by m.user_id, p.email, p.full_name
    order by min(m.granted_at), m.user_id;
end;
$$;

-- Open invitations. Owners only.
create function public.list_workspace_invitations(ws uuid)
returns table (id uuid, email text, roles public.workspace_role[], created_at timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_workspace_role(ws, 'owner') then
    raise exception 'Only an owner can see invitations' using errcode = '42501';
  end if;
  return query
    select i.id, i.email, i.roles, i.created_at, i.expires_at
    from public.workspace_invitations i
    where i.workspace_id = ws and i.accepted_at is null and i.revoked_at is null
    order by i.created_at desc;
end;
$$;

-- Replace one person's roles. An empty list removes them from the workspace. Owners only.
-- A workspace must always keep at least one owner.
create function public.set_member_roles(ws uuid, target uuid, new_roles public.workspace_role[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  r public.workspace_role;
  wanted public.workspace_role[] := coalesce(new_roles, '{}');
begin
  if not public.has_workspace_role(ws, 'owner') then
    raise exception 'Only an owner can change roles' using errcode = '42501';
  end if;
  -- Serialise changes within a workspace so the last-owner check cannot be raced.
  perform 1 from public.workspaces w where w.id = ws for update;
  if not exists (select 1 from public.workspace_members m where m.workspace_id = ws and m.user_id = target) then
    raise exception 'That person is not in this workspace';
  end if;

  for r in
    select m.role from public.workspace_members m
    where m.workspace_id = ws and m.user_id = target and not (m.role = any (wanted))
  loop
    delete from public.workspace_members
      where workspace_id = ws and user_id = target and role = r;
    insert into public.workspace_role_audit (workspace_id, actor, action, subject_user, role)
      values (ws, uid, case when cardinality(wanted) = 0 then 'member_removed' else 'role_revoked' end, target, r);
  end loop;

  for r in select unnest(wanted) except
           select m.role from public.workspace_members m where m.workspace_id = ws and m.user_id = target
  loop
    insert into public.workspace_members (workspace_id, user_id, role, granted_by)
      values (ws, target, r, uid);
    insert into public.workspace_role_audit (workspace_id, actor, action, subject_user, role)
      values (ws, uid, 'role_granted', target, r);
  end loop;

  if not exists (select 1 from public.workspace_members m where m.workspace_id = ws and m.role = 'owner') then
    raise exception 'A workspace must keep at least one owner';
  end if;
end;
$$;

-- Invite someone by email. Owners only. No email is sent: the person claims the invitation by
-- signing in with this address (once the address is confirmed).
create function public.invite_to_workspace(ws uuid, invitee_email text, invitee_roles public.workspace_role[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  addr text := lower(btrim(invitee_email));
  inv uuid;
begin
  if not public.has_workspace_role(ws, 'owner') then
    raise exception 'Only an owner can invite people' using errcode = '42501';
  end if;
  if addr is null or addr !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'That does not look like an email address';
  end if;
  if invitee_roles is null or cardinality(invitee_roles) = 0 then
    raise exception 'Choose at least one role';
  end if;
  if exists (
    select 1 from public.workspace_members m
    join public.profiles p on p.id = m.user_id
    where m.workspace_id = ws and lower(p.email) = addr
  ) then
    raise exception 'That person is already in this workspace';
  end if;
  if exists (
    select 1 from public.workspace_invitations i
    where i.workspace_id = ws and i.email = addr and i.accepted_at is null and i.revoked_at is null
  ) then
    raise exception 'That address already has an open invitation';
  end if;

  insert into public.workspace_invitations (workspace_id, email, roles, invited_by)
  values (ws, addr, (select array_agg(distinct x order by x) from unnest(invitee_roles) x), uid)
  returning id into inv;
  insert into public.workspace_role_audit (workspace_id, actor, action, subject_email)
  values (ws, uid, 'invited', addr);
  return inv;
end;
$$;

create function public.revoke_invitation(inv uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  i public.workspace_invitations;
begin
  select * into i from public.workspace_invitations where id = inv;
  if not found or i.accepted_at is not null or i.revoked_at is not null then
    raise exception 'No open invitation found';
  end if;
  if not public.has_workspace_role(i.workspace_id, 'owner') then
    raise exception 'Only an owner can revoke invitations' using errcode = '42501';
  end if;
  update public.workspace_invitations set revoked_at = now() where id = inv;
  insert into public.workspace_role_audit (workspace_id, actor, action, subject_email)
  values (i.workspace_id, uid, 'invitation_revoked', i.email);
end;
$$;

-- Accept every open, unexpired invitation addressed to the signed-in person's CONFIRMED email.
-- Returns how many were accepted.
create function public.claim_my_invitations()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  addr text;
  i public.workspace_invitations;
  r public.workspace_role;
  n integer := 0;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  select lower(btrim(u.email)) into addr
  from auth.users u where u.id = uid and u.email_confirmed_at is not null;
  if addr is null then
    return 0;
  end if;

  for i in
    select * from public.workspace_invitations
    where email = addr and accepted_at is null and revoked_at is null and expires_at > now()
    order by created_at
    for update
  loop
    foreach r in array i.roles loop
      insert into public.workspace_members (workspace_id, user_id, role, granted_by)
      values (i.workspace_id, uid, r, i.invited_by)
      on conflict do nothing;
      insert into public.workspace_role_audit (workspace_id, actor, action, subject_user, subject_email, role)
      values (i.workspace_id, uid, 'role_granted', uid, addr, r);
    end loop;
    update public.workspace_invitations set accepted_by = uid, accepted_at = now() where id = i.id;
    insert into public.workspace_role_audit (workspace_id, actor, action, subject_user, subject_email)
    values (i.workspace_id, uid, 'invitation_accepted', uid, addr);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Recent role history with names. Owners only.
create function public.list_workspace_activity(ws uuid, max_rows integer default 50)
returns table (at timestamptz, action text, actor_name text, subject text, role public.workspace_role)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_workspace_role(ws, 'owner') then
    raise exception 'Only an owner can see the role history' using errcode = '42501';
  end if;
  return query
    select a.at, a.action,
           coalesce(pa.full_name, pa.email, 'Unknown'),
           coalesce(ps.full_name, ps.email, a.subject_email),
           a.role
    from public.workspace_role_audit a
    left join public.profiles pa on pa.id = a.actor
    left join public.profiles ps on ps.id = a.subject_user
    where a.workspace_id = ws
    order by a.at desc, a.id desc
    limit greatest(1, least(coalesce(max_rows, 50), 200));
end;
$$;

-- Only signed-in people may call the functions.
revoke all on function
  public.is_workspace_member(uuid), public.has_workspace_role(uuid, public.workspace_role),
  public.ensure_my_workspace(), public.my_workspaces(), public.list_workspace_people(uuid),
  public.list_workspace_invitations(uuid),
  public.set_member_roles(uuid, uuid, public.workspace_role[]),
  public.invite_to_workspace(uuid, text, public.workspace_role[]),
  public.revoke_invitation(uuid), public.claim_my_invitations(),
  public.list_workspace_activity(uuid, integer)
  from public, anon;
grant execute on function
  public.is_workspace_member(uuid), public.has_workspace_role(uuid, public.workspace_role),
  public.ensure_my_workspace(), public.my_workspaces(), public.list_workspace_people(uuid),
  public.list_workspace_invitations(uuid),
  public.set_member_roles(uuid, uuid, public.workspace_role[]),
  public.invite_to_workspace(uuid, text, public.workspace_role[]),
  public.revoke_invitation(uuid), public.claim_my_invitations(),
  public.list_workspace_activity(uuid, integer)
  to authenticated;

-- Existing accounts each get their own workspace and are its owner.
do $$
declare
  r record;
  ws uuid;
begin
  for r in
    select p.id, p.email, p.full_name, p.company_name from public.profiles p
    where not exists (select 1 from public.workspace_members m where m.user_id = p.id)
  loop
    insert into public.workspaces (name, created_by)
    values (coalesce(nullif(btrim(r.company_name), ''), nullif(btrim(r.full_name), '') || '''s workspace', r.email, 'My workspace'), r.id)
    returning id into ws;
    insert into public.workspace_members (workspace_id, user_id, role, granted_by) values (ws, r.id, 'owner', r.id);
    insert into public.workspace_role_audit (workspace_id, actor, action, subject_user, role)
    values (ws, r.id, 'workspace_created', r.id, 'owner');
  end loop;
end;
$$;
