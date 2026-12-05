// Pure: the jobs funnel (bands, counts, what is waiting) and the "today" task list, in funnel order. No I/O.
import type { ExpBucket } from "./experience";
import type { Stage } from "./pipeline";

export type FunnelKey = "found" | "review" | "shortlisted" | "contacts" | "ready" | "sent" | "replied" | "interview";

export type FunnelRole = {
  company: string | null;
  triage: "new" | "yes" | "no";
  stage: Stage;
  exp_bucket: ExpBucket | null;
  found_at: string;
};
export type FunnelMail = { job_id: string | null; recipient_name: string | null; recipient: string; company: string | null; replied: boolean; bounced: boolean; sent_at: string; archived_at: string | null; due: boolean; opens: number };
export type FunnelInput = { roles: FunnelRole[]; mail: FunnelMail[]; uncheckedNew: number; now: Date };

export type Band = { key: FunnelKey; label: string; count: number; waiting: boolean; href: string; width: number };
export type Task = { key: FunnelKey; tag: string; title: string; detail: string; cta: string; href: string };

const DAY = 24 * 60 * 60 * 1000;
export const FOUND_WINDOW_DAYS = 7;

const LABEL: Record<FunnelKey, string> = {
  found: "Found this week",
  review: "To review",
  shortlisted: "Shortlisted",
  contacts: "Need contacts",
  ready: "Email ready",
  sent: "Sent",
  replied: "Replied",
  interview: "Interview",
};
const HREF: Record<FunnelKey, string> = {
  found: "/jobs/review?show=all",
  review: "/jobs/review",
  shortlisted: "/jobs/stage/shortlisted",
  contacts: "/jobs/stage/contacts",
  ready: "/jobs/stage/ready",
  sent: "/jobs/cold-email?view=job",
  replied: "/jobs/cold-email?view=job&focus=replied",
  interview: "/jobs/stage/interview",
};
/** Widths are the shape of the funnel, not data. */
export const BAND_WIDTH: Record<FunnelKey, number> = { found: 100, review: 90, shortlisted: 79, contacts: 68, ready: 57, sent: 46, replied: 35, interview: 24 };
export const FUNNEL_ORDER: FunnelKey[] = ["found", "review", "shortlisted", "contacts", "ready", "sent", "replied", "interview"];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function numbers(i: FunnelInput) {
  const since = i.now.getTime() - FOUND_WINDOW_DAYS * DAY;
  const recent = i.roles.filter((r) => new Date(r.found_at).getTime() >= since);
  const inReview = i.roles.filter((r) => r.triage === "new" && r.exp_bucket !== "senior");
  const yes = i.roles.filter((r) => r.triage === "yes" && r.stage !== "closed");
  const job = i.mail.filter((m) => m.job_id && !m.archived_at);
  return {
    found: recent.length + i.uncheckedNew,
    review: inReview.length,
    junior: inReview.filter((r) => r.exp_bucket === "junior").length,
    unknown: inReview.length - inReview.filter((r) => r.exp_bucket === "junior").length,
    shortlisted: yes.length,
    contactsRoles: yes.filter((r) => r.stage === "people"),
    readyRoles: yes.filter((r) => r.stage === "ready" || r.stage === "drafted"),
    sent: job.length,
    followUps: job.filter((m) => m.due && !m.replied && !m.bounced),
    replied: job.filter((m) => m.replied),
    interview: yes.filter((r) => r.stage === "interview").length,
  };
}

export function funnelBands(i: FunnelInput): Band[] {
  const n = numbers(i);
  const counts: Record<FunnelKey, number> = { found: n.found, review: n.review, shortlisted: n.shortlisted, contacts: n.contactsRoles.length, ready: n.readyRoles.length, sent: n.sent, replied: n.replied.length, interview: n.interview };
  const waiting: Record<FunnelKey, boolean> = {
    found: false,
    review: n.review > 0,
    shortlisted: false,
    contacts: n.contactsRoles.length > 0,
    ready: n.readyRoles.length > 0,
    sent: n.followUps.length > 0,
    replied: n.replied.length > 0,
    interview: false,
  };
  return FUNNEL_ORDER.map((key) => ({ key, label: LABEL[key], count: counts[key], waiting: waiting[key], href: HREF[key], width: BAND_WIDTH[key] }));
}

const names = (xs: string[], max = 3) => (xs.length > max ? `${xs.slice(0, max).join(", ")} +${xs.length - max}` : xs.join(", "));
const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))];

/** One plain line per stage that has work, in funnel order. Stages with nothing to do get no line. */
export function todayTasks(i: FunnelInput): Task[] {
  const n = numbers(i);
  const tasks: Task[] = [];
  if (n.review > 0) {
    const parts = [n.junior ? `${n.junior} say 0–2 yrs` : null, n.unknown ? `${n.unknown} don't say` : null, i.uncheckedNew ? `${i.uncheckedNew} more links not checked yet` : null].filter(Boolean);
    tasks.push({ key: "review", tag: "To review", title: `Look at ${plural(n.review, "new role")}`, detail: parts.join(" · "), cta: "Review →", href: HREF.review });
  } else if (i.uncheckedNew > 0) {
    tasks.push({ key: "review", tag: "To review", title: `Skim ${plural(i.uncheckedNew, "unchecked link")}`, detail: "found but not opened by the bot", cta: "Skim →", href: "/jobs/review?show=links" });
  }
  if (n.contactsRoles.length > 0) {
    const cos = uniq(n.contactsRoles.map((r) => r.company));
    tasks.push({ key: "contacts", tag: "Need contacts", title: `Find people at ${plural(cos.length, "company", "companies")}`, detail: `${names(cos)} · you said Yes, nobody to email yet`, cta: "Add people →", href: HREF.contacts });
  }
  if (n.readyRoles.length > 0) {
    tasks.push({ key: "ready", tag: "Email ready", title: `Send ${plural(n.readyRoles.length, "draft")}`, detail: "waiting in Gmail with your resume", cta: "See them →", href: HREF.ready });
  }
  if (n.followUps.length > 0) {
    const warm = n.followUps.filter((m) => m.opens >= 2).length;
    tasks.push({ key: "sent", tag: "Sent", title: `Follow up with ${plural(n.followUps.length, "person", "people")}`, detail: `no reply in 3+ days${warm ? ` · ${warm} opened it more than once` : ""}`, cta: "Follow up →", href: "/jobs/cold-email?view=job&focus=follow-up" });
  }
  if (n.replied.length > 0) {
    const who = n.replied.map((m) => `${m.recipient_name || m.recipient}${m.company ? ` (${m.company})` : ""}`);
    tasks.push({ key: "replied", tag: "Replied", title: `Answer ${plural(n.replied.length, "reply", "replies")}`, detail: names(who, 2), cta: "Reply →", href: HREF.replied });
  }
  return tasks;
}

/** The "Found" line under the header: "41 links found, 6 worth a look". */
export function foundLine(i: FunnelInput): string {
  const n = numbers(i);
  return `${plural(n.found, "link")} found this week, ${n.review} worth a look`;
}
