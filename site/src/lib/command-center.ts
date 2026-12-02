// The Command center: one read that answers "what needs me, and what is running on its own?" (hub v3, R1/R5/R6).
// buildCommandCenter is pure (tested); readCommandCenter does the parallel count queries and feeds it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { currentHealth } from "./design-health";
import { nudgeList, type Outreach } from "./outreach";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export type Urgency = "ok" | "warn" | "late";
/** Yellow after 2 days of waiting, red after 5 (same light as nudges). */
export function urgency(ageDays: number | null): Urgency {
  if (ageDays === null) return "ok";
  return ageDays >= 5 ? "late" : ageDays >= 2 ? "warn" : "ok";
}

export type Step = {
  id: string;
  label: string;
  /** "you": a person has to act. "auto": an agent does it on its own. */
  kind: "you" | "auto";
  count: number;
  cta?: { label: string; href: string };
  ageDays: number | null;
  note?: string;
};
export type Area = { id: string; label: string; href: string; steps: Step[] };
export type HealthItem = { id: string; label: string; ok: boolean; detail: string; cta?: { label: string; href: string } };
export type Scoreboard = { approved: number; sent: number; replies: number };
export type CommandCenter = { scoreboard: Scoreboard; health: HealthItem[]; areas: Area[]; waiting: number };

export type CommandRaw = {
  inbox: { count: number; oldest: string | null };
  peopleNeeded: number;
  ready: number;
  drafted: { count: number; oldest: string | null };
  stale: number;
  nudges: { count: number; oldest: string | null };
  runs: { queued: number; running: number; waitingLimit: number; lastDoneAt: string | null; linkedinNote: string | null };
  runnerSeenAt: string | null;
  trackerSeenAt: string | null;
  briefBuiltAt: string | null;
  requests: { count: number; oldest: string | null };
  picks: { count: number; oldest: string | null };
  designIssues: number;
  actionsPending: number;
  notes: number;
  watch: number;
  scoreboard: Scoreboard;
};

