import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import { ErrorState, LoadingState } from "../components/ui";
import { useAuth } from "../lib/AuthContext";
import { theme as C } from "../lib/theme";
import { btnGhost, btnRust, fmtDate, panel } from "../lib/ui";
import { readReviewAnswers, saveReviewAnswer } from "../lib/reviewAnswers";
import type { ReviewAnswer } from "../lib/reviewAnswers";
import {
  REVIEW_CROPS,
  REVIEW_QUESTIONS,
  REVIEW_STATEMENTS,
  REVIEW_SUBTITLE,
  REVIEW_TITLE,
  STATEMENT_OPTIONS,
} from "../lib/review/victoriaCatalogue";
import type { ReviewOption } from "../lib/review/victoriaCatalogue";

// The Victoria review, answered by a real signed-in account.
//
// Replaces the questions tab of the claude.ai review page. Who answered, in which roles and when are
// recorded by the database (submit_review_answer); this page sends only the question, the choice and
// the note. An answer can be changed: that saves a new answer and the earlier one stays on record.
// Answers imported from the earlier page are labelled as imported, because that page never tied them
// to a verified person.

interface Draft {
  choice: string;
  note: string;
}

const CALL_ID = "call";

function whoLine(answer: ReviewAnswer, myId: string | undefined): string {
  const when = fmtDate(answer.answeredAt);
  if (answer.imported) return `Imported from the earlier page, answered ${when}. Not tied to a signed-in account.`;
  if (answer.userId === myId) return `Saved by you, ${when}.`;
  return `Saved by another signed-in person, ${when}.`;
}

function optionLabel(options: ReviewOption[], id: string): string {
  return options.find((o) => o.id === id)?.label ?? id;
}

