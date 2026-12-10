// Server-side: gather the brief's data snapshot (last 24 hours), then build, store and email it (once a day).
import type { SupabaseClient } from "@supabase/supabase-js";
import { briefHtml, briefText, buildBrief, istDay, type BriefData, type BriefSection } from "./brief";
import { buildNeeds, readNeedsRaw } from "./today/needs";
import type { Outreach } from "./outreach";

const DAY = 24 * 60 * 60 * 1000;

export async function gatherBrief(db: SupabaseClient, now: Date): Promise<BriefData> {
  const since = new Date(now.getTime() - DAY).toISOString();
  const [needsRaw, fetches, outreach, loops, requests, cards, watch, notepad, thoughts] = await Promise.all([
    readNeedsRaw(db, now),
    db.from("source_runs").select("seen,shortlisted").gte("created_at", since),
    db.from("outreach_emails").select("*").or(`sent_at.gte.${since},first_open_at.gte.${since},reply_at.gte.${since}`).limit(500),
    db.from("loops").select("project_label,status,last_session_at,updated_at").gte("updated_at", since).limit(200),
    db.from("claude_requests").select("issue_url,pr_url").eq("status", "approved").gte("decided_at", since),
    db.from("cards").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.from("watch_items").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.from("notepad").select("id").gte("updated_at", since).limit(1),
    db.from("notes").select("id", { count: "exact", head: true }).gte("created_at", since),
  ]);
  const runs = (fetches.data ?? []) as { seen: number; shortlisted: number }[];
  const mail = (outreach.data ?? []) as Outreach[];
  const sent = mail.filter((e) => e.sent_at >= since);
  const loopRows = (loops.data ?? []) as { project_label: string; status: string }[];
  const reqs = (requests.data ?? []) as { issue_url: string | null; pr_url?: string | null }[];
  return {
    needs: buildNeeds(needsRaw),
    jobs: { fetched: runs.length > 0, found: runs.reduce((s, r) => s + r.seen, 0), kept: runs.reduce((s, r) => s + r.shortlisted, 0), newRoles: needsRaw.roles },
    cold: {
      sent: sent.length,
      to: sent.map((e) => e.company || e.recipient_name || e.recipient),
      replies: mail.filter((e) => e.replied && (e.reply_at ?? "") >= since).map((e) => e.recipient_name || e.company || e.recipient),
      opens: mail.filter((e) => e.first_open_at && e.first_open_at >= since).length,
    },
    loops: { sessions: loopRows.length, projects: loopRows.map((l) => l.project_label).filter(Boolean), open: loopRows.filter((l) => l.status !== "closed").length },
    projects: { issues: reqs.filter((r) => r.issue_url).length, prs: reqs.filter((r) => r.pr_url).length },
    design: { added: cards.count ?? 0, issues: 0 },
    notes: { watch: watch.count ?? 0, notepad: (notepad.data ?? []).length > 0, thoughts: thoughts.count ?? 0 },
  };
}

/** Build today's brief and store it. With `email`, send it via Resend unless today's brief was already emailed. */
export async function runBrief(
  db: SupabaseClient,
  now: Date,
  mail?: { base: string },
): Promise<{ day: string; sections: BriefSection[]; emailed: boolean; error: string | null }> {
  const day = istDay(now);
  const sections = buildBrief(await gatherBrief(db, now));
  let emailed = false;
  let error: string | null = null;
  if (mail) {
    const { data: prior } = await db.from("briefs").select("emailed_at").eq("day", day).maybeSingle();
    const key = process.env.RESEND_API_KEY;
    const to = process.env.BRIEF_TO;
    const from = process.env.BRIEF_FROM ?? "Hub <onboarding@resend.dev>";
    // Already sent today (the 6:00 batch): the 7:15 fallback only rebuilds.
    if (prior?.emailed_at) emailed = false;
    else if (!key || !to) error = "RESEND_API_KEY or BRIEF_TO is not set.";
    else {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject: `Morning brief · ${day}`, html: briefHtml(sections, day, mail.base), text: briefText(sections, day, mail.base) }),
      }).catch(() => null);
      emailed = !!res?.ok;
      if (!emailed) error = res ? `Resend said ${res.status}: ${(await res.text()).slice(0, 200)}` : "Resend unreachable.";
    }
  }
  await db.from("briefs").upsert({ day, built_at: now.toISOString(), sections, ...(emailed ? { emailed_at: now.toISOString(), email_error: null } : error ? { email_error: error } : {}) });
  return { day, sections, emailed, error };
}
