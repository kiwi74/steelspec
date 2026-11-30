-- Share projects across a workspace.
--
-- A project is private to the person who created it (projects.user_id) until they share it with a
-- workspace they belong to. Every member of that workspace can then READ the project and the data
-- under it (members, connections, drawings, review items, uploaded files and reports).
--
-- Deliberately small:
--   * Additive. Every existing policy is left exactly as it is; the new policies are extra SELECT
--     policies that are OR'd with the owner policies. Nothing is made visible unless a project is
--     shared.
--   * Read only for members. Creating, changing and deleting project data stays with the person
--     who created the project, and the engine's own writes go through the engine's server.
--   * Only the creator may share; the creator or an owner of the workspace may stop sharing.
--     The change goes through functions and is written to an append-only history.
--   * The engine's server (service role) asks `project_access` who may open a project, so the
--     engine and the database apply one rule.

alter table public.projects
  add column workspace_id uuid references public.workspaces (id) on delete set null;
create index projects_workspace_idx on public.projects (workspace_id) where workspace_id is not null;

-- Append-only record of sharing changes. No foreign keys, so history survives deletions.
create table public.project_share_audit (
  id bigint generated always as identity primary key,
  project_id uuid not null,
  workspace_id uuid,
  at timestamptz not null default now(),
  actor uuid,
  action text not null check (action in ('shared', 'unshared'))
);
create function public.project_share_audit_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'project_share_audit is append-only';
end;
$$;
create trigger project_share_audit_append_only
  before update or delete on public.project_share_audit
  for each row execute function public.project_share_audit_append_only();
alter table public.project_share_audit enable row level security;
revoke all on public.project_share_audit from anon, authenticated;
grant select on public.project_share_audit to authenticated;
create policy "Actors and workspace owners can view sharing history" on public.project_share_audit
  for select to authenticated
  using (actor = (select auth.uid())
         or (workspace_id is not null and public.has_workspace_role(workspace_id, 'owner')));

-- A browser session may not point a project at a workspace by editing the row. Only the sharing
-- functions below may (they set a transaction-local flag). The engine's server (no signed-in
-- user) is not affected.
create function public.projects_workspace_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null
     and (tg_op = 'UPDATE' and new.workspace_id is distinct from old.workspace_id
          or tg_op = 'INSERT' and new.workspace_id is not null)
     and coalesce(current_setting('steelspec.project_share', true), '') <> 'on' then
    raise exception 'Use Share with workspace to change who can see a project';
  end if;
  return new;
end;
$$;
create trigger projects_workspace_guard
  before insert or update on public.projects
  for each row execute function public.projects_workspace_guard();

-- ---------------------------------------------------------------------------------------------
-- Helpers. Security definer so policies on child tables do not depend on each other's policies.
-- ---------------------------------------------------------------------------------------------
create function public.can_view_project(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    where p.id = pid
      and (p.user_id = (select auth.uid())
           or (p.workspace_id is not null and public.is_workspace_member(p.workspace_id)))
  );
$$;

create function public.can_view_connection(cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.connections c where c.id = cid and public.can_view_project(c.project_id));
$$;

create function public.can_view_drawing_set(dsid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.drawing_sets d where d.id = dsid and public.can_view_project(d.project_id));
$$;

create function public.can_view_drawing(did uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.drawings d where d.id = did and public.can_view_drawing_set(d.drawing_set_id));
$$;

