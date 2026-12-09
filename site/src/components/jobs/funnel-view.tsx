import Link from "next/link";
import { FUNNEL_WINDOWS, type CumStep, type FunnelWindow } from "@/lib/jobs/funnel";

const label = (w: FunnelWindow) => (w === "all" ? "All" : `${w}D`);
const href = (tab: string | undefined, w: FunnelWindow) => `?${tab ? `tab=${tab}&` : ""}window=${w}`;

/** Home: Found → Outreach started → Sent → Replied with arrows, and the range chips on the same line. */
export function CumFunnel({ steps, window, tab }: { steps: CumStep[]; window: FunnelWindow; tab?: string }) {
  return (
    <section className="cfunnel" aria-label="Funnel">
      <ol className="cfunnel-steps">
        {steps.map((s, i) => (
          <li key={s.key} className="cstep">
            {i > 0 && <span className="cstep-arrow" aria-hidden>→</span>}
            <strong className="cstep-count mono">{s.count}</strong>
            <span className="cstep-label">{s.label}</span>
          </li>
        ))}
      </ol>
      <div className="filter-row cfunnel-filter" role="group" aria-label="Range">
        {FUNNEL_WINDOWS.map((w) => (
          <Link key={w} href={href(tab, w)} scroll={false} className={`chip chip-btn${w === window ? "" : " chip-idle"}`} aria-current={w === window ? "true" : undefined}>{label(w)}</Link>
        ))}
      </div>
    </section>
  );
}

/** Subpages: one short line plus a range popover, so it fits beside Settings. */
export function FunnelLine({ steps, window, tab }: { steps: CumStep[]; window: FunnelWindow; tab?: string }) {
  const short: Record<string, string> = { found: "Found", started: "Started", sent: "Sent", replied: "Replied" };
  return (
    <div className="fline" aria-label="Funnel">
      <span className="fline-text mono">{steps.map((s) => `${s.count} ${short[s.key]}`).join(" → ")}</span>
      <details className="rangepop">
        <summary className="chip chip-btn">{label(window)} ▾</summary>
        <ul>
          {FUNNEL_WINDOWS.map((w) => (
            <li key={w}><Link href={href(tab, w)} scroll={false} aria-current={w === window ? "true" : undefined}>{label(w)}</Link></li>
          ))}
        </ul>
      </details>
    </div>
  );
}
