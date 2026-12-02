// Project sharing: the browser side agrees with the database migration, and the project screens
// cannot be broken by the sharing columns not existing yet.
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

async function load(relative, name, replacements = []) {
  let source = read(relative);
  for (const [from, to] of replacements) source = source.replace(from, to);
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-share-")), `${name}.mjs`);
  fs.writeFileSync(file, compiled);
  return import(pathToFileURL(file).href);
}

const migration = read("supabase/migrations/20261201010000_project_sharing.sql");
const sharingSrc = stripComments(read("src/lib/sharing.ts"));
const panel = stripComments(read("src/components/ShareProject.tsx"));
const roles = await load("src/lib/teamRoles.ts", "teamRoles");
// sharing.ts imports supabase and teamRoles; only the pure helper is exercised here.
const sharing = await load("src/lib/sharing.ts", "sharing", [
  [/import \{ supabase \} from "\.\/supabase";/, "const supabase = null;"],
  [/import \{ friendlyError \} from "\.\/teamRoles";/, "const friendlyError = (m) => m;"],
]);

test("A: every sharing function the browser calls exists in the migration with those argument names", () => {
  const calls = [...sharingSrc.matchAll(/supabase\.rpc\("(\w+)"(?:,\s*\{([^}]*)\})?\)/g)];
  assert.ok(calls.length >= 2);
  for (const [, name, args] of calls) {
    const def = migration.match(new RegExp(`create function public\\.${name}\\(([^)]*)\\)`));
    assert.ok(def, `${name} must be created by the migration`);
    const params = def[1].split(",").map((p) => p.trim().split(/\s+/)[0]);
    for (const key of (args ?? "").split(",").map((k) => k.split(":")[0].trim()).filter(Boolean)) {
      assert.ok(params.includes(key), `${name} is sent "${key}" but its parameters are ${params.join(", ")}`);
    }
  }
});

test("B: every refusal the sharing functions raise is shown as written", () => {
  const raised = [...migration.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1])
    .filter((m) => m !== "project_share_audit is append-only");
  assert.ok(raised.length >= 5);
  for (const message of raised) {
    assert.equal(roles.friendlyError(message), message, `"${message}" must be one the page shows`);
  }
});

test("C: the project screens never select the sharing columns, so they work before the migration", () => {
  const projects = read("src/lib/projects.ts");
  const columns = projects.match(/PROJECT_COLUMNS =\s*"([^"]+)"/)[1];
  assert.doesNotMatch(columns, /workspace_id|user_id/);
  assert.match(sharingSrc, /select\("id, user_id, workspace_id"\)/);
});

test("D: the browser never writes the project's workspace directly", () => {
  assert.doesNotMatch(sharingSrc + panel, /\.update\(|\.insert\(|\.upsert\(|\.delete\(/);
  assert.match(sharingSrc, /supabase\.rpc\("share_project"/);
  assert.match(sharingSrc, /supabase\.rpc\("unshare_project"/);
});

test("E: the tag says who shared, and nothing when private", () => {
  const mine = { projectId: "p", creatorId: "me", workspaceId: "w" };
  assert.equal(sharing.sharingTag(mine, "me"), "shared-by-you");
  assert.equal(sharing.sharingTag(mine, "you"), "shared-with-you");
  assert.equal(sharing.sharingTag({ ...mine, workspaceId: null }, "me"), null);
  assert.equal(sharing.sharingTag(undefined, "me"), null);
  assert.equal(sharing.sharingTag(mine, undefined), null);
});

test("F: the control sits on the project overview and offers stop-sharing only to the creator or a workspace owner", () => {
  assert.match(stripComments(read("src/pages/project/ProjectOverview.tsx")), /<ShareProject projectId=\{project\.id\} \/>/);
  assert.match(panel, /\(isCreator \|\| iOwnTheWorkspace\) && \(/);
  assert.match(panel, /Everyone in the workspace/);
  assert.match(panel, /cannot change or delete it/);
});

test("G: a failed sharing read hides the control instead of breaking the page", () => {
  assert.match(panel, /if \(!ready \|\| !sharing \|\| !user\) return null;/);
});

test("H: the migration changes no existing policy and gives members no write access", () => {
  assert.doesNotMatch(migration, /drop policy|alter policy/i);
  const policies = [...migration.matchAll(/create policy "([^"]+)" on ([\w.]+)\s+for (\w+)/g)];
  assert.ok(policies.length >= 12);
  for (const [, name, , command] of policies) assert.equal(command, "select", `${name} must be read-only`);
});


// --- the "also share with my workspace" tick on a new project (Chad, 2 Dec 2026) ---------------
const dashboard = stripComments(read("src/pages/Dashboard.tsx"));

test("New project: private by default, an explicit tick shares, and sharing is a separate step after the insert", () => {
  assert.match(dashboard, /useState\(false\);\s*\n\s*const \[shareNote/, "the tick starts unticked");
  assert.match(dashboard, /Also share with my workspace/);
  // the project row is inserted without a workspace (the database refuses one on insert) ...
  const insert = dashboard.match(/\.insert\(\{[\s\S]*?\}\)/)[0];
  assert.doesNotMatch(insert, /workspace_id/);
  // ... and shared afterwards, only when ticked and only when the person has a workspace
  assert.match(dashboard, /if \(shareWithWorkspace && workspaces\.length > 0\)/);
  assert.ok(dashboard.indexOf("shareProject(project.id") > dashboard.indexOf(".insert({"));
});

test("New project: a failed share is said plainly, leaves the project private, and does not navigate away", () => {
  assert.match(dashboard, /could not be shared with your workspace/);
  assert.match(dashboard, /notStarted\.length === 0 && !shareFailed/);
});

test("New project: the tick is only offered to someone who belongs to a workspace", () => {
  assert.match(dashboard, /workspaces\.length > 0 && \(\s*<label/);
});
