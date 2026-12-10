import Link from "next/link";
import { RunButton } from "@/components/command/run-button";
import { PageHome } from "@/components/page-home";
import { ago } from "@/lib/format";
import { groupLoops, type Loop } from "@/lib/loops/loops";

const DAY = 24 * 60 * 60 * 1000;

/** Loops home: close what's due, tips, How it works (closed), four count tiles. */
export function LoopsHome({ loops, now, lastSync }: { loops: Loop[]; now: Date; lastSync: string | null }) {
  const today = now.toISOString().slice(0, 10);
  const open = loops.filter((l) => l.status !== "closed");
  const dueToday = open.filter((l) => l.remind_on != null && l.remind_on <= today);
  const closed = loops.filter((l) => l.status === "closed" && l.closed_at && now.getTime() - new Date(l.closed_at).getTime() <= 7 * DAY);
  const groups = groupLoops(loops);
  const waiting = groups.reduce((n, g) => n + g.waiting.length, 0);
  const tiles = [
    { name: "Waiting on me", count: waiting, note: "The 3 newest sessions in each project" },
    { name: "Due today", count: dueToday.length, note: "Reminder is today or past" },
    { name: "Projects", count: groups.filter((g) => g.waiting.length).length, note: "Projects with something waiting" },
    { name: "Closed", count: closed.length, note: "Closed in the last 7 days, including auto-closed" },
  ];
  const action = (
    <>
      {dueToday.length > 0 ? <Link className="btn" href="/today#long-view">Close what&apos;s due · {dueToday.length}</Link> : <p className="hint">Nothing due today.</p>}
      <RunButton kind="loops-sync" label="Sync loops" last={lastSync ? `Last run ${ago(lastSync, now)}` : "Never run"} />
    </>
  );
  return <PageHome area="loops" how="loops" action={action} tiles={tiles} tilesLabel="Loop counts" />;
}
