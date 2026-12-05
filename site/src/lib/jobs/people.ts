// Pure: who to email for a role (at most 3, relevant only) and where a Pipeline row stands. No I/O.
import { bucketOf, nudgeDue, type Outreach } from "../outreach";
import { guessPersonRole, type PersonRole, type Stage } from "./pipeline";

export const MAX_PEOPLE = 3;

export type Candidate = { id: string; name: string; title: string | null; email: string | null; person_role: PersonRole | null; reached_out?: boolean };
export type Tier = "founder" | "manager" | "close" | "hr";

const FUNCTIONS: [string, RegExp][] = [
  ["design", /\b(design|designer|ux|ui|visual|brand|creative)\b/],
  ["product", /\b(product|pm|cpo)\b/],
  ["engineering", /\b(engineer(ing)?|developer|software|frontend|backend|full[- ]?stack|cto|tech)\b/],
  ["data", /\b(data|analyst|analytics|ml|machine learning|ai)\b/],
  ["growth", /\b(growth|marketing|content|community)\b/],
];
const SENIOR = /\b(head|director|manager|lead|vp|vice president|chief|principal)\b/;
const IRRELEVANT = /\b(recruiting (ops|operations|coordinator)|sales|account (executive|manager)|finance|accounting|legal|counsel|bdr|sdr|customer success|office manager)\b/;
const FOUNDER = /\b(founder|co-?founder|ceo)\b/;

const functionsOf = (text: string) => new Set(FUNCTIONS.filter(([, re]) => re.test(text)).map(([f]) => f));

/** Where a person sits for a role, or null when they are not relevant. */
export function tierFor(c: Candidate, role: string): Tier | null {
  const title = (c.title ?? "").toLowerCase();
  const kind = c.person_role ?? guessPersonRole(c.title);
  if (kind === "founder" || FOUNDER.test(title)) return "founder";
  if (IRRELEVANT.test(title)) return null;
  // A role has one function, the first that matches ("Product Designer" is design, not product).
  const want = FUNCTIONS.find(([, re]) => re.test(role.toLowerCase()))?.[0];
  const shared = !!want && functionsOf(title).has(want);
  if (shared && SENIOR.test(title)) return "manager";
  if (shared || kind === "pm" || /\b(product manager|lead)\b/.test(title)) return "close";
  if (kind === "hr") return "hr";
  return null;
}

const RANK: Record<Tier, number> = { founder: 0, manager: 1, close: 2, hr: 3 };

/** Up to 3 people with an email: founder first, then the hiring manager, then someone close to the role (HR only to fill a gap). Deduped by email. */
export function pickPeople<T extends Candidate>(candidates: T[], role: string): (T & { tier: Tier })[] {
  const seen = new Set<string>();
  return candidates
    .flatMap((c) => {
      const tier = tierFor(c, role);
      return tier && c.email && !c.reached_out ? [{ ...c, tier }] : [];
    })
    .sort((a, b) => RANK[a.tier] - RANK[b.tier])
    .filter((c) => {
      const k = c.email!.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_PEOPLE);
}

export type AfterSend = "waiting" | "nudge-due" | "nudged" | "replied" | "interview" | "rejected" | "gone-quiet";
export const AFTER_SEND_LABEL: Record<AfterSend, string> = { waiting: "Waiting", "nudge-due": "Nudge due", nudged: "Nudged", replied: "Replied", interview: "Interview", rejected: "Rejected", "gone-quiet": "Gone quiet" };

/**
 * After-send status of a job from its emails: Interview / Rejected (only once you confirmed them, via the stage)
 * → Replied → Nudge due → Gone quiet (every live email quiet) → Nudged → Waiting. Null before anything is sent.
 */
export function pipelineStatus(job: { stage: Stage; reject_reason?: string | null }, emails: Outreach[], now: Date): AfterSend | null {
  if (job.stage === "interview") return "interview";
  if (job.stage === "closed" && job.reject_reason === "rejected") return "rejected";
  const live = emails.filter((e) => !e.bounced);
  if (!live.length) return null;
  if (live.some((e) => e.reply_at)) return "replied";
  const open = live.filter((e) => !e.archived_at);
  if (open.some((e) => nudgeDue(e, now) > 0)) return "nudge-due";
  if (open.length && open.every((e) => bucketOf(e, now) === "quiet")) return "gone-quiet";
  if (live.some((e) => e.nudge1_at)) return "nudged";
  return "waiting";
}

export type StepState = "done" | "running" | "failed" | "todo" | "na";
export type RowSteps = { people: StepState; teardown: StepState; draft: StepState; sent: StepState };

/**
 * People → Teardown → Draft → Sent for one Pipeline row. `running` while an after-yes run is queued or working;
 * `failed` once it finished without the step's output. Teardown is n.a. when nobody picked is a founder.
 */
export function rowSteps(i: { picked: { tier: Tier }[]; hasTeardown: boolean; drafts: number; sent: boolean; run: "active" | "finished" | null }): RowSteps {
  const pending: StepState = i.run === "active" ? "running" : i.run === "finished" ? "failed" : "todo";
  const people: StepState = i.picked.length ? "done" : pending;
  const founder = i.picked.some((p) => p.tier === "founder");
  const teardown: StepState = !i.picked.length ? "todo" : !founder ? "na" : i.hasTeardown ? "done" : pending;
  const draft: StepState = i.sent || (i.picked.length > 0 && i.drafts >= i.picked.length) ? "done" : i.drafts > 0 ? "running" : i.picked.length ? pending : "todo";
  return { people, teardown, draft, sent: i.sent ? "done" : "todo" };
}
