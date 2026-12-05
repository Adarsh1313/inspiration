// Pure: the Jobs › New tab. Undecided roles split by age, plus recently skipped ones. No I/O.

const DAY = 24 * 60 * 60 * 1000;
export const TODAY_HOURS = 24;
export const STALE_SKIP_DAYS = 7;
export const SKIPPED_KEEP_DAYS = 30;

export type NewRole = { triage: "new" | "yes" | "no"; found_at: string; skipped_at: string | null; exp_bucket: "junior" | "unknown" | "senior" | null };

/**
 * 1. From today's run: undecided, found in the last 24 h, newest first.
 * 2. Still deciding: undecided and older, newest first, so the oldest sit at the bottom.
 * 3. Skipped: skipped in the last 30 days, newest skip first. Older skips are hidden, never deleted (the row keeps the job from being found again).
 * Senior roles are held back from 1 and 2 unless asked for.
 */
export function newTabSections<T extends NewRole>(roles: T[], now: Date, opts: { senior?: boolean } = {}) {
  const t = now.getTime();
  const undecided = roles
    .filter((r) => r.triage === "new" && (opts.senior || r.exp_bucket !== "senior"))
    .sort((a, b) => b.found_at.localeCompare(a.found_at));
  const fresh = (r: T) => t - new Date(r.found_at).getTime() < TODAY_HOURS * 60 * 60 * 1000;
  return {
    today: undecided.filter(fresh),
    deciding: undecided.filter((r) => !fresh(r)),
    skipped: roles
      .filter((r) => r.triage === "no" && r.skipped_at && t - new Date(r.skipped_at).getTime() < SKIPPED_KEEP_DAYS * DAY)
      .sort((a, b) => (b.skipped_at ?? "").localeCompare(a.skipped_at ?? "")),
    senior: roles.filter((r) => r.triage === "new" && r.exp_bucket === "senior").length,
  };
}

/** Undecided roles found 7+ days ago: what "Skip all 7+ days old" skips. */
export function staleUndecided<T extends NewRole>(roles: T[], now: Date): T[] {
  return roles.filter((r) => r.triage === "new" && now.getTime() - new Date(r.found_at).getTime() >= STALE_SKIP_DAYS * DAY);
}

/** Days a role has waited for a decision. */
export const daysOld = (r: Pick<NewRole, "found_at">, now: Date) => Math.max(0, Math.floor((now.getTime() - new Date(r.found_at).getTime()) / DAY));
