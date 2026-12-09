// Server-side: gather the brief's data snapshot (last 24 hours), then build and store it. No email (v4): the brief lives on Today.
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildBrief, istDay, type BriefData, type BriefSection } from "./brief";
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

/** Build today's brief and store it. */
export async function runBrief(db: SupabaseClient, now: Date): Promise<{ day: string; sections: BriefSection[] }> {
  const day = istDay(now);
  const sections = buildBrief(await gatherBrief(db, now));
  await db.from("briefs").upsert({ day, built_at: now.toISOString(), sections });
  return { day, sections };
}
