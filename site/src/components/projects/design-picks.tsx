"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { decidePick, setWantsAvoid } from "@/app/(app)/projects/actions";
import type { DesignPick, Project } from "@/lib/projects/store";

/** Pending design picks on a project card: Approve, or Reject with a reason that joins the avoid list. */
export function DesignPicks({ picks, onPicks, onProject }: { picks: DesignPick[]; onPicks: (p: DesignPick[]) => void; onProject: (patch: Partial<Project>) => void }) {
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const pending = picks.filter((p) => p.status === "pending");
  const approved = picks.filter((p) => p.status === "approved");
  if (pending.length === 0 && approved.length === 0) return null;

  async function decide(pick: DesignPick, status: "approved" | "rejected") {
    const r = await decidePick(pick.id, status, status === "rejected" ? reason : undefined);
    if (!r.ok) return setError(r.error);
    setError(null);
    setRejecting(null);
    onPicks(picks.map((p) => (p.id === pick.id ? { ...p, status } : p)));
    if (r.avoid) onProject({ design_avoid: r.avoid });
  }

  return (
    <div className="dpicks">
      {pending.length > 0 && (
        <>
          <p className="dpicks-label">Design picks · {pending.length} pending</p>
          <ul className="dpicks-list">
            {pending.map((p) => (
              <li key={p.id} className="dpick">
                <Link className="link dpick-title" href={`/r/${p.card_slug}`}>{p.title || p.card_slug}</Link>
                {p.reason && <span className="dpick-reason">{p.reason}</span>}
                {rejecting === p.id ? (
                  <form className="dpick-reject" onSubmit={(e) => { e.preventDefault(); void decide(p, "rejected"); }}>
                    <input className="input" value={reason} maxLength={200} autoFocus aria-label="Why not?" placeholder="Why not? (joins avoid)" onChange={(e) => setReason(e.target.value)} />
                    <button type="submit" className="btn secondary">Reject</button>
                    <button type="button" className="link" onClick={() => setRejecting(null)}>Cancel</button>
                  </form>
                ) : (
                  <div className="dpick-actions">
                    <button type="button" className="btn secondary" onClick={() => void decide(p, "approved")}>Approve</button>
                    <button type="button" className="link" onClick={() => { setRejecting(p.id); setReason(""); }}>Reject</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {approved.length > 0 && (
        <details className="dpicks-approved">
          <summary>{approved.length} approved {approved.length === 1 ? "pick" : "picks"}</summary>
          <ul className="dpicks-list">
            {approved.map((p) => (
              <li key={p.id}><Link className="link" href={`/r/${p.card_slug}`}>{p.title || p.card_slug}</Link></li>
            ))}
          </ul>
        </details>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

/** Edit a project's design wants / avoid: one item per line. */
export function WantsAvoidSheet({ project, open, onClose, onSaved }: { project: Project; open: boolean; onClose: () => void; onSaved: (patch: Partial<Project>) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [wants, setWants] = useState("");
  const [avoid, setAvoid] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      setWants(project.design_wants.join("\n"));
      setAvoid(project.design_avoid.join("\n"));
      setError(null);
      el.showModal();
    } else if (!open && el.open) el.close();
  }, [open, project.design_wants, project.design_avoid]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await setWantsAvoid(project.id, wants, avoid);
    if (!r.ok) return setError(r.error);
    onSaved({ design_wants: r.wants, design_avoid: r.avoid });
    dialog.current?.close();
  }

  return (
    <dialog ref={dialog} className="lightbox" aria-labelledby={`wa-${project.id}`} onClose={onClose} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
      <form className="lightbox-body" onSubmit={save}>
        <div className="send-head">
          <h2 id={`wa-${project.id}`}>{project.name}: design wants / avoid</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
        <p className="send-note">One item per line. /design-picks follows these and writes them into the repo&apos;s design/DESIGN.md.</p>
        <div className="field">
          <label htmlFor={`wants-${project.id}`}>Wants</label>
          <textarea id={`wants-${project.id}`} className="input wa-area" value={wants} onChange={(e) => setWants(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`avoid-${project.id}`}>Avoid</label>
          <textarea id={`avoid-${project.id}`} className="input wa-area" value={avoid} onChange={(e) => setAvoid(e.target.value)} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row send-actions">
          <button type="button" className="btn secondary" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className="btn">Save</button>
        </div>
      </form>
    </dialog>
  );
}
