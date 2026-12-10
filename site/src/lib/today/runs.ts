// Overnight runs: every scheduled run since the last brief, with time and result.
// Rules (docs/run-rules.md): a run with no change still shows as "no change"; a failed or missed run shows orange with its reason.
export type RunState = "ok" | "none" | "failed";
export type RunRow = { key: string; at: string | null; label: string; result: string; state: RunState; href?: string };

export type RunReq = { kind: string; status: string; created_at: string; finished_at: string | null; log?: string | null };
export type FetchSummary = { at: string; seen: number; kept: number } | null;

const LABEL: Record<string, string> = {
  "fetch-jobs": "Jobs fetch",
  "find-jobs": "Jobs fetch",
  "loops-sync": "Loops",
  "project-sync": "Projects",
  "enrich-cards": "Design",
  "design-batch": "Design",
  "sync-tracking": "Cold email sync",
  "gmail-import": "Cold email sync",
  brief: "Brief",
};
/** Where "details" goes for each overnight run. */
export const RUN_HREF: Record<string, string> = { "Jobs fetch": "/jobs?settings=1", Loops: "/loops", Projects: "/projects", Design: "/design", "Cold email sync": "/jobs/cold-email", Brief: "/today" };
const GROUP = (k: string) => LABEL[k] ?? null;

export const lastLine = (log: string | null | undefined) => (log ?? "").trim().split(/\r?\n/).filter(Boolean).pop()?.slice(0, 140) ?? "";

/** IST clock text, e.g. "6:30 am". */
export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).replace(/\s?([AP])M/i, (_, a: string) => ` ${a.toLowerCase()}m`);
}

/** Today's 5:45 IST (the Jobs fetch) as an instant. */
export function morningWindow(now: Date): Date {
  const ist = new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
  return new Date(`${ist}T05:45:00+05:30`);
}

export function buildRuns(reqs: RunReq[], fetch: FetchSummary, trackerAt: string | null, now: Date): RunRow[] {
  const since = now.getTime() - 24 * 3600_000;
  const rows: RunRow[] = [];
  const done = new Set<string>();
  for (const r of reqs) {
    const label = GROUP(r.kind);
    const at = r.finished_at ?? r.created_at;
    if (!label || new Date(at).getTime() < since || ["queued", "running", "waiting-limit"].includes(r.status)) continue;
    if (done.has(label)) continue;
    done.add(label);
    if (label === "Jobs fetch" && fetch && fetch.at >= (r.created_at ?? "")) {
      rows.push({ key: label, at, label, result: `${fetch.seen} found · ${fetch.kept} kept`, state: r.status === "failed" ? "failed" : "ok" });
    } else rows.push({ key: label, at, label, result: r.status === "failed" ? lastLine(r.log) || "failed" : r.status === "skipped" ? "no change" : lastLine(r.log) || "done", state: r.status === "failed" ? "failed" : r.status === "skipped" ? "none" : "ok" });
  }
  if (!done.has("Jobs fetch")) {
    if (fetch && new Date(fetch.at).getTime() >= since) rows.push({ key: "Jobs fetch", at: fetch.at, label: "Jobs fetch", result: `${fetch.seen} found · ${fetch.kept} kept`, state: "ok" });
    else if (now.getTime() > morningWindow(now).getTime() + 30 * 60_000) rows.push({ key: "Jobs fetch", at: null, label: "Jobs fetch", result: "missed: the laptop did not run it", state: "failed" });
    else rows.push({ key: "Jobs fetch", at: null, label: "Jobs fetch", result: "not yet (due 5:45 am)", state: "none" });
  }
  if (!done.has("Cold email sync")) {
    const fresh = trackerAt && new Date(trackerAt).getTime() >= since;
    rows.push({ key: "Cold email sync", at: fresh ? trackerAt : null, label: "Cold email sync", result: fresh ? "synced" : "no change (tracker stale)", state: fresh ? "ok" : "none" });
  }
  for (const label of ["Design", "Loops", "Projects"]) if (!rows.some((r) => r.label === label)) rows.push({ key: label, at: null, label, result: "no change", state: "none" });
  for (const r of rows) r.href = RUN_HREF[r.label];
  return rows.sort((a, b) => (a.at ?? "9").localeCompare(b.at ?? "9") || a.label.localeCompare(b.label));
}
