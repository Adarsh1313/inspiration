"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { requestPrStates, sendBlockToClaude, sendRequestsToClaude } from "@/app/(app)/projects/actions";
import { issueFromRequest, type ClaudeRequest, type PrState } from "@/lib/projects/requests";
import type { Project } from "@/lib/projects/store";

type Filter = "all" | "pending" | "todo" | "claude" | "done";
export type Pr = { state: PrState; url: string | null };

/** Which section a request belongs to. Pending = no issue yet; To-do = issue made; With Claude = sent; Done = PR merged or closed. */
export function sectionOf(r: ClaudeRequest, pr: Pr | undefined): "pending" | "todo" | "claude" | "done" {
  if (r.status === "pending" || r.status === "drafting" || r.status === "drafted") return "pending";
  if (r.status === "done" || pr?.state === "merged" || pr?.state === "closed") return "done";
  return r.sent_at ? "claude" : "todo";
}

const PENDING_STATE: Record<string, string> = { pending: "Waiting for a draft", drafting: "Claude is drafting", drafted: "Needs approval" };

/** Pending ideas, To-do, With Claude and Done for one project, one line per item. */
export function ProjectPanel({ project, requests, ideas }: { project: Project; requests: ClaudeRequest[]; ideas: React.ReactNode }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [prs, setPrs] = useState<Record<string, Pr>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mine = requests.filter((r) => r.project_id === project.id);
  const approvedKey = mine.filter((r) => r.issue_number).map((r) => r.id).join();
  useEffect(() => {
    if (!project.repo) return;
    const items = mine.filter((r) => r.issue_number).map((r) => ({ id: r.id, repo: project.repo!, issue: r.issue_number! }));
    if (items.length) void requestPrStates(items).then(setPrs);
  }, [approvedKey, project.repo]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = mine.map((r) => ({ r, section: sectionOf(r, prs[r.id]), pr: prs[r.id] }));
  const by = (s: string) => rows.filter((x) => x.section === s);
  const pending = by("pending"), todo = by("todo"), claude = by("claude"), done = by("done");
  const show = (s: Filter) => filter === "all" || filter === s;
  const title = (r: ClaudeRequest) => issueFromRequest(r, "").title;
  const chips: [Filter, string, number][] = [["all", "All", 0], ["pending", "Pending", pending.length], ["todo", "To-do", todo.length], ["claude", "With Claude", claude.length], ["done", "Done", done.length]];

  async function send() {
    setBusy(true);
    const res = await sendRequestsToClaude(picked);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setError(null);
    setPicked([]);
    router.refresh();
  }

  return (
    <div className="ppanel">
      <nav className="ppanel-filter" aria-label="Filter">
        {chips.map(([k, label, n]) => (
          <button key={k} type="button" className={filter === k ? "chip chip-btn" : "chip chip-btn chip-idle"} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {label}{k !== "all" && <> · <span className="mono">{n}</span></>}
          </button>
        ))}
      </nav>
      <div className="ppanel-box">
        {show("pending") && (
          <section aria-label="Pending ideas">
            <header className="psec"><h3>Pending ideas</h3><span className="hint">type freely</span></header>
            <div className="prow prow-ideas">{ideas}</div>
            {pending.map(({ r }) => (
              <div key={r.id} className="prow">
                <span className="prow-title">{title(r)}</span>
                <span className="chip chip-muted">{PENDING_STATE[r.status]}</span>
                {r.status === "drafted" && <span className="hint">Review in the Claude queue</span>}
              </div>
            ))}
          </section>
        )}
        {show("todo") && (
          <section aria-label="To-do">
            <header className="psec psec-todo">
              <h3>To-do · {todo.length}</h3>
              <span className="psec-act">
                {picked.length > 0 && <span className="hint">{picked.length} selected</span>}
                <button type="button" className="btn bar-btn" disabled={picked.length === 0 || busy} onClick={() => void send()}>{busy ? "Sending…" : picked.length ? `Send ${picked.length} to Claude` : "Send to Claude"}</button>
              </span>
            </header>
            {todo.length === 0 && <p className="prow hint">Approved issues wait here until you send them.</p>}
            {todo.map(({ r }, i) => (
              <div key={r.id} className="prow">
                <input type="checkbox" checked={picked.includes(r.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))} aria-label={`Select ${title(r)}`} />
                <span className="pnum mono">{i + 1}</span>
                {r.issue_url ? <a className="link mono" href={r.issue_url} target="_blank" rel="noopener noreferrer">#{r.issue_number}</a> : <span className="mono">draft</span>}
                <span className="prow-title">{title(r)}</span>
              </div>
            ))}
            {error && <p className="error prow" role="alert">{error}</p>}
          </section>
        )}
        {show("claude") && claude.length > 0 && (
          <section aria-label="With Claude">
            <header className="psec"><h3>With Claude · {claude.length}</h3></header>
            {claude.map(({ r, pr }) => (
              <div key={r.id} className="prow">
                {r.issue_url && <a className="link mono" href={r.issue_url} target="_blank" rel="noopener noreferrer">#{r.issue_number}</a>}
                <span className="prow-title">{title(r)}</span>
                <span className="chip">{pr?.state === "open" ? "PR open" : "With Claude"}</span>
                {r.session_url && <a className="link" href={r.session_url} target="_blank" rel="noopener noreferrer">Session <ExternalLink size={12} strokeWidth={1.5} aria-hidden /></a>}
                {pr?.url && <a className="link" href={pr.url} target="_blank" rel="noopener noreferrer">PR</a>}
              </div>
            ))}
          </section>
        )}
        {show("done") && (
          <section aria-label="Done">
            <header className="psec psec-done"><h3>Done · {done.length}</h3><span className="hint">PR and the chat that made it</span></header>
            {done.length === 0 && <p className="prow hint">Nothing finished yet.</p>}
            {done.map(({ r, pr }) => (
              <div key={r.id} className="prow prow-done">
                <span className="prow-title">{r.issue_number ? `#${r.issue_number} ` : ""}{title(r)}</span>
                {pr?.url && <a className="link" href={pr.url} target="_blank" rel="noopener noreferrer">PR ↗</a>}
                {r.session_url && <a className="link" href={r.session_url} target="_blank" rel="noopener noreferrer">Chat ↗</a>}
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
