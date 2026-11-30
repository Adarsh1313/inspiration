import type { SupabaseClient } from "@supabase/supabase-js";
import { json, preflight, withExtension } from "@/lib/ext-auth";
import { acceptLink } from "@/lib/watch/link";
import { quoteBlock } from "@/lib/watch/notes";
import { logAction } from "@/lib/actions-log";

const ITEM = "id,source_url,source_type,title,notes,rev";

export const OPTIONS = preflight;

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

function httpsImage(v: unknown): string | null {
  const s = text(v, 2000);
  if (!s) return null;
  try {
    return new URL(s).protocol === "https:" ? s : null;
  } catch {
    return null;
  }
}

async function byKey(db: SupabaseClient, key: string) {
  const { data } = await db.from("watch_items").select(ITEM).eq("canonical_key", key).maybeSingle();
  return data;
}

/** GET ?url= → the Watch item for that page, or 404. */
export async function GET(req: Request) {
  return withExtension(req, async (db) => {
    const url = new URL(req.url).searchParams.get("url") ?? "";
    const link = acceptLink(url, { pages: true });
    if (!link.ok) return json(req, { error: link.message }, 400);
    const item = await byKey(db, link.key);
    return item ? json(req, { item }) : json(req, { error: "Not saved yet." }, 404);
  });
}

/**
 * POST { url, title?, author?, site_name?, thumb_url?, duration_s?, selection? } → find or create the item.
 * Metadata comes from the tab, so signed-in and paywalled pages work. A selection is appended as a quote.
 */
export async function POST(req: Request) {
  return withExtension(req, async (db) => {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (typeof body?.url !== "string") return json(req, { error: "Missing url." }, 400);
    const link = acceptLink(body.url, { pages: true });
    if (!link.ok) return json(req, { error: link.message }, 400);

    let item = await byKey(db, link.key);
    let created = false;
    if (!item) {
      const ytId = link.source === "youtube" ? link.key.replace(/^yt:/, "") : null;
      const duration = typeof body.duration_s === "number" && body.duration_s > 0 ? Math.round(body.duration_s) : null;
      const { data, error } = await db
        .from("watch_items")
        .insert({
          source_url: link.url,
          canonical_key: link.key,
          source_type: link.source,
          title: text(body.title, 200) ?? link.url,
          author: text(body.author, 120),
          site_name: link.source === "page" ? text(body.site_name, 120) : null,
          // YouTube's own thumbnail is stable; X image links expire, so X items from the extension have none.
          thumb_url: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : link.source === "page" ? httpsImage(body.thumb_url) : null,
          duration_s: duration,
        })
        .select(ITEM)
        .single();
      if (error?.code === "23505") item = await byKey(db, link.key);
      else if (error) throw new Error(error.message);
      else {
        item = data;
        created = true;
      }
    }
    if (!item) return json(req, { error: "Could not save that page." }, 500);

    const quote = typeof body.selection === "string" ? quoteBlock(body.selection) : "";
    if (quote) {
      const { data } = await db.rpc("append_watch_note", { p_id: item.id, p_line: quote });
      const row = (data as { new_text: string; new_rev: number }[] | null)?.[0];
      if (row) item = { ...item, notes: row.new_text, rev: row.new_rev };
    }
    if (created) await logAction(db, { category: "watch", kind: "save", title: `Saved: ${item.title}`, url: `/watch?item=${item.id}`, ref_id: item.id });
    return json(req, { item, created }, created ? 201 : 200);
  });
}