-- A stored file is <owner id>/<project id>/<file>. Visible when that project is shared with a
-- workspace the caller belongs to (and only that project's files, not the owner's others).
create function public.can_view_shared_project_file(object_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    where p.id::text = split_part(object_path, '/', 2)
      and p.user_id::text = split_part(object_path, '/', 1)
      and p.workspace_id is not null
      and public.is_workspace_member(p.workspace_id)
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- Extra read policies (existing owner policies are untouched).
-- ---------------------------------------------------------------------------------------------
create policy "Workspace members can view shared projects" on public.projects
  for select to authenticated
  using (workspace_id is not null and public.is_workspace_member(workspace_id));

create policy "Workspace members can view shared steel members" on public.steel_members
  for select to authenticated using (public.can_view_project(project_id));
create policy "Workspace members can view shared connections" on public.connections
  for select to authenticated using (public.can_view_project(project_id));
create policy "Workspace members can view shared drawing sets" on public.drawing_sets
  for select to authenticated using (public.can_view_project(project_id));
create policy "Workspace members can view shared review items" on public.review_items
  for select to authenticated using (public.can_view_project(project_id));

create policy "Workspace members can view shared connection members" on public.connection_members
  for select to authenticated using (public.can_view_connection(connection_id));
create policy "Workspace members can view shared connection plates" on public.connection_plates
  for select to authenticated using (public.can_view_connection(connection_id));
create policy "Workspace members can view shared bolt groups" on public.bolt_groups
  for select to authenticated using (public.can_view_connection(connection_id));
create policy "Workspace members can view shared weld details" on public.weld_details
  for select to authenticated using (public.can_view_connection(connection_id));

create policy "Workspace members can view shared drawings" on public.drawings
  for select to authenticated using (public.can_view_drawing_set(drawing_set_id));
create policy "Workspace members can view shared drawing pages" on public.drawing_pages
  for select to authenticated using (public.can_view_drawing(drawing_id));
create policy "Workspace members can view shared analysis runs" on public.analysis_runs
  for select to authenticated using (public.can_view_drawing_set(drawing_set_id));

create policy "Workspace members can view shared project files" on storage.objects
  for select to authenticated
  using (bucket_id in ('uploads', 'reports', 'drawings')
         and public.can_view_shared_project_file(name));

-- ---------------------------------------------------------------------------------------------
-- Sharing functions
-- ---------------------------------------------------------------------------------------------
create function public.share_project(pid uuid, ws uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.projects p where p.id = pid and p.user_id = uid) then
    raise exception 'Only the person who created a project can share it';
  end if;
  if not public.is_workspace_member(ws) then
    raise exception 'You are not in that workspace';
  end if;
  perform set_config('steelspec.project_share', 'on', true);
  update public.projects set workspace_id = ws where id = pid and workspace_id is distinct from ws;
  if found then
    insert into public.project_share_audit (project_id, workspace_id, actor, action)
    values (pid, ws, uid, 'shared');
  end if;
  perform set_config('steelspec.project_share', 'off', true);
end;
$$;

create function public.unshare_project(pid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  p public.projects;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  select * into p from public.projects where id = pid;
  if not found or p.workspace_id is null then
    raise exception 'That project is not shared';
  end if;
  if p.user_id <> uid and not public.has_workspace_role(p.workspace_id, 'owner') then
    raise exception 'Only the person who created a project, or a workspace owner, can stop sharing it';
  end if;
  perform set_config('steelspec.project_share', 'on', true);
  update public.projects set workspace_id = null where id = pid;
  insert into public.project_share_audit (project_id, workspace_id, actor, action)
  values (pid, p.workspace_id, uid, 'unshared');
  perform set_config('steelspec.project_share', 'off', true);
end;
$$;

-- For the engine's server only (service role): may this person open this project, and as what?
-- Returns no row for an unknown project.
create function public.project_access(who uuid, pid uuid)
returns table (allowed boolean, is_creator boolean, workspace_id uuid, roles public.workspace_role[])
language sql stable security definer set search_path = '' as $$
  select
    (p.user_id = who or (p.workspace_id is not null and exists (
       select 1 from public.workspace_members m where m.workspace_id = p.workspace_id and m.user_id = who))),
    p.user_id = who,
    p.workspace_id,
    coalesce((select array_agg(m.role order by m.role) from public.workspace_members m
              where m.workspace_id = p.workspace_id and m.user_id = who), '{}'::public.workspace_role[])
  from public.projects p where p.id = pid;
$$;

revoke all on function
  public.can_view_project(uuid), public.can_view_connection(uuid), public.can_view_drawing_set(uuid),
  public.can_view_drawing(uuid), public.can_view_shared_project_file(text),
  public.share_project(uuid, uuid), public.unshare_project(uuid), public.project_access(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  public.can_view_project(uuid), public.can_view_connection(uuid), public.can_view_drawing_set(uuid),
  public.can_view_drawing(uuid), public.can_view_shared_project_file(text),
  public.share_project(uuid, uuid), public.unshare_project(uuid)
  to authenticated;
grant execute on function public.project_access(uuid, uuid) to service_role;
