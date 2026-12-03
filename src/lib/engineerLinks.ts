import { supabase } from "./supabase";

// The browser's side of engineer links (steelspec-api: app/engineer_links.py and the
// /production/engineer-links and /engineer-links routes).
//
// A signed-in fabricator, checker, approver or the project's creator writes ONE question and gets a link to
// copy (nothing is emailed). The engineer opens it with no account, types a name and picks an answer:
// one answer, 14 days, withdrawable. The reply is recorded exactly as typed and marked unverified; it is
// never engineer confirmation or approval, and nothing applies it until a signed-in person has reviewed it.

const API_URL = import.meta.env.VITE_API_URL as string | undefined;

export const LINK_DAYS = 14;

export interface EngineerOptionInput {
  option_id: string;
  label: string;
  requires_free_text?: boolean;
}

export interface EngineerQuestionInput {
  subject_key: string;
  title: string;
  question: string;
  why: string;
  recipient_name: string;
  recipient_email: string;
  options: EngineerOptionInput[];
}

export interface CreatedEngineerLink {
  clarificationId: string;
  tokenId: string;
  token: string;
  path: string;
  expiresAt: string;
}

export interface EngineerLinkRow {
  token_id: string;
  recipient_name: string;
  expires_at: string;
  revoked_at: string | null;
  used_at: string | null;
}

export interface EngineerAnswerRow {
  decision_id: string;
  option_id: string;
  option_label: string;
  free_text: string;
  respondent_name_as_typed: string;
  identity_status: string;
  answered_at: string;
}

export interface EngineerReviewRow {
  outcome: string;
  note: string;
  reviewed_by: string;
  reviewed_at: string;
}

export interface EngineerQuestionRow {
  clarification_id: string;
  title: string;
  question: string;
  status: string;
  created_at: string;
  options: { option_id: string; label: string }[];
  links: EngineerLinkRow[];
  answers: EngineerAnswerRow[];
  reviews: EngineerReviewRow[];
}

export interface PublicEngineerView {
  title: string;
  question: string;
  why: string;
  information_needed: string;
  recipient_name: string;
  expires_at: string;
  answered: boolean;
  options: { option_id: string; label: string; description: string; requires_free_text: boolean }[];
  notice: string;
}

/** A refusal from the engine, in words a person can read. `status` 0 means the request never got through. */
export class EngineerLinkRefused extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function apiUrl(): string {
  if (!API_URL) throw new EngineerLinkRefused(0, "NOT_CONFIGURED", "The SteelSpec service is not configured for this build.");
  return API_URL;
}

async function refusal(response: Response): Promise<EngineerLinkRefused> {
  let code = `HTTP_${response.status}`;
  let message = "That did not work. Please try again.";
  try {
    const parsed = JSON.parse(await response.text());
    const detail = parsed?.detail ?? parsed;
    if (typeof detail?.refusal === "string") code = detail.refusal;
    if (typeof detail?.reason === "string") message = detail.reason;
  } catch {
    /* keep the generic message */
  }
  return new EngineerLinkRefused(response.status, code, message);
}

async function request<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiUrl()}${path}`, {
      ...init,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
  } catch (error) {
    if (error instanceof EngineerLinkRefused) throw error;
    throw new EngineerLinkRefused(0, "NETWORK", "SteelSpec could not be reached. Please check your connection and try again.");
  }
  if (!response.ok) throw await refusal(response);
  return (await response.json()) as T;
}

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new EngineerLinkRefused(401, "NOT_SIGNED_IN", "Please sign in again.");
  return token;
}

/** One option per line. A line that starts with "+ " needs the engineer to write something too. */
export function parseOptions(text: string): EngineerOptionInput[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines.map((line, index) => {
    const needsWords = line.startsWith("+ ");
    return {
      option_id: `opt-${index + 1}`,
      label: needsWords ? line.slice(2).trim() : line,
      ...(needsWords ? { requires_free_text: true } : {}),
    };
  });
}

/** The full address to copy, built from where this page is served; the engine only returns the path. */
export function linkAddress(origin: string, path: string): string {
  return `${origin.replace(/\/+$/, "")}${path}`;
}

export const REVIEW_OUTCOMES: { id: string; label: string }[] = [
  { id: "SUFFICIENT_FOR_FABRICATOR_PURPOSES", label: "Sufficient for our purposes" },
  { id: "INSUFFICIENT", label: "Not sufficient" },
  { id: "NEED_FURTHER_INFORMATION", label: "Need more information" },
];

export async function createEngineerLink(projectId: string, input: EngineerQuestionInput): Promise<CreatedEngineerLink> {
  const body = await request<{ clarification_id: string; token_id: string; token: string; path: string; expires_at: string }>(
    `/production/engineer-links/${encodeURIComponent(projectId)}`,
    { method: "POST", body: JSON.stringify(input) },
    await accessToken(),
  );
  return { clarificationId: body.clarification_id, tokenId: body.token_id, token: body.token, path: body.path, expiresAt: body.expires_at };
}

export async function listEngineerLinks(projectId: string): Promise<EngineerQuestionRow[]> {
  const body = await request<{ items: EngineerQuestionRow[] }>(
    `/production/engineer-links/${encodeURIComponent(projectId)}`,
    { method: "GET" },
    await accessToken(),
  );
  return body.items;
}

export async function reviewEngineerAnswer(projectId: string, clarificationId: string, outcome: string, note: string): Promise<void> {
  await request(
    `/production/engineer-links/${encodeURIComponent(projectId)}/${encodeURIComponent(clarificationId)}/review`,
    { method: "POST", body: JSON.stringify({ outcome, note }) },
    await accessToken(),
  );
}

export async function revokeEngineerLink(projectId: string, clarificationId: string): Promise<void> {
  await request(
    `/production/engineer-links/${encodeURIComponent(projectId)}/${encodeURIComponent(clarificationId)}/revoke`,
    { method: "POST" },
    await accessToken(),
  );
}

// The engineer's two calls carry no sign-in and no token header: the link itself is the only credential.
export function openEngineerLink(token: string): Promise<PublicEngineerView> {
  return request<PublicEngineerView>(`/engineer-links/${encodeURIComponent(token)}`, { method: "GET" });
}

export function answerEngineerLink(token: string, respondentName: string, optionId: string, freeText: string): Promise<{ recorded: boolean; recorded_as: string }> {
  return request(`/engineer-links/${encodeURIComponent(token)}/answer`, {
    method: "POST",
    body: JSON.stringify({ respondent_name: respondentName, option_id: optionId, free_text: freeText }),
  });
}
