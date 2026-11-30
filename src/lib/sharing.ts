import { supabase } from "./supabase";
import { friendlyError } from "./teamRoles";

// The browser's side of project sharing (supabase/migrations/20261201010000_project_sharing.sql).
// A project is private to the person who created it until they share it with a workspace they
// belong to. Reading who a project is shared with is a separate, small query on purpose: if it
// fails (or the database has not had the sharing migration yet) the project screens still work and
// the sharing control simply does not appear.

export interface ProjectSharing {
  projectId: string;
  creatorId: string;
  workspaceId: string | null;
}

export interface SharingRead {
  data: ProjectSharing | null;
  error: string | null;
}

type Row = { id: string; user_id: string; workspace_id: string | null };
const toSharing = (r: Row): ProjectSharing => ({ projectId: r.id, creatorId: r.user_id, workspaceId: r.workspace_id });

export async function readSharing(projectId: string): Promise<SharingRead> {
  const { data, error } = await supabase
    .from("projects")
    .select("id, user_id, workspace_id")
    .eq("id", projectId)
    .maybeSingle();
  if (error || !data) return { data: null, error: error ? "Sharing could not be read." : null };
  return { data: toSharing(data as Row), error: null };
}

/** Sharing of every project the person can see, keyed by project id. Empty if it cannot be read. */
export async function readSharingMap(): Promise<Record<string, ProjectSharing>> {
  const { data, error } = await supabase.from("projects").select("id, user_id, workspace_id");
  if (error || !data) return {};
  const map: Record<string, ProjectSharing> = {};
  for (const row of data as Row[]) map[row.id] = toSharing(row);
  return map;
}

export interface ShareResult {
  error: string | null;
}

export async function shareProject(projectId: string, workspaceId: string): Promise<ShareResult> {
  const { error } = await supabase.rpc("share_project", { pid: projectId, ws: workspaceId });
  return { error: error ? friendlyError(error.message) : null };
}

export async function unshareProject(projectId: string): Promise<ShareResult> {
  const { error } = await supabase.rpc("unshare_project", { pid: projectId });
  return { error: error ? friendlyError(error.message) : null };
}

/** How a project relates to the signed-in person, for a tag on a project card. */
export type SharingTag = "shared-by-you" | "shared-with-you" | null;

export function sharingTag(sharing: ProjectSharing | undefined, myId: string | undefined): SharingTag {
  if (!sharing || !sharing.workspaceId || !myId) return null;
  return sharing.creatorId === myId ? "shared-by-you" : "shared-with-you";
}