function age(iso: string | null, now: Date): number | null {
  return iso ? Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY)) : null;
}
function ago(iso: string | null, now: Date): string {
  if (!iso) return "never";
  const h = Math.floor((now.getTime() - new Date(iso).getTime()) / HOUR);
  return h < 1 ? "just now" : h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildCommandCenter(r: CommandRaw, now: Date): CommandCenter {
  const runnerOffline = !r.runnerSeenAt || now.getTime() - new Date(r.runnerSeenAt).getTime() > 15 * 60_000;
  const waiting = r.runs.queued + r.runs.waitingLimit;
  const runnerNote = runnerOffline ? `Laptop runner offline${r.runnerSeenAt ? ` since ${ago(r.runnerSeenAt, now)}` : ""}${waiting ? ` · ${plural(waiting, "run")} waiting` : ""}` : r.runs.running ? "Running now" : "Laptop runner online";

  const step = (s: Omit<Step, "ageDays"> & { oldest?: string | null }): Step => {
    const { oldest, ...rest } = s;
    return { ...rest, ageDays: s.count > 0 ? age(oldest ?? null, now) : null };
  };

  const areas: Area[] = [
    {
      id: "jobs",
      label: "Jobs",
      href: "/jobs",
      steps: [
        step({ id: "find", label: "Find", kind: "auto", count: r.runs.running + r.runs.queued, note: r.runs.running ? "Running now" : r.runs.queued ? "Queued" : `Last run ${ago(r.runs.lastDoneAt, now)} · Wed, Fri 9:00` }),
        step({ id: "inbox", label: "Inbox", kind: "you", count: r.inbox.count, oldest: r.inbox.oldest, cta: { label: `Approve ${plural(r.inbox.count, "role")}`, href: "/jobs?tab=inbox" } }),
        step({ id: "people", label: "People", kind: "auto", count: r.peopleNeeded, note: r.peopleNeeded ? "Finding on the next run" : undefined }),
        step({ id: "drafts", label: "Drafts", kind: "auto", count: r.ready, note: r.ready ? "Drafting on the next run" : undefined }),
        step({ id: "send", label: "Send", kind: "you", count: r.drafted.count, oldest: r.drafted.oldest, cta: { label: `Send ${plural(r.drafted.count, "draft")}`, href: "/jobs?tab=pipeline" } }),
        step({ id: "nudge", label: "Nudge", kind: "you", count: r.nudges.count, oldest: r.nudges.oldest, cta: { label: `Nudge ${plural(r.nudges.count, "person", "people")}`, href: "/jobs/cold-email?filter=follow-up" } }),
        step({ id: "stale", label: "Still apply, or drop?", kind: "you", count: r.stale, cta: { label: `Review ${plural(r.stale, "stale role")}`, href: "/jobs?tab=pipeline" } }),
      ],
    },
    { id: "cold-email", label: "Cold email", href: "/jobs/cold-email", steps: [step({ id: "followup", label: "Follow up", kind: "you", count: r.nudges.count, oldest: r.nudges.oldest, cta: { label: `Nudge ${plural(r.nudges.count, "person", "people")}`, href: "/jobs/cold-email?filter=follow-up" } })] },
    { id: "today", label: "Today", href: "/today", steps: [step({ id: "actions", label: "Actions", kind: "auto", count: r.actionsPending, note: r.actionsPending ? "Queued for the nightly sync" : "Logged as they happen" }), step({ id: "brief", label: "Brief", kind: "auto", count: 0, note: `Built ${ago(r.briefBuiltAt, now)} · 7:15` })] },
    {
      id: "projects",
      label: "Projects",
      href: "/projects",
      steps: [
        step({ id: "requests", label: "Send to Claude", kind: "you", count: r.requests.count, oldest: r.requests.oldest, cta: { label: `Approve ${plural(r.requests.count, "request")}`, href: "/projects" } }),
        step({ id: "picks", label: "Design picks", kind: "you", count: r.picks.count, oldest: r.picks.oldest, cta: { label: `Review ${plural(r.picks.count, "pick")}`, href: "/projects" } }),
        step({ id: "agent", label: "Projects agent", kind: "auto", count: 0, note: "Opens PRs at 12 am" }),
      ],
    },
    { id: "design", label: "Design", href: "/design", steps: [step({ id: "health", label: "Health", kind: "you", count: r.designIssues, cta: { label: `Fix ${plural(r.designIssues, "health issue")}`, href: "/design" } })] },
    { id: "watch", label: "Watch", href: "/watch", steps: [step({ id: "notes", label: "Notes", kind: "auto", count: 0, note: `${r.watch} saved` })] },
    { id: "thoughts", label: "Thoughts", href: "/thoughts", steps: [step({ id: "wall", label: "Wall", kind: "auto", count: 0, note: `${r.notes} notes` })] },
    { id: "notepad", label: "Notepad", href: "/notepad", steps: [step({ id: "pad", label: "Notepad", kind: "auto", count: 0, note: "Synced from Notepad" })] },
  ];

  const trackerStale = !r.trackerSeenAt || now.getTime() - new Date(r.trackerSeenAt).getTime() > 3 * DAY;
  const health: HealthItem[] = [
    { id: "runner", label: "Laptop runner", ok: !runnerOffline, detail: runnerNote, cta: runnerOffline && waiting ? { label: "Run now when the laptop wakes", href: "/jobs?tab=runs" } : undefined },
    { id: "gmail", label: "Email tracker", ok: !trackerStale, detail: r.trackerSeenAt ? `Last sync ${ago(r.trackerSeenAt, now)}` : "Never synced", cta: trackerStale ? { label: "Reconnect Gmail", href: "/jobs/cold-email" } : undefined },
    { id: "linkedin", label: "LinkedIn session", ok: !r.runs.linkedinNote, detail: r.runs.linkedinNote ?? "Last run read LinkedIn", cta: r.runs.linkedinNote ? { label: "Sign in to LinkedIn", href: "/jobs?tab=runs" } : undefined },
    { id: "cloud", label: "Cloud routines", ok: !!r.briefBuiltAt && now.getTime() - new Date(r.briefBuiltAt).getTime() < 2 * DAY, detail: `Brief built ${ago(r.briefBuiltAt, now)}` },
  ];
  return { scoreboard: r.scoreboard, health, areas, waiting };
}

/** The most urgent "you" steps, oldest first: the brief's "waiting on you" list (R1). */
export function topWaiting(cc: CommandCenter, n = 3): { text: string; href: string; ageDays: number | null }[] {
  return cc.areas
    .flatMap((a) => a.steps.filter((s) => s.kind === "you" && s.count > 0 && s.cta).map((s) => ({ text: `${a.label}: ${s.cta!.label}`, href: s.cta!.href, ageDays: s.ageDays })))
    .sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1))
    .slice(0, n);
}

type Oldest = { found_at?: string; created_at?: string } | null;

