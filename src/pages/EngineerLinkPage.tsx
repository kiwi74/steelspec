import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { theme as C } from "../lib/theme";
import { btnRust, fmtDate } from "../lib/ui";
import { EngineerLinkRefused, answerEngineerLink, openEngineerLink } from "../lib/engineerLinks";
import type { PublicEngineerView } from "../lib/engineerLinks";

// The page an engineer opens from a link. No account, no sign-in, no navigation into SteelSpec:
// one question, the choices, a name, and one answer. The reply is recorded exactly as typed and is
// marked unverified; it is never treated as approval.

export default function EngineerLinkPage() {
  const { token } = useParams<{ token: string }>();
  const [view, setView] = useState<PublicEngineerView | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [choice, setChoice] = useState("");
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    openEngineerLink(token)
      .then((v) => { if (!cancelled) setView(v); })
      .catch((e: unknown) => {
        if (!cancelled) setProblem(e instanceof EngineerLinkRefused ? e.message : "This link could not be opened.");
      });
    return () => { cancelled = true; };
  }, [token]);

  const option = view?.options.find((o) => o.option_id === choice);
  const needsWords = Boolean(option?.requires_free_text);
  const canSend = Boolean(token) && name.trim() !== "" && choice !== "" && (!needsWords || words.trim() !== "") && !busy;

  const send = async () => {
    if (!token) return;
    setBusy(true);
    setProblem(null);
    try {
      const result = await answerEngineerLink(token, name.trim(), choice, words.trim());
      setDone(result.recorded_as);
    } catch (e) {
      setProblem(e instanceof EngineerLinkRefused ? e.message : "Your answer could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const shell = { fontFamily: "Inter,-apple-system,sans-serif", background: C.bg, color: C.ink, minHeight: "100vh", fontSize: 14 } as const;

  return (
    <div style={shell}>
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "32px 20px 60px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
          <div style={{ width: 28, height: 28, background: C.rust, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, color: "#f5ede4" }}>S</div>
          <span style={{ fontWeight: 700, fontSize: 12, letterSpacing: 2.5 }}>STEELSPEC</span>
        </div>

        {!view && !problem && <p style={{ color: C.grey }}>Opening your question…</p>}
        {!view && problem && <p role="alert" style={{ color: C.red, lineHeight: 1.6 }}>{problem}</p>}

        {view && done && (
          <div role="status">
            <h1 style={{ fontSize: 20, margin: "0 0 10px" }}>Thank you. Your answer is recorded.</h1>
            <p style={{ color: C.ink2, lineHeight: 1.65 }}>{done}</p>
            <p style={{ color: C.grey, lineHeight: 1.65 }}>You can close this page. The link cannot be used again.</p>
          </div>
        )}

        {view && !done && view.answered && (
          <div>
            <h1 style={{ fontSize: 20, margin: "0 0 10px" }}>{view.title}</h1>
            <p style={{ color: C.ink2, lineHeight: 1.65 }}>This question has already been answered through this link. It cannot be used again.</p>
          </div>
        )}

        {view && !done && !view.answered && (
          <div>
            <h1 style={{ fontSize: 20, margin: "0 0 6px" }}>{view.title}</h1>
            <p style={{ margin: "0 0 18px", fontSize: 12.5, color: C.grey }}>
              Asked of {view.recipient_name}. This link works once and expires on {fmtDate(view.expires_at)}.
            </p>
            <p style={{ margin: "0 0 12px", lineHeight: 1.65, whiteSpace: "pre-wrap" }}>{view.question}</p>
            {view.why && <p style={{ margin: "0 0 12px", lineHeight: 1.65, color: C.ink2, whiteSpace: "pre-wrap" }}><strong>Why we are asking: </strong>{view.why}</p>}
            {view.information_needed && <p style={{ margin: "0 0 12px", lineHeight: 1.65, color: C.ink2, whiteSpace: "pre-wrap" }}><strong>What would help: </strong>{view.information_needed}</p>}

            <div role="radiogroup" aria-label="Your answer" style={{ display: "grid", gap: 8, margin: "18px 0 10px" }}>
              {view.options.map((o) => {
                const selected = choice === o.option_id;
                return (
                  <label key={o.option_id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 12px", borderRadius: 8, cursor: "pointer", border: `1px solid ${selected ? C.rust : C.border}`, background: selected ? C.rustBg : C.card, lineHeight: 1.5 }}>
                    <input type="radio" name="engineer-answer" checked={selected} onChange={() => setChoice(o.option_id)} style={{ marginTop: 3 }} />
                    <span>{o.label}{o.description ? <span style={{ color: C.grey }}> — {o.description}</span> : null}</span>
                  </label>
                );
              })}
            </div>

            <textarea
              value={words}
              onChange={(e) => setWords(e.target.value)}
              maxLength={4000}
              rows={4}
              aria-label="Your explanation"
              placeholder={needsWords ? "Please explain (needed for this answer)" : "Anything you would like to add (optional)"}
              style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: "inherit", fontSize: 14, resize: "vertical" }}
            />

            <label style={{ display: "block", margin: "14px 0 4px", fontWeight: 600 }} htmlFor="engineer-name">Your name</label>
            <input
              id="engineer-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              autoComplete="name"
              style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: "inherit", fontSize: 14 }}
            />

            <p style={{ margin: "14px 0", fontSize: 12.5, color: C.grey, lineHeight: 1.6 }}>{view.notice}</p>

            <button type="button" onClick={send} disabled={!canSend} style={{ ...btnRust, opacity: canSend ? 1 : 0.5, cursor: canSend ? "pointer" : "default" }}>
              {busy ? "Sending…" : "Send my answer"}
            </button>
            {problem && <p role="alert" style={{ color: C.red, marginTop: 12 }}>{problem}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
