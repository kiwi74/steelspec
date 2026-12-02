-- Review answers by real, signed-in people (replaces the claude.ai review page's anonymous account ids).
--
-- Each answer to a review question records WHO (the verified signed-in account), IN WHAT ROLES (read from
-- the workspace the project is shared with, at that moment) and WHEN, all set by the database, never by the
-- browser. Append-only: a changed mind is a new row that points at the one it replaces.
--
-- Who may answer: the project's creator, or a holder of the fabricator, checker or approver role in the
-- workspace the project is shared with. Anyone who can see the project can read the answers.
--
-- LEGACY rows are the 30 Nov and 1 Dec answers saved on the claude.ai page. They carry the page's account
-- id (legacy_account) and NO verified person: they are imported as they were and never upgraded.
create table public.review_answers (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects (id) on delete cascade,
  question_id text not null check (question_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  choice text not null check (length(choice) between 1 and 64),
  note text not null default '' check (length(note) <= 4000),
  user_id uuid references auth.users (id) on delete set null,
  legacy_account text,
  workspace_id uuid,
  roles public.workspace_role[] not null default '{}',
  is_creator boolean not null default false,
  answered_at timestamptz not null default now(),
  supersedes_id bigint references public.review_answers (id),
  constraint review_answers_who check (user_id is not null or legacy_account is not null)
);
create index review_answers_project_idx on public.review_answers (project_id, question_id, id desc);

create function public.review_answers_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'review_answers is append-only';
end;
$$;
create trigger review_answers_append_only before update or delete on public.review_answers
  for each row execute function public.review_answers_append_only();

alter table public.review_answers enable row level security;
revoke all on public.review_answers from anon, authenticated;
grant select on public.review_answers to authenticated;
create policy "People who can see a project can read its review answers" on public.review_answers
  for select to authenticated using (public.can_view_project(project_id));

-- The only way in for a browser. Who, roles and time come from the database.
create function public.submit_review_answer(pid uuid, qid text, answer_choice text, answer_note text default '')
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  p public.projects;
  my_roles public.workspace_role[];
  creator boolean;
  prior bigint;
  new_id bigint;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  select * into p from public.projects where id = pid;
  if not found then
    raise exception 'Project not found';
  end if;
  creator := p.user_id = uid;
  my_roles := coalesce((select array_agg(m.role order by m.role) from public.workspace_members m
                        where m.workspace_id = p.workspace_id and m.user_id = uid),
                       '{}'::public.workspace_role[]);
  if not creator and not (my_roles && array['fabricator','checker','approver']::public.workspace_role[]) then
    raise exception 'Only the project creator, or a fabricator, checker or approver of its workspace, can answer';
  end if;
  select max(id) into prior from public.review_answers
   where project_id = pid and question_id = qid and user_id = uid;
  insert into public.review_answers (project_id, question_id, choice, note, user_id, workspace_id, roles, is_creator, supersedes_id)
  values (pid, qid, answer_choice, coalesce(answer_note, ''), uid, p.workspace_id, my_roles, creator, prior)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.submit_review_answer(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_review_answer(uuid, text, text, text) to authenticated;
