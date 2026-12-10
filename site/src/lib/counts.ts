// One number, one function (hub v5 decision 5). The sidebar, page tiles, Today's Needs you and the brief all call these; no page computes its own.
import type { SupabaseClient } from "@supabase/supabase-js";
import { groupLoops, type Loop } from "@/lib/loops/loops";
import { nudgeNow, type Outreach } from "./outreach";
import { HISTORY_SINCE } from "./outreach-import";

const head = { count: "exact" as const, head: true };

/** Roles waiting for a start-or-skip decision (Jobs › New). */
export async function readNewRoles(db: SupabaseClient): Promise<number> {
  const { count } = await db.from("job_postings").select("id", head).eq("triage", "new").is("parked", null);
  return count ?? 0;
}

/** A role the Pipeline list shows: started, not parked, and not closed unless it was rejected. */
export const inPipeline = (r: { stage: string; reject_reason: string | null }) => r.stage !== "closed" || r.reject_reason === "rejected";

/** Roles in the Pipeline tab: the same filter the list uses, so the tile and the list cannot disagree. */
export async function readPipelineCount(db: SupabaseClient): Promise<number> {
  const { data } = await db.from("job_postings").select("stage,reject_reason").eq("triage", "yes").is("parked", null).limit(300);
  return (data ?? []).filter(inPipeline).length;
}

/** Role emails that are due a follow-up (the Cold email tracker's "Needs follow-up"). */
export async function readFollowUps(db: SupabaseClient, now: Date): Promise<number> {
  const { data } = await db.from("outreach_emails").select("*").order("sent_at", { ascending: false }).limit(1000);
  return nudgeNow((data ?? []) as Outreach[], now).length;
}

/** Loops waiting on me (the 3 newest per project) and not snoozed. */
export async function readOpenLoops(db: SupabaseClient, now: Date): Promise<number> {
  const { data } = await db.from("loops").select("id,project_id,project_label,status,last_session_at,created_at,left_text,title,snoozed_until").neq("status", "closed").limit(500);
  const live = (data ?? []).filter((l) => !l.snoozed_until || new Date(l.snoozed_until as string) <= now) as unknown as Loop[];
  return groupLoops(live).reduce((n, g) => n + g.waiting.length, 0);
}

/** Every Jobs tab's count in one place: the home tiles and the subpage pills both read this. */
export async function readJobTabCounts(db: SupabaseClient, now: Date): Promise<Record<"new" | "pipeline" | "history" | "email" | "filter" | "companies", number>> {
  const [fresh, pipeline, history, email, filter, companies] = await Promise.all([
    readNewRoles(db),
    readPipelineCount(db),
    db.from("outreach_emails").select("id", head).eq("kind", "job").gte("sent_at", HISTORY_SINCE),
    readFollowUps(db, now),
    db.from("job_postings").select("id", head).not("parked", "is", null),
    db.from("companies").select("id", head),
  ]);
  return { new: fresh, pipeline, history: history.count ?? 0, email, filter: filter.count ?? 0, companies: companies.count ?? 0 };
}
