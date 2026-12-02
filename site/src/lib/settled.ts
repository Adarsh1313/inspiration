// R7: a note, project entry, thought or watch note counts as an action only once it is non-empty and has been
// left alone for 60 minutes (or its day has ended). Computed at read time; no timers or background jobs.
export const SETTLE_MINUTES = 60;

export function isSettled(item: { text: string | null | undefined; updated_at: string }, now: Date, day?: string): boolean {
  if (!item.text || !item.text.trim()) return false;
  const quiet = now.getTime() - new Date(item.updated_at).getTime() >= SETTLE_MINUTES * 60_000;
  if (quiet) return true;
  // The day has ended (IST): whatever was written is final.
  if (day) {
    const today = new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
    return day < today;
  }
  return false;
}
