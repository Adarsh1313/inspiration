// Pure: reading the user's Gmail sent mail into cold-email history, and matching sent mail to hub drafts. No I/O.
import { companyKey } from "./jobs/pipeline";
import { bucketOf, type Outreach } from "./outreach";

/** Tracking restarted on 7 Dec 2026; older sent mail is imported by hand only. */
export const HISTORY_SINCE = "2026-12-07T00:00:00+05:30";
/** Personal addresses that are never job outreach. */
export const IGNORED_RECIPIENTS = ["adarshbharathwaj13@gmail.com", "bharath1112@gmail.com"];

export type SentMail = { thread_id: string; to: string; to_name?: string | null; subject: string; body: string; sent_at: string };
export type KnownCompany = { id: string; name: string; domain: string | null };
export type Classified = { company: KnownCompany | null; kind: "job" | "general" | "skip"; reason: string };

const FREE_MAIL = /@(gmail|googlemail|yahoo|outlook|hotmail|icloud|proton(mail)?|live|aol|rediffmail|me)\./i;
const ROBOT = /^(no-?reply|noreply|do-?not-?reply|notifications?|newsletter|support|billing|receipts?|orders?|calendar|mailer-daemon|postmaster)@/i;
const NOT_COLD = /^(accepted|declined|tentative|invitation|updated invitation|canceled|cancelled)( event)?:|unsubscribe|order #|receipt|invoice/i;
const OUTREACH_WORDS = /\b(role|position|opening|opportunit(y|ies)|resume|cv|portfolio|apply|applying|hiring|team|product|design(er)?|reach(ing)? out|connect|chat|teardown)\b/i;

const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;

/** A known company whose name appears as whole words in the subject or body, or whose domain is the recipient's. Longest name wins. */
export function findCompany(msg: Pick<SentMail, "to" | "subject" | "body">, companies: KnownCompany[]): KnownCompany | null {
  const host = msg.to.split("@")[1]?.toLowerCase() ?? "";
  const byDomain = companies.find((c) => c.domain && (host === c.domain.toLowerCase() || host.endsWith(`.${c.domain.toLowerCase()}`)));
  if (byDomain) return byDomain;
  const text = words(`${msg.subject} ${msg.body}`);
  const hits = companies.filter((c) => {
    const key = companyKey(c.name);
    const name = words(c.name).trim();
    return key.length >= 3 && name.length >= 3 && text.includes(` ${name} `);
  });
  return hits.sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}

/**
 * Sent mail since 7 Dec 2026 → job (a known company is named, or it is their domain), general (cold-looking mail to a
 * work address with no known company), or skip (personal, robots, invites, receipts, older mail, mail to myself).
 */
export function classifySentMail(msg: SentMail, companies: KnownCompany[], me = ""): Classified {
  if (Number.isNaN(Date.parse(msg.sent_at)) || Date.parse(msg.sent_at) < Date.parse(HISTORY_SINCE)) return { company: null, kind: "skip", reason: "before 7 Dec" };
  const to = msg.to.trim().toLowerCase();
  if (!to.includes("@") || (me && to === me.toLowerCase())) return { company: null, kind: "skip", reason: "to me" };
  if (IGNORED_RECIPIENTS.includes(to)) return { company: null, kind: "skip", reason: "personal" };
  if (ROBOT.test(to)) return { company: null, kind: "skip", reason: "robot address" };
  if (NOT_COLD.test(msg.subject) || /unsubscribe/i.test(msg.body)) return { company: null, kind: "skip", reason: "invite, receipt or newsletter" };
  const company = findCompany(msg, companies);
  if (company) return { company, kind: "job", reason: "company named" };
  if (FREE_MAIL.test(to)) return { company: null, kind: "skip", reason: "personal" };
  if (OUTREACH_WORDS.test(`${msg.subject} ${msg.body}`)) return { company: null, kind: "general", reason: "cold mail, no known company" };
  return { company: null, kind: "skip", reason: "personal" };
}

const bareSubject = (s: string) => s.replace(/^\s*((re|fwd?):\s*)+/i, "").trim().toLowerCase();

/** The hub draft a sent message came from: same recipient, and the same thread or the same subject. */
export function matchDraft<D extends { id: string; to: string | null; subject: string; thread_id?: string | null; status: string }>(msg: Pick<SentMail, "to" | "subject" | "thread_id">, drafts: D[]): D | null {
  const to = msg.to.trim().toLowerCase();
  const mine = drafts.filter((d) => d.to && d.to.toLowerCase() === to && d.status !== "failed");
  return mine.find((d) => d.thread_id && d.thread_id === msg.thread_id) ?? mine.find((d) => bareSubject(d.subject) === bareSubject(msg.subject)) ?? null;
}

/** Validate the sync's batch of sent mail. */
export function parseSentBatch(raw: unknown): SentMail[] {
  const list = Array.isArray((raw as { messages?: unknown })?.messages) ? (raw as { messages: unknown[] }).messages : [];
  return list.slice(0, 300).flatMap((x) => {
    const m = x as Record<string, unknown>;
    const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const to = s(m.to, 254).toLowerCase().replace(/^.*<([^>]+)>.*$/, "$1");
    const sent = typeof m.sent_at === "string" && !Number.isNaN(Date.parse(m.sent_at)) ? new Date(m.sent_at).toISOString() : null;
    if (!s(m.thread_id, 100) || !to.includes("@") || !sent) return [];
    return [{ thread_id: s(m.thread_id, 100), to, to_name: s(m.to_name, 120) || null, subject: s(m.subject, 300), body: s(m.body, 4000), sent_at: sent }];
  });
}

// ---- History tab ----

export type HistoryFilter = "all" | "nudge" | "interview" | "rejected" | "quiet";
export const HISTORY_FILTERS: [HistoryFilter, string][] = [["all", "All"], ["nudge", "Nudge due"], ["interview", "Interview"], ["rejected", "Rejected"], ["quiet", "Gone quiet"]];

type JobState = { stage: string; reject_reason: string | null } | undefined;

/** Every job cold email since 7 Dec, newest first, narrowed by filter. Interview / Rejected come from the role's confirmed stage. */
export function historyRows<T extends Outreach>(list: T[], jobs: Map<string, JobState>, filter: HistoryFilter, now: Date): T[] {
  const job = (e: T) => (e.job_id ? jobs.get(e.job_id) : undefined);
  const keep = (e: T) => {
    switch (filter) {
      case "all":
        return true;
      case "nudge":
        return bucketOf(e, now) === "nudgeNow";
      case "interview":
        return job(e)?.stage === "interview";
      case "rejected":
        return job(e)?.stage === "closed" && job(e)?.reject_reason === "rejected";
      case "quiet":
        return bucketOf(e, now) === "quiet";
    }
  };
  return list
    .filter((e) => (e.kind ?? "job") === "job" && !IGNORED_RECIPIENTS.includes(e.recipient.toLowerCase()) && e.sent_at >= new Date(HISTORY_SINCE).toISOString())
    .filter(keep)
    .sort((a, b) => b.sent_at.localeCompare(a.sent_at));
}
