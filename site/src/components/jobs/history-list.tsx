import { Logo } from "@/components/jobs/logo";
import { bucketOf, gmailUrl, nudgeDue, type Outreach } from "@/lib/outreach";

export type HistoryItem = { e: Outreach; role: string | null; domain: string | null; posting: string | null; teardownCompanyId: string | null; outcome: "interview" | "rejected" | null };

const short = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null);

/** One row per cold email: Sent → Nudge 1 → Nudge 2 → reply status. A due nudge is highlighted. */
export function HistoryList({ items, now }: { items: HistoryItem[]; now: Date }) {
  return (
    <ul className="plist">
      {items.map(({ e, role, domain, posting, teardownCompanyId, outcome }) => {
        const rejected = outcome === "rejected" || (e.reply_suggestion === "rejected" && e.reply_suggestion_state !== "dismissed");
        const due = !rejected && bucketOf(e, now) === "nudgeNow" ? nudgeDue(e, now) : 0;
        const reply = outcome === "interview" ? "Interview" : rejected ? "Rejected" : e.reply_at ? "Replied" : bucketOf(e, now) === "quiet" ? "Gone quiet" : "No reply";
        return (
          <li key={e.id} className="prow hrow" data-row data-due={due || undefined} data-rejected={rejected || undefined}>
            <div className="prow-sum hrow-sum">
              <Logo name={e.company ?? e.recipient} domain={domain} />
              <span className="prow-title">
                <strong>{e.recipient_name || e.recipient}</strong>
                {(e.company || role) && <span className="jmuted"> · {[e.company, role].filter(Boolean).join(" · ")}</span>}
              </span>
              <ol className="psteps" aria-label="Steps">
                <li className="pstep" data-state="done">Sent <span className="mono">{short(e.sent_at)}</span></li>
                <li className="pstep" data-state={e.nudge1_at ? "done" : due === 1 ? "running" : "todo"}>Nudge 1{due === 1 ? " due" : ""}</li>
                <li className="pstep" data-state={e.nudge2_at ? "done" : due === 2 ? "running" : "todo"}>Nudge 2{due === 2 ? " due" : ""}</li>
                <li className="pstep pstep-status" data-status={rejected ? "rejected" : (outcome ?? (e.reply_at ? "replied" : undefined))}>{reply}</li>
              </ol>
              <span className="hrow-links">
                <a className="link" href={gmailUrl(e)} target="_blank" rel="noreferrer">Gmail</a>
                {posting && <a className="link" href={posting} target="_blank" rel="noopener noreferrer">Posting</a>}
                {teardownCompanyId && <a className="link" href={`/jobs/teardown/${teardownCompanyId}`}>Teardown</a>}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
