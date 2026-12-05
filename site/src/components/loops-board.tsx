"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Plus, RotateCcw } from "lucide-react";
import { addLoop, setLoopStatus } from "@/app/(app)/loops/actions";
import { filterLoops, loopCounts, type Loop, type LoopFilter } from "@/lib/loops/loops";
import { formatDate } from "@/lib/format";

const FILTERS: [LoopFilter, string][] = [["open", "Open"], ["waiting", "Waiting on me"], ["closed", "Closed this week"]];

export function LoopsBoard({ loops, projects, banner, nowIso }: { loops: Loop[]; projects: { id: string; name: string }[]; banner: string; nowIso: string }) {
  const now = new Date(nowIso);
  const [filter, setFilter] = useState<LoopFilter>("open");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const counts = loopCounts(loops, now);
  const shown = filterLoops(loops, filter, now);
  const today = nowIso.slice(0, 10);

  const setStatus = (id: string, s: "open" | "closed") =>
    start(async () => {
      const r = await setLoopStatus(id, s);
      if (r.ok) router.refresh();
      else setError(r.error);
    });

  const submit = (f: FormData) =>
    start(async () => {
      const r = await addLoop({
        title: String(f.get("title") ?? ""),
        chat_url: String(f.get("chat_url") ?? ""),
        summarise: f.get("mode") === "summarise",
        note: String(f.get("note") ?? ""),
        remind_on: String(f.get("remind_on") ?? ""),
        project_id: String(f.get("project_id") ?? ""),
      });
      if (r.ok) {
        dlg.current?.close();
        setError(null);
        router.refresh();
      } else setError(r.error);
    });

  return (
    <>
      {banner && (
        <p className="loop-banner">
          <span className="mono">Yesterday in one line</span> {banner}
        </p>
      )}
      <div className="filter-row">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" className={filter === k ? "chip chip-btn" : "chip chip-btn chip-idle"} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {label} · {counts[k]}
          </button>
        ))}
        <button type="button" className="chip chip-btn" onClick={() => dlg.current?.showModal()}>
          <Plus size={12} strokeWidth={1.5} aria-hidden /> Add loop
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {shown.length === 0 ? (
        <div className="placeholder">{filter === "closed" ? "Nothing closed this week." : "No loops here. They appear after the nightly run, or add one."}</div>
      ) : (
        <ul className="jlist">
          {shown.map((l) => (
            <li key={l.id} className="jrow loop-card">
              <div className="jrow-main">
                <p className="jrow-title">
                  {l.project_label && <span className="chip chip-muted">{l.project_label}</span>} <strong>{l.title}</strong>
                  {l.tag && <span className="chip">{l.tag}</span>}
                  {l.remind_on && <span className={l.remind_on <= today && l.status !== "closed" ? "chip chip-danger" : "chip chip-muted"}>remind {formatDate(l.remind_on)}</span>}
                </p>
                {l.summary_state === "queued" ? (
                  <p className="jrow-note hint">Summary queued. The laptop runner fills it in.</p>
                ) : (
                  <>
                    {l.done && <p className="jrow-note"><span className="mono">Done</span> {l.done}</p>}
                    {l.left_text && <p className="jrow-note"><span className="mono">Left</span> {l.left_text}</p>}
                  </>
                )}
                {l.note && <p className="jrow-note hint">{l.note}</p>}
                <p className="jrow-meta mono">
                  {l.source === "claude-code" ? `Claude Code · ${l.sessions} ${l.sessions === 1 ? "session" : "sessions"}` : "Added by me"}
                  {l.last_session_at ? ` · ${formatDate(l.last_session_at)}` : ""}
                  {l.chat_url && (
                    <>
                      {" · "}
                      <a className="link" href={l.chat_url} target="_blank" rel="noopener noreferrer">
                        Open chat <ExternalLink size={11} aria-hidden />
                      </a>
                    </>
                  )}
                </p>
              </div>
              {l.status === "closed" ? (
                <button type="button" className="link" disabled={pending} onClick={() => setStatus(l.id, "open")}>
                  <RotateCcw size={12} strokeWidth={1.5} aria-hidden /> Reopen
                </button>
              ) : (
                <button type="button" className="chip chip-btn" disabled={pending} onClick={() => setStatus(l.id, "closed")} aria-label={`Close ${l.title}`}>
                  <Check size={12} strokeWidth={1.5} aria-hidden /> Close
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <dialog ref={dlg} className="loop-dialog" onClose={() => setError(null)}>
        <form action={submit} className="loop-form">
          <h2 className="jstage-title">Add loop</h2>
          <label>Title<input name="title" required maxLength={120} placeholder="WhatsApp API automation" /></label>
          <label>Chat link (optional)<input name="chat_url" placeholder="https://claude.ai/chat/… or a Claude Code session id" /></label>
          <fieldset>
            <label><input type="radio" name="mode" value="summarise" defaultChecked /> Summarise the chat for me</label>
            <label><input type="radio" name="mode" value="write" /> I&apos;ll write it</label>
          </fieldset>
          <label>Note<textarea name="note" rows={3} /></label>
          <label>Remind me on<input type="date" name="remind_on" /></label>
          <label>Project
            <select name="project_id" defaultValue="">
              <option value="">None</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <div className="loop-actions">
            <button type="button" className="btn secondary" onClick={() => dlg.current?.close()}>Cancel</button>
            <button type="submit" className="btn" disabled={pending}>Add loop</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
