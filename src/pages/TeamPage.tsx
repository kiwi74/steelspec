import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Check, Copy, UserPlus } from "lucide-react";
import { theme as C } from "../lib/theme";
import { useAuth } from "../lib/AuthContext";
import AppShell from "../components/AppShell";
import { EmptyState, ErrorState, LoadingState } from "../components/ui";
import { btnGhost, btnRust, fmtDate, panel, panelHead } from "../lib/ui";
import {
  claimInvitations, ensureWorkspace, invite, readActivity, readInvitations, readPeople,
  readWorkspaces, revokeInvitation, setRoles,
} from "../lib/team";
import type { Invitation, Person, Workspace } from "../lib/team";
import {
  ROLE_INFO, ROLE_ORDER, canManageTeam, describeActivity, isPlausibleEmail, normaliseEmail,
  rolesLabel, toggleRole,
} from "../lib/teamRoles";
import type { ActivityRow, WorkspaceRole } from "../lib/teamRoles";

// People and roles for a workspace. Everyone in the workspace can see who is in it; only an owner
// can invite people, change roles or see the history. The database enforces that (see
// supabase/migrations/20261201000000_workspace_roles.sql) — this page only presents it, so a
// hidden button is a courtesy, never the control.

const sectionTitle: CSSProperties = { fontSize: 14, fontWeight: 700 };
const hint: CSSProperties = { fontSize: 12, color: C.grey, marginTop: 2, lineHeight: 1.5 };

// A role toggle. role="checkbox" with a visible check so the state never rests on colour alone.
function RoleChip({ role, on, disabled, onClick }: { role: WorkspaceRole; on: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      title={ROLE_INFO[role].summary}
      style={{
        display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 14px", borderRadius: 22,
        fontSize: 13, fontWeight: on ? 600 : 500, cursor: disabled ? "default" : "pointer",
        color: on ? C.rust : C.ink2, background: on ? C.rustBg : C.card,
        border: `1px solid ${on ? C.rust : C.border}`, opacity: disabled && !on ? 0.55 : 1,
      }}
    >
      {on && <Check size={14} strokeWidth={2.4} aria-hidden />}
      {ROLE_INFO[role].label}
    </button>
  );
}

