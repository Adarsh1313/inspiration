// The real steps of `pnpm runner morning`, in order (spec hub-v5 decision 2).
import { runDesignBatch } from "./design-batch";
import { syncLoops } from "./loops";
import type { MorningStep } from "./morning";
import { syncIssues } from "./projects-run";

const SITE = process.env.HUB_SITE_URL ?? "https://inspiration-tau.vercel.app";
const FRESH_HOURS = 26;

export const morningSteps: MorningStep[] = [
  { kind: "loops-sync", label: "Loops", run: (c) => syncLoops(c) },
  { kind: "project-sync", label: "Projects", run: (c) => syncIssues(c) },
  { kind: "enrich-cards", label: "Design", run: (c) => runDesignBatch(c) },
  {
    kind: "sync-tracking",
    label: "Cold email tracking",
    // The Gmail read is a cloud routine (midnight). Here: check the tracker is fresh, and queue a sync when it is not.
    async run(c) {
      const { rows } = await c.query<{ at: string | null }>("select greatest(max(reply_checked_at), max(sent_at) filter (where sent_at <= now()), max(first_open_at))::text as at from public.outreach_emails where archived_at is null");
      const at = rows[0]?.at;
      if (at && Date.now() - new Date(at).getTime() < FRESH_HOURS * 3600_000) return { status: "done", line: `tracker current (last check ${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC)` };
      await c.query("insert into public.run_requests (kind, trigger) values ('sync-tracking', 'morning')");
      return { status: "done", line: "tracker stale: queued Sync tracking for the Gmail routine" };
    },
  },
  {
    kind: "brief",
    label: "Brief",
    async run() {
      const token = process.env.HUB_READ_TOKEN;
      if (!token) throw new Error("HUB_READ_TOKEN is not set.");
      const res = await fetch(`${SITE}/api/cron/brief`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`brief route answered ${res.status}`);
      const j = (await res.json()) as { day?: string };
      return `brief built for ${j.day ?? "today"}`;
    },
  },
];
