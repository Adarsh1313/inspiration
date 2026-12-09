"use client";

import { useEffect, useState } from "react";
import { approveRequest, redraftRequest, rejectRequest, requestPrStates, saveDraft, setRequestProject } from "@/app/(app)/projects/actions";
import { issueFromRequest, requestText, type ClaudeRequest, type PrState } from "@/lib/projects/requests";
import type { Project } from "@/lib/projects/store";

/** Requests sent to Claude from Thoughts and day blocks. Approve creates the GitHub issue; nothing else runs here. */
export function ClaudeQueue({ initial, projects }: { initial: ClaudeRequest[]; projects: Project[] }) {
  const [requests, setRequests] = useState(initial);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [prs, setPrs] = useState<Record<string, { state: PrState; url: string | null }> | null>(null);

  const pending = requests.filter((r) => r.status === "pending" || r.status === "drafting" || r.status === "drafted");
  const approved = requests.filter((r) => r.status === "approved" || r.status === "done");
  const active = projects.filter((p) => !p.archived_at);
  const repoOf = (id: string | null) => projects.find((p) => p.id === id)?.repo ?? null;
  const nameOf = (id: string | null) => projects.find((p) => p.id === id)?.name ?? "No project";

  useEffect(() => {
    if (prs) return;
    const items = approved.flatMap((r) => (r.issue_number && repoOf(r.project_id) ? [{ id: r.id, repo: repoOf(r.project_id)!, issue: r.issue_number }] : []));
    void requestPrStates(items).then(setPrs);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  const rows = [...pending, ...approved];
  const review = pending.find((r) => r.id === reviewId) ?? null;
  const stateOf = (r: ClaudeRequest): { label: string; tone?: string } => {
    if (r.status === "drafted") return { label: "Needs approval", tone: "warn" };
    if (r.status === "pending") return { label: "Waiting for draft" };
    if (r.status === "drafting") return { label: "Drafting" };
    const pr = prs?.[r.id];
    if (pr?.state === "merged") return { label: "Merged", tone: "ok" };
    if (pr?.state === "open") return { label: "PR open", tone: "ok" };
    if (r.sent_at) return r.session_url ? { label: "Running", tone: "run" } : { label: "Queued", tone: "run" };
    return { label: "To-do" };
  };

  return (
    <section className="cqueue" aria-label="Claude queue">
      <div className="cqueue-head">
        <h2 className="cqueue-title">Claude queue · {rows.length}</h2>
        <span className="hint">Make issue: Claude Haiku drafts it, you approve, then send it to Claude from the project.</span>
      </div>
      {rows.length === 0 ? <p className="hint">Nothing with Claude.</p> : (
      <div className="cq-grid" role="table" aria-label="Claude queue">
        <div className="cq-row cq-head" role="row"><span>Project</span><span>Issue</span><span>Title</span><span>State</span><span /></div>
        {rows.map((r) => {
          const st = stateOf(r);
          const pr = prs?.[r.id];
          return (
            <div key={r.id} className="cq-row" role="row">
              <b>{nameOf(r.project_id)}</b>
              <span className="mono">{r.issue_number ? `#${r.issue_number}` : "draft"}</span>
              <span className="cq-title">{issueFromRequest(r, "").title}</span>
              <span className="chip" data-tone={st.tone}>{st.label}</span>
              <span className="cq-act">
                {(r.status === "drafted" || r.status === "pending" || r.status === "drafting") && <button type="button" className="btn bar-btn" onClick={() => setReviewId(r.id)}>Review</button>}
                {r.session_url ? <a className="link" href={r.session_url} target="_blank" rel="noopener noreferrer">Open session</a> : pr?.url ? <a className="link" href={pr.url} target="_blank" rel="noopener noreferrer">PR ↗</a> : r.issue_url ? <a className="link" href={r.issue_url} target="_blank" rel="noopener noreferrer">Issue ↗</a> : null}
              </span>
            </div>
          );
        })}
      </div>
      )}
      {review && (
        <aside className="cq-drawer" role="dialog" aria-label="Review the draft">
          <header className="cqueue-head">
            <h3 className="cqueue-title">Review</h3>
            <button type="button" className="link" onClick={() => setReviewId(null)}>Close</button>
          </header>
          <div className="creq-meta">
            <span className="chip">{review.source === "thoughts" ? "Thoughts" : "Day block"}</span>
            <select className="input creq-project" value={review.project_id ?? ""} aria-label="Project" onChange={(e) => void move(review, e.target.value)}>
              <option value="">No project</option>
              {active.map((p) => (<option key={p.id} value={p.id}>{p.name}{p.repo ? "" : " (no repo)"}</option>))}
            </select>
          </div>
          {review.status === "drafted" ? (
            <>
              <input className="input creq-draft-title" aria-label="Issue title" value={review.draft_title ?? ""} onChange={(e) => patch(review.id, { draft_title: e.target.value })} onBlur={() => void persistDraft(review)} />
              <textarea className="input creq-draft-body mono" aria-label="Issue body" rows={14} value={review.draft_body ?? ""} onChange={(e) => patch(review.id, { draft_body: e.target.value })} onBlur={() => void persistDraft(review)} />
            </>
          ) : (
            <>
              <p className="creq-title">{issueFromRequest(review, "").title}</p>
              <p className="creq-text">{requestText(review)}</p>
              <p className="hint" role="status">{review.status === "drafting" ? "Claude is drafting the issue…" : review.draft_error ? `Draft stopped: ${review.draft_error}` : "Waiting for a draft (laptop within a minute, or the 12 am routine)."}</p>
            </>
          )}
          <div className="creq-actions">
            <button type="button" className="btn" disabled={busy === review.id || review.status === "drafting"} onClick={() => void approve(review).then(() => setReviewId(null))}>
              {busy === review.id ? "Creating issue…" : review.status === "drafted" ? "Approve draft" : "Approve as written"}
            </button>
            {(review.status === "drafted" || review.draft_error) && <button type="button" className="link" disabled={busy === review.id} onClick={() => void redraft(review)}>Draft again</button>}
            <button type="button" className="link" disabled={busy === review.id} onClick={() => void reject(review).then(() => setReviewId(null))}>Reject</button>
          </div>
          {errors[review.id] && <p className="error" role="alert">{errors[review.id]}</p>}
        </aside>
      )}
    </section>
  );
}