function RoleGuide() {
  return (
    <div style={{ ...panel, marginTop: 20 }}>
      <div style={panelHead}><div style={sectionTitle}>What each role is for</div></div>
      <div style={{ padding: "6px 20px 14px" }}>
        {ROLE_ORDER.map((role) => (
          <div key={role} style={{ display: "flex", gap: 14, padding: "10px 0", borderBottom: `1px solid ${C.borderLight}` }}>
            <div style={{ width: 96, fontSize: 13, fontWeight: 600, flexShrink: 0 }}>{ROLE_INFO[role].label}</div>
            <div style={{ fontSize: 13, color: C.ink2, lineHeight: 1.5 }}>
              {ROLE_INFO[role].summary}{" "}
              <span style={{ color: ROLE_INFO[role].enforced ? C.green : C.grey, fontWeight: 600 }}>
                {ROLE_INFO[role].enforced ? "Enforced now." : "Recorded only for now; no screen requires it yet."}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TeamPage() {
  const { user } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [wsId, setWsId] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [inviteRoles, setInviteRoles] = useState<WorkspaceRole[]>(["fabricator"]);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteDone, setInviteDone] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const claimedOnce = useRef(false);
  // The workspace currently shown, readable inside load() without making load() depend on it.
  const shownId = useRef<string | null>(null);

  const workspace = workspaces.find((w) => w.id === wsId) ?? null;
  const isOwner = workspace ? canManageTeam(workspace.roles) : false;

  // The people, and for an owner the open invitations and the role history, of one workspace.
  const loadWorkspace = useCallback(async (id: string, owner: boolean) => {
    const [p, i, a] = await Promise.all([
      readPeople(id),
      owner ? readInvitations(id) : Promise.resolve({ data: [] as Invitation[], error: null }),
      owner ? readActivity(id) : Promise.resolve({ data: [] as ActivityRow[], error: null }),
    ]);
    const failure = p.error || i.error || a.error;
    if (failure) { setError(failure); return; }
    setPeople(p.data ?? []);
    setInvitations(i.data ?? []);
    setActivity(a.data ?? []);
  }, []);

  const load = useCallback(async (preferred?: string) => {
    setLoading(true);
    setError(null);
    // Accept any invitation to this account's confirmed address first, so a person who was invited
    // lands in that workspace and is not given a personal one.
    if (!claimedOnce.current) {
      claimedOnce.current = true;
      const claimed = await claimInvitations();
      if (claimed.data && claimed.data > 0) {
        setNotice(claimed.data === 1 ? "You have joined a workspace you were invited to." : `You have joined ${claimed.data} workspaces you were invited to.`);
      }
    }
    const ensured = await ensureWorkspace();
    if (ensured.error) { setError(ensured.error); setLoading(false); return; }
    const list = await readWorkspaces();
    if (list.error || !list.data) { setError(list.error ?? "Could not read your workspaces."); setLoading(false); return; }
    setWorkspaces(list.data);
    const chosen = list.data.find((w) => w.id === (preferred ?? shownId.current)) ?? list.data.find((w) => w.id === ensured.data) ?? list.data[0] ?? null;
    setWsId(chosen?.id ?? null);
    shownId.current = chosen?.id ?? null;
    if (chosen) await loadWorkspace(chosen.id, canManageTeam(chosen.roles));
    setLoading(false);
  }, [loadWorkspace]);

  useEffect(() => { load(); }, [load]);

  const reload = async () => { if (wsId) { await loadWorkspace(wsId, isOwner); } };

  const changeRoles = async (person: Person, role: WorkspaceRole) => {
    if (!wsId) return;
    const next = toggleRole(person.roles, role);
    if (next.length === 0) {
      setRowError((e) => ({ ...e, [person.userId]: "A person needs at least one role. Use Remove to take them out of the workspace." }));
      return;
    }
    setBusy(person.userId);
    setRowError((e) => ({ ...e, [person.userId]: "" }));
    const result = await setRoles(wsId, person.userId, next);
    if (result.error) setRowError((e) => ({ ...e, [person.userId]: result.error as string }));
    // Re-read my own roles too: an owner who steps down must lose the owner controls at once.
    const list = await readWorkspaces();
    if (list.data) setWorkspaces(list.data);
    const mine = list.data?.find((w) => w.id === wsId);
    await loadWorkspace(wsId, mine ? canManageTeam(mine.roles) : false);
    setBusy(null);
  };

  const remove = async (person: Person) => {
    if (!wsId) return;
    setBusy(person.userId);
    setConfirmRemove(null);
    const result = await setRoles(wsId, person.userId, []);
    if (result.error) setRowError((e) => ({ ...e, [person.userId]: result.error as string }));
    await reload();
    setBusy(null);
  };

  const sendInvite = async () => {
    if (!wsId) return;
    setInviteError(null);
    setInviteDone(null);
    if (normaliseEmail(email) === "") { setInviteError("Type the person's email address first."); return; }
    if (!isPlausibleEmail(email)) { setInviteError("That does not look like an email address"); return; }
    if (inviteRoles.length === 0) { setInviteError("Choose at least one role"); return; }
    setBusy("invite");
    const addr = normaliseEmail(email);
    const result = await invite(wsId, addr, inviteRoles);
    if (result.error) setInviteError(result.error);
    else {
      setEmail(""); setInviteRoles(["fabricator"]);
      setInviteDone(`Invitation added for ${addr}. It is listed below under "Waiting to be accepted". Ask them to sign up or sign in with that address.`);
      await reload();
    }
    setBusy(null);
  };

  const withdraw = async (inv: Invitation) => {
    setBusy(inv.id);
    const result = await revokeInvitation(inv.id);
    if (result.error) setInviteError(result.error);
    await reload();
    setBusy(null);
  };

  const copySignupLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/signup`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setInviteError("Could not copy. The sign-up address is " + window.location.origin + "/signup");
    }
  };

  if (loading && !workspace) return <AppShell><LoadingState message="Loading your team…" /></AppShell>;
  if (error && !workspace) return <AppShell><ErrorState message={error} onRetry={() => load()} /></AppShell>;
  if (!workspace) return <AppShell><EmptyState message="No workspace was found for this account." /></AppShell>;

  return (
    <AppShell>
      <div style={{ padding: "20px 0 24px" }}>
        <h1 style={{ fontSize: 21, fontWeight: 700 }}>Team</h1>
        <p style={{ fontSize: 13, color: C.grey, marginTop: 2 }}>
          Who works in <strong style={{ color: C.ink }}>{workspace.name}</strong>, and the role each person holds. Your roles: {rolesLabel(workspace.roles)}.
        </p>
        {workspaces.length > 1 && (
          <label style={{ display: "block", marginTop: 10, fontSize: 12, color: C.grey }}>
            Workspace{" "}
            <select value={wsId ?? ""} onChange={(e) => load(e.target.value)} style={{ padding: "8px 10px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, fontSize: 13 }}>
              {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {notice && (
        <div role="status" style={{ background: C.greenBg, color: C.green, border: `1px solid ${C.green}`, borderRadius: 10, padding: "10px 14px", fontSize: 13, marginBottom: 16 }}>{notice}</div>
      )}
      {error && <div role="alert" style={{ background: C.redBg, color: C.red, border: `1px solid ${C.redBorder}`, borderRadius: 10, padding: "10px 14px", fontSize: 13, marginBottom: 16 }}>{error}</div>}

      <div style={panel}>
        <div style={panelHead}>
          <div>
            <div style={sectionTitle}>People ({people.length})</div>
            {!isOwner && <div style={hint}>Only an owner can change roles.</div>}
          </div>
        </div>
        {people.map((person) => {
          const isMe = person.userId === user?.id;
          const saving = busy === person.userId;
          return (
            <div key={person.userId} style={{ padding: "16px 20px", borderBottom: `1px solid ${C.borderLight}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {person.fullName || person.email || "Unnamed account"}{isMe && <span style={{ color: C.grey, fontWeight: 500 }}> (you)</span>}
                  </div>
                  <div style={{ fontSize: 12, color: C.grey, marginTop: 1 }}>{person.email ?? "No email on file"} · since {fmtDate(person.since)}</div>
                </div>
                {isOwner && (
                  confirmRemove === person.userId ? (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12.5 }}>Remove {person.fullName || person.email}?</span>
                      <button type="button" onClick={() => remove(person)} style={{ ...btnRust, minHeight: 44 }}>Yes, remove</button>
                      <button type="button" onClick={() => setConfirmRemove(null)} style={{ ...btnGhost, minHeight: 44 }}>Cancel</button>
                    </div>
                  ) : (
                    <button type="button" disabled={saving} onClick={() => setConfirmRemove(person.userId)} style={{ ...btnGhost, minHeight: 44 }}>Remove from workspace</button>
                  )
                )}
              </div>
              <div role="group" aria-label={`Roles for ${person.fullName || person.email}`} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                {ROLE_ORDER.map((role) => (
                  <RoleChip
                    key={role}
                    role={role}
                    on={person.roles.includes(role)}
                    disabled={!isOwner || saving}
                    onClick={() => changeRoles(person, role)}
                  />
                ))}
              </div>
              {rowError[person.userId] && <div role="alert" style={{ color: C.red, fontSize: 12.5, marginTop: 8 }}>{rowError[person.userId]}</div>}
            </div>
          );
        })}
      </div>

      {isOwner && (
        <div style={{ ...panel, marginTop: 20 }}>
          <div style={panelHead}>
            <div>
              <div style={sectionTitle}>Invite someone</div>
              <div style={hint}>
                SteelSpec does not email invitations yet. Tell them to sign up, or sign in, with this exact address and the invitation is accepted automatically.
              </div>
            </div>
          </div>
          <div style={{ padding: "16px 20px" }}>
            <label htmlFor="invite-email" style={{ fontSize: 12, color: C.grey, display: "block", marginBottom: 6 }}>Email address</label>
            <input
              id="invite-email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setInviteDone(null); }}
              placeholder="name@company.co.nz" autoComplete="off"
              style={{ width: "100%", maxWidth: 380, minHeight: 44, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 14, boxSizing: "border-box" }}
            />
            <div role="group" aria-label="Roles to give" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              {ROLE_ORDER.map((role) => (
                <RoleChip key={role} role={role} on={inviteRoles.includes(role)} onClick={() => setInviteRoles((r) => toggleRole(r, role))} />
              ))}
            </div>
            {inviteDone && <div role="status" style={{ color: C.green, fontSize: 12.5, marginTop: 10 }}>{inviteDone}</div>}
            {inviteError && <div role="alert" style={{ color: C.red, fontSize: 12.5, marginTop: 10 }}>{inviteError}</div>}
            <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
              <button type="button" onClick={sendInvite} disabled={busy === "invite"} style={{ ...btnRust, minHeight: 44, opacity: busy === "invite" ? 0.7 : 1 }}>
                <UserPlus size={16} /> Add invitation
              </button>
              <button type="button" onClick={copySignupLink} style={{ ...btnGhost, minHeight: 44 }}>
                {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy sign-up link"}
              </button>
            </div>
          </div>

          {invitations.length > 0 && (
            <div style={{ borderTop: `1px solid ${C.borderLight}` }}>
              <div style={{ padding: "12px 20px 4px", fontSize: 12, color: C.grey, textTransform: "uppercase", letterSpacing: 0.6 }}>Waiting to be accepted</div>
              {invitations.map((inv) => (
                <div key={inv.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "10px 20px", flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{inv.email}</div>
                    <div style={{ fontSize: 12, color: C.grey }}>{rolesLabel(inv.roles)} · expires {fmtDate(inv.expiresAt)}</div>
                  </div>
                  <button type="button" disabled={busy === inv.id} onClick={() => withdraw(inv)} style={{ ...btnGhost, minHeight: 44 }}>Withdraw</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isOwner && (
        <div style={{ ...panel, marginTop: 20 }}>
          <div style={panelHead}><div style={sectionTitle}>Recent changes</div></div>
          {activity.length === 0 ? <EmptyState message="No role changes recorded yet." /> : (
            <ul style={{ listStyle: "none", margin: 0, padding: "4px 20px 10px" }}>
              {activity.map((row, index) => (
                <li key={`${row.at}-${index}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", borderBottom: `1px solid ${C.borderLight}`, fontSize: 13 }}>
                  <span>{describeActivity(row)}</span>
                  <span style={{ color: C.grey, fontSize: 12, whiteSpace: "nowrap" }}>{fmtDate(row.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <RoleGuide />
    </AppShell>
  );
}
