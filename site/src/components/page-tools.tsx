import { RunButton } from "@/components/command/run-button";
import { CONTROL_AREAS, CONTROL_KINDS, lastRuns } from "@/lib/controls";
import { formatDate } from "@/lib/format";
import HOW from "@/lib/how-it-works.json";
import { controlKeys } from "@/lib/shortcuts";
import { serverClient } from "@/lib/supabase";

type How = { page: string; label: string; purpose: string; you: string[]; hub: string[]; side: string[]; remember: string[] };
const altFor = (h: How) =>
  `${h.label}. ${h.purpose} You: ${h.you.join(", then ")}. Hub: ${h.hub.join(", then ")}. Side paths: ${h.side.join("; ")}. Remember: ${h.remember.join("; ")}.`;

/** Run buttons for one area (moved here from the Command center) plus that page's How it works diagram. */
export async function PageTools({ area, how, controlsOnly = false }: { area: string; how?: string; controlsOnly?: boolean }) {
  const a = CONTROL_AREAS.find((x) => x.area === area);
  const h = controlsOnly ? undefined : (HOW as How[]).find((x) => x.page === (how ?? area));
  const kinds = a?.runs ?? [];
  let last: Record<string, { at: string; status: string }> = {};
  if (kinds.length) {
    const db = await serverClient();
    const { data } = await db.from("run_requests").select("kind,status,created_at,finished_at").in("kind", kinds).order("created_at", { ascending: false }).limit(50);
    last = lastRuns(data ?? []);
  }
  const when = (k: string) => {
    const r = last[k];
    if (!r) return "Never run";
    return r.status === "queued" || r.status === "running" ? `${r.status === "queued" ? "Queued" : "Running"} since ${formatDate(r.at)}` : `${r.status === "failed" ? "Failed" : "Last run"} ${formatDate(r.at)}`;
  };
  if (!kinds.length && !h) return null;
  return (
    <div className="cc-cols page-tools">
      {kinds.length > 0 && (
        <section className="ctl" aria-label="Controls">
          <h2 className="dpicks-label">Controls</h2>
          {kinds.map((k) => <RunButton key={k} kind={k} label={CONTROL_KINDS[k].label} last={when(k)} />)}
          <dl className="ctl-keys">
            {controlKeys(area).map((s) => (
              <div key={s.does}>
                <dt>{s.keys.map((k) => <kbd key={k} className="key">{k}</kbd>)}</dt>
                <dd>{s.does}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {h && (
        <section className="hiw" aria-label="How it works">
          <h2 className="dpicks-label">How it works</h2>
          <details className="hiw-item">
            <summary><span>{h.label}</span><span className="hint">{h.purpose}</span></summary>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/how-it-works/${h.page}.svg`} alt={altFor(h)} loading="lazy" className="hiw-img" />
          </details>
        </section>
      )}
    </div>
  );
}
