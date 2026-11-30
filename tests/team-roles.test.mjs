// THE TEAM PAGE: ROLES, WORDING, AND THE LINK TO THE DATABASE.
//
// WHAT THIS FILE IS
//
//     BEHAVIOURAL   `src/lib/teamRoles.ts` (pure: no network, no browser) is transpiled with the
//                   project's own typescript compiler and executed.
//
//     STRUCTURAL    `team.ts` and the migration are compared as text, so the browser cannot call
//                   a database function that does not exist, with argument names the function does
//                   not have, and cannot show a refusal wording the database never raises.
//                   `TeamPage.tsx` is a React component and cannot be rendered without a DOM
//                   harness this repository does not have; its assertions are made over
//                   comment-stripped source.
//
// The database behaviour itself (who may do what) is tested in
// supabase/tests/workspace_roles_dryrun.sql. Run this file with `node --test tests/`.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import ts from "typescript";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(REPO, relative), "utf8");
const stripComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

async function loadRoles() {
  const compiled = ts.transpileModule(read("src/lib/teamRoles.ts"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-team-roles-")), "teamRoles.mjs");
  fs.writeFileSync(file, compiled);
  return import(pathToFileURL(file).href);
}

const roles = await loadRoles();
const migration = read("supabase/migrations/20261201000000_workspace_roles.sql");
const teamLib = stripComments(read("src/lib/team.ts"));
const page = stripComments(read("src/pages/TeamPage.tsx"));

test("A: the four roles, in the database's own order", () => {
  assert.deepEqual([...roles.ROLE_ORDER], ["owner", "fabricator", "checker", "approver"]);
  const declared = migration.match(/create type public\.workspace_role as enum \(([^)]*)\)/)[1]
    .split(",").map((s) => s.trim().replaceAll("'", ""));
  assert.deepEqual(declared, [...roles.ROLE_ORDER], "the page and the database must name the same roles");
});

test("B: only the owner role claims to be enforced, and says so honestly", () => {
  assert.equal(roles.ROLE_INFO.owner.enforced, true);
  for (const role of ["fabricator", "checker", "approver"]) {
    assert.equal(roles.ROLE_INFO[role].enforced, false, `${role} is not required by any screen yet`);
  }
});

test("C: parseRoles keeps only known roles, once each, in display order", () => {
  assert.deepEqual(roles.parseRoles(["checker", "owner", "bogus", "owner", 7, null]), ["owner", "checker"]);
  assert.deepEqual(roles.parseRoles(null), []);
  assert.deepEqual(roles.parseRoles("owner"), []);
});

test("D: toggleRole adds and removes without reordering", () => {
  assert.deepEqual(roles.toggleRole(["fabricator"], "owner"), ["owner", "fabricator"]);
  assert.deepEqual(roles.toggleRole(["owner", "fabricator"], "owner"), ["fabricator"]);
  assert.deepEqual(roles.toggleRole([], "approver"), ["approver"]);
});

test("E: only an owner can manage the team", () => {
  assert.equal(roles.canManageTeam(["owner"]), true);
  assert.equal(roles.canManageTeam(["fabricator", "checker", "approver"]), false);
  assert.equal(roles.canManageTeam([]), false);
});

test("F: rolesLabel", () => {
  assert.equal(roles.rolesLabel([]), "No role");
  assert.equal(roles.rolesLabel(["owner", "checker"]), "Owner, Checker");
});

test("G: email checks match what the database accepts", () => {
  for (const good of ["a@b.co", "  Chad@Example.CO.nz "]) assert.equal(roles.isPlausibleEmail(good), true, good);
  for (const bad of ["", "a", "a@b", "a b@c.co", "@b.co", "a@.co", "a@b@c.co"]) assert.equal(roles.isPlausibleEmail(bad), false, bad);
  assert.equal(roles.normaliseEmail("  Chad@Example.CO.nz "), "chad@example.co.nz");
});

test("H: a refusal the database raises is shown as written; anything else is not", () => {
  assert.equal(roles.friendlyError("A workspace must keep at least one owner"), "A workspace must keep at least one owner");
  const generic = "Something went wrong. Please try again.";
  assert.equal(roles.friendlyError('permission denied for table workspace_members'), generic);
  assert.equal(roles.friendlyError("TypeError: Failed to fetch"), generic);
  assert.equal(roles.friendlyError(null), generic);
});

test("I: every refusal wording in the database is one the page shows as written", () => {
  const raised = [...migration.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1])
    .filter((text) => !text.includes("append-only"));
  assert.ok(raised.length >= 10, "expected the migration's refusals to be found");
  for (const text of raised) {
    assert.equal(roles.friendlyError(text), text, `"${text}" is raised by the database but the page would hide it`);
  }
});

