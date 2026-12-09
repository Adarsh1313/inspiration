// Deterministic filters. No model calls: window, location, title family, company size, dedupe.
import type { RawJob } from "./types";

export const WINDOW_DAYS = 14;
export const MAX_COMPANY_SIZE = 1000;

const INDIA = /\b(india|bengaluru|bangalore|mumbai|delhi|ncr|gurgaon|gurugram|noida|hyderabad|pune|chennai|kolkata|ahmedabad|jaipur|kochi|indore|chandigarh)\b/i;
// PM-family titles (the role profile): product, APM, program, founder's office, chief of staff, bizops, growth, GTM, strategy, operations.
const INCLUDE = /\b(product|pm|apm|tpm|founder'?s?\s+office|chief of staff|business (analyst|operations|associate|development)|biz\s?ops|strategy|strategic|operations|ops|growth|gtm|go[- ]to[- ]market|program|project manager|analyst|associate|generalist|management trainee|partnerships?)\b/i;
const EXCLUDE = /\b(engineer|developer|sde|devops|designer|sales|account executive|recruit|talent|legal|counsel|accountant|support|customer success|data scientist|ml|intern(ship)?)\b/i;

export type Verdict = { keep: true; flags: string[] } | { keep: false; reason: "old" | "no-date" | "location" | "title" | "size" };

const daysBetween = (a: string, now: Date) => (now.getTime() - new Date(a).getTime()) / 86_400_000;

export function judge(j: RawJob, now: Date): Verdict {
  if (!INCLUDE.test(j.title) || EXCLUDE.test(j.title)) return { keep: false, reason: "title" };
  const loc = `${j.location} ${j.remote ? "remote" : ""}`;
  const inIndia = INDIA.test(loc) || (/remote/i.test(loc) && INDIA.test(j.jd_text.slice(0, 600)));
  if (!inIndia) return { keep: false, reason: "location" };
  if (j.company_size != null && j.company_size > MAX_COMPANY_SIZE) return { keep: false, reason: "size" };
  if (!j.posted_on) return { keep: false, reason: "no-date" };
  if (daysBetween(j.posted_on, now) > WINDOW_DAYS) return { keep: false, reason: "old" };
  return { keep: true, flags: j.company_size == null ? ["size unknown"] : [] };
}

export const jobKey = (j: Pick<RawJob, "source" | "slug" | "ats_id">) => `${j.source}:${j.slug}:${j.ats_id}`;

/** Drop repeats of the same (source, slug, id), keeping the first. */
export function dedupe(jobs: RawJob[]): RawJob[] {
  const seen = new Set<string>();
  return jobs.filter((j) => {
    const k = jobKey(j);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export type Funnel = { seen: number; opened: number; blocked: number; has_date: number; has_experience: number; passed: number };
export const emptyFunnel = (): Funnel => ({ seen: 0, opened: 0, blocked: 0, has_date: 0, has_experience: 0, passed: 0 });

/** Jobs a source returned but the rules could not judge (no date, no description) go to the unchecked lane. */
export function uncheckedReason(j: RawJob, v: Verdict): "no-date" | "no-jd" | null {
  if (!v.keep && v.reason === "no-date") return "no-date";
  if (v.keep && !j.jd_text.trim() && !j.board_years) return "no-jd";
  return null;
}
