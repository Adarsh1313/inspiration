"use client";

import { useEffect, useRef, useState } from "react";
import { Send, X } from "lucide-react";
import type { SendPayload } from "@/lib/wall/selection";

export type ProjectOption = { id: string; name: string };

type Props = {
  payload: SendPayload | null;
  projects: ProjectOption[];
  /** The project this group sent to before, or the one with the same name. */
  defaultProject?: string | null;
  onClose: () => void;
  onSend: (projectId: string | null, ask: string) => Promise<boolean>;
};

/** Pick a project and an optional ask, preview the notes, then queue a pending request. Nothing runs from here. */
export function SendSheet({ payload, projects, defaultProject = null, onClose, onSend }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [project, setProject] = useState("");
  const [ask, setAsk] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (payload && !el.open) {
      setAsk("");
      setProject(defaultProject ?? "");
      el.showModal();
    } else if (!payload && el.open) el.close();
  }, [payload]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    const ok = await onSend(project || null, ask.trim());
    setSending(false);
    if (ok) dialog.current?.close();
  }

  const count = payload?.notes.length ?? 0;
  const title = payload?.group_id ? `Group: ${payload.group_name || "Untitled"}` : count === 1 ? "1 note" : `${count} notes`;

  return (
    <dialog
      ref={dialog}
      className="lightbox send-sheet"
      aria-labelledby="send-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close() /* a click on the backdrop */}
    >
      <form className="lightbox-body" onSubmit={submit}>
        <div className="send-head">
          <h2 id="send-title">Send to Claude</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
        <p className="send-note">Queues a pending request. Nothing runs until you approve it in Projects.</p>

        <div className="field">
          <label htmlFor="send-project">Project</label>
          <select id="send-project" className="input" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="send-ask">Ask (optional)</label>
          <input id="send-ask" className="input" value={ask} maxLength={500} placeholder="What should Claude do with these?" onChange={(e) => setAsk(e.target.value)} />
        </div>

        <div className="field">
          <span className="send-label">{title}</span>
          <ul className="send-preview">
            {payload?.notes.map((n) => (
              <li key={n.id}>{n.text.trim() || <span className="send-empty">Empty note</span>}</li>
            ))}
          </ul>
        </div>

        <div className="row send-actions">
          <button type="button" className="btn secondary" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={sending || count === 0}>
            <Send size={14} strokeWidth={1.5} /> {sending ? "Sending…" : "Send"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
