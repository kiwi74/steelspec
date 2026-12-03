// Engineer links: the browser agrees with the engine's routes, sends no sign-in on the engineer's calls,
// never presents a reply by link as verified, and the engineer's page is the only public route.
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
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-eng-")), `${name}.mjs`);
  fs.writeFileSync(file, compiled);
  return import(pathToFileURL(file).href);
}

const libSrc = stripComments(read("src/lib/engineerLinks.ts"));
const lib = await load("src/lib/engineerLinks.ts", "engineerLinks", [
  [/import \{ supabase \} from "\.\/supabase";/, "const supabase = null;"],
  [/import\.meta\.env\.VITE_API_URL/, "undefined"],
]);

test("A: options are one per line; a leading '+ ' asks for words; ids are the engine's pattern", () => {
  const options = lib.parseOptions("Yes\n\n+ No, different\n  Third  \n");
  assert.deepEqual(options, [
    { option_id: "opt-1", label: "Yes" },
    { option_id: "opt-2", label: "No, different", requires_free_text: true },
    { option_id: "opt-3", label: "Third" },
  ]);
  for (const o of options) assert.match(o.option_id, /^[a-z0-9][a-z0-9-]{0,31}$/);
  assert.notEqual(options.at(-1).option_id, "not-sure");
});

test("B: the copied address is built from this site and the engine's path", () => {
  assert.equal(lib.linkAddress("https://steelspec.vercel.app/", "/c/abc"), "https://steelspec.vercel.app/c/abc");
});

test("C: links last 14 days and the review outcomes are the engine's own words", () => {
  assert.equal(lib.LINK_DAYS, 14);
  assert.deepEqual(lib.REVIEW_OUTCOMES.map((o) => o.id),
    ["SUFFICIENT_FOR_FABRICATOR_PURPOSES", "INSUFFICIENT", "NEED_FURTHER_INFORMATION"]);
});

test("D: every route the browser calls is one the engine defines", () => {
  const engine = [
    "/production/engineer-links/${",   // POST create, GET list
    "/review`", "/revoke`", "/engineer-links/${",
  ];
  for (const piece of engine) assert.ok(libSrc.includes(piece) || read("src/lib/engineerLinks.ts").includes(piece), piece);
  assert.match(libSrc, /\/production\/engineer-links\/\$\{encodeURIComponent\(projectId\)\}\/\$\{encodeURIComponent\(clarificationId\)\}\/review/);
  assert.match(libSrc, /\/production\/engineer-links\/\$\{encodeURIComponent\(projectId\)\}\/\$\{encodeURIComponent\(clarificationId\)\}\/revoke/);
  assert.match(libSrc, /\/engineer-links\/\$\{encodeURIComponent\(token\)\}\/answer/);
});

test("E: the engineer's two calls send no sign-in; the creator's calls always do", () => {
  const open = libSrc.match(/export function openEngineerLink[\s\S]*?\n\}/)[0];
  const answer = libSrc.match(/export function answerEngineerLink[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(open + answer, /accessToken|Authorization/);
  for (const name of ["createEngineerLink", "listEngineerLinks", "reviewEngineerAnswer", "revokeEngineerLink"]) {
    const body = libSrc.match(new RegExp(`export async function ${name}[\\s\\S]*?\\n\\}`))[0];
    assert.match(body, /await accessToken\(\)/, `${name} must send the signed-in token`);
  }
});

test("F: the engineer's page is the only public route; the creator's page is protected", () => {
  const app = stripComments(read("src/App.tsx"));
  assert.match(app, /<Route path="\/c\/:token" element=\{<EngineerLinkPage \/>\} \/>/);
  assert.match(app, /path="\/review\/:projectId\/engineer"\s+element=\{\s*<ProtectedRoute>\s*<EngineerQuestionsPage \/>/);
});

test("G: a reply by link is never shown as verified, confirmed or approved", () => {
  const creator = read("src/pages/EngineerQuestionsPage.tsx");
  const engineer = read("src/pages/EngineerLinkPage.tsx");
  assert.match(creator, /UNVERIFIED REPLY BY LINK/);
  assert.match(creator, /not verified/);
  assert.match(creator, /Not engineer confirmation and not approval/);
  assert.match(engineer, /unverified|not treated as verified/i);
  for (const text of [creator, engineer]) assert.doesNotMatch(text, /verified engineer|engineer confirmed|approved by/i);
});

test("H: the page never stores the link in the address bar, local storage or the question list", () => {
  const creator = stripComments(read("src/pages/EngineerQuestionsPage.tsx"));
  assert.doesNotMatch(creator, /localStorage|sessionStorage|history\.(push|replace)/);
  assert.doesNotMatch(libSrc, /localStorage|sessionStorage/);
});

test("I: the review buttons sit under a 'Review this reply' heading and only when a reply is waiting", () => {
  const creator = read("src/pages/EngineerQuestionsPage.tsx");
  const block = creator.match(/\{answer && row\.status !== "FABRICATOR_REVIEWED" && \([\s\S]*?\n        \)\}/);
  assert.ok(block, "the review block must still be gated on a reply that has not been reviewed");
  assert.match(block[0], /Review this reply/);
  assert.match(block[0], /does not turn the reply into engineer confirmation/);
  assert.ok(block[0].indexOf("Review this reply") < block[0].indexOf("REVIEW_OUTCOMES.map"), "heading comes before the buttons");
});
