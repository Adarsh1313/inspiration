// Server-side: check one card right after it is saved and record a health run (the CLI checks all of them).
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertPublicUrl, cardIssues, type HealthCard, type Issue } from "@hub/capture";

const COLUMNS = "slug,kind,source_url,poster_sm,preview,media_status,media_error,summary,tags,mood,needs_review";

async function linkStatus(url: string): Promise<number> {
  try {
    const u = assertPublicUrl(url);
    return (await fetch(u, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(5000) })).status;
  } catch {
    return 0;
  }
}

export async function checkCardHealth(supabase: SupabaseClient, slug: string): Promise<Issue[]> {
  const { data } = await supabase.from("cards").select(COLUMNS).eq("slug", slug).maybeSingle();
  if (!data) return [];
  const card = data as HealthCard;
  const issues = cardIssues(card, { linkStatus: card.source_url ? await linkStatus(card.source_url) : null });
  await supabase.from("design_health").insert({ scope: slug, checked: 1, issues });
  return issues;
}

export type HealthRun = { id: string; ran_at: string; scope: string; checked: number; issues: Issue[] };

/**
 * Current issues: the latest full run, with any newer single-card runs replacing that card's entries.
 */
export async function currentHealth(supabase: SupabaseClient): Promise<{ ranAt: string | null; issues: Issue[] }> {
  const { data: full } = await supabase.from("design_health").select("id,ran_at,scope,checked,issues").eq("scope", "all").order("ran_at", { ascending: false }).limit(1).maybeSingle();
  const since = (full as HealthRun | null)?.ran_at ?? "1970-01-01";
  const { data: singles } = await supabase.from("design_health").select("id,ran_at,scope,checked,issues").neq("scope", "all").gt("ran_at", since).order("ran_at");
  return { ranAt: (full as HealthRun | null)?.ran_at ?? null, issues: mergeRuns((full as HealthRun | null)?.issues ?? [], (singles ?? []) as HealthRun[]) };
}

/** Later single-card runs replace that card's issues from the full run. Pure. */
export function mergeRuns(base: Issue[], singles: Pick<HealthRun, "scope" | "issues">[]): Issue[] {
  let out = base;
  for (const run of singles) out = [...out.filter((i) => i.slug !== run.scope), ...run.issues];
  return out;
}
