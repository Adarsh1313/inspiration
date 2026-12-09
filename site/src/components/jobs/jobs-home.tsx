import { JobAction } from "@/components/jobs/job-action";
import { PageHome, type HomeTile } from "@/components/page-home";
import { readJobTabCounts } from "@/lib/counts";
import { ago } from "@/lib/format";
import { JOB_TABS, readPaused, type JobTabKey } from "@/lib/jobs/tabs";
import { serverClient } from "@/lib/supabase";

const NOTE: Record<JobTabKey, string> = {
  new: "Fresh roles to start or skip",
  pipeline: "People found, drafts, sent, replies",
  history: "Skipped, archived and closed roles",
  filter: "Parked until you decide",
  email: "Who needs a nudge",
  companies: "Every company the hub knows",
};
const ORDER: JobTabKey[] = ["new", "pipeline", "history", "filter", "email", "companies"];

/** Jobs Home (board 1): Main action, Shortcuts once, How it works lanes, then one Go-to tile per tab. */
export async function JobsHome({ now, window }: { now: Date; window?: string | null }) {
  const db = await serverClient();
  const [paused, counts, lastFetch] = await Promise.all([
    readPaused(db).catch(() => [] as JobTabKey[]),
    readJobTabCounts(db, now),
    db.from("run_requests").select("status,created_at,finished_at").eq("kind", "fetch-jobs").order("created_at", { ascending: false }).limit(1),
  ]);
  const q = window ? `window=${window}` : "";
  const withQ = (href: string) => (q ? `${href}${href.includes("?") ? "&" : "?"}${q}` : href);
  const r = lastFetch.data?.[0];
  const last = !r ? "Never run" : r.status === "queued" || r.status === "running" ? `${r.status === "queued" ? "Queued" : "Running"} ${ago(r.created_at, now)}` : `${r.status === "failed" ? "Failed" : "Last run"} ${ago(r.finished_at ?? r.created_at, now)}`;
  const tiles: HomeTile[] = ORDER.map((k) => {
    const t = JOB_TABS.find((x) => x.key === k)!;
    return { name: t.label, count: counts[k], note: NOTE[k], href: withQ(t.href), paused: paused.includes(k) };
  });
  return <PageHome area="jobs" how="jobs" action={<JobAction last={last} />} extraKeys={[{ keys: ["G", "E"], does: "Go to Cold email" }]} tiles={tiles} tilesLabel="Jobs tabs" />;
}
