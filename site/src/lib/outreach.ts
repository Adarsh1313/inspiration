// Pure logic for cold email: follow-up rules, filters, linking to roles and contacts. No I/O.
import { businessDaysBetween } from "./business-days";
import { companyKey, type Stage } from "./jobs/pipeline";

export type Outreach = {
  reply_checked_at?: string | null;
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
  reply_at?: string | null;
  reply_from?: string | null;
  reply_snippet?: string | null;
  nudge1_at?: string | null;
  nudge2_at?: string | null;
  reply_suggestion?: "interview" | "rejected" | "replied" | null;
  reply_suggestion_reason?: string | null;
  reply_suggestion_state?: "confirmed" | "dismissed" | null;
};

const DAY = 24 * 60 * 60 * 1000;

/** Whole days since the last sign of life (open, activity or send). */
export function daysWaiting(e: Pick<Outreach, "first_open_at" | "last_activity_at" | "sent_at">, now: Date): number {
  const last = new Date(e.last_activity_at ?? e.first_open_at ?? e.sent_at).getTime();
  return Math.max(0, Math.floor((now.getTime() - last) / DAY));
}

export const NUDGE1_DAYS = 3;
export const NUDGE2_DAYS = 9;
export const QUIET_DAYS = 10;

type NudgeFields = Pick<Outreach, "sent_at" | "reply_at" | "archived_at" | "bounced" | "nudge1_at" | "nudge2_at" | "nudge_status">;

/** Which nudge is due now: 1 after 3 business days with no nudge, 2 after 9 (from the send) once nudge 1 exists, never a third. A queued nudge is not due again. */
export function nudgeDue(e: NudgeFields, now: Date): 0 | 1 | 2 {
  if (e.reply_at || e.archived_at || e.bounced || e.nudge_status === "queued") return 0;
  const since = businessDaysBetween(e.sent_at, now);
  if (!e.nudge1_at) return since >= NUDGE1_DAYS ? 1 : 0;
  if (!e.nudge2_at) return since >= NUDGE2_DAYS ? 2 : 0;
  return 0;
}

/** Last time we wrote to them: the send or the latest nudge. The gone-quiet clock. */
export function lastTouch(e: Pick<Outreach, "sent_at" | "nudge1_at" | "nudge2_at">): string {
  return [e.sent_at, e.nudge1_at, e.nudge2_at].filter((x): x is string => !!x).sort().at(-1)!;
}

export function isGoneQuiet(e: NudgeFields, now: Date): boolean {
  return !e.reply_at && !e.archived_at && !e.bounced && businessDaysBetween(lastTouch(e), now) >= QUIET_DAYS;
}

export type BucketKey = "nudgeNow" | "replied" | "notOpened" | "quiet" | "archived" | "waiting" | "bounced";
/** The big tabs, in order. Waiting and bounced are not tabs. */
export const BUCKET_TABS: [BucketKey, string][] = [
  ["nudgeNow", "Nudge now"],
  ["replied", "They replied"],
  ["notOpened", "Not opened"],
  ["quiet", "Gone quiet"],
  ["archived", "Archived"],
];

/**
 * One bucket per row, first match wins: Archived → They replied (a real reply, never the tracker flag) → bounced →
 * Gone quiet → Nudge now → Not opened → Waiting. Newest first inside each bucket.
 */
export function bucketOf(e: Outreach, now: Date): BucketKey {
  if (e.archived_at) return "archived";
  if (e.reply_at) return "replied";
  if (e.bounced) return "bounced";
  if (isGoneQuiet(e, now)) return "quiet";
  if (nudgeDue(e, now) > 0) return "nudgeNow";
  if (!e.first_open_at) return "notOpened";
  return "waiting";
}

export function bucketOutreach<T extends Outreach>(list: T[], now: Date): Record<BucketKey, T[]> {
  const out: Record<BucketKey, T[]> = { nudgeNow: [], replied: [], notOpened: [], quiet: [], archived: [], waiting: [], bounced: [] };
  for (const e of [...list].sort((a, b) => b.sent_at.localeCompare(a.sent_at))) out[bucketOf(e, now)].push(e);
  return out;
}

/** Nudges due on role emails: one definition for the nav count, the Command center, the brief and the page. */
export function nudgeNow<T extends Outreach>(list: T[], now: Date): T[] {
  return list.filter((e) => e.kind !== "general" && bucketOf(e, now) === "nudgeNow");
}

export type ReplyEvidence = { from: string; at: string; snippet?: string; subject?: string; auto_submitted?: string | null };

