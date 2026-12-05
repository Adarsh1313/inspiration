// The run buttons on the Command center, per area. Kinds must be allowed by the run_requests kind check.
export type ControlKind = "fetch-jobs" | "draft-all" | "sync-tracking" | "gmail-import" | "project-sync" | "loops-sync";

export const CONTROL_KINDS: Record<ControlKind, { label: string; where: string }> = {
  "fetch-jobs": { label: "Fetch jobs now", where: "laptop" },
  "draft-all": { label: "Draft all ready", where: "laptop" },
  "sync-tracking": { label: "Sync tracking", where: "nightly" },
  "gmail-import": { label: "Re-import Gmail", where: "nightly" },
  "project-sync": { label: "Sync issues", where: "laptop" },
  "loops-sync": { label: "Sync loops", where: "laptop" },
};

export type ControlArea = { area: string; label: string; href: string; runs: ControlKind[] };

export const CONTROL_AREAS: ControlArea[] = [
  { area: "jobs", label: "Jobs", href: "/jobs", runs: ["fetch-jobs", "draft-all"] },
  { area: "cold-email", label: "Cold email", href: "/jobs/cold-email", runs: ["sync-tracking", "gmail-import"] },
  { area: "projects", label: "Projects", href: "/projects", runs: ["project-sync"] },
  { area: "loops", label: "Loops", href: "/loops", runs: ["loops-sync"] },
  { area: "design", label: "Design", href: "/design", runs: [] },
  { area: "watch", label: "Watch", href: "/watch", runs: [] },
  { area: "thoughts", label: "Thoughts", href: "/thoughts", runs: [] },
];

/** Latest run per kind: { kind: { at, status } }. Rows must be newest first. */
export function lastRuns(rows: { kind: string; status: string; created_at: string; finished_at: string | null }[]): Record<string, { at: string; status: string }> {
  const out: Record<string, { at: string; status: string }> = {};
  for (const r of rows) if (!out[r.kind]) out[r.kind] = { at: r.finished_at ?? r.created_at, status: r.status };
  return out;
}
