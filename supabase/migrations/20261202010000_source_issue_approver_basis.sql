-- Source-issue decisions may now be recorded on the basis of a workspace Approver (Chad, 2 Dec 2026),
-- in addition to the original project-owner basis. The engine supplies the basis from the verified role
-- (app/workspace_access.py); a request can never name it.
--
-- The decisions table comes from the engine repository's own migration (m57), which is not applied on
-- every database yet. Where the table is absent this does nothing; apply it again after the table exists.
do $$
begin
  if to_regclass('public.source_issue_decisions') is not null then
    alter table public.source_issue_decisions drop constraint if exists source_issue_decisions_authority_check;
    alter table public.source_issue_decisions
      add constraint source_issue_decisions_authority_check
      check (authority_basis in ('PROJECT_OWNER', 'WORKSPACE_APPROVER'));
  end if;
end
$$;
