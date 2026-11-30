import { useCallback, useEffect, useState } from "react";
import { Share2, Users } from "lucide-react";
import { theme as C } from "../lib/theme";
import { useAuth } from "../lib/AuthContext";
import { readPeople, readWorkspaces } from "../lib/team";
import type { Person, Workspace } from "../lib/team";
import { readSharing, shareProject, unshareProject } from "../lib/sharing";
import type { ProjectSharing } from "../lib/sharing";
import { canManageTeam } from "../lib/teamRoles";
import { btnGhost, btnRust, panel, panelHead } from "../lib/ui";

// "Who can see this project". Private to the person who created it until they share it with a
// workspace they belong to; then everyone in that workspace can read it (members, connections,
// drawings, reports) but cannot change or delete it. The database enforces all of this; this panel
// only asks it to, and says what it did.
export default function ShareProject({ projectId }: { projectId: string }) {
  const { user } = useAuth();
  const [sharing, setSharing] = useState<ProjectSharing | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [choice, setChoice] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    const [s, w] = await Promise.all([readSharing(projectId), readWorkspaces()]);
    setSharing(s.data);
    setWorkspaces(w.data ?? []);
    setChoice((c) => c || (w.data?.[0]?.id ?? ""));
    const shownIn = s.data?.workspaceId;
    if (shownIn && w.data?.some((x) => x.id === shownIn)) {
      const p = await readPeople(shownIn);
      setPeople(p.data ?? []);
    } else {
      setPeople([]);
    }
    setReady(true);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  // Nothing to show if sharing could not be read (for example the database does not have it yet).
  if (!ready || !sharing || !user) return null;

  const isCreator = sharing.creatorId === user.id;
  const sharedWith = workspaces.find((w) => w.id === sharing.workspaceId) ?? null;
  const iOwnTheWorkspace = sharedWith ? canManageTeam(sharedWith.roles) : false;
  const creator = people.find((p) => p.userId === sharing.creatorId);
  const creatorName = creator?.fullName || creator?.email || "a teammate";

  const act = async (fn: () => Promise<{ error: string | null }>) => {
    setBusy(true);
    setError(null);
    const result = await fn();
    if (result.error) setError(result.error);
    await load();
    setBusy(false);
  };

  return (
    <div style={panel}>
      <div style={panelHead}><h3 style={{ fontSize: 14, fontWeight: 600 }}>Who can see this project</h3></div>
      <div style={{ padding: 20, fontSize: 13, color: C.ink2, lineHeight: 1.6 }}>
        {sharing.workspaceId ? (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, color: C.ink }}>
              <Users size={15} /> Shared with {sharedWith ? sharedWith.name : "a workspace you can see"}
            </div>
            <p style={{ margin: "8px 0 0" }}>
              {isCreator
                ? `Everyone in the workspace${people.length ? ` (${people.length} ${people.length === 1 ? "person" : "people"})` : ""} can read this project, its drawings and reports. They cannot change or delete it.`
                : `${creatorName} shared this project with the workspace. You can read it; only ${creatorName} can change or delete it.`}
            </p>
            {(isCreator || iOwnTheWorkspace) && (
              <div style={{ marginTop: 12 }}>
                <button type="button" style={{ ...btnGhost, minHeight: 44 }} disabled={busy} onClick={() => act(() => unshareProject(projectId))}>
                  Stop sharing
                </button>
              </div>
            )}
          </>
        ) : isCreator ? (
          <>
            <p style={{ margin: 0 }}>Only you can see this project.</p>
            {workspaces.length === 0 ? (
              <p style={{ margin: "8px 0 0", color: C.grey }}>You are not in a workspace yet. Open Team to create or join one.</p>
            ) : (
              <>
                <p style={{ margin: "8px 0 0" }}>
                  Sharing lets everyone in the workspace read this project, its drawings and reports. They cannot change or delete it.
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12, alignItems: "center" }}>
                  {workspaces.length > 1 && (
                    <select aria-label="Workspace to share with" value={choice} onChange={(e) => setChoice(e.target.value)}
                      style={{ minHeight: 44, padding: "0 10px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, fontSize: 13 }}>
                      {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select>
                  )}
                  <button type="button" style={{ ...btnRust, minHeight: 44 }} disabled={busy || !choice} onClick={() => act(() => shareProject(projectId, choice))}>
                    <Share2 size={15} /> Share with {workspaces.length === 1 ? workspaces[0].name : "workspace"}
                  </button>
                </div>
              </>
            )}
          </>
        ) : (
          <p style={{ margin: 0 }}>Only the person who created this project can see it.</p>
        )}
        {error && <div role="alert" style={{ color: C.red, fontSize: 12.5, marginTop: 10 }}>{error}</div>}
      </div>
    </div>
  );
}
