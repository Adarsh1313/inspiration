// "Needs you": at most 5 things to act on today. Rank: replies, drafts to send, roles to decide, open loops.
import type { SupabaseClient } from "@supabase/supabase-js";
import { readNewRoles } from "../counts";
import type { Outreach } from "../outreach";

export const NEEDS_MAX = 5;
const DAY = 24 * 60 * 60 * 1000;

export type NeedKind = "reply" | "draft" | "role" | "loop";
/** `id` is set on loops, so Today can close one in place. */
export type Need = { kind: NeedKind; text: string; href: string; cta: string; id?: string };

export type NeedsRaw = {
  replies: { who: string; subject: string }[];
  drafts: { company: string }[];
  roles: number;
  loops: { id?: string; title: string; project: string; url: string | null }[];
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Names capped at 3, then "and N more". */
export function names(list: string[], cap = 3): string {
  const u = [...new Set(list.filter(Boolean))];
  return u.length <= cap ? u.join(", ") : `${u.slice(0, cap).join(", ")} and ${u.length - cap} more`;
}

type MailRow = { thread_id?: string | null; recipient: string; sent_at: string; replied?: boolean; reply_at?: string | null };

/** Open replies: one per thread (recipient when there is no thread), and only while their newest reply is later than your newest sent email in it. */
export function openReplies<T extends MailRow>(rows: T[]): T[] {
  const threads = new Map<string, T[]>();
  for (const r of rows) {
    const k = r.thread_id || `to:${r.recipient}`;
    threads.set(k, [...(threads.get(k) ?? []), r]);
  }
  const out: T[] = [];
  for (const list of threads.values()) {
    const lastSent = list.reduce((m, r) => (r.sent_at > m ? r.sent_at : m), "");
    const newest = list.filter((r) => r.replied && r.reply_at).sort((a, b) => (b.reply_at! > a.reply_at! ? 1 : -1))[0];
    if (newest && new Date(newest.reply_at!).getTime() > new Date(lastSent).getTime()) out.push(newest);
  }
  return out.sort((a, b) => (b.reply_at! > a.reply_at! ? 1 : -1));
}

/** Ranked list, capped. `more` is how many ranked items did not fit. */
export function buildNeeds(r: NeedsRaw): { items: Need[]; more: number; moreHref: string } {
  const all: Need[] = [
    ...r.replies.map((x) => ({ kind: "reply" as const, text: `${x.who} replied to "${x.subject}"`, href: "/jobs/cold-email?filter=replied", cta: "Open thread" })),
    ...(r.drafts.length ? [{ kind: "draft" as const, text: `${plural(r.drafts.length, "Gmail draft")} ready to send: ${names(r.drafts.map((d) => d.company))}`, href: "/jobs?tab=pipeline", cta: "Pipeline" }] : []),
    ...(r.roles ? [{ kind: "role" as const, text: `${plural(r.roles, "new role")} to start or skip`, href: "/jobs?tab=new", cta: "Jobs, New" }] : []),
    ...r.loops.map((l) => ({ kind: "loop" as const, text: `${l.project || "Chat"} left open: ${l.title}`, href: l.url || "/loops", cta: "Open chat", ...(l.id ? { id: l.id } : {}) })),
  ];
  const rest = all.slice(NEEDS_MAX);
  // "and N more" opens the page the hidden items live on; Today when they are mixed.
  const moreHref = rest.length && rest.every((x) => x.href === rest[0].href) ? rest[0].href : "/today";
  return { items: all.slice(0, NEEDS_MAX), more: rest.length, moreHref };
}

export async function readNeedsRaw(db: SupabaseClient, now: Date): Promise<NeedsRaw> {
  const week = new Date(now.getTime() - 7 * DAY).toISOString();
  const [outreach, drafted, roles, loops] = await Promise.all([
    db.from("outreach_emails").select("*").eq("replied", true).gte("reply_at", week).is("archived_at", null).order("reply_at", { ascending: false }).limit(20),
    db.from("job_postings").select("company").eq("triage", "yes").eq("stage", "drafted").limit(50),
    readNewRoles(db),
    db.from("loops").select("id,title,project_label,chat_url,status,last_session_at,updated_at,snoozed_until").neq("status", "closed").gte("updated_at", week).limit(50),
  ]);
  // Your later emails in those threads decide whether the last word is still theirs.
  const replied = (outreach.data ?? []) as Outreach[];
  const threadIds = [...new Set(replied.map((e) => e.thread_id).filter(Boolean))] as string[];
  const mine = threadIds.length
    ? ((await db.from("outreach_emails").select("thread_id,recipient,sent_at").in("thread_id", threadIds).is("archived_at", null)).data ?? [])
    : [];
  const replies = openReplies<MailRow & Partial<Outreach>>([...replied, ...(mine as MailRow[])]);
  const open = (loops.data ?? []).filter((l) => !l.snoozed_until || new Date(l.snoozed_until as string) <= now);
  return {
    replies: replies.map((e) => ({ who: e.recipient_name || e.company || e.recipient, subject: e.subject ?? "" })),
    drafts: (drafted.data ?? []).map((d) => ({ company: (d.company as string) ?? "" })),
    roles,
    loops: open.map((l) => ({ id: l.id as string, title: l.title as string, project: (l.project_label as string) ?? "", url: (l.chat_url as string | null) ?? null })),
  };
}
