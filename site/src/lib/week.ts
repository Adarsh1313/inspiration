// The Command center's week strip: what runs on its own and what is due from Adarsh, Monday to Sunday (IST). Pure.
import { addBusinessDays } from "./business-days";
import { NUDGE1_DAYS, NUDGE2_DAYS, nudgeDue, type Outreach } from "./outreach";

const DAY = 24 * 60 * 60 * 1000;
const IST = 5.5 * 60 * 60 * 1000;
export const STALE_DAYS = 14; // R10: approved with no outreach

export type WeekEvent = {
  id: string;
  day: string; // YYYY-MM-DD, IST
  time: string | null; // "07:15", IST
  kind: "auto" | "you";
  title: string;
  what: string;
  href: string;
  overdue?: boolean;
};
export type WeekDay = { date: string; label: string; dayNum: number; isToday: boolean; isPast: boolean; events: WeekEvent[] };

/** Scheduled automations. Times are IST; days are ISO weekdays (1 = Monday). Source of each schedule in `source`. */
export const SCHEDULE: { id: string; time: string; days: number[]; title: string; what: string; href: string; source: string }[] = [
  { id: "nightly", time: "00:00", days: [1, 2, 3, 4, 5, 6, 7], title: "Nightly agents", what: "Cloud routines: the projects agent turns approved issues into pull requests, and the action sync drafts queued nudges in Gmail. Your laptop can be off.", href: "/projects", source: "docs/routines" },
  { id: "brief", time: "07:15", days: [1, 2, 3, 4, 5, 6, 7], title: "Morning brief", what: "Built from the Command center and emailed: what is new, what agents did overnight, and the top waiting items.", href: "/today", source: "site/vercel.json" },
  { id: "find-jobs", time: "09:00", days: [3, 5], title: "Find jobs", what: "The laptop runner searches all ten sources for 0–2 year PM roles in India and puts high-fit ones in your Inbox. Skipped if you ran it in the last 2 days; runs on wake if the laptop was asleep.", href: "/jobs?tab=runs", source: "tools/scripts/install-runner.ps1" },
];

export const istDate = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const isoWeekday = (iso: string) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** Monday of the IST week that holds `now`. */
export function weekStart(now: Date): string {
  const today = istDate(now);
  return addDays(today, 1 - isoWeekday(today));
}

export type WeekInput = {
  outreach: Outreach[];
  approved: { id: string; company: string | null; role: string; found_at: string }[];
  draftsWaiting: number;
  issueDrafts: number;
};

export function buildWeek(input: WeekInput, now: Date): WeekDay[] {
  const start = weekStart(now);
  const today = istDate(now);
  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const d = new Date(`${date}T00:00:00Z`);
    return { date, label: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }), dayNum: d.getUTCDate(), isToday: date === today, isPast: date < today, events: [] };
  });
  const byDate = new Map(days.map((d) => [d.date, d]));
  const put = (e: WeekEvent) => {
    // Anything already due lands on today, flagged, so nothing slips into a past column unseen.
    const day = e.day < today ? today : e.day;
    byDate.get(day)?.events.push({ ...e, day, overdue: e.overdue ?? e.day < today });
  };

  for (const s of SCHEDULE) for (const d of days) if (s.days.includes(isoWeekday(d.date))) d.events.push({ id: `${s.id}-${d.date}`, day: d.date, time: s.time, kind: "auto", title: s.title, what: s.what, href: s.href });

  for (const e of input.outreach) {
    if (!e.job_id || e.reply_at || e.bounced || e.archived_at || e.nudge_status === "queued" || e.nudge2_at) continue;
    const step = e.nudge1_at ? 2 : 1;
    const due = istDate(addBusinessDays(e.sent_at, step === 1 ? NUDGE1_DAYS : NUDGE2_DAYS));
    if (due > days[6].date) continue;
    const who = e.recipient_name ?? e.recipient;
    put({ id: `nudge-${e.id}`, day: due, time: null, kind: "you", title: `Nudge ${step} · ${who}`, what: `No reply from ${e.company ?? "them"} to "${e.subject}". Nudge ${step} is due ${step === 1 ? NUDGE1_DAYS : NUDGE2_DAYS} business days after the send.`, href: "/jobs/cold-email?bucket=nudgeNow", overdue: nudgeDue(e, now) > 0 && due < today });
  }

  for (const r of input.approved) {
    const due = istDate(new Date(new Date(r.found_at).getTime() + STALE_DAYS * DAY));
    if (due > days[6].date) continue;
    put({ id: `stale-${r.id}`, day: due, time: null, kind: "you", title: `Still apply: ${r.company ?? r.role}?`, what: `You approved ${r.role}${r.company ? ` at ${r.company}` : ""} ${STALE_DAYS} days ago and nothing has gone out. Apply, reach out, or drop it.`, href: "/jobs?tab=pipeline" });
  }

  if (input.draftsWaiting > 0) put({ id: "drafts", day: today, time: null, kind: "you", title: `Send ${input.draftsWaiting} draft${input.draftsWaiting === 1 ? "" : "s"}`, what: "Outreach drafts are ready in Gmail. Review, attach your resume and send.", href: "/jobs?tab=pipeline" });
  if (input.issueDrafts > 0) put({ id: "issues", day: today, time: null, kind: "you", title: `Approve ${input.issueDrafts} issue draft${input.issueDrafts === 1 ? "" : "s"}`, what: "Claude wrote structured GitHub issues from your project notes. Approve or edit them; the nightly agent opens a PR for each one you approve.", href: "/projects" });

  for (const d of days) d.events.sort((a, b) => (a.time ?? "99") .localeCompare(b.time ?? "99") || Number(a.kind === "auto") - Number(b.kind === "auto"));
  return days;
}

import type { SupabaseClient } from "@supabase/supabase-js";
type Db = SupabaseClient;

/** One parallel batch; runs beside readCommandCenter so the page still makes a single round of queries. */
export async function readWeek(db: Db, now: Date): Promise<WeekDay[]> {
  const since = new Date(now.getTime() - 60 * DAY).toISOString();
  const head = { count: "exact" as const, head: true };
  const [outreach, approved, drafts, issues] = await Promise.all([
    db.from("outreach_emails").select("*").not("job_id", "is", null).is("reply_at", null).eq("bounced", false).gte("sent_at", since),
    db.from("job_postings").select("id,company,role,found_at").eq("triage", "yes").in("stage", ["people", "ready", "drafted"]),
    db.from("drafts").select("id", head).eq("status", "drafted"),
    db.from("claude_requests").select("id", head).eq("status", "drafted"),
  ]);
  return buildWeek({ outreach: outreach.data ?? [], approved: approved.data ?? [], draftsWaiting: drafts.count ?? 0, issueDrafts: issues.count ?? 0 }, now);
}
