import Link from "next/link";
import { Home } from "lucide-react";
import { JOB_TABS, type JobTabKey } from "@/lib/jobs/tabs";

const withWindow = (href: string, window?: string | null) => (window ? `${href}${href.includes("?") ? "&" : "?"}window=${window}` : href);

/** Subpage strip: a Home button, then the tabs. Each tab shows its Working / Paused state. */
export function JobsNav({ current, paused, window }: { current: JobTabKey; paused: JobTabKey[]; window?: string | null }) {
  return (
    <div className="jnav">
      <Link href={withWindow("/jobs", window)} className="btn secondary jnav-home"><Home size={14} strokeWidth={1.5} aria-hidden /> Home</Link>
      <nav className="seg" aria-label="Jobs tabs">
        {JOB_TABS.map((t) => (
          <Link key={t.key} href={withWindow(t.href, window)} scroll={false} className="seg-btn" aria-current={current === t.key ? "page" : undefined}>
            <span className="jstate" data-paused={paused.includes(t.key)} aria-hidden />
            {t.label}
            <span className="visually-hidden"> ({paused.includes(t.key) ? "Paused" : "Working"})</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
