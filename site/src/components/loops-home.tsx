import Link from "next/link";
import { PageTools } from "@/components/page-tools";
import type { Loop } from "@/lib/loops/loops";
import { controlKeys } from "@/lib/shortcuts";

const DAY = 24 * 60 * 60 * 1000;

/** Loops home: what to close on the left, four counts on the right, the board below. */
export function LoopsHome({ loops, now }: { loops: Loop[]; now: Date }) {
  const today = now.toISOString().slice(0, 10);
  const open = loops.filter((l) => l.status !== "closed");
  const dueToday = open.filter((l) => l.remind_on != null && l.remind_on <= today);
  const longDue = open.filter((l) => (l.remind_on != null && l.remind_on < today) || now.getTime() - new Date(l.last_session_at ?? l.updated_at).getTime() > 7 * DAY);
  const closed = loops.filter((l) => l.status === "closed" && l.closed_at && now.getTime() - new Date(l.closed_at).getTime() <= 7 * DAY);
  const tiles = [
    { name: "Due today", n: dueToday.length, note: "reminder is today or past" },
    { name: "Open", n: open.length, note: "not closed yet" },
    { name: "Long due", n: longDue.length, note: "7 days untouched or past reminder" },
    { name: "Closed", n: closed.length, note: "closed in the last 7 days" },
  ];
  return (
    <div className="jhome">
      <div className="jhome-left">
        <div>
          <Link className={dueToday.length ? "btn jhome-cta" : "btn secondary jhome-cta"} href="/today#long-view">Close what&apos;s due{dueToday.length ? ` · ${dueToday.length}` : ""}</Link>
          <p className="hint">Done, or Snooze 1 day.</p>
        </div>
        <section aria-label="Shortcuts">
          <h2 className="dpicks-label">Shortcuts</h2>
          <dl className="ctl-keys">
            {controlKeys("loops").map((s) => (
              <div key={s.does}>
                <dt>{s.keys.map((k) => <kbd key={k} className="key">{k}</kbd>)}</dt>
                <dd>{s.does}</dd>
              </div>
            ))}
          </dl>
        </section>
        <PageTools area="loops" />
      </div>
      <ul className="jtiles" aria-label="Loop counts">
        {tiles.map((t) => (
          <li key={t.name}>
            <div className="jtile">
              <span className="jtile-head"><span className="jtile-name">{t.name}</span></span>
              <span className="jtile-count mono">{t.n}</span>
              <span className="hint">{t.note}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
