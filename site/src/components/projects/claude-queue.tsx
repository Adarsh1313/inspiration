"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { approveRequest, redraftRequest, rejectRequest, requestPrStates, saveDraft, setRequestProject } from "@/app/(app)/projects/actions";
import { issueFromRequest, requestText, type ClaudeRequest, type PrState } from "@/lib/projects/requests";
import type { Project } from "@/lib/projects/store";

const PR_LABEL: Record<PrState, string> = { none: "No PR yet", open: "PR open", merged: "Merged", closed: "PR closed" };

/** Requests sent to Claude from Thoughts and day blocks. Approve creates the GitHub issue; nothing else runs here. */
export function ClaudeQueue({ initial, projects }: { initial: ClaudeRequest[]; projects: Project[] }) {
  const [requests, setRequests] = useState(initial);
  const [tab, setTab] = useState<"pending" | "approved">("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [prs, setPrs] = useState<Record<string, { state: PrState; url: string | null }> | null>(null);

  const pending = requests.filter((r) => r.status === "pending" || r.status === "drafting" || r.status === "drafted");
  const approved = requests.filter((r) => r.status === "approved" || r.status === "done");
  const active = projects.filter((p) => !p.archived_at);
  const repoOf = (id: string | null) => projects.find((p) => p.id === id)?.repo ?? null;
  const nameOf = (id: string | null) => projects.find((p) => p.id === id)?.name ?? "No project";

  useEffect(() => {
    if (tab !== "approved" || prs) return;
    const items = approved.flatMap((r) => (r.issue_number && repoOf(r.project_id) ? [{ id: r.id, repo: repoOf(r.project_id)!, issue: r.issue_number }] : []));
    void requestPrStates(items).then(setPrs);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  if (pending.length === 0 && approved.length === 0) return null;

  const patch = (id: string, changes: Partial<ClaudeRequest>) => setRequests((all) => all.map((r) => (r.id === id ? { ...r, ...changes } : r)));
  const fail = (id: string, error?: string) => setErrors((e) => ({ ...e, [id]: error ?? "" }));

  async function approve(r: ClaudeRequest) {
    setBusy(r.id);
    const res = await approveRequest(r.id, r.project_id);
    setBusy(null);
    if (!res.ok) return fail(r.id, res.error);
    fail(r.id);
    patch(r.id, { status: "approved", issue_url: res.issue_url ?? null, issue_number: res.issue_number ?? null });
  }

  async function reject(r: ClaudeRequest) {
    setBusy(r.id);
    const res = await rejectRequest(r.id);
    setBusy(null);
    if (!res.ok) return fail(r.id, res.error);
    setRequests((all) => all.filter((x) => x.id !== r.id));
  }

  async function redraft(r: ClaudeRequest) {
    setBusy(r.id);
    const res = await redraftRequest(r.id);
    setBusy(null);
    if (!res.ok) return fail(r.id, res.error);
    fail(r.id);
    patch(r.id, { status: "pending", draft_title: null, draft_body: null, draft_error: null });
  }

  async function persistDraft(r: ClaudeRequest) {
    if (!r.draft_title || !r.draft_body) return;
    const res = await saveDraft(r.id, r.draft_title, r.draft_body);
    if (!res.ok) fail(r.id, res.error);
  }

  async function move(r: ClaudeRequest, projectId: string) {
    const id = projectId || null;
    patch(r.id, { project_id: id });
    const res = await setRequestProject(r.id, id);
    if (!res.ok) fail(r.id, res.error);
  }

  return (
    <section className="cqueue" aria-label="Claude queue">
      <div className="cqueue-head">
        <h2 className="cqueue-title">Claude queue</h2>
        <div className="filter-row" role="group" aria-label="Show">
          <button type="button" className="chip chip-btn chip-idle" aria-pressed={tab === "pending"} onClick={() => setTab("pending")}>
            Pending <span className="mono">{pending.length}</span>
          </button>
          <button type="button" className="chip chip-btn chip-idle" aria-pressed={tab === "approved"} onClick={() => setTab("approved")}>
            Approved <span className="mono">{approved.length}</span>
          </button>
        </div>
      </div>
      <p className="hint">Make issue: Claude Haiku drafts it, you approve, and it becomes a GitHub issue labelled hub-agent. A nightly routine opens a PR for it and never merges.</p>

      {tab === "pending" && (
        pending.length === 0 ? <p className="hint">Nothing waiting.</p> : (
          <ul className="cqueue-list">
            {pending.map((r) => {
              const text = requestText(r);
              return (
                <li key={r.id} className="creq">
                  <div className="creq-meta">
                    <span className="chip">{r.source === "thoughts" ? "Thoughts" : "Day block"}</span>
                    {r.session_url && <a className="link" href={r.session_url} target="_blank" rel="noopener noreferrer">Chat</a>}
                    <select className="input creq-project" value={r.project_id ?? ""} aria-label="Project" onChange={(e) => void move(r, e.target.value)}>
                      <option value="">No project</option>
                      {active.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}{p.repo ? "" : " (no repo)"}</option>
                      ))}
                    </select>
                  </div>
                  {r.status === "drafted" ? (
                    <>
                      <input className="input creq-draft-title" aria-label="Issue title" value={r.draft_title ?? ""} onChange={(e) => patch(r.id, { draft_title: e.target.value })} onBlur={() => void persistDraft(r)} />
                      <textarea className="input creq-draft-body mono" aria-label="Issue body" rows={10} value={r.draft_body ?? ""} onChange={(e) => patch(r.id, { draft_body: e.target.value })} onBlur={() => void persistDraft(r)} />
                    </>
                  ) : (
                    <>
                      <p className="creq-title">{issueFromRequest(r, "").title}</p>
                      <p className="creq-text">{text.length > 400 ? `${text.slice(0, 400)}…` : text}</p>
                      <p className="hint" role="status">{r.status === "drafting" ? "Claude is drafting the issue…" : r.draft_error ? `Draft stopped: ${r.draft_error}` : "Waiting for a draft (laptop within a minute, or the 12 am routine)."}</p>
                    </>
                  )}
                  <div className="creq-actions">
                    <button type="button" className="btn" disabled={busy === r.id || r.status === "drafting"} onClick={() => void approve(r)}>
                      {busy === r.id ? "Creating issue…" : r.status === "drafted" ? "Approve draft" : "Approve as written"}
                    </button>
                    {(r.status === "drafted" || r.draft_error) && <button type="button" className="link" disabled={busy === r.id} onClick={() => void redraft(r)}>Draft again</button>}
                    <button type="button" className="link" disabled={busy === r.id} onClick={() => void reject(r)}>Reject</button>
                  </div>
                  {errors[r.id] && <p className="error" role="alert">{errors[r.id]}</p>}
                </li>
              );
            })}
          </ul>
        )
      )}

      {tab === "approved" && (
        approved.length === 0 ? <p className="hint">Nothing approved yet.</p> : (
          <ul className="cqueue-list">
            {approved.map((r) => {
              const pr = prs?.[r.id];
              return (
                <li key={r.id} className="creq creq-done">
                  <span className="creq-project-name">{nameOf(r.project_id)}</span>
                  <p className="creq-title">{issueFromRequest(r, "").title}</p>
                  <div className="creq-links">
                    {r.issue_url && (
                      <a className="link mono" href={r.issue_url} target="_blank" rel="noopener noreferrer">
                        #{r.issue_number} <ExternalLink size={12} strokeWidth={1.5} aria-hidden />
                      </a>
                    )}
                    {r.session_url && <a className="link" href={r.session_url} target="_blank" rel="noopener noreferrer">Chat</a>}
                    {pr?.url ? (
                      <a className="link" data-state={pr.state} href={pr.url} target="_blank" rel="noopener noreferrer">{PR_LABEL[pr.state]}</a>
                    ) : (
                      <span className="hint creq-pr">{prs ? PR_LABEL[pr?.state ?? "none"] : "Checking…"}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )
      )}
    </section>
  );
}
