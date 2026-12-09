import Link from "next/link";
import { Home } from "lucide-react";
import { JOB_TABS, type JobTabKey } from "@/lib/jobs/tabs";

const withWindow = (href: string, window?: string | null) => (window ? `${href}${href.includes("?") ? "&" : "?"}window=${window}` : href);

/** Tab pills with counts and a state dot each (green working, yellow paused). Scrolls sideways on a phone, never wraps mid-word. */
export function JobsTabs({ current, paused, counts, window }: { current: JobTabKey; paused: JobTabKey[]; counts: Record<JobTabKey, number>; window?: string | null }) {
  return (
    <nav className="jpills" aria-label="Jobs tabs">
      {JOB_TABS.map((t) => {
        const off = paused.includes(t.key);
        return (
          <Link key={t.key} href={withWindow(t.href, window)} scroll={false} className="jpill" aria-current={current === t.key ? "page" : undefined} data-paused={off}>
            <span className="jstate" data-paused={off} aria-hidden />
            {t.label}
            <span className="jpill-n mono"> {counts[t.key]}</span>
            <span className="visually-hidden"> ({off ? "Paused" : "Working"})</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function HomeButton({ window }: { window?: string | null }) {
  return <Link href={withWindow("/jobs", window)} className="btn jnav-home"><Home size={14} strokeWidth={1.5} aria-hidden /> Jobs home</Link>;
}
