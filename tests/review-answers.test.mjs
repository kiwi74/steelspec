// Victoria review: the browser agrees with the review_answers migration, the catalogue is well formed,
// and imported answers can never be mistaken for a signed-in person's.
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
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-review-")), `${name}.mjs`);
  fs.writeFileSync(file, compiled);
  return import(pathToFileURL(file).href);
}

const migration = read("supabase/migrations/20261202020000_review_answers.sql");
const answersSrc = stripComments(read("src/lib/reviewAnswers.ts"));
const answers = await load("src/lib/reviewAnswers.ts", "reviewAnswers", [
  [/import \{ supabase \} from "\.\/supabase";/, "const supabase = null;"],
]);
const catalogue = await load("src/lib/review/victoriaCatalogue.ts", "catalogue");

test("A: the rpc the page calls exists in the migration with those argument names", () => {
  const call = answersSrc.match(/supabase\.rpc\("(\w+)",\s*\{([^}]*)\}\)/);
  assert.ok(call);
  const def = migration.match(new RegExp(`create function public\\.${call[1]}\\(([^)]*)\\)`));
  assert.ok(def, `${call[1]} must be created by the migration`);
  const params = def[1].split(",").map((p) => p.trim().split(/\s+/)[0]);
  const sent = call[2].split(",").map((k) => k.split(":")[0].trim()).filter(Boolean);
  assert.deepEqual(sent.sort(), params.sort());
});

test("B: the page reads only columns the table has, and never sends who, roles or time", () => {
  const select = answersSrc.match(/\.select\("([^"]+)"\)/)[1].split(",").map((c) => c.trim());
  for (const column of select) assert.match(migration, new RegExp(`\\b${column}\\b`), `${column} must be a column`);
  const sendBlock = answersSrc.match(/supabase\.rpc\([\s\S]*?\}\)/)[0];
  assert.doesNotMatch(sendBlock, /user_id|roles|answered_at|workspace/);
});

test("C: every refusal the migration raises for a browser is shown as written", () => {
  const raised = [...migration.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1])
    .filter((m) => m !== "review_answers is append-only");
  assert.ok(raised.length >= 3);
  for (const message of raised) assert.equal(answers.friendlyReviewError(message), message);
  assert.match(answers.friendlyReviewError("duplicate key value violates something"), /could not be saved/);
});

test("D: the newest answer per question wins, and imported answers are marked imported", () => {
  const rows = [
    { id: 1, question_id: "seat-e27", choice: "a", note: "", answered_at: "2026-11-30T03:29:00Z", user_id: null, legacy_account: "u_x" },
    { id: 7, question_id: "seat-e27", choice: "b", note: "changed", answered_at: "2026-12-03T01:00:00Z", user_id: "u-1", legacy_account: null },
    { id: 2, question_id: "plate-owner", choice: "c", note: "n", answered_at: "2026-11-30T03:30:00Z", user_id: null, legacy_account: "u_x" },
  ];
  const latest = answers.latestByQuestion(rows);
  assert.equal(latest["seat-e27"].choice, "b");
  assert.equal(latest["seat-e27"].imported, false);
  assert.equal(latest["plate-owner"].imported, true);
  assert.equal(latest["plate-owner"].userId, null);
});

test("E: catalogue is well formed and fits the table's id and choice limits", () => {
  const { REVIEW_QUESTIONS: questions, REVIEW_STATEMENTS: statements, REVIEW_CROPS: crops } = catalogue;
  assert.equal(questions.length, 26);
  assert.equal(statements.length, 12);
  const ids = [...questions.map((q) => q.id), ...statements.map((s) => s.id)];
  assert.equal(new Set(ids).size, ids.length, "ids must be unique across questions and statements");
  for (const id of ids) assert.match(id, /^[a-z0-9][a-z0-9-]{0,63}$/);
  questions.forEach((q, i) => {
    assert.equal(q.tag, `Q${i + 1}`);
    assert.ok(q.title && q.plain && q.ask);
    assert.ok(q.options.length >= 2);
    assert.equal(new Set(q.options.map((o) => o.id)).size, q.options.length);
    for (const o of q.options) assert.ok(o.id.length >= 1 && o.id.length <= 64 && o.label);
    assert.ok(q.options.some((o) => o.id === "call"));
    for (const crop of q.crops) assert.ok(crops[crop], `crop ${crop} must exist`);
  });
  for (const crop of Object.values(crops)) {
    assert.ok(fs.existsSync(path.join(REPO, "public", crop.src)), `${crop.src} must be in public/`);
  }
});

test("F: the review page is a protected route", () => {
  const app = stripComments(read("src/App.tsx"));
  assert.match(app, /path="\/review\/:projectId"\s+element=\{\s*<ProtectedRoute>\s*<ReviewPage \/>/);
});
