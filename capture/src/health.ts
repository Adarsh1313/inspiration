// Pure: what is wrong with one design card, given facts the runner gathered. No I/O.

export type IssueKind = "dead-link" | "missing-poster" | "missing-clip" | "not-enriched" | "needs-review";
export type Issue = { slug: string; kind: IssueKind; detail: string };

export type HealthCard = {
  slug: string;
  kind: string;
  source_url: string | null;
  poster_sm: string | null;
  preview: string | null;
  media_status: "pending" | "ready" | "failed";
  media_error: string | null;
  summary: string | null;
  tags: string[];
  mood: Record<string, unknown>;
  needs_review: boolean;
};

/** HTTP status of the source link, 0 for a network failure or timeout, null when not checked. */
export type HealthFacts = { linkStatus: number | null };

/** Kinds whose card is about motion, so a clip is expected. */
const MOTION = new Set(["animation", "micro-interaction"]);

/** Sites often refuse bots (401/403/429) while the page is fine, so only real misses count as dead. */
export function isDead(status: number | null): boolean {
  if (status === null) return false;
  if (status === 0) return true;
  return status === 404 || status === 410 || status >= 500;
}

export function cardIssues(card: HealthCard, facts: HealthFacts): Issue[] {
  const out: Issue[] = [];
  const add = (kind: IssueKind, detail: string) => out.push({ slug: card.slug, kind, detail });

  if (card.source_url && isDead(facts.linkStatus)) add("dead-link", facts.linkStatus ? `Source returned ${facts.linkStatus}.` : "Source did not respond.");
  if (card.media_status !== "pending" && !card.poster_sm) add("missing-poster", card.media_error ?? "No poster image.");
  if (MOTION.has(card.kind) && card.media_status !== "pending" && !card.preview) add("missing-clip", "Motion card without a clip.");
  const enriched = !!card.summary?.trim() && card.tags.length > 0 && Object.keys(card.mood ?? {}).length > 0;
  if (!enriched) add("not-enriched", "Missing summary, tags or mood (run /enrich-cards).");
  if (card.needs_review) add("needs-review", "Flagged for review.");
  return out;
}
