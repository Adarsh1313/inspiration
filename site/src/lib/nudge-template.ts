// Pure: the nudge emails, from the user's real nudge. Drafted as a reply on the same thread; the user sends.

export type NudgeVars = { first_name?: string | null; sent_weekday?: string | null; role?: string | null; company?: string | null; subject_topic?: string | null };

const hi = (v: NudgeVars) => `Hi ${v.first_name?.trim() || "there"},`;
const SIGN = "Thanks,\nAdarsh";

/** Nudge 1 or 2. With no role it falls back to the general wording ("about {subject_topic}"). */
export function renderNudge(step: 1 | 2, v: NudgeVars): string {
  const role = v.role?.trim();
  const topic = v.subject_topic?.trim();
  if (step === 1) {
    const when = v.sent_weekday?.trim() ? `my note from ${v.sent_weekday.trim()}` : "my earlier note";
    const ask = role ? ` about the ${role} role. Would love to connect if there's still a fit for the role on your team.` : topic ? ` about ${topic}. Would love to connect if it's of interest.` : ". Would love to connect if it's of interest.";
    return `${hi(v)}\n\nI know you're busy, so just floating this back to the top of your inbox.\n\nJust a follow-up on ${when}${ask}\n\n${SIGN}`;
  }
  const what = role ? `the ${role} role${v.company?.trim() ? ` at ${v.company.trim()}` : ""}` : (topic ?? "my earlier note");
  return `${hi(v)}\n\nOne last nudge on ${what}. If the timing's off, no worries at all. Happy to stay in touch.\n\n${SIGN}`;
}

const GENERIC = new Set(["hr", "jobs", "careers", "career", "hello", "hi", "info", "team", "contact", "hiring", "recruiting", "talent", "founders", "support", "admin"]);

/** First name from "Asha Rao", "asha.rao@x.com" or null. */
export function firstName(name: string | null | undefined, email?: string | null): string | null {
  const n = name?.trim().split(/\s+/)[0];
  if (n && !n.includes("@")) return n;
  const local = email?.split("@")[0]?.split(/[._-]/)[0];
  if (local && GENERIC.has(local.toLowerCase())) return null;
  return local && /^[a-z]{2,}$/i.test(local) ? local[0].toUpperCase() + local.slice(1).toLowerCase() : null;
}

/** Weekday name of the send, IST. */
export const weekdayIST = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Asia/Kolkata" });

/** Subject without Re:/Fwd: for the general variant. */
export const subjectTopic = (s: string | null | undefined) => (s ?? "").replace(/^\s*((re|fwd?):\s*)+/i, "").trim() || null;
