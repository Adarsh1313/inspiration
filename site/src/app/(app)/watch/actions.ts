"use server";

import { revalidatePath } from "next/cache";
import { hashToken, newToken } from "@/lib/ext-token";
import { serverClient } from "@/lib/supabase";

export type WatchActionResult = { ok: true } | { ok: false; error: string };

/** Delete an item and its notes. A stored X image is removed too, unless a card or another item still uses it. */
export async function deleteWatchItem(id: string): Promise<WatchActionResult> {
  const supabase = await serverClient();
  const row = await supabase.from("watch_items").select("thumb_path").eq("id", id).maybeSingle();
  if (row.error) return { ok: false, error: "Could not delete that item." };
  const { error } = await supabase.from("watch_items").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not delete that item." };

  const path = row.data?.thumb_path as string | null | undefined;
  if (path) {
    const [others, cards] = await Promise.all([
      supabase.from("watch_items").select("id", { count: "exact", head: true }).eq("thumb_path", path),
      supabase.from("cards").select("id", { count: "exact", head: true }).or(`poster_sm.eq.${path},poster_lg.eq.${path}`),
    ]);
    if ((others.count ?? 0) === 0 && (cards.count ?? 0) === 0) await supabase.storage.from("media").remove([path]);
  }
  revalidatePath("/", "layout"); // the side nav shows the item count
  return { ok: true };
}

export type ExtensionToken = { id: string; name: string; created_at: string; last_used_at: string | null; revoked_at: string | null };

export async function listExtensionTokens(): Promise<ExtensionToken[]> {
  const supabase = await serverClient();
  const { data } = await supabase.from("extension_tokens").select("id,name,created_at,last_used_at,revoked_at").order("created_at", { ascending: false });
  return (data ?? []) as ExtensionToken[];
}

/** A new extension token. The plain token is returned once and never stored. */
export async function createExtensionToken(name: string): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const token = newToken();
  const supabase = await serverClient();
  const { error } = await supabase.from("extension_tokens").insert({ name: name.trim().slice(0, 60) || "Chrome", token_hash: hashToken(token) });
  if (error) return { ok: false, error: "Could not create a token." };
  return { ok: true, token };
}

export async function revokeExtensionToken(id: string): Promise<WatchActionResult> {
  const supabase = await serverClient();
  const { error } = await supabase.from("extension_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", id).is("revoked_at", null);
  return error ? { ok: false, error: "Could not revoke that token." } : { ok: true };
}
