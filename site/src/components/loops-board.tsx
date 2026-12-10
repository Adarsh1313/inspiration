"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, ExternalLink, Plus, RotateCcw } from "lucide-react";
import { addLoop, setLoopStatus } from "@/app/(app)/loops/actions";
import { groupLoops, type Loop } from "@/lib/loops/loops";
import { HowLanes } from "@/components/page-home";
import { TipCarousel } from "@/components/tip-carousel";
import { formatDate } from "@/lib/format";

const DAY = 24 * 60 * 60 * 1000;

export function LoopsBoard({ loops, projects, banner, nowIso, sync }: { loops: Loop[]; projects: { id: string; name: string }[]; banner: string; nowIso: string; sync: ReactNode }) {
  const now = new Date(nowIso);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const today = nowIso.slice(0, 10);

  const [undo, setUndo] = useState<{ id: string; title: string } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);
  const setStatus = (id: string, s: "open" | "closed", title = "") =>
    start(async () => {
      const r = await setLoopStatus(id, s);
      if (r.ok) {
        setUndo(s === "closed" ? { id, title } : null);
        router.refresh();
      } else setError(r.error);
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

  const groups = groupLoops(loops.filter((l) => l.status !== "closed" || (l.closed_at && now.getTime() - new Date(l.closed_at).getTime() <= 30 * DAY)));
  const waiting = groups.reduce((n, g) => n + g.waiting.length, 0);
  const due = loops.filter((l) => l.status !== "closed" && l.remind_on != null && l.remind_on <= today).length;

  const row = (l: Loop) => (
    <li key={l.id} className="jrow loop-card" data-closed={l.status === "closed"}>
      <div className="jrow-main">
        <p className="jrow-title">
          <strong>{l.title}</strong>
          {l.tag && <span className="chip">{l.tag}</span>}
          {l.remind_on && <span className={l.remind_on <= today && l.status !== "closed" ? "chip chip-danger" : "chip chip-muted"}>{formatDate(l.remind_on)}</span>}
          <span className="mono jrow-meta loop-date">{l.last_session_at ? formatDate(l.last_session_at) : "Added by me"}</span>
        </p>
        {l.summary_state === "queued" ? <p className="jrow-note hint">Summary queued.</p> : l.left_text && <p className="jrow-note loop-left">{l.left_text}</p>}
      </div>
      <div className="jrow-actions">
        {l.chat_url && (
          <a className="icon-btn" href={l.chat_url} target="_blank" rel="noopener noreferrer" aria-label="Open chat" title="Open chat"><ExternalLink size={16} strokeWidth={1.5} aria-hidden /></a>
        )}
        {l.status === "closed" ? (
          <button type="button" className="icon-btn" disabled={pending} onClick={() => setStatus(l.id, "open")} aria-label={`Reopen ${l.title}`} title="Reopen"><RotateCcw size={16} strokeWidth={1.5} aria-hidden /></button>
        ) : (
          <button type="button" className="icon-btn" disabled={pending} onClick={() => setStatus(l.id, "closed", l.title)} aria-label={`Close ${l.title}`} title="Close"><Check size={16} strokeWidth={1.5} aria-hidden /></button>
        )}
      </div>
    </li>
  );

  return (
    <>
      <div className="loops-bar">
        <p className="mono loops-stats">
          <span>{waiting} waiting</span> · <span>{groups.filter((g) => g.waiting.length).length} projects</span>
          {due > 0 && <> · <Link className="loops-due" href="/today#long-view">{due} due</Link></>}
        </p>
        <div className="loops-bar-actions">
          {sync}
          <button type="button" className="btn" onClick={() => dlg.current?.showModal()}><Plus size={16} strokeWidth={1.5} aria-hidden /> Add loop</button>
        </div>
      </div>
      {banner && <p className="hint loop-yesterday"><span className="visually-hidden">Yesterday: </span>{banner}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {groups.length === 0 ? (
        <div className="placeholder">{loops.length ? "Nothing waiting. Every loop is closed." : "No loops yet. They appear after the nightly run."}</div>
      ) : (
        <ul className="lgroups">
          {groups.map((g, i) => (
            <li key={g.key}>
              <details className="lgroup" open={i === 0}>
                <summary>
                  <ChevronRight className="lgroup-chev" size={16} strokeWidth={1.5} aria-hidden />
                  <span className="lgroup-name">{g.label}</span>
                  <span className="mono lgroup-count">{g.waiting.length} waiting</span>
                  <span className="lgroup-lead">{g.lead}</span>
                </summary>
                {g.waiting.length > 0 && <ul className="jlist">{g.waiting.map(row)}</ul>}
                {g.older.length > 0 && (
                  <details className="lgroup-older">
                    <summary className="mono">Older · {g.older.length}</summary>
                    <ul className="jlist">{g.older.map(row)}</ul>
                  </details>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
      <div className="loops-foot">
        <TipCarousel area="loops" />
        <HowLanes page="loops" />
      </div>
      {undo && (
        <div className="undo-bar" role="status">
          <span>Closed {undo.title}</span>
          <button type="button" className="link" disabled={pending} onClick={() => setStatus(undo.id, "open")}>Undo</button>
        </div>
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
