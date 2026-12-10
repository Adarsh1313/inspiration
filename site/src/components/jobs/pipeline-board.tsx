import { AddPerson } from "@/components/jobs/add-person";
import { Logo } from "@/components/jobs/logo";
import { RowActions } from "@/components/jobs/row-actions";
import { AFTER_SEND_LABEL, type AfterSend, type RowSteps, type StepState, type Tier } from "@/lib/jobs/people";

export type PipelineRow = {
  id: string;
  role: string;
  company: string;
  companyId: string | null;
  domain: string | null;
  posting: string | null;
  gmail: string | null;
  hasTeardown: boolean;
  steps: RowSteps;
  status: AfterSend | null;
  suggestion?: React.ReactNode;
  people: { id: string; name: string; title: string | null; email: string | null; tier: Tier; draft: { status: string; teardown: boolean; gmail_url: string | null } | null }[];
};

const STEP_LABEL: [keyof RowSteps, string][] = [["people", "People"], ["teardown", "Teardown"], ["draft", "Draft"], ["sent", "Sent"]];
const STATE_WORD: Record<StepState, string> = { done: "done", running: "running", failed: "failed", todo: "not yet", na: "n.a." };
const TIER_LABEL: Record<Tier, string> = { founder: "Founder", manager: "Hiring manager", close: "Close to the role", hr: "HR" };

/** Pipeline: one row per started role. People → Teardown → Draft → Sent → status; open a row for its people and Add person. */
export function PipelineBoard({ rows }: { rows: PipelineRow[] }) {
  return (
    <ul className="plist">
      {rows.map((r) => (
        <li key={r.id} className="prow" data-row>
          <details>
            <summary className="prow-sum">
              <Logo name={r.company} domain={r.domain} />
              <span className="prow-title"><strong>{r.role}</strong>{r.company ? <span className="jmuted"> · {r.company}</span> : null}</span>
              <ol className="psteps" aria-label="Steps">
                {STEP_LABEL.map(([k, label]) => (
                  <li key={k} className="pstep" data-state={r.steps[k]} title={`${label}: ${STATE_WORD[r.steps[k]]}`}>
                    {label}<span className="visually-hidden">: {STATE_WORD[r.steps[k]]}</span>
                  </li>
                ))}
                <li className="pstep pstep-status" data-status={r.status ?? undefined}>{r.status ? AFTER_SEND_LABEL[r.status] : "Not sent"}</li>
              </ol>
            </summary>
            <div className="prow-body">
              <p className="prow-links">
                {r.posting && <a className="link" href={r.posting} target="_blank" rel="noopener noreferrer">Posting</a>}
                {r.hasTeardown && r.companyId && <a className="link" href={`/jobs/teardown/${r.companyId}`}>Teardown</a>}
                {r.gmail && <a className="link" href={r.gmail} target="_blank" rel="noreferrer">Gmail</a>}
                <RowActions id={r.id} acts={["park", "archive", "delete"]} />
              </p>
              {r.suggestion}
              {r.people.length === 0 ? (
                <p className="hint">{r.steps.people === "running" ? "Finding people…" : "Nobody found yet. Add someone and their draft starts at once."}</p>
              ) : (
                <ul className="ppeople">
                  {r.people.map((p) => (
                    <li key={p.id}>
                      <span className="chip">{TIER_LABEL[p.tier]}</span> <strong>{p.name || p.email}</strong>
                      {p.title && <span className="jmuted"> · {p.title}</span>}
                      <span className="mono jmuted"> · {p.draft ? (p.draft.status === "sent" ? "sent" : "draft saved") : "no draft yet"}{p.draft?.teardown ? " · teardown attached" : ""}</span>
                      {p.draft?.gmail_url && <> · <a className="link" href={p.draft.gmail_url} target="_blank" rel="noreferrer">Open draft</a></>}
                    </li>
                  ))}
                </ul>
              )}
              {r.people.length < 3 && <AddPerson jobId={r.id} />}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