/** A real reply: from someone else, not a bounce, not an auto-reply. Opens never count. */
export function realReply(r: ReplyEvidence, me: string): { ok: true } | { ok: false; reason: "mine" | "bounce" | "auto" | "invalid" } {
  const from = (r.from ?? "").toLowerCase();
  if (!from.includes("@") || Number.isNaN(Date.parse(r.at))) return { ok: false, reason: "invalid" };
  if (me && from.includes(me.toLowerCase())) return { ok: false, reason: "mine" };
  if (/mailer-daemon|postmaster/.test(from)) return { ok: false, reason: "bounce" };
  if (r.auto_submitted && r.auto_submitted.toLowerCase() !== "no") return { ok: false, reason: "auto" };
  if (/out of (the )?office|automatic reply|auto-?reply|autoreply/i.test(`${r.subject ?? ""} ${r.snippet ?? ""}`)) return { ok: false, reason: "auto" };
  return { ok: true };
}

/** Validate the sync's reply payload. */
export function parseReply(raw: unknown): ReplyEvidence | null {
  const s = (raw ?? {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
  const from = str(s.from, 254);
  const at = typeof s.at === "string" && !Number.isNaN(Date.parse(s.at)) ? new Date(s.at).toISOString() : null;
  if (!from || !at) return null;
  return { from, at, snippet: str(s.snippet, 500), subject: str(s.subject, 300), auto_submitted: str(s.auto_submitted, 60) ?? null };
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

const kindOf = (e: Outreach): "job" | "general" => e.kind ?? (e.job_id ? "job" : "general");

/** Jobs | General toggle. Archived rows stay in the Jobs list (they have their own bucket); General hides them. */
export function byKind<T extends Outreach>(list: T[], kind: "job" | "general"): T[] {
  return list.filter((e) => kindOf(e) === kind && (kind === "job" || !e.archived_at));
}

/** The Gmail thread when we know it, else a Gmail search for mail to that person. */
export function gmailUrl(e: Pick<Outreach, "thread_id" | "recipient">): string {
  return e.thread_id ? `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(e.thread_id)}` : `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(`to:${e.recipient}`)}`;
}

/** Short status for a row's chip. */
export function statusLabel(e: Outreach, now: Date): string {
  const b = bucketOf(e, now);
  if (b === "nudgeNow") return `Nudge ${nudgeDue(e, now)} due`;
  if (e.nudge_status === "queued") return "Nudge queued";
  return { replied: "Replied", notOpened: "Not opened", quiet: "Gone quiet", archived: "Archived", waiting: e.nudge2_at ? "Nudged twice" : e.nudge1_at ? "Nudged" : "Waiting", bounced: "Bounced" }[b];
}

/** Mail that is not real outreach: demo and test rows (example.com domains) and anything addressed to the owner. */
export function isTestMail(recipient: string, me = ""): boolean {
  const r = recipient.trim().toLowerCase();
  return /(^|\.)example\.(com|org|net)$/.test(r.split("@")[1] ?? "") || (!!me && r === me.toLowerCase());
}

/** The Status cell: a ✓ / ✓✓ / ↩ label, and a small second line ("3 times"). */
export function statusCell(e: Outreach, now: Date): { label: string; sub: string | null } {
  const b = bucketOf(e, now);
  const sub = e.opens > 0 ? `${e.opens} ${e.opens === 1 ? "time" : "times"}` : null;
  if (b === "replied") return { label: "↩ Replied", sub };
  if (b === "bounced" || b === "archived") return { label: statusLabel(e, now), sub: null };
  if (b === "nudgeNow") return { label: statusLabel(e, now), sub: e.first_open_at ? `Opened${sub ? ` ${sub}` : ""}` : "Not opened" };
  if (e.first_open_at) return { label: b === "quiet" ? "✓✓ Gone quiet" : "✓✓ Opened", sub };
  return { label: e.nudge_status === "queued" ? "Nudge queued" : b === "quiet" ? "✓ Gone quiet" : "✓ Not opened", sub: null };
}

export type Turn = "yours" | "nudge" | "theirs" | "closed";
/** Who owes the next move. A reply newer than our last send or nudge is ours to answer; bounced and archived are closed. */
export function turnOf(e: Outreach, now: Date): Turn {
  if (e.archived_at || e.bounced) return "closed";
  if (e.reply_at) return new Date(e.reply_at).getTime() > new Date(lastTouch(e)).getTime() ? "yours" : "theirs";
  return nudgeDue(e, now) > 0 ? "nudge" : "theirs";
}
