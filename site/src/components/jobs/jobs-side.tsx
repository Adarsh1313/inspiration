import Link from "next/link";
import { RunButton } from "@/components/command/run-button";
import { SectionHeading } from "@/components/ui/section-heading";
import { ago } from "@/lib/format";
import { cumulativeFunnel, FUNNEL_WINDOWS, type FunnelWindow } from "@/lib/jobs/funnel";
import { readCumulative } from "@/lib/jobs/store";
import { serverClient } from "@/lib/supabase";

/** Side pane: the funnel as one thin stacked bar with counts, then the last fetch and Fetch now. */
export async function JobsSide({ tab, window }: { tab: string; window: FunnelWindow }) {
  const db = await serverClient();
  const now = new Date();
  const [cum, lastFetch] = await Promise.all([
    readCumulative(db).catch(() => null),
    db.from("run_requests").select("status,created_at,finished_at").eq("kind", "fetch-jobs").order("created_at", { ascending: false }).limit(1),
  ]);
  const steps = cum ? cumulativeFunnel(cum, window, now) : null;
  const r = lastFetch.data?.[0];
  const last = !r ? "Never fetched" : r.status === "queued" || r.status === "running" ? `${r.status === "queued" ? "Queued" : "Running"} ${ago(r.created_at, now)}` : `${r.status === "failed" ? "Fetch failed" : "Fetched"} ${ago(r.finished_at ?? r.created_at, now)}`;
  return (
    <section className="pane" aria-label="Funnel">
      <SectionHeading title="Funnel">
        <div className="chips-row" role="group" aria-label="Range">
          {FUNNEL_WINDOWS.map((w) => (
            <Link key={w} href={`/jobs?tab=${tab}&window=${w}`} scroll={false} className={`chip chip-btn${w === window ? "" : " chip-idle"}`} aria-current={w === window ? "true" : undefined}>{w === "all" ? "All" : `${w}D`}</Link>
          ))}
        </div>
      </SectionHeading>
      {steps ? (
        <>
          <div className="fbar" aria-hidden>
            {steps.map((s) => s.count > 0 && <span key={s.key} data-step={s.key} style={{ flexGrow: s.count }} />)}
          </div>
          <dl className="fbar-key">
            {steps.map((s) => (
              <div key={s.key} data-step={s.key}>
                <dt>{s.label}</dt>
                <dd className="mono">{s.count}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="hint">Could not load the funnel.</p>
      )}
      <RunButton kind="fetch-jobs" label="Fetch now" last={last} />
    </section>
  );
}
