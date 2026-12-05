// Pure: how many years of experience a role asks for, and where that came from. No I/O.
// Order: the board's own field, then a regex over the JD, then (caller-supplied) Haiku's reading, then title words.

export type ExpSource = "board" | "jd" | "llm" | "title" | "none";
export type ExpBucket = "junior" | "unknown" | "senior";
export type Experience = { min: number | null; max: number | null; evidence: string | null; source: ExpSource; bucket: ExpBucket };

/** The most years a role may ask for at the bottom of its range and still count as "0–2 yrs". */
export const JUNIOR_MAX_MIN = 2;

const NUM = String.raw`(\d{1,2}(?:\.\d)?)`;
const RANGE = new RegExp(String.raw`${NUM}\s*(?:-|–|—|to)\s*${NUM}\s*\+?\s*(?:years?|yrs?)\b`, "i");
const PLUS = new RegExp(String.raw`${NUM}\s*\+\s*(?:years?|yrs?)\b`, "i");
const SINGLE = new RegExp(String.raw`(?:at least|minimum(?: of)?|min\.?|over|more than)?\s*${NUM}\s*(?:years?|yrs?)\b`, "i");
const FRESHER = /\b(freshers?|fresh graduates?|new grads?|entry[- ]level|no (?:prior |previous )?experience|0 (?:years?|yrs?))\b/i;

/** "0-2 Yrs", "3+ years", "fresher", "at least 5 years" → { min, max } or null. */
export function parseYears(text: string | null | undefined): { min: number; max: number | null } | null {
  const t = (text ?? "").trim();
  if (!t) return null;
  const r = t.match(RANGE);
  if (r) {
    const a = Number(r[1]);
    const b = Number(r[2]);
    return { min: Math.min(a, b), max: Math.max(a, b) };
  }
  const p = t.match(PLUS);
  if (p) return { min: Number(p[1]), max: null };
  if (FRESHER.test(t) && !/\d\s*(?:years?|yrs?)/i.test(t)) return { min: 0, max: 0 };
  const s = t.match(SINGLE);
  if (s) {
    const n = Number(s[1]);
    const open = /at least|minimum|min\.?|over|more than/i.test(s[0]);
    return { min: n, max: open ? null : n };
  }
  if (/\bany\b|new grads? ok/i.test(t)) return { min: 0, max: null };
  return null;
}

/** A job's years from the board's own field ("0-2 Yrs", YC "3+ years"). */
export function fromBoardField(field: string | null | undefined): { min: number; max: number | null; evidence: string } | null {
  const y = parseYears(field);
  return y && field ? { ...y, evidence: field.trim() } : null;
}

const SENTENCE = /[^.!?\n•●▪]+[.!?]?/g;

/** The first sentence in a JD that talks about experience and gives years, with the years. */
export function fromJd(jd: string | null | undefined): { min: number; max: number | null; evidence: string } | null {
  if (!jd) return null;
  const sentences = jd.replace(/\s+/g, " ").match(SENTENCE) ?? [];
  const mentions = (s: string) => /experience|exp\b|years of|yrs of|background/i.test(s);
  for (const s of sentences) {
    if (!mentions(s)) continue;
    const y = parseYears(s);
    if (y) return { ...y, evidence: clip(s.trim()) };
  }
  for (const s of sentences) {
    if (FRESHER.test(s)) return { min: 0, max: 0, evidence: clip(s.trim()) };
  }
  return null;
}

/** Title words that mean the role is senior. */
const SENIOR_TITLE = /\b(senior|sr\.?|lead|principal|staff|head of|director|vp|vice president|group|associate director|manager ii|manager iii|iii|iv)\b/i;

export function fromTitle(title: string | null | undefined): { evidence: string } | null {
  const m = (title ?? "").match(SENIOR_TITLE);
  return m ? { evidence: `Title says "${m[0]}"` } : null;
}

function clip(s: string, n = 200): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

export function bucketFor(min: number | null): ExpBucket {
  if (min === null) return "unknown";
  return min <= JUNIOR_MAX_MIN ? "junior" : "senior";
}

export type ExpInput = {
  title?: string | null;
  boardField?: string | null;
  jd?: string | null;
  /** Haiku's reading of the JD, when the first two found nothing. */
  llm?: { min: number | null; max?: number | null; quote?: string | null } | null;
};

/** True when the board field and the JD regex both found nothing and there is a JD for Haiku to read. */
export function needsLlm(input: ExpInput): boolean {
  return !!input.jd && input.jd.trim().length > 80 && !fromBoardField(input.boardField) && !fromJd(input.jd);
}

export function resolveExperience(input: ExpInput): Experience {
  const board = fromBoardField(input.boardField);
  if (board) return { min: board.min, max: board.max, evidence: board.evidence, source: "board", bucket: bucketFor(board.min) };
  const jd = fromJd(input.jd);
  if (jd) return { min: jd.min, max: jd.max, evidence: jd.evidence, source: "jd", bucket: bucketFor(jd.min) };
  if (input.llm && typeof input.llm.min === "number" && input.llm.min >= 0) {
    return { min: input.llm.min, max: input.llm.max ?? null, evidence: input.llm.quote ? clip(input.llm.quote) : null, source: "llm", bucket: bucketFor(input.llm.min) };
  }
  const t = fromTitle(input.title);
  if (t) return { min: null, max: null, evidence: t.evidence, source: "title", bucket: "senior" };
  return { min: null, max: null, evidence: null, source: "none", bucket: "unknown" };
}

/** "0–2 yrs", "3+ yrs", "Freshers", or "" when nothing is known. */
export function yearsLabel(min: number | null, max: number | null): string {
  if (min === null) return "";
  if (min === 0 && max === 0) return "Freshers";
  if (max === null) return `${min}+ yrs`;
  if (min === max) return `${min} ${min === 1 ? "yr" : "yrs"}`;
  return `${min}–${max} yrs`;
}

export type ReviewRole = { exp_bucket: ExpBucket | null; found_at: string };

/** Split roles into the three To review groups. Unset buckets count as "doesn't say". Newest first. */
export function groupReview<T extends ReviewRole>(roles: T[]): { junior: T[]; unknown: T[]; senior: T[] } {
  const sorted = [...roles].sort((a, b) => b.found_at.localeCompare(a.found_at));
  return {
    junior: sorted.filter((r) => r.exp_bucket === "junior"),
    unknown: sorted.filter((r) => r.exp_bucket === "unknown" || r.exp_bucket === null),
    senior: sorted.filter((r) => r.exp_bucket === "senior"),
  };
}
