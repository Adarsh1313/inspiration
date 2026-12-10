// Small shared formatters.

/** `2026-03-04` or a full ISO timestamp -> `4 Mar 2026`. Date-only values are read as local dates so the day never shifts. */
export function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso.slice(0, 10)) && iso.length === 10 ? new Date(`${iso}T00:00:00`) : new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  // Timestamps format in IST on server and browser alike, so hydration matches; date-only values stay local.
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", ...(iso.length > 10 && { timeZone: "Asia/Kolkata" }) });
}

export function capitalise(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

/** "just now", "5m ago", "2h ago", "3d ago"; a date after two weeks. */
export function ago(iso: string | null | undefined, now: Date = new Date()): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  const s = Math.max(0, (now.getTime() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 14 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return formatDate(iso);
}
