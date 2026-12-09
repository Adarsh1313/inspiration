import Link from "next/link";
import { PageTools } from "@/components/page-tools";
import { nudgeNow, type Outreach } from "@/lib/outreach";
import { controlKeys } from "@/lib/shortcuts";
import { JOB_TABS, readPaused, type JobTabKey } from "@/lib/jobs/tabs";
import { serverClient } from "@/lib/supabase";

const DAY = 24 * 60 * 60 * 1000;

/** Jobs Home: call to action, shortcuts and How it works on the left; one tile per tab on the right. */
export async function JobsHome({ now, window }: { now: Date; window?: string | null }) {
  const db = await serverClient();
  const head = { count: "exact" as const, head: true };
  const [paused, fresh, pipeline, history, parked, companies, mail] = await Promise.all([
    readPaused(db).catch(() => [] as JobTabKey[]),
    db.from("job_postings").select("id", head).eq("triage", "new").is("parked", null),
    db.from("job_postings").select("id", head).eq("triage", "yes").in("stage", ["people", "ready", "drafted"]).is("parked", null),
    db.from("outreach_emails").select("id", head).eq("kind", "job"),
    db.from("job_postings").select("id", head).not("parked", "is", null),
    db.from("companies").select("id", head),
    db.from("outreach_emails").select("*").gte("sent_at", new Date(now.getTime() - 60 * DAY).toISOString()),
  ]);
  const nudges = nudgeNow(((mail.data ?? []) as Outreach[]).filter((e) => e.kind !== "general"), now).length;
  const counts: Record<JobTabKey, { n: number; note: string }> = {
    new: { n: fresh.count ?? 0, note: "roles to start or skip" },
    pipeline: { n: pipeline.count ?? 0, note: "roles in progress" },
    history: { n: history.count ?? 0, note: "emails sent" },
    email: { n: nudges, note: "need a follow-up" },
    filter: { n: parked.count ?? 0, note: "parked roles" },
    companies: { n: companies.count ?? 0, note: "in the book" },
  };
  const q = window ? `${window ? `&window=${window}` : ""}` : "";
  const newCount = paused.includes("new") ? 0 : counts.new.n;
  return (
    <div className="jhome">
      <div className="jhome-left">
        {newCount > 0 ? (
          <Link className="btn jhome-cta" href={`/jobs?tab=new${q}`}>Review {newCount} new {newCount === 1 ? "role" : "roles"}</Link>
        ) : (
          <Link className="btn secondary jhome-cta" href={`/jobs?tab=pipeline${q}`}>Open Pipeline</Link>
        )}
        <section aria-label="Shortcuts">
          <h2 className="dpicks-label">Shortcuts</h2>
          <dl className="ctl-keys">
            {[...controlKeys("jobs"), { keys: ["G", "E"], does: "Go to Cold email" }].map((s) => (
              <div key={s.does}>
                <dt>{s.keys.map((k) => <kbd key={k} className="key">{k}</kbd>)}</dt>
                <dd>{s.does}</dd>
              </div>
            ))}
          </dl>
        </section>
        <PageTools area="jobs" />
      </div>
      <ul className="jtiles" aria-label="Jobs tabs">
        {JOB_TABS.map((t) => {
          const off = paused.includes(t.key);
          return (
            <li key={t.key}>
              <Link className="jtile" href={`${t.href}${q ? `${t.href.includes("?") ? "" : "?"}${t.href.includes("?") ? q : q.slice(1)}` : ""}`} data-paused={off}>
                <span className="jtile-head"><span className="jtile-name">{t.label}</span><span className="chip jtile-state" data-paused={off}>{off ? "Paused" : "Working"}</span></span>
                <span className="jtile-count mono">{off ? "–" : counts[t.key].n}</span>
                <span className="hint">{off ? "Runs and counts are off" : counts[t.key].note}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
