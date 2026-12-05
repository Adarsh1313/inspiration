import { ArchiveButton } from "@/components/jobs/archive-button";
import { NudgeButton } from "@/components/jobs/nudge-button";
import { Suggestion } from "@/components/jobs/suggestion";
import { openSuggestion } from "@/lib/reply-suggest";
import { addBusinessDays } from "@/lib/business-days";
import { formatDate } from "@/lib/format";
import { NUDGE1_DAYS, NUDGE2_DAYS, bucketOf, gmailUrl, nudgeDue, statusLabel, type Outreach } from "@/lib/outreach";

const short = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null);

/** Sent → Opened → Nudge 1 → Nudge 2 → Reply. A step not done yet shows when it falls due, or a dash. */
function Timeline({ e }: { e: Outreach }) {
  const steps: { label: string; at: string | null; note?: string | null }[] = [
    { label: "Sent", at: short(e.sent_at) },
    { label: "Opened", at: short(e.first_open_at), note: e.opens > 1 ? `${e.opens} opens` : null },
    { label: "Nudge 1", at: short(e.nudge1_at), note: e.nudge1_at ? null : e.reply_at ? null : `due ${short(addBusinessDays(e.sent_at, NUDGE1_DAYS).toISOString())}` },
    { label: "Nudge 2", at: short(e.nudge2_at), note: e.nudge2_at || e.reply_at ? null : `due ${short(addBusinessDays(e.sent_at, NUDGE2_DAYS).toISOString())}` },
    { label: "Reply", at: short(e.reply_at), note: e.reply_snippet },
  ];
  return (
    <ol className="otl" aria-label="Timeline">
      {steps.map((s) => (
        <li key={s.label} className="otl-step" data-done={s.at ? true : undefined}>
          <span className="otl-label">{s.label}</span>
          <span className="mono">{s.at ?? "—"}</span>
          {s.note && <span className="otl-note">{s.note}</span>}
        </li>
      ))}
    </ol>
  );
}

/** One row shape for every bucket. The summary is the row; opening it shows the timeline and the actions. */
export function OutreachTable({ rows, roleOf, now }: { rows: Outreach[]; roleOf: Map<string, string>; now: Date }) {
  return (
    <div className="otable" role="table" aria-label="Cold emails">
      <div className="orow-head" role="row">
        <span role="columnheader">Person</span>
        <span role="columnheader">Company · role</span>
        <span role="columnheader">Subject</span>
        <span role="columnheader">Sent</span>
        <span role="columnheader">Opens</span>
        <span role="columnheader">Status</span>
      </div>
      {rows.map((e) => {
        const bucket = bucketOf(e, now);
        return (
          <details key={e.id} className="orow" role="row">
            <summary className="orow-sum">
              <span className="orow-person" role="cell"><strong>{e.recipient_name || e.recipient}</strong></span>
              <span className="orow-co" role="cell">{(e.job_id && roleOf.get(e.job_id)) || e.company || ""}</span>
              <span className="orow-subj" role="cell">{e.subject || "(no subject)"}</span>
              <span className="mono orow-sent" role="cell">{short(e.sent_at)}</span>
              <span className="mono orow-opens" role="cell">{e.opens} {e.opens === 1 ? "open" : "opens"}</span>
              <span role="cell"><span className="chip ostatus" data-bucket={bucket}>{statusLabel(e, now)}</span></span>
            </summary>
            <div className="orow-body">
              <Timeline e={e} />
              {openSuggestion(e) && <Suggestion id={e.id} suggestion={openSuggestion(e)!} reason={e.reply_suggestion_reason ?? null} />}
              <div className="orow-actions">
                <a className="btn secondary" href={gmailUrl(e)} target="_blank" rel="noreferrer">Gmail</a>
                <NudgeButton id={e.id} step={nudgeDue(e, now)} queued={e.nudge_status === "queued"} />
                <ArchiveButton id={e.id} archived={!!e.archived_at} />
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}

/** General: plain list, newest first, no buckets. */
export function GeneralList({ rows }: { rows: Outreach[] }) {
  return (
    <ul className="jlist">
      {rows.map((e) => (
        <li key={e.id} className="jrow">
          <div className="jrow-main">
            <p className="jrow-title"><strong>{e.recipient_name || e.recipient}</strong>{e.company && <span className="jmuted"> · {e.company}</span>}</p>
            <p className="jrow-note">{e.subject || "(no subject)"}</p>
            <p className="jrow-meta mono">sent {formatDate(e.sent_at)}{e.reply_at ? " · replied" : ""}</p>
          </div>
          <a className="btn secondary" href={gmailUrl(e)} target="_blank" rel="noreferrer">Open in Gmail</a>
        </li>
      ))}
    </ul>
  );
}
