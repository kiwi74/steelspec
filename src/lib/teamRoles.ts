// The pure side of the Team page: role names and wording, and the small decisions the page makes
// from what the database returns. Nothing here touches the network or the browser, so it can be
// tested on its own (tests/team-roles.test.mjs).
//
// WHAT A ROLE MEANS TODAY. Only the owner role changes what the product allows (it is the only
// role that can invite people or change roles, and the database enforces that). The other three
// are recorded on a person's account and shown on this page, but no answer screen or sign-off
// step requires them yet. The page says so, in `enforced`, rather than letting a role name imply
// a control that does not exist.

export type WorkspaceRole = "owner" | "fabricator" | "checker" | "approver";

// Display order: the order the database declares the roles in.
export const ROLE_ORDER: readonly WorkspaceRole[] = ["owner", "fabricator", "checker", "approver"];

export interface RoleInfo {
  label: string;
  /** What the role is for, in one sentence. */
  summary: string;
  /** True only where the database already refuses the action to anyone without the role. */
  enforced: boolean;
}

export const ROLE_INFO: Record<WorkspaceRole, RoleInfo> = {
  owner: {
    label: "Owner",
    summary: "Invites people and changes roles. A workspace always keeps at least one owner.",
    enforced: true,
  },
  fabricator: {
    label: "Fabricator",
    summary: "Answers fabrication-practice questions: how the shop makes and fits things.",
    enforced: false,
  },
  checker: {
    label: "Checker",
    summary: "Checks a sheet against the plans before it goes for approval.",
    enforced: false,
  },
  approver: {
    label: "Approver",
    summary: "Approves a checked package for release.",
    enforced: false,
  },
};

const isRole = (value: unknown): value is WorkspaceRole =>
  typeof value === "string" && (ROLE_ORDER as readonly string[]).includes(value);

/** Roles as the database sent them, kept to the four known names and shown in the fixed order. */
export function parseRoles(value: unknown): WorkspaceRole[] {
  const list = Array.isArray(value) ? value : [];
  return ROLE_ORDER.filter((role) => list.some((item) => item === role && isRole(item)));
}

export const canManageTeam = (roles: readonly WorkspaceRole[]): boolean => roles.includes("owner");

export function rolesLabel(roles: readonly WorkspaceRole[]): string {
  return roles.length === 0 ? "No role" : roles.map((role) => ROLE_INFO[role].label).join(", ");
}

/** The roles after one is switched on or off, in display order. */
export function toggleRole(roles: readonly WorkspaceRole[], role: WorkspaceRole): WorkspaceRole[] {
  const next = roles.includes(role) ? roles.filter((r) => r !== role) : [...roles, role];
  return ROLE_ORDER.filter((r) => next.includes(r));
}

export const normaliseEmail = (value: string): string => value.trim().toLowerCase();

// Same shape the database enforces: something, an @, something, a dot, something; no spaces.
export const isPlausibleEmail = (value: string): boolean =>
  /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normaliseEmail(value));

// The refusals our own database functions raise. They are written for people, so they are shown
// as they are. Anything else (a network failure, a permissions fault) is not, because it can
// carry internal detail and means nothing to the person.
const PLAIN_MESSAGES: readonly string[] = [
  "Only an owner can change roles",
  "Only an owner can invite people",
  "Only an owner can revoke invitations",
  "Only an owner can see invitations",
  "Only an owner can see the role history",
  "A workspace must keep at least one owner",
  "That person is not in this workspace",
  "That person is already in this workspace",
  "That address already has an open invitation",
  "That does not look like an email address",
  "Choose at least one role",
  "No open invitation found",
  "Not a member of this workspace",
  "Not signed in",
  // project sharing (20261201010000_project_sharing.sql)
  "Only the person who created a project can share it",
  "You are not in that workspace",
  "That project is not shared",
  "Only the person who created a project, or a workspace owner, can stop sharing it",
  "Use Share with workspace to change who can see a project",
];

export function friendlyError(message: string | null | undefined): string {
  const text = (message ?? "").trim();
  return PLAIN_MESSAGES.includes(text) ? text : "Something went wrong. Please try again.";
}

export interface ActivityRow {
  at: string;
  action: string;
  actor_name: string | null;
  subject: string | null;
  role: string | null;
}

/** One history line in plain words, from a row of the role history. */
export function describeActivity(row: ActivityRow): string {
  const who = row.actor_name || "Someone";
  const subject = row.subject || "someone";
  const role = isRole(row.role) ? ROLE_INFO[row.role].label.toLowerCase() : "a";
  switch (row.action) {
    case "workspace_created":
      return `${who} created the workspace`;
    case "role_granted":
      // Accepting an invitation records the person as both the one acting and the one changed.
      return row.actor_name !== null && row.actor_name === row.subject
        ? `${who} took the ${role} role`
        : `${who} gave ${subject} the ${role} role`;
    case "role_revoked":
      return `${who} removed the ${role} role from ${subject}`;
    case "member_removed":
      return `${who} removed ${subject} from the workspace`;
    case "invited":
      return `${who} invited ${subject}`;
    case "invitation_revoked":
      return `${who} withdrew the invitation to ${subject}`;
    case "invitation_accepted":
      return `${subject} accepted an invitation`;
    default:
      return `${who} made a change`;
  }
}
