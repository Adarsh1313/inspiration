import Link from "next/link";
import { FUNNEL_WINDOWS, type CumStep, type FunnelWindow } from "@/lib/jobs/funnel";

/** Found → Outreach started → Sent → Replied over one job set, with the window filter. */
export function CumFunnel({ steps, window, tab }: { steps: CumStep[]; window: FunnelWindow; tab?: string }) {
  return (
    <section className="cfunnel" aria-label="Funnel">
      <div className="filter-row cfunnel-filter" role="group" aria-label="Window">
        {FUNNEL_WINDOWS.map((w) => (
          <Link key={w} href={`?${tab ? `tab=${tab}&` : ""}window=${w}`} scroll={false} className={`chip chip-btn${w === window ? "" : " chip-idle"}`} aria-current={w === window ? "true" : undefined}>
            {w === "all" ? "All" : `${w}D`}
          </Link>
        ))}
      </div>
      <ol className="cfunnel-steps">
        {steps.map((s) => (
          <li key={s.key} className="cstep">
            <span className="cstep-label">{s.label}</span>
            <strong className="cstep-count mono">{s.count}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}
