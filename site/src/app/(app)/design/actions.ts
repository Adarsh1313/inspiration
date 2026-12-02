"use server";

import { revalidatePath } from "next/cache";
import { mergeMood, parseCardEdit, type CardEditInput } from "@/lib/card-edit";
import { logAction } from "@/lib/actions-log";
import { serverClient } from "@/lib/supabase";

export type ActionResult = { ok: true } | { ok: false; error: string };

const FAILED: ActionResult = { ok: false, error: "That did not save. Try again." };

async function update(slug: string, patch: Record<string, unknown>): Promise<ActionResult> {
  const supabase = await serverClient();
  const { data, error } = await supabase.from("cards").update(patch).eq("slug", slug).select("slug");
  if (error || !data?.length) return FAILED;
  revalidatePath("/design"); // edits never change the nav counts
  return { ok: true };
}

export async function setPinned(slug: string, pinned: boolean): Promise<ActionResult> {
  return update(slug, { pinned });
}

/** Archiving hides a card from the grid and from agents. Restoring puts it back as active. */
export async function setArchived(slug: string, archived: boolean): Promise<ActionResult> {
  return update(slug, { status: archived ? "archived" : "active" });
}

/** Removes the card's media from Storage first, then the row (its capture tasks go with it). */
export async function deleteCard(slug: string): Promise<ActionResult> {
  const supabase = await serverClient();
  const { data: card } = await supabase.from("cards").select("poster_sm,poster_lg,preview,original").eq("slug", slug).maybeSingle();
  if (!card) return { ok: false, error: "That card is already gone." };

  const paths = [...new Set([card.poster_sm, card.poster_lg, card.preview, card.original].filter((p): p is string => !!p))];
  if (paths.length) {
    const { error } = await supabase.storage.from("media").remove(paths);
    if (error) return { ok: false, error: "Could not remove the card's media, so nothing was deleted." };
  }
  const { error } = await supabase.from("cards").delete().eq("slug", slug);
  if (error) return FAILED;
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateCard(slug: string, input: CardEditInput): Promise<ActionResult> {
  const parsed = parseCardEdit(input);
  if (!parsed.ok) return parsed;
  const { title, summary, shelf, tags, mood } = parsed.value;

  const supabase = await serverClient();
  const { data: existing } = await supabase.from("cards").select("mood").eq("slug", slug).maybeSingle();
  if (!existing) return { ok: false, error: "That card no longer exists." };
  return update(slug, { title, summary: summary || null, shelf, tags, mood: mergeMood(existing.mood ?? {}, mood) });
}

/** Design health "Fix with Claude": queue an enrich run for these cards on the laptop runner (R12). */
export async function fixCardsWithClaude(slugs: string[]): Promise<ActionResult> {
  const clean = [...new Set(slugs)].filter((s) => /^[a-z0-9-]{1,120}$/.test(s)).slice(0, 10);
  if (!clean.length) return { ok: false, error: "Nothing to fix." };
  const supabase = await serverClient();
  const { data: open } = await supabase.from("run_requests").select("id").eq("kind", "enrich-cards").in("status", ["queued", "running", "waiting-limit"]).limit(1);
  if (open?.length) return { ok: false, error: "A fix is already queued." };
  const { error } = await supabase.from("run_requests").insert({ kind: "enrich-cards", payload: { slugs: clean }, trigger: "manual" });
  if (error) return FAILED;
  await logAction(supabase, { category: "design", kind: "fix", title: `Fix with Claude queued for ${clean.length} ${clean.length === 1 ? "card" : "cards"}`, status: "queued", url: "/jobs?tab=runs" });
  return { ok: true };
}
