import { supabase } from "./supabase";
import { friendlyError, parseRoles } from "./teamRoles";
import type { ActivityRow, WorkspaceRole } from "./teamRoles";

// The browser's side of the workspace and roles functions in the database
// (supabase/migrations/20261201000000_workspace_roles.sql). Every write goes through one of those
// functions; the tables accept no direct writes, and the database, not this file, decides who may
// do what. A refusal is returned as text for the page to show — never thrown, never swallowed.

export interface Workspace {
  id: string;
  name: string;
  roles: WorkspaceRole[];
}

export interface Person {
  userId: string;
  email: string | null;
  fullName: string | null;
  roles: WorkspaceRole[];
  since: string;
}

export interface Invitation {
  id: string;
  email: string;
  roles: WorkspaceRole[];
  createdAt: string;
  expiresAt: string;
}

export interface Result<T> {
  data: T | null;
  error: string | null;
}

const fail = <T>(message: string | null | undefined): Result<T> => ({ data: null, error: friendlyError(message) });
const ok = <T>(data: T): Result<T> => ({ data, error: null });

/** Accept any invitation addressed to the signed-in person's confirmed email. Returns how many. */
export async function claimInvitations(): Promise<Result<number>> {
  const { data, error } = await supabase.rpc("claim_my_invitations");
  return error ? fail(error.message) : ok(typeof data === "number" ? data : 0);
}

/** The person's workspace id, creating a personal one only if they belong to none. */
export async function ensureWorkspace(): Promise<Result<string>> {
  const { data, error } = await supabase.rpc("ensure_my_workspace");
  return error || typeof data !== "string" ? fail(error?.message) : ok(data);
}

export async function readWorkspaces(): Promise<Result<Workspace[]>> {
  const { data, error } = await supabase.rpc("my_workspaces");
  if (error) return fail(error.message);
  const rows = (data as { workspace_id: string; name: string; roles: unknown }[] | null) ?? [];
  return ok(rows.map((r) => ({ id: r.workspace_id, name: r.name, roles: parseRoles(r.roles) })));
}

export async function readPeople(workspaceId: string): Promise<Result<Person[]>> {
  const { data, error } = await supabase.rpc("list_workspace_people", { ws: workspaceId });
  if (error) return fail(error.message);
  const rows = (data as { user_id: string; email: string | null; full_name: string | null; roles: unknown; since: string }[] | null) ?? [];
  return ok(rows.map((r) => ({ userId: r.user_id, email: r.email, fullName: r.full_name, roles: parseRoles(r.roles), since: r.since })));
}

export async function readInvitations(workspaceId: string): Promise<Result<Invitation[]>> {
  const { data, error } = await supabase.rpc("list_workspace_invitations", { ws: workspaceId });
  if (error) return fail(error.message);
  const rows = (data as { id: string; email: string; roles: unknown; created_at: string; expires_at: string }[] | null) ?? [];
  return ok(rows.map((r) => ({ id: r.id, email: r.email, roles: parseRoles(r.roles), createdAt: r.created_at, expiresAt: r.expires_at })));
}

export async function readActivity(workspaceId: string): Promise<Result<ActivityRow[]>> {
  const { data, error } = await supabase.rpc("list_workspace_activity", { ws: workspaceId, max_rows: 50 });
  return error ? fail(error.message) : ok((data as ActivityRow[] | null) ?? []);
}

/** Replace a person's roles. An empty list removes them from the workspace. */
export async function setRoles(workspaceId: string, userId: string, roles: WorkspaceRole[]): Promise<Result<true>> {
  const { error } = await supabase.rpc("set_member_roles", { ws: workspaceId, target: userId, new_roles: roles });
  return error ? fail(error.message) : ok(true);
}

export async function invite(workspaceId: string, email: string, roles: WorkspaceRole[]): Promise<Result<true>> {
  const { error } = await supabase.rpc("invite_to_workspace", { ws: workspaceId, invitee_email: email, invitee_roles: roles });
  return error ? fail(error.message) : ok(true);
}

export async function revokeInvitation(invitationId: string): Promise<Result<true>> {
  const { error } = await supabase.rpc("revoke_invitation", { inv: invitationId });
  return error ? fail(error.message) : ok(true);
}
