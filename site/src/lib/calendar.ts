// Pure date helpers for the /today actions calendar. Days are "YYYY-MM-DD" strings in IST; weeks start on Monday.

export type CalMode = "month" | "week" | "day";
export const CATEGORIES = ["jobs", "cold-email", "projects", "design", "watch", "thoughts", "runs"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = {
  jobs: "Jobs",
  "cold-email": "Cold email",
  projects: "Projects",
  design: "Design",
  watch: "Watch",
  thoughts: "Thoughts",
  runs: "Runs",
};
export const STATUS_ORDER = ["done", "queued", "pending", "failed"] as const;
export type CalStatus = (typeof STATUS_ORDER)[number];

export type CalEvent = { id: string; at: string; day: string; category: Category; title: string; status: CalStatus; url: string | null; detail: string | null };

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(day: string, n: number): string {
  const d = toDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

/** Monday of the week containing `day`. */
export function weekStart(day: string): string {
  const dow = (toDate(day).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(day, -dow);
}

export function weekDays(day: string): string[] {
  const start = weekStart(day);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Six weeks of days covering the month (`month` is "YYYY-MM"), Monday first. */
export function monthGrid(month: string): string[][] {
  const start = weekStart(`${month}-01`);
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return fmt(d).slice(0, 7);
}

export function monthTitle(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function dayTitle(day: string): string {
  return toDate(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

/** The chips that fit in a cell, and how many are hidden behind "+n more". */
export function chipsFor<T>(events: T[], max: number): { shown: T[]; more: number } {
  if (events.length <= max) return { shown: events, more: 0 };
  return { shown: events.slice(0, max - 1), more: events.length - (max - 1) };
}

/** A day's events by category (in the fixed order), then by status (done, queued, pending, failed). Empty groups dropped. */
export function groupDay(events: CalEvent[]): { category: Category; statuses: { status: CalStatus; events: CalEvent[] }[] }[] {
  return CATEGORIES.flatMap((category) => {
    const mine = events.filter((e) => e.category === category);
    if (!mine.length) return [];
    const statuses = STATUS_ORDER.flatMap((status) => {
      const list = mine.filter((e) => e.status === status).sort((a, b) => a.at.localeCompare(b.at));
      return list.length ? [{ status, events: list }] : [];
    });
    return [{ category, statuses }];
  });
}

/** The visible range for a mode, for querying events. */
export function rangeFor(mode: CalMode, day: string): { from: string; to: string } {
  if (mode === "day") return { from: day, to: day };
  if (mode === "week") {
    const w = weekDays(day);
    return { from: w[0], to: w[6] };
  }
  const grid = monthGrid(day.slice(0, 7));
  return { from: grid[0][0], to: grid[5][6] };
}
