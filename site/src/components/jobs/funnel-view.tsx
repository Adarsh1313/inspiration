import Link from "next/link";
import type { Band, Task } from "@/lib/jobs/funnel";

/** The funnel: bands top to bottom, fixed widths (shape), live numbers. A dot marks a stage waiting on you. */
export function FunnelView({ bands }: { bands: Band[] }) {
  return (
    <section className="funnel" aria-label="Your pipeline, top to bottom">
      <p className="funnel-hint">Your pipeline · top to bottom · click a stage</p>
      {bands.map((b) => (
        <Link key={b.key} href={b.href} className="fband" data-waiting={b.waiting || undefined} style={{ width: `${b.width}%` }}>
          <span>{b.label}</span>
          <strong className="mono">{b.count}</strong>
          {b.waiting && <span className="fdot" role="img" aria-label="waiting on you" />}
        </Link>
      ))}
      <p className="funnel-hint">A dot means it is waiting on you. Widths are the shape; the numbers are live.</p>
    </section>
  );
}

export function TodayList({ tasks }: { tasks: Task[] }) {
  return (
    <section className="today-list" aria-label="Today, in pipeline order">
      <h2 className="shelf-title">Today, in pipeline order</h2>
      <p className="hint">Same order as the funnel, so you always know where a task sits.</p>
      {tasks.length === 0 ? (
        <div className="placeholder">Nothing is waiting on you.</div>
      ) : (
        <ul className="jlist">
          {tasks.map((t) => (
            <li key={t.key} className="jrow">
              <div className="jrow-main">
                <p className="jrow-title"><span className="chip">{t.tag}</span> <strong>{t.title}</strong></p>
                {t.detail && <p className="jrow-note">{t.detail}</p>}
              </div>
              <Link className="btn secondary" href={t.href}>{t.cta}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
