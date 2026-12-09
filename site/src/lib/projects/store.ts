import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClaudeRequest } from "./requests";
import type { Entry } from "./day-blocks";

export type Project = {
  id: string;
  slug: string;
  name: string;
  repo: string | null;
  local_url: string | null;
  local_path: string | null;
  live_url: string | null;
  colour: string;
  position: number;
  archived_at: string | null;
  design_wants: string[];
  design_avoid: string[];
  issues?: unknown;
  issues_synced_at?: string | null;
};

export type DesignPick = { id: string; project_id: string; card_slug: string; reason: string; status: "pending" | "approved" | "rejected"; title: string | null };
export type ProjectEntry = Entry & { project_id: string };

export const PROJECT_COLUMNS = "id,slug,name,repo,local_url,local_path,live_url,colour,position,archived_at,design_wants,design_avoid,issues,issues_synced_at";
export const ENTRY_COLUMNS = "id,project_id,day,seq,text,rev,ticketed_at,issues";

/** Every project (active and archived, in board order) with all their entries. */
export async function readProjects(supabase: SupabaseClient): Promise<{ projects: Project[]; entries: ProjectEntry[] }> {
  const [projects, entries] = await Promise.all([
    supabase.from("projects").select(PROJECT_COLUMNS).order("position").order("created_at"),
    supabase.from("project_entries").select(ENTRY_COLUMNS).order("day", { ascending: false }).order("seq", { ascending: false }),
  ]);
  if (projects.error) throw new Error(projects.error.message);
  return { projects: (projects.data ?? []) as Project[], entries: (entries.data ?? []) as ProjectEntry[] };
}

/** Pending and approved design picks with their card titles. */
export async function readPicks(supabase: SupabaseClient): Promise<DesignPick[]> {
  const { data } = await supabase.from("design_picks").select("id,project_id,card_slug,reason,status").neq("status", "rejected").order("created_at");
  const picks = (data ?? []) as Omit<DesignPick, "title">[];
  if (picks.length === 0) return [];
  const { data: cards } = await supabase.from("cards").select("slug,title").in("slug", [...new Set(picks.map((p) => p.card_slug))]);
  const titles = new Map((cards ?? []).map((c) => [c.slug as string, c.title as string]));
  return picks.map((p) => ({ ...p, title: titles.get(p.card_slug) ?? null }));
}

export async function countActiveProjects(supabase: SupabaseClient): Promise<number> {
  const { count } = await supabase.from("projects").select("id", { count: "exact", head: true }).is("archived_at", null);
  return count ?? 0;
}

/** Pending requests, plus the 30 most recent approved ones. */
export async function readRequests(supabase: SupabaseClient): Promise<ClaudeRequest[]> {
  const cols = "id,source,project_id,entry_id,ask,payload,status,issue_url,issue_number,created_at,draft_title,draft_body,draft_error,session_url,sent_at";
  const [pending, approved] = await Promise.all([
    supabase.from("claude_requests").select(cols).in("status", ["pending", "drafting", "drafted"]).order("created_at"),
    supabase.from("claude_requests").select(cols).in("status", ["approved", "done"]).order("decided_at", { ascending: false }).limit(30),
  ]);
  return [...((pending.data ?? []) as ClaudeRequest[]), ...((approved.data ?? []) as ClaudeRequest[])];
}
