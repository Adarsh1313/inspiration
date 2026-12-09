import Link from "next/link";
import { RunButton } from "@/components/command/run-button";
import { PageHome } from "@/components/page-home";
import { ago } from "@/lib/format";
import type { Loop } from "@/lib/loops/loops";

const DAY = 24 * 60 * 60 * 1000;

/** Loops home (board 7): Close what's due, Shortcuts once, How it works lanes, four count tiles. */
export function LoopsHome({ loops, now, lastSync }: { loops: Loop[]; now: Date; lastSync: string | null }) {
  const today = now.toISOString().slice(0, 10);
  const open = loops.filter((l) => l.status !== "closed");
  const dueToday = open.filter((l) => l.remind_on != null && l.remind_on <= today);
  const longDue = open.filter((l) => (l.remind_on != null && l.remind_on < today) || now.getTime() - new Date(l.last_session_at ?? l.updated_at).getTime() > 7 * DAY);
  const closed = loops.filter((l) => l.status === "closed" && l.closed_at && now.getTime() - new Date(l.closed_at).getTime() <= 7 * DAY);
  const tiles = [
    { name: "Due today", count: dueToday.length, note: "Reminder is today or past" },
    { name: "Open", count: open.length, note: "Not closed yet" },
    { name: "Long due", count: longDue.length, note: "7 days untouched or past reminder" },
    { name: "Closed", count: closed.length, note: "Closed in the last 7 days" },
  ];
  const action = (
    <>
      {dueToday.length > 0 ? <Link className="btn" href="/today#long-view">Close what&apos;s due · {dueToday.length}</Link> : <p className="hint">Nothing due today. Done · Snooze 1 day when something is.</p>}
      <RunButton kind="loops-sync" label="Sync loops" last={lastSync ? `Last run ${ago(lastSync, now)}` : "Never run"} />
    </>
  );
  return <PageHome area="loops" how="loops" action={action} tiles={tiles} tilesLabel="Loop counts" />;
}
