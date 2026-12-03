import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import { LoadingState } from "../components/ui";
import { theme as C } from "../lib/theme";
import { btnGhost, btnRust, fmtDate, panel } from "../lib/ui";
import {
  EngineerLinkRefused,
  LINK_DAYS,
  REVIEW_OUTCOMES,
  createEngineerLink,
  linkAddress,
  listEngineerLinks,
  parseOptions,
  reviewEngineerAnswer,
  revokeEngineerLink,
} from "../lib/engineerLinks";
import type { CreatedEngineerLink, EngineerQuestionRow } from "../lib/engineerLinks";

// Ask the engineer a question by a link you copy. Nothing is emailed: you paste the link into your own
// message. The engineer needs no account. Their reply is recorded exactly as typed and shown here as an
// unverified reply by link; it is never engineer confirmation or approval, and it is not used for
// anything until a signed-in person has reviewed it (the buttons below).

const field = { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: "inherit", fontSize: 13.5, color: C.ink } as const;
const label = { display: "block", margin: "14px 0 4px", fontWeight: 600, fontSize: 13 } as const;

function statusWords(row: EngineerQuestionRow): string {
  const link = row.links[row.links.length - 1];
  if (row.status === "FABRICATOR_REVIEWED") return "Reply reviewed";
  if (row.answers.length > 0) return "Answered, waiting for your review";
  if (link?.revoked_at) return "Link withdrawn";
  if (link && new Date(link.expires_at) <= new Date()) return "Link expired";
  return "Waiting for the engineer";
}

