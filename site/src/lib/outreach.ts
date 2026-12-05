// Pure logic for cold email: follow-up rules, filters, linking to roles and contacts. No I/O.
import { companyKey, type Stage } from "./jobs/pipeline";

export type Outreach = {
  id: string;
  tracker_id: string;
  recipient: string;
  recipient_name: string | null;
  company: string | null;
  subject: string;
  thread_id: string | null;
  sent_at: string;
  first_open_at: string | null;
  last_activity_at: string | null;
  opens: number;
  replied: boolean;
  bounced: boolean;
  job_id: string | null;
  contact_id: string | null;
  nudge_status: "none" | "queued" | "drafted";
  archived_at?: string | null;
  kind?: "job" | "general";
};

export type OutreachFilter = "follow-up" | "opened" | "unopened" | "replied" | "linked" | "all";
export const OUTREACH_FILTERS: [OutreachFilter, string][] = [
  ["linked", "Role emails"],
  ["follow-up", "Needs follow-up"],
  ["opened", "Opened"],
  ["unopened", "Not opened"],
  ["replied", "Replied"],
  ["all", "All"],
];
/** The view you land on: only threads tied to a role. Everything else sits behind a filter. */
export const DEFAULT_OUTREACH_FILTER: OutreachFilter = "linked";

const DAY = 24 * 60 * 60 * 1000;

/** Opened, no reply, not bounced, and the last activity (or send) is at least `days` old, and not nudged yet. */
export function needsFollowUp(e: Pick<Outreach, "first_open_at" | "last_activity_at" | "sent_at" | "replied" | "bounced" | "nudge_status">, days: number, now: Date): boolean {
  if (e.replied || e.bounced || !e.first_open_at || e.nudge_status !== "none") return false;
  const last = new Date(e.last_activity_at ?? e.first_open_at ?? e.sent_at).getTime();
  return now.getTime() - last >= days * DAY;
}

/** Whole days since the last sign of life (open, activity or send). The nudge clock. */
export function daysWaiting(e: Pick<Outreach, "first_open_at" | "last_activity_at" | "sent_at">, now: Date): number {
  const last = new Date(e.last_activity_at ?? e.first_open_at ?? e.sent_at).getTime();
  return Math.max(0, Math.floor((now.getTime() - last) / DAY));
}

/** Traffic light for a waiting thread: yellow at 2 days, red at 5 (same as the Command center). */
export function waitLevel(days: number): "ok" | "warn" | "late" {
  return days >= 5 ? "late" : days >= 2 ? "warn" : "ok";
}

/** The emails that need a nudge: tied to a role, opened, quiet for `days`, not nudged yet. One definition for the nav, the Command center and the page. */
export function nudgeList<T extends Outreach>(list: T[], now: Date, days = 3): T[] {
  return list.filter((e) => !!e.job_id && needsFollowUp(e, days, now));
}

export function filterOutreach<T extends Outreach>(list: T[], filter: OutreachFilter, now: Date, days = 3): T[] {
  const keep = (e: T) => {
    switch (filter) {
      case "follow-up":
        return needsFollowUp(e, days, now);
      case "opened":
        return !!e.first_open_at;
      case "unopened":
        return !e.first_open_at && !e.bounced;
      case "replied":
        return e.replied;
      case "linked":
        return !!e.job_id;
      case "all":
        return true;
    }
  };
  return list.filter(keep).sort((a, b) => b.sent_at.localeCompare(a.sent_at));
}

const FREE_MAIL = new Set(["gmail", "googlemail", "yahoo", "outlook", "hotmail", "icloud", "proton", "protonmail", "live", "aol"]);