export async function readCommandCenter(db: SupabaseClient, now: Date): Promise<CommandCenter> {
  const week = new Date(now.getTime() - 7 * DAY).toISOString();
  const day0 = new Date(now.getTime() - 14 * DAY).toISOString();
  const count = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);
  const oldest = <T extends Oldest>(q: PromiseLike<{ data: T[] | null }>, col: "found_at" | "created_at") => q.then((r) => (r.data?.[0] as Record<string, string> | undefined)?.[col] ?? null);
  const head = { count: "exact" as const, head: true };
  const ist = new Date(now.getTime() + 5.5 * HOUR).toISOString().slice(0, 10);

  const [inbox, inboxOld, people, ready, drafted, draftedOld, stale, outreach, runs, lastDone, lastFind, settings, tracker, brief, reqs, reqOld, picks, picksOld, health, pending, notes, watch, approved, sent, replies] = await Promise.all([
    count(db.from("job_postings").select("id", head).eq("triage", "new")),
    oldest(db.from("job_postings").select("found_at").eq("triage", "new").order("found_at").limit(1), "found_at"),
    count(db.from("job_postings").select("id", head).eq("triage", "yes").eq("stage", "people")),
    count(db.from("job_postings").select("id", head).eq("triage", "yes").eq("stage", "ready")),
    count(db.from("job_postings").select("id", head).eq("triage", "yes").eq("stage", "drafted")),
    oldest(db.from("drafts").select("created_at").eq("status", "drafted").order("created_at").limit(1), "created_at"),
    count(db.from("job_postings").select("id", head).eq("triage", "yes").in("stage", ["people", "ready", "drafted"]).lt("found_at", day0)),
    db.from("outreach_emails").select("*").gte("sent_at", new Date(now.getTime() - 60 * DAY).toISOString()),
    db.from("run_requests").select("status").in("status", ["queued", "running", "waiting-limit"]),
    db.from("run_requests").select("finished_at").eq("status", "done").order("finished_at", { ascending: false }).limit(1),
    db.from("run_requests").select("log").eq("kind", "find-jobs").in("status", ["done", "failed"]).order("created_at", { ascending: false }).limit(1),
    db.from("hub_settings").select("key,value").eq("key", "runner_seen_at"),
    db.from("outreach_emails").select("updated_at").order("updated_at", { ascending: false }).limit(1),
    db.from("briefs").select("built_at").order("built_at", { ascending: false }).limit(1),
    count(db.from("claude_requests").select("id", head).in("status", ["pending", "drafted"])),
    oldest(db.from("claude_requests").select("created_at").in("status", ["pending", "drafted"]).order("created_at").limit(1), "created_at"),
    count(db.from("design_picks").select("id", head).eq("status", "pending")),
    oldest(db.from("design_picks").select("created_at").eq("status", "pending").order("created_at").limit(1), "created_at"),
    currentHealth(db).catch(() => ({ ranAt: null, issues: [] })),
    count(db.from("action_events").select("id", head).eq("day", ist).eq("status", "pending")),
    count(db.from("notes").select("id", head).eq("status", "active")),
    count(db.from("watch_items").select("id", head)),
    count(db.from("job_postings").select("id", head).eq("triage", "yes").gte("found_at", week)),
    count(db.from("outreach_emails").select("id", head).gte("sent_at", week)),
    count(db.from("outreach_emails").select("id", head).eq("replied", true).gte("last_activity_at", week)),
  ]);

  const emails = ((outreach.data ?? []) as Outreach[]).filter((e) => nudgeList([e], now).length > 0);
  const statuses = (runs.data ?? []) as { status: string }[];
  const log = (lastFind.data?.[0] as { log?: string } | undefined)?.log ?? "";
  const linkedin = /linkedin[^;\n]*(signed out|sign in|captcha|login)/i.exec(log);
  const seen = (settings.data?.[0] as { value?: string } | undefined)?.value ?? null;

  return buildCommandCenter(
    {
      inbox: { count: inbox, oldest: inboxOld },
      peopleNeeded: people,
      ready,
      drafted: { count: Math.max(drafted, 0), oldest: draftedOld },
      stale,
      nudges: { count: emails.length, oldest: emails.map((e) => e.last_activity_at ?? e.first_open_at ?? e.sent_at).sort()[0] ?? null },
      runs: {
        queued: statuses.filter((s) => s.status === "queued").length,
        running: statuses.filter((s) => s.status === "running").length,
        waitingLimit: statuses.filter((s) => s.status === "waiting-limit").length,
        lastDoneAt: (lastDone.data?.[0] as { finished_at?: string } | undefined)?.finished_at ?? null,
        linkedinNote: linkedin ? "LinkedIn looked signed out on the last run" : null,
      },
      runnerSeenAt: seen,
      trackerSeenAt: (tracker.data?.[0] as { updated_at?: string } | undefined)?.updated_at ?? null,
      briefBuiltAt: (brief.data?.[0] as { built_at?: string } | undefined)?.built_at ?? null,
      requests: { count: reqs, oldest: reqOld },
      picks: { count: picks, oldest: picksOld },
      designIssues: health.issues.length,
      actionsPending: pending,
      notes,
      watch,
      scoreboard: { approved, sent, replies },
    },
    now,
  );
}