test("J: activity lines read as plain sentences", () => {
  const row = (action, extra = {}) => ({ at: "2026-12-01T00:00:00Z", action, actor_name: "Chad", subject: "Blair", role: "fabricator", ...extra });
  assert.equal(roles.describeActivity(row("role_granted")), "Chad gave Blair the fabricator role");
  assert.equal(roles.describeActivity(row("role_granted", { actor_name: "Blair" })), "Blair took the fabricator role");
  assert.equal(roles.describeActivity(row("role_revoked")), "Chad removed the fabricator role from Blair");
  assert.equal(roles.describeActivity(row("member_removed")), "Chad removed Blair from the workspace");
  assert.equal(roles.describeActivity(row("invited")), "Chad invited Blair");
  assert.equal(roles.describeActivity(row("invitation_revoked")), "Chad withdrew the invitation to Blair");
  assert.equal(roles.describeActivity(row("invitation_accepted")), "Blair accepted an invitation");
  assert.equal(roles.describeActivity(row("workspace_created")), "Chad created the workspace");
  assert.equal(roles.describeActivity(row("something_new", { actor_name: null })), "Someone made a change");
});

test("K: every database function the browser calls exists, with the argument names it has", () => {
  const calls = [...teamLib.matchAll(/supabase\.rpc\("([a-z_]+)"(?:,\s*\{([^}]*)\})?/g)];
  assert.ok(calls.length >= 8, "expected the eight rpc calls in team.ts");
  for (const [, name, args] of calls) {
    const definition = migration.match(new RegExp(`create function public\\.${name}\\(([^)]*)\\)`));
    assert.ok(definition, `${name} is called by the browser but not created by the migration`);
    const params = definition[1].split(",").map((p) => p.trim().split(/\s+/)[0]).filter(Boolean);
    const sent = (args ?? "").split(",").map((a) => a.trim().split(":")[0].trim()).filter(Boolean);
    for (const key of sent) {
      assert.ok(params.includes(key), `${name} is sent "${key}" but its parameters are ${params.join(", ") || "(none)"}`);
    }
  }
});

test("L: the browser never writes the role tables directly", () => {
  assert.doesNotMatch(teamLib, /\.from\(\s*["']workspace/, "team.ts must go through the database functions");
  assert.doesNotMatch(page, /\.from\(\s*["']workspace/);
});

test("M: the invite and history panels are owner-only on the page", () => {
  assert.match(page, /\{isOwner && \(\s*<div style=\{\{ \.\.\.panel, marginTop: 20 \}\}>\s*<div style=\{panelHead\}>\s*<div>\s*<div style=\{sectionTitle\}>Invite someone/);
  assert.match(page, /\{isOwner && \(\s*<div style=\{\{ \.\.\.panel, marginTop: 20 \}\}>\s*<div style=\{panelHead\}><div style=\{sectionTitle\}>Recent changes/);
});

test("N: the page does not say invitations are emailed", () => {
  assert.match(page, /does not email invitations yet/);
  assert.doesNotMatch(page, /we(?:'|’)ll email|has been emailed|invitation sent/i);
});

test("O: the route exists, is protected, and is in the navigation", () => {
  const app = stripComments(read("src/App.tsx"));
  assert.match(app, /path="\/team"\s+element=\{\s*<ProtectedRoute>\s*<TeamPage \/>\s*<\/ProtectedRoute>/);
  assert.match(stripComments(read("src/components/AppShell.tsx")), /to: "\/team", label: "Team"/);
});

test("P: adding an invitation says it worked, and an empty address gets its own message", () => {
  assert.match(page, /Type the person's email address first/);
  assert.match(page, /Invitation added for \$\{addr\}/);
  // the confirmation is cleared as soon as the person starts typing or tries again
  assert.match(page, /setEmail\(e\.target\.value\); setInviteDone\(null\)/);
  assert.match(page, /setInviteError\(null\);\s*setInviteDone\(null\);/);
});