/** A company name guessed from an address ("asha@superkalam.com" → "Superkalam"), or null for personal mail. */
export function companyFromDomain(address: string): string | null {
  const host = address.split("@")[1]?.toLowerCase();
  if (!host) return null;
  const parts = host.split(".");
  const name = parts.length > 2 && /^(co|com|org|net|ac)$/.test(parts[parts.length - 2]) ? parts[parts.length - 3] : parts[parts.length - 2];
  if (!name || FREE_MAIL.has(name)) return null;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * Link an email to a contact (by address) and a role: the contact's company's open role, else a company name match
 * with exactly one open role. Roles that are closed are never linked.
 */
export function matchOutreach(
  e: Pick<Outreach, "recipient" | "company">,
  contacts: { id: string; company_id: string; email: string | null }[],
  companies: { id: string; name: string }[],
  roles: { id: string; company_id: string | null; stage: Stage; triage: string }[],
): { contact_id: string | null; job_id: string | null } {
  const open = (companyId: string) => roles.filter((r) => r.company_id === companyId && r.stage !== "closed" && r.triage === "yes");
  const contact = contacts.find((c) => c.email && c.email.toLowerCase() === e.recipient.toLowerCase());
  if (contact) {
    const rs = open(contact.company_id);
    return { contact_id: contact.id, job_id: rs.length === 1 ? rs[0].id : (rs[0]?.id ?? null) };
  }
  const name = e.company ?? companyFromDomain(e.recipient);
  if (!name) return { contact_id: null, job_id: null };
  const company = companies.find((c) => companyKey(c.name) === companyKey(name));
  const rs = company ? open(company.id) : [];
  return { contact_id: null, job_id: rs.length === 1 ? rs[0].id : null };
}

/** Where a linked role should be after this email, or null to leave it. */
export function stageFromOutreach(e: Pick<Outreach, "replied" | "bounced">, current: Stage): Stage | null {
  if (current === "closed") return null;
  if (e.replied) return current === "replied" ? null : "replied";
  if (e.bounced) return null;
  return current === "people" || current === "ready" || current === "drafted" ? "reached-out" : null;
}

export type IncomingSummary = {
  tracker_id: string;
  recipient: string;
  recipient_name?: string;
  company?: string;
  subject?: string;
  thread_id?: string;
  sent_at: string;
  first_open_at?: string | null;
  last_activity_at?: string | null;
  opens?: number;
  replied?: boolean;
  bounced?: boolean;
  kind?: "job" | "general";
  archived_at?: string | null;
};

const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);

/** Validate the tracker's batch; malformed rows are dropped. */
export function parseSummaries(raw: unknown): IncomingSummary[] {
  const list = Array.isArray((raw as { emails?: unknown })?.emails) ? (raw as { emails: unknown[] }).emails : [];
  return list.slice(0, 200).flatMap((x) => {
    const s = x as Record<string, unknown>;
    const sent = iso(s.sent_at);
    if (typeof s.tracker_id !== "string" || typeof s.recipient !== "string" || !s.recipient.includes("@") || !sent) return [];
    const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
    return [{
      tracker_id: s.tracker_id.slice(0, 100),
      recipient: s.recipient.trim().toLowerCase().slice(0, 254),
      recipient_name: str(s.recipient_name, 120),
      company: str(s.company, 120),
      subject: str(s.subject, 300),
      thread_id: str(s.thread_id, 100),
      sent_at: sent,
      first_open_at: iso(s.first_open_at),
      last_activity_at: iso(s.last_activity_at),
      opens: typeof s.opens === "number" && s.opens >= 0 ? Math.floor(s.opens) : 0,
      replied: s.replied === true,
      bounced: s.bounced === true,
      kind: s.kind === "general" ? "general" : "job",
      archived_at: iso(s.archived_at),
    }];
  });
}

export type OutreachView = "job" | "general" | "archived";
export const OUTREACH_VIEWS: [OutreachView, string][] = [["job", "Job outreach"], ["general", "General outreach"], ["archived", "Archived"]];

const kindOf = (e: Outreach): "job" | "general" => e.kind ?? (e.job_id ? "job" : "general");

/** Job outreach is tied to a role, general outreach is not, archived is hidden from both and kept. */
export function viewOutreach<T extends Outreach>(list: T[], view: OutreachView): T[] {
  return list.filter((e) => (view === "archived" ? !!e.archived_at : !e.archived_at && (view === "job" ? kindOf(e) === "job" : kindOf(e) === "general")));
}

export type OutreachColumns<T> = { reply: T[]; follow: T[]; waiting: T[]; bounced: T[] };

/** Three urgency columns: reply now (they answered), follow up (quiet 3+ days, warm first), waiting (sent recently). Bounced on the side. */
export function urgencyColumns<T extends Outreach>(list: T[], now: Date, days = 3): OutreachColumns<T> {
  const sorted = [...list].sort((a, b) => b.sent_at.localeCompare(a.sent_at));
  const live = sorted.filter((e) => !e.bounced);
  const reply = live.filter((e) => e.replied);
  const open = live.filter((e) => !e.replied);
  const follow = open.filter((e) => daysWaiting(e, now) >= days).sort((a, b) => b.opens - a.opens || daysWaiting(b, now) - daysWaiting(a, now));
  const waiting = open.filter((e) => daysWaiting(e, now) < days);
  return { reply, follow, waiting, bounced: sorted.filter((e) => e.bounced) };
}
