// Pure: the jobs funnel (Found → Outreach started → Sent → Replied) over one set of jobs. No I/O.

const DAY = 24 * 60 * 60 * 1000;

// ---- Cumulative funnel (hub revamp, slice A) ----
// Each stage is counted by its own event date inside the window (hub v4), so a later stage can exceed an earlier one.

export type FunnelWindow = 7 | 15 | 30 | "all";
export const FUNNEL_WINDOWS: FunnelWindow[] = [7, 15, 30, "all"];
export type CumStepKey = "found" | "started" | "sent" | "replied";
export type CumJob = { found_at: string; outreach_started_at: string | null; sent_at: string | null; reply_at: string | null };
export type CumStep = { key: CumStepKey; label: string; count: number };

const CUM_LABEL: Record<CumStepKey, string> = { found: "Found", started: "Outreach started", sent: "Sent", replied: "Replied" };

/** Read ?window= into a window; anything unknown is the 7-day default. */
export function parseWindow(v: string | string[] | undefined): FunnelWindow {
  if (v === "all") return "all";
  const n = Number(v);
  return n === 15 || n === 30 ? n : 7;
}

/** Each stage is counted by the day it happened, so a window shows what moved in it (not a cohort of roles found in it). */
export function cumulativeFunnel(jobs: CumJob[], window: FunnelWindow, now: Date): CumStep[] {
  const since = window === "all" ? -Infinity : now.getTime() - window * DAY;
  const inWindow = (iso: string | null) => !!iso && new Date(iso).getTime() >= since;
  const counts: Record<CumStepKey, number> = {
    found: jobs.filter((j) => inWindow(j.found_at)).length,
    // A role sent in the window has been started, so Started can never be below Sent.
    started: jobs.filter((j) => inWindow(j.outreach_started_at ?? j.sent_at) || inWindow(j.sent_at)).length,
    sent: jobs.filter((j) => inWindow(j.sent_at)).length,
    replied: jobs.filter((j) => inWindow(j.reply_at)).length,
  };
  return (Object.keys(CUM_LABEL) as CumStepKey[]).map((key) => ({ key, label: CUM_LABEL[key], count: counts[key] }));
}

/** Join mail onto jobs: earliest send and earliest real reply per job. Mail without a job is not counted. */
export function joinMail(
  roles: { id: string; found_at: string; outreach_started_at: string | null }[],
  mail: { job_id: string | null; sent_at: string | null; reply_at: string | null }[],
): CumJob[] {
  const min = (a: string | null, b: string | null) => (!a ? b : !b ? a : a < b ? a : b);
  const by = new Map<string, { sent_at: string | null; reply_at: string | null }>();
  for (const m of mail) {
    if (!m.job_id) continue;
    const cur = by.get(m.job_id) ?? { sent_at: null, reply_at: null };
    by.set(m.job_id, { sent_at: min(cur.sent_at, m.sent_at), reply_at: min(cur.reply_at, m.reply_at) });
  }
  return roles.map((r) => ({ found_at: r.found_at, outreach_started_at: r.outreach_started_at, ...(by.get(r.id) ?? { sent_at: null, reply_at: null }) }));
}