function QuestionCard({ projectId, row, onChanged }: { projectId: string; row: EngineerQuestionRow; onChanged: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answer = row.answers[row.answers.length - 1];
  const link = row.links[row.links.length - 1];
  const open = !answer && link && !link.revoked_at && new Date(link.expires_at) > new Date();

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      onChanged();
    } catch (e) {
      setError(e instanceof EngineerLinkRefused ? e.message : "That did not work. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section style={{ ...panel, marginBottom: 14 }}>
      <div style={{ padding: "16px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>{row.title}</h3>
          <span style={{ fontSize: 12, fontWeight: 600, color: C.amber }}>{statusWords(row)}</span>
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 13.5, lineHeight: 1.6, color: C.ink2, whiteSpace: "pre-wrap" }}>{row.question}</p>
        {link && (
          <p style={{ margin: "8px 0 0", fontSize: 12, color: C.grey }}>
            Asked of {link.recipient_name}, {fmtDate(row.created_at)}. {link.revoked_at ? "Link withdrawn." : link.used_at ? "Link used." : `Link expires ${fmtDate(link.expires_at)}.`}
          </p>
        )}

        {answer && (
          <div style={{ marginTop: 12, padding: "12px 14px", border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.rust, letterSpacing: 0.5 }}>UNVERIFIED REPLY BY LINK</div>
            <p style={{ margin: "6px 0 0", fontSize: 13.5, lineHeight: 1.6 }}>
              <strong>{answer.respondent_name_as_typed}</strong> (name as typed, not verified), {fmtDate(answer.answered_at)}:<br />
              {answer.option_label}
              {answer.free_text ? <><br />{answer.free_text}</> : null}
            </p>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: C.grey }}>Not engineer confirmation and not approval. Nothing uses it until it is reviewed.</p>
          </div>
        )}

        {row.reviews.map((r) => (
          <p key={r.reviewed_at} style={{ margin: "10px 0 0", fontSize: 12.5, color: C.ink2 }}>
            Reviewed {fmtDate(r.reviewed_at)}: {REVIEW_OUTCOMES.find((o) => o.id === r.outcome)?.label ?? r.outcome}{r.note ? `. ${r.note}` : ""}
          </p>
        ))}

        {answer && row.status !== "FABRICATOR_REVIEWED" && (
          <div style={{ marginTop: 16 }}>
            <h4 style={{ margin: 0, fontSize: 14 }}>Review this reply</h4>
            <p style={{ margin: "4px 0 8px", fontSize: 12.5, color: C.grey, lineHeight: 1.5 }}>
              Is it enough for you to go on? Your choice is recorded with your name. It does not turn the reply into engineer confirmation.
            </p>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={4000} aria-label="Your review note" placeholder="Your note on whether this reply is enough (optional)" style={field} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              {REVIEW_OUTCOMES.map((o) => (
                <button key={o.id} type="button" disabled={busy} style={btnGhost} onClick={() => act(() => reviewEngineerAnswer(projectId, row.clarification_id, o.id, note.trim()))}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {open && (
          <div style={{ marginTop: 12 }}>
            <button type="button" disabled={busy} style={btnGhost} onClick={() => act(() => revokeEngineerLink(projectId, row.clarification_id))}>
              Withdraw the link
            </button>
          </div>
        )}
        {error && <p role="alert" style={{ color: C.red, fontSize: 12.5, margin: "10px 0 0" }}>{error}</p>}
      </div>
    </section>
  );
}

export default function EngineerQuestionsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [rows, setRows] = useState<EngineerQuestionRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [why, setWhy] = useState("");
  const [optionsText, setOptionsText] = useState("");
  const [recipient, setRecipient] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ link: CreatedEngineerLink; address: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!projectId) return;
    try {
      setRows(await listEngineerLinks(projectId));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof EngineerLinkRefused ? e.message : "The questions could not be read.");
      setRows([]);
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const options = parseOptions(optionsText);
  const ready = title.trim() && question.trim() && why.trim() && recipient.trim() && email.trim() && options.length >= 2 && !busy;

  const create = async () => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    try {
      const link = await createEngineerLink(projectId, {
        subject_key: `engineer-${Date.now().toString(36)}`,
        title: title.trim(), question: question.trim(), why: why.trim(),
        recipient_name: recipient.trim(), recipient_email: email.trim(), options,
      });
      setCreated({ link, address: linkAddress(window.location.origin, link.path) });
      setCopied(false);
      setTitle(""); setQuestion(""); setWhy(""); setOptionsText("");
      void load();
    } catch (e) {
      setError(e instanceof EngineerLinkRefused ? e.message : "The link could not be made. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.address);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Your browser would not copy it. Select the link above and copy it by hand.");
    }
  };

  return (
    <AppShell>
      <div style={{ maxWidth: 820, margin: "0 auto", padding: "28px 20px 60px" }}>
        <p style={{ margin: 0, fontSize: 13 }}>{projectId && <Link to={`/review/${projectId}`} style={{ color: C.rust }}>Back to the review</Link>}</p>
        <h1 style={{ margin: "8px 0 0", fontSize: 22 }}>Ask the engineer</h1>
        <p style={{ margin: "10px 0 0", fontSize: 13.5, lineHeight: 1.65, color: C.ink2 }}>
          Write one question and copy the link into your own message; nothing is emailed from here. The engineer
          needs no account. The link works once and lasts {LINK_DAYS} days. Their reply is recorded exactly as they
          type it and is shown here as an unverified reply by link, not as engineer confirmation or approval.
          Nothing changes on a drawing until you have reviewed it.
        </p>

        {created && (
          <div role="status" style={{ ...panel, margin: "18px 0", padding: "16px 20px", borderColor: C.rust }}>
            <strong>Your link is ready. Copy it now; it cannot be shown again.</strong>
            <p style={{ margin: "10px 0", fontFamily: C.mono, fontSize: 12.5, wordBreak: "break-all", userSelect: "all" }}>{created.address}</p>
            <button type="button" style={btnRust} onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
            <p style={{ margin: "10px 0 0", fontSize: 12, color: C.grey }}>Expires {fmtDate(created.link.expiresAt)}.</p>
          </div>
        )}

        <section style={{ ...panel, margin: "18px 0" }}>
          <div style={{ padding: "16px 20px 20px" }}>
            <h2 style={{ margin: 0, fontSize: 15 }}>New question</h2>
            <label style={label} htmlFor="eq-title">Short title (for example, E-08 seat length)</label>
            <input id="eq-title" style={field} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
            <label style={label} htmlFor="eq-question">Your question (name the sheet and detail)</label>
            <textarea id="eq-question" style={field} rows={4} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={4000} />
            <label style={label} htmlFor="eq-why">Why you are asking</label>
            <textarea id="eq-why" style={field} rows={2} value={why} onChange={(e) => setWhy(e.target.value)} maxLength={4000} />
            <label style={label} htmlFor="eq-options">Answers to choose from, one per line (start a line with "+ " if that answer needs a written explanation)</label>
            <textarea id="eq-options" style={field} rows={4} value={optionsText} onChange={(e) => setOptionsText(e.target.value)} />
            <p style={{ margin: "4px 0 0", fontSize: 12, color: C.grey }}>{options.length} answers. SteelSpec adds an "I am not sure" choice itself. Give at least two and at most eight.</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={label} htmlFor="eq-name">Engineer's name</label>
                <input id="eq-name" style={field} value={recipient} onChange={(e) => setRecipient(e.target.value)} maxLength={200} />
              </div>
              <div>
                <label style={label} htmlFor="eq-email">Engineer's email (kept as a label; nothing is sent)</label>
                <input id="eq-email" style={field} value={email} onChange={(e) => setEmail(e.target.value)} maxLength={320} />
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <button type="button" onClick={create} disabled={!ready} style={{ ...btnRust, opacity: ready ? 1 : 0.5, cursor: ready ? "pointer" : "default" }}>
                {busy ? "Making the link…" : "Make the link"}
              </button>
            </div>
            {error && <p role="alert" style={{ color: C.red, fontSize: 13, margin: "10px 0 0" }}>{error}</p>}
          </div>
        </section>

        <h2 style={{ fontSize: 15, margin: "28px 0 12px" }}>Questions asked</h2>
        {rows === null && <LoadingState message="Loading…" />}
        {loadError && <p role="alert" style={{ color: C.red }}>{loadError}</p>}
        {rows && rows.length === 0 && !loadError && <p style={{ color: C.grey, fontSize: 13 }}>No engineer questions yet.</p>}
        {projectId && rows?.map((row) => <QuestionCard key={row.clarification_id} projectId={projectId} row={row} onChanged={load} />)}
      </div>
    </AppShell>
  );
}
