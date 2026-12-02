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

export type HealthGroup = { kind: Issue["kind"]; label: string; what: string; fix: "claude" | "manual"; how: string; issues: Issue[] };

/** What each issue type means and how it gets fixed. "claude" kinds can be queued from the hub (R12). */
const INFO: Record<Issue["kind"], Omit<HealthGroup, "kind" | "issues">> = {
  "not-enriched": { label: "Not enriched", what: "No summary, tags or mood yet, so filters and search cannot find these.", fix: "claude", how: "Claude reads each source and fills them in." },
  "needs-review": { label: "Needs review", what: "The shelf or kind was a guess at capture time.", fix: "claude", how: "Claude checks what the link is and corrects it." },
  "dead-link": { label: "Dead link", what: "The source URL no longer answers.", fix: "manual", how: "Open the card; replace the link or archive it." },
  "missing-poster": { label: "No poster", what: "The card has no still image, so it shows blank in the grid.", fix: "manual", how: "Re-capture it with /add-ref, or paste a screenshot." },
  "missing-clip": { label: "No clip", what: "A motion card without its hover clip.", fix: "manual", how: "Re-capture it with /add-ref." },
};
const ORDER: Issue["kind"][] = ["not-enriched", "needs-review", "missing-poster", "missing-clip", "dead-link"];

export function groupIssues(issues: Issue[]): HealthGroup[] {
  return ORDER.flatMap((kind) => {
    const list = issues.filter((i) => i.kind === kind);
    return list.length ? [{ kind, ...INFO[kind], issues: list }] : [];
  });
}

/** The slugs Claude can fix, capped to one run's worth. */
export function fixableSlugs(issues: Issue[], max = 10): string[] {
  return [...new Set(issues.filter((i) => INFO[i.kind].fix === "claude").map((i) => i.slug))].slice(0, max);
}
