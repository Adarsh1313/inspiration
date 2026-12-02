// Server-side: gather the brief's data snapshot (last 24 hours, plus what is waiting), then build, store and email it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { briefHtml, briefText, buildBrief, istDay, type BriefData, type BriefSection } from "./brief";
import { readCommandCenter, topWaiting } from "./command-center";
import { currentHealth } from "./design-health";
import { needsFollowUp, type Outreach } from "./outreach";

export async function gatherBrief(db: SupabaseClient, now: Date): Promise<BriefData> {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const yesterday = istDay(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const [inbox, requests, picks, outreach, runs, drafts, nudges, issues, watchSaved, watchNotes, thoughts, events, health] = await Promise.all([
    db.from("job_postings").select("id,company,role").eq("triage", "new").order("found_at", { ascending: false }).limit(50),
    db.from("claude_requests").select("id", { count: "exact", head: true }).in("status", ["pending", "drafted"]),
    db.from("design_picks").select("card_slug,project_id").eq("status", "pending"),
    db.from("outreach_emails").select("*").gte("sent_at", new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000).toISOString()),
    db.from("run_requests").select("kind,status").gte("created_at", since).in("status", ["done", "failed", "skipped"]),
    db.from("drafts").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.from("outreach_emails").select("id", { count: "exact", head: true }).eq("nudge_status", "drafted").gte("nudged_at", since),
    db.from("claude_requests").select("issue_url,payload,ask").eq("status", "approved").gte("decided_at", since),
    db.from("action_events").select("id", { count: "exact", head: true }).eq("category", "watch").eq("kind", "save").gte("at", since),
    db.from("action_events").select("id", { count: "exact", head: true }).eq("category", "watch").eq("kind", "note").gte("at", since),
    db.from("notes").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.from("action_events").select("category,status,title").eq("day", yesterday),
    currentHealth(db).catch(() => ({ ranAt: null, issues: [] })),
  ]);
  const cc = await readCommandCenter(db, now).catch(() => null);
  const projectIds = [...new Set((picks.data ?? []).map((p) => p.project_id as string))];
  const { data: projects } = projectIds.length ? await db.from("projects").select("id,name").in("id", projectIds) : { data: [] };
  const projectName = new Map((projects ?? []).map((p) => [p.id as string, p.name as string]));
  const emails = (outreach.data ?? []) as Outreach[];
  return {
    inbox: (inbox.data ?? []) as BriefData["inbox"],
    pendingRequests: requests.count ?? 0,
    pendingPicks: (picks.data ?? []).map((p) => ({ project: projectName.get(p.project_id as string) ?? "a project", title: p.card_slug as string })),
    followUps: emails.filter((e) => needsFollowUp(e, 3, now)).map((e) => ({ recipient: e.recipient_name || e.recipient, subject: e.subject })),
    runs: (runs.data ?? []) as BriefData["runs"],
    draftsMade: drafts.count ?? 0,
    nudgesDrafted: nudges.count ?? 0,
    issuesOpened: (issues.data ?? []).filter((i) => i.issue_url).map((i) => ({ title: (i.ask as string) || "Approved request", url: i.issue_url as string })),
    opens: emails.filter((e) => e.first_open_at && e.first_open_at >= since).map((e) => ({ recipient: e.recipient_name || e.recipient, subject: e.subject })),
    replies: emails.filter((e) => e.replied && (e.last_activity_at ?? "") >= since).map((e) => ({ recipient: e.recipient_name || e.recipient, subject: e.subject })),
    health: { issues: health.issues.length, ranAt: health.ranAt },
    watchSaved: watchSaved.count ?? 0,
    watchNotes: watchNotes.count ?? 0,
    thoughtsAdded: thoughts.count ?? 0,
    yesterday: (events.data ?? []) as BriefData["yesterday"],
    waiting: cc ? topWaiting(cc, 3) : undefined,
  };
}

/** Build today's brief, store it, and email it when `email` is set and Resend is configured. */
export async function runBrief(db: SupabaseClient, now: Date, base: string, email: boolean): Promise<{ day: string; sections: BriefSection[]; emailed: boolean; error: string | null }> {
  const day = istDay(now);
  const sections = buildBrief(await gatherBrief(db, now));
  let emailed = false;
  let error: string | null = null;
  if (email) {
    const key = process.env.RESEND_API_KEY;
    const to = process.env.BRIEF_TO;
    const from = process.env.BRIEF_FROM ?? "Hub <onboarding@resend.dev>";
    if (!key || !to) error = "RESEND_API_KEY or BRIEF_TO is not set.";
    else {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject: `Morning brief · ${day}`, html: briefHtml(sections, day, base), text: briefText(sections, day, base) }),
      }).catch(() => null);
      emailed = !!res?.ok;
      if (!emailed) error = res ? `Resend said ${res.status}: ${(await res.text()).slice(0, 200)}` : "Resend unreachable.";
    }
  }
  await db.from("briefs").upsert({ day, built_at: now.toISOString(), sections, ...(emailed ? { emailed_at: now.toISOString(), email_error: null } : error ? { email_error: error } : {}) });
  return { day, sections, emailed, error };
}
