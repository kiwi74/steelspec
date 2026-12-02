import { supabase } from "./supabase";

// The browser's side of the Victoria review (supabase/migrations/20261202020000_review_answers.sql).
//
// An answer is saved through submit_review_answer, which records who answered (the signed-in
// account), in which roles (read from the project's workspace at that moment) and when, all set by
// the database. Nothing here sends a name, a role or a time. Answers are never edited: changing
// your mind saves a new answer that replaces the old one on the page and keeps the old one on record.
//
// Answers imported from the earlier claude.ai page (legacy_account set, no user) are shown as
// imported. They were made by an account on that page that was never tied to a verified person.

export interface ReviewAnswer {
  id: number;
  questionId: string;
  choice: string;
  note: string;
  answeredAt: string;
  /** Null for answers imported from the earlier page. */
  userId: string | null;
  imported: boolean;
}

export interface ReviewRead {
  /** The latest answer for each question, keyed by question id. */
  latest: Record<string, ReviewAnswer>;
  error: string | null;
}

type Row = {
  id: number;
  question_id: string;
  choice: string;
  note: string;
  answered_at: string;
  user_id: string | null;
  legacy_account: string | null;
};

const toAnswer = (r: Row): ReviewAnswer => ({
  id: r.id,
  questionId: r.question_id,
  choice: r.choice,
  note: r.note,
  answeredAt: r.answered_at,
  userId: r.user_id,
  imported: r.user_id === null,
});

/** The newest answer per question, whoever gave it. Pure so it can be tested. */
export function latestByQuestion(rows: Row[]): Record<string, ReviewAnswer> {
  const latest: Record<string, ReviewAnswer> = {};
  for (const row of rows) {
    const current = latest[row.question_id];
    if (!current || row.id > current.id) latest[row.question_id] = toAnswer(row);
  }
  return latest;
}

export async function readReviewAnswers(projectId: string): Promise<ReviewRead> {
  const { data, error } = await supabase
    .from("review_answers")
    .select("id, question_id, choice, note, answered_at, user_id, legacy_account")
    .eq("project_id", projectId)
    .order("id", { ascending: true });
  if (error) return { latest: {}, error: "The answers could not be read. Please try again." };
  return { latest: latestByQuestion((data ?? []) as Row[]), error: null };
}

// The refusals submit_review_answer raises, shown as written. Anything else is a generic message.
const PLAIN_REVIEW_MESSAGES = [
  "Not signed in",
  "Project not found",
  "Only the project creator, or a fabricator, checker or approver of its workspace, can answer",
];

export function friendlyReviewError(message: string | null | undefined): string {
  const text = (message ?? "").trim();
  return PLAIN_REVIEW_MESSAGES.includes(text) ? text : "Your answer could not be saved. Please try again.";
}

export interface SaveResult {
  error: string | null;
}

export async function saveReviewAnswer(
  projectId: string,
  questionId: string,
  choice: string,
  note: string,
): Promise<SaveResult> {
  const { error } = await supabase.rpc("submit_review_answer", {
    pid: projectId,
    qid: questionId,
    answer_choice: choice,
    answer_note: note,
  });
  return { error: error ? friendlyReviewError(error.message) : null };
}