function AnswerCard(props: {
  anchor: string;
  tag: string;
  title: string;
  body?: string;
  ask?: string;
  dflt?: string;
  images: { src: string; caption: string }[];
  options: ReviewOption[];
  questionId: string;
  projectId: string;
  saved: ReviewAnswer | undefined;
  myId: string | undefined;
  onSaved: () => void;
}) {
  const { saved, options, questionId, projectId } = props;
  const [draft, setDraft] = useState<Draft>({ choice: saved?.choice ?? "", note: saved?.note ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  // When the saved answer first arrives (or another save lands), show it.
  const savedId = saved?.id;
  useEffect(() => {
    if (saved) setDraft({ choice: saved.choice, note: saved.note });
    // Only re-seed when a different saved row arrives, never while the person is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedId]);

  const dirty = !saved || draft.choice !== saved.choice || draft.note !== saved.note;
  const canSave = draft.choice !== "" && dirty && !busy;

  const save = async () => {
    setBusy(true);
    setError(null);
    setJustSaved(false);
    const result = await saveReviewAnswer(projectId, questionId, draft.choice, draft.note.trim());
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setJustSaved(true);
    props.onSaved();
  };

  return (
    <section id={props.anchor} style={{ ...panel, marginBottom: 16 }}>
      <div style={{ padding: "18px 20px" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
          <span style={{ fontFamily: C.mono, fontSize: 11, fontWeight: 700, color: C.rust, letterSpacing: 1 }}>{props.tag}</span>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 650, color: C.ink, lineHeight: 1.35 }}>{props.title}</h2>
        </div>
        {props.body && <p style={{ margin: "12px 0 0", fontSize: 13.5, lineHeight: 1.65, color: C.ink2 }}>{props.body}</p>}
        {props.images.map((img) => (
          <figure key={img.src} style={{ margin: "14px 0 0" }}>
            <img src={img.src} alt={img.caption} style={{ maxWidth: "100%", border: `1px solid ${C.border}`, borderRadius: 8, background: "#fff" }} />
            <figcaption style={{ fontSize: 11.5, color: C.grey, marginTop: 4 }}>{img.caption}</figcaption>
          </figure>
        ))}
        {props.ask && <p style={{ margin: "14px 0 0", fontSize: 14, fontWeight: 600, color: C.ink }}>{props.ask}</p>}

        <div role="radiogroup" aria-label={props.title} style={{ marginTop: 10, display: "grid", gap: 8 }}>
          {options.map((o) => {
            const selected = draft.choice === o.id;
            return (
              <label
                key={o.id}
                style={{
                  display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 12px", borderRadius: 8, cursor: "pointer",
                  border: `1px solid ${selected ? C.rust : C.border}`, background: selected ? C.rustBg : C.card,
                  fontSize: 13.5, lineHeight: 1.5, color: C.ink,
                }}
              >
                <input
                  type="radio"
                  name={`answer-${questionId}`}
                  checked={selected}
                  onChange={() => { setDraft((d) => ({ ...d, choice: o.id })); setJustSaved(false); }}
                  style={{ marginTop: 3 }}
                />
                <span>{o.label}</span>
              </label>
            );
          })}
        </div>

        <textarea
          value={draft.note}
          onChange={(e) => { setDraft((d) => ({ ...d, note: e.target.value })); setJustSaved(false); }}
          maxLength={4000}
          rows={3}
          placeholder={draft.choice === CALL_ID ? "Anything we should know before the call (optional)" : "Your note, in your own words (optional unless the option says to write something)"}
          aria-label={`Note for ${props.tag}`}
          style={{ width: "100%", boxSizing: "border-box", marginTop: 10, padding: "10px 12px", border: `1px solid ${C.border}`, borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", color: C.ink, resize: "vertical" }}
        />

        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
          <button type="button" onClick={save} disabled={!canSave} style={{ ...btnRust, opacity: canSave ? 1 : 0.5, cursor: canSave ? "pointer" : "default" }}>
            {busy ? "Saving…" : saved ? "Save changed answer" : "Save answer"}
          </button>
          {justSaved && !error && <span style={{ fontSize: 12.5, color: C.blue }}>Saved.</span>}
          {error && <span role="alert" style={{ fontSize: 12.5, color: C.red }}>{error}</span>}
        </div>

        {saved && (
          <p style={{ margin: "10px 0 0", fontSize: 12, color: C.grey, lineHeight: 1.5 }}>
            {whoLine(saved, props.myId)} Answer on record: {optionLabel(options, saved.choice)}
            {saved.note ? `. Note: ${saved.note}` : "."}
          </p>
        )}
        {props.dflt && !saved && (
          <p style={{ margin: "10px 0 0", fontSize: 12, color: C.grey, lineHeight: 1.5 }}>If this stays unanswered: {props.dflt}</p>
        )}
      </div>
    </section>
  );
}

export default function ReviewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { user } = useAuth();
  const [latest, setLatest] = useState<Record<string, ReviewAnswer>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!projectId) return;
    const result = await readReviewAnswers(projectId);
    setLatest(result.latest);
    setError(result.error);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const answeredQuestions = useMemo(() => REVIEW_QUESTIONS.filter((q) => latest[q.id]).length, [latest]);
  const answeredStatements = useMemo(() => REVIEW_STATEMENTS.filter((s) => latest[s.id]).length, [latest]);

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const firstOpen = REVIEW_QUESTIONS.find((q) => !latest[q.id]);

  return (
    <AppShell>
      <div style={{ maxWidth: 820, margin: "0 auto", padding: "28px 20px 60px" }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: C.ink }}>{REVIEW_TITLE}</h1>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: C.grey }}>{REVIEW_SUBTITLE}</p>
        <p style={{ margin: "14px 0 0", fontSize: 13.5, lineHeight: 1.65, color: C.ink2 }}>
          Pick the answer closest to yours and add a note where an option asks for one. Your answers are saved
          against the account you are signed in with, with the date, and you can change one later; the earlier
          answer stays on record. Nothing here is checked against anyone's engineering authority, and answering
          does not change any drawing or schedule by itself.
        </p>

        {projectId && (
          <p style={{ margin: "10px 0 0", fontSize: 13 }}>
            <Link to={`/review/${projectId}/engineer`} style={{ color: C.rust }}>Ask the engineer a question by link</Link>
          </p>
        )}

        {!projectId ? (
          <ErrorState message="This link has no project in it." />
        ) : loading ? (
          <LoadingState message="Loading the review…" />
        ) : (
          <>
            {error && <ErrorState message={error} />}
            <div style={{ ...panel, margin: "18px 0", padding: "14px 20px", display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ fontSize: 13.5, color: C.ink }}>
                <strong>{answeredQuestions}</strong> of {REVIEW_QUESTIONS.length} questions answered ·{" "}
                <strong>{answeredStatements}</strong> of {REVIEW_STATEMENTS.length} statements marked
              </div>
              {firstOpen && (
                <button type="button" style={btnGhost} onClick={() => jump(`q-${firstOpen.id}`)}>
                  Go to next open question ({firstOpen.tag})
                </button>
              )}
            </div>

            <h2 style={{ fontSize: 15, fontWeight: 700, color: C.ink, margin: "26px 0 12px" }}>Questions</h2>
            {REVIEW_QUESTIONS.map((q) => (
              <AnswerCard
                key={q.id}
                anchor={`q-${q.id}`}
                tag={q.tag}
                title={q.title}
                body={q.plain}
                ask={q.ask}
                dflt={q.dflt}
                images={q.crops.map((id) => REVIEW_CROPS[id]).filter(Boolean)}
                options={q.options}
                questionId={q.id}
                projectId={projectId}
                saved={latest[q.id]}
                myId={user?.id}
                onSaved={load}
              />
            ))}

            <h2 style={{ fontSize: 15, fontWeight: 700, color: C.ink, margin: "34px 0 6px" }}>Statements to check</h2>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: C.grey, lineHeight: 1.55 }}>
              Mark each as Correct or Not right. If it is not right, say what is wrong in the note.
            </p>
            {REVIEW_STATEMENTS.map((s, index) => (
              <AnswerCard
                key={s.id}
                anchor={`s-${s.id}`}
                tag={`S${index + 1}`}
                title={s.statement}
                images={[]}
                options={STATEMENT_OPTIONS}
                questionId={s.id}
                projectId={projectId}
                saved={latest[s.id]}
                myId={user?.id}
                onSaved={load}
              />
            ))}
          </>
        )}
      </div>
    </AppShell>
  );
}
