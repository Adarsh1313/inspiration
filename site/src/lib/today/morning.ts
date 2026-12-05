// Pure: the Today morning view. Last-24h run log, overnight counts per area, and the Long due rail.
import type { SourceRun } from "../jobs/sources";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const LOOP_STALE_DAYS = 7;
export const IDEA_STALE_DAYS = 7;
export const ISSUE_STALE_DAYS = 14;

const DROP_WORD: Record<string, string> = { title: "wrong title", location: "wrong location", old: "too old", size: "company size" };

export type PortalRow = { source: string; seen: number; passed: number; fresh: number; drops: string[]; failed: boolean; note: string };

/** True when a portal fetch failed: nothing seen and a note, or a note that says so. */
export const runFailed = (r: SourceRun) => /fail|error|timed? ?out|captcha|login/i.test(r.note ?? "") || (r.seen === 0 && !!r.note?.trim());

/** Top 2 reasons jobs dropped out. The fetcher writes them in its note ("dropped: title 79, location 34"); else from the count gaps. */
export function dropReasons(r: SourceRun): string[] {
  const noted = /dropped:\s*([^;]+)/i.exec(r.note ?? "")?.[1];
  if (noted) {
    const parts = [...noted.matchAll(/([a-z][a-z ]*?)\s+(\d+)/gi)].map((m) => [m[1].trim(), Number(m[2])] as [string, number]);
    if (parts.length) return parts.sort((a, b) => b[1] - a[1]).slice(0, 2).map(([why, n]) => `${n} ${DROP_WORD[why.toLowerCase()] ?? why}`);
  }
  const gaps: [string, number][] = [
    ["blocked", r.blocked],
    ["no date", r.opened - r.has_date],
    ["no years", r.has_date - r.has_experience],
    ["not a fit", r.has_experience - r.passed],
  ];
  return gaps.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([why, n]) => `${n} ${why}`);
}

/** One row per portal for runs in the last 24 h (latest run per portal). */
export function runLog(rows: SourceRun[], now: Date): PortalRow[] {
  const since = now.getTime() - DAY_MS;
  const latest = new Map<string, SourceRun>();
  for (const r of rows) {
    if (new Date(r.created_at).getTime() < since) continue;
    const cur = latest.get(r.source);
    if (!cur || r.created_at > cur.created_at) latest.set(r.source, r);
  }
  return [...latest.values()]
    .map((r) => ({ source: r.source, seen: r.seen, passed: r.passed, fresh: r.shortlisted, drops: dropReasons(r), failed: runFailed(r), note: r.note ?? "" }))
    .sort((a, b) => Number(b.failed) - Number(a.failed) || b.fresh - a.fresh || a.source.localeCompare(b.source));
}

export type AreaKey = "cold-email" | "jobs" | "design" | "thoughts" | "projects";
export const AREAS: { key: AreaKey; label: string; href: string }[] = [
  { key: "cold-email", label: "Cold email", href: "/jobs/cold-email" },
  { key: "jobs", label: "Job pipeline", href: "/jobs?tab=pipeline" },
  { key: "design", label: "Design", href: "/design" },
  { key: "thoughts", label: "Thoughts and notepad", href: "/thoughts" },
  { key: "projects", label: "Projects", href: "/projects" },
];
export type AreaCount = { key: AreaKey; label: string; href: string; total: number; kinds: { kind: string; n: number }[] };

/** Counts per area from the action log over the last 24 h, top 3 kinds each. Every area shows, even at 0. */
export function overnight(events: { at: string; category: string; kind: string }[], now: Date): AreaCount[] {
  const since = now.getTime() - DAY_MS;
  return AREAS.map((a) => {
    const by = new Map<string, number>();
    for (const e of events) if (e.category === a.key && new Date(e.at).getTime() >= since) by.set(e.kind, (by.get(e.kind) ?? 0) + 1);
    const kinds = [...by].map(([kind, n]) => ({ kind: kind.replace(/[-_]/g, " "), n })).sort((x, y) => y.n - x.n || x.kind.localeCompare(y.kind));
    return { ...a, total: kinds.reduce((s, k) => s + k.n, 0), kinds: kinds.slice(0, 3) };
  });
}

export type DueLoop = { id: string; title: string; project_label: string; status: string; remind_on: string | null; last_session_at: string | null; updated_at: string; snoozed_until?: string | null; chat_url?: string | null };
export type DueProject = { id: string; name: string; slug: string | null; archived_at: string | null; idea_snoozed_until?: string | null; issues: unknown };
export type DueEntry = { id: string; project_id: string; text: string; created_at: string; ticketed_at: string | null; done_at?: string | null; issues: unknown };
export type DueItem = { kind: "loop" | "idea" | "issue"; id: string; title: string; where: string; since: string; days: number; href: string; projectId?: string };

const daysSince = (iso: string, now: Date) => Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS));
const snoozed = (until: string | null | undefined, now: Date) => !!until && new Date(until).getTime() > now.getTime();
const issueList = (v: unknown) => (Array.isArray(v) ? v : []).filter((i): i is { number: number; title: string; url: string } => !!i && typeof i.number === "number" && typeof i.url === "string");

/**
 * Overdue loops plus stale project ideas and issues, oldest first.
 * Loop: not closed, past its reminder day or untouched 7 days. Idea: a project note never ticketed, 7 days old.
 * Issue: a ticketed note whose GitHub issue is still open after 14 days.
 */
export function longDue(loops: DueLoop[], projects: DueProject[], entries: DueEntry[], now: Date): DueItem[] {
  const today = now.toISOString().slice(0, 10);
  const out: DueItem[] = [];
  for (const l of loops) {
    if (l.status === "closed" || snoozed(l.snoozed_until, now)) continue;
    const touched = l.last_session_at ?? l.updated_at;
    const reminder = l.remind_on != null && l.remind_on <= today;
    if (!reminder && daysSince(touched, now) < LOOP_STALE_DAYS) continue;
    const since = reminder ? `${l.remind_on}T00:00:00Z` : touched;
    out.push({ kind: "loop", id: l.id, title: l.title, where: l.project_label || "Loop", since, days: daysSince(since, now), href: l.chat_url || "/loops" });
  }
  const byId = new Map(projects.map((p) => [p.id, p]));
  for (const e of entries) {
    const p = byId.get(e.project_id);
    if (!p || p.archived_at || e.done_at || snoozed(p.idea_snoozed_until, now)) continue;
    const href = "/projects";
    if (!e.ticketed_at) {
      if (daysSince(e.created_at, now) >= IDEA_STALE_DAYS) out.push({ kind: "idea", id: e.id, title: e.text.split("\n")[0].slice(0, 120), where: p.name, since: e.created_at, days: daysSince(e.created_at, now), href, projectId: p.id });
      continue;
    }
    if (daysSince(e.ticketed_at, now) < ISSUE_STALE_DAYS) continue;
    const open = new Set(issueList(p.issues).map((i) => i.number));
    for (const i of issueList(e.issues)) {
      if (!open.has(i.number)) continue;
      out.push({ kind: "issue", id: e.id, title: `#${i.number} ${i.title}`, where: p.name, since: e.ticketed_at, days: daysSince(e.ticketed_at, now), href: i.url, projectId: p.id });
    }
  }
  return out.sort((a, b) => a.since.localeCompare(b.since));
}
