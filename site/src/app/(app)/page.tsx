import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { RunButton } from "@/components/command/run-button";
import { readCommandCenter, type CommandCenter } from "@/lib/command-center";
import { CONTROL_AREAS, CONTROL_KINDS, lastRuns } from "@/lib/controls";
import { formatDate } from "@/lib/format";
import HOW from "@/lib/how-it-works.json";
import { controlKeys } from "@/lib/shortcuts";
import { serverClient } from "@/lib/supabase";
import { readWeek } from "@/lib/week";
import { WeekStrip } from "@/components/command/week-strip";

export default async function CommandCenterPage() {
  const now = new Date();
  const db = await serverClient();
  const [cc, week, runs, portals] = await Promise.all([
    readCommandCenter(db, now).catch(() => null),
    readWeek(db, now).catch(() => null),
    db.from("run_requests").select("kind,status,created_at,finished_at").in("kind", Object.keys(CONTROL_KINDS)).order("created_at", { ascending: false }).limit(200),
    db.from("source_runs").select("created_at").order("created_at", { ascending: false }).limit(1),
  ]);
  // The nightly portal fetch writes source_runs without a run request, so it counts as the last Fetch jobs run.
  const fetched = portals.data?.[0]?.created_at as string | undefined;
  const runRows = [...(runs.data ?? []), ...(fetched ? [{ kind: "fetch-jobs", status: "done", created_at: fetched, finished_at: fetched }] : [])]
    .sort((x, y) => (y.finished_at ?? y.created_at).localeCompare(x.finished_at ?? x.created_at));
  if (!cc) return (<><PageHeader title="Command center" lede="What needs you, and what is running on its own." /><p className="error" role="alert">Could not load. Refresh in a moment.</p></>);
  return (
    <>
      <PageHeader title="Command center" lede="What needs you, and what is running on its own." />
      <Scoreboard cc={cc} />
      {week && <WeekStrip days={week} />}
      <Health cc={cc} />
      <div className="cc-cols">
        <Controls last={lastRuns(runRows)} />
        <HowItWorks />
      </div>
    </>
  );
}

function Scoreboard({ cc }: { cc: CommandCenter }) {
  const s = cc.scoreboard;
  return (
    <p className="cc-score" aria-label="This week">
      <span className="cc-score-label">This week</span>
      <b>{s.approved}</b> roles approved <i aria-hidden>·</i> <b>{s.sent}</b> emails sent <i aria-hidden>·</i> <b>{s.replies}</b> replies
    </p>
  );
}

function Health({ cc }: { cc: CommandCenter }) {
  return (
    <ul className="cc-health" aria-label="System health">
      {cc.health.map((h) => (
        <li key={h.id} data-ok={h.ok}>
          <span className="cc-dot" aria-hidden />
          <span className="cc-health-label">{h.label}</span>
          <span className="cc-health-detail">{h.detail}</span>
          {h.cta && <Link className="cc-cta" href={h.cta.href}>{h.cta.label}</Link>}
        </li>
      ))}
    </ul>
  );
}

function Controls({ last }: { last: Record<string, { at: string; status: string }> }) {
  const when = (k: string) => {
    const r = last[k];
    if (!r) return "Never run";
    return r.status === "queued" || r.status === "running" ? `${r.status === "queued" ? "Queued" : "Running"} since ${formatDate(r.at)}` : `${r.status === "failed" ? "Failed" : "Last run"} ${formatDate(r.at)}`;
  };
  return (
    <section className="ctl" aria-labelledby="ctl-h">
      <h2 id="ctl-h" className="dpicks-label">Controls</h2>
      {CONTROL_AREAS.map((a) => (
        <div key={a.area} className="ctl-block">
          <h3 className="ctl-title"><Link href={a.href}>{a.label}</Link></h3>
          {a.runs.map((k) => <RunButton key={k} kind={k} label={CONTROL_KINDS[k].label} last={when(k)} />)}
          <dl className="ctl-keys">
            {controlKeys(a.area).map((s) => (
              <div key={s.does}>
                <dt>{s.keys.map((k) => <kbd key={k} className="key">{k}</kbd>)}</dt>
                <dd>{s.does}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}

type How = { page: string; label: string; purpose: string; you: string[]; hub: string[]; side: string[]; remember: string[] };
const altFor = (h: How) =>
  `${h.label}. ${h.purpose} You: ${h.you.join(", then ")}. Hub: ${h.hub.join(", then ")}. Side paths: ${h.side.join("; ")}. Remember: ${h.remember.join("; ")}.`;

function HowItWorks() {
  return (
    <section className="hiw" aria-labelledby="hiw-h">
      <h2 id="hiw-h" className="dpicks-label">How it works</h2>
      {(HOW as How[]).map((h, i) => (
        <details key={h.page} name="how-it-works" className="hiw-item" open={i === 0}>
          <summary><span>{h.label}</span><span className="hint">{h.purpose}</span></summary>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/how-it-works/${h.page}.svg`} alt={altFor(h)} loading="lazy" className="hiw-img" />
        </details>
      ))}
    </section>
  );
}
