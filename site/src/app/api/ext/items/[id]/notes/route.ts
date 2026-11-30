import { json, preflight, withExtension } from "@/lib/ext-auth";

export const OPTIONS = preflight;

/** POST { text, base_rev } → compare-and-set save of the whole notes text (the side panel editor). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withExtension(req, async (db) => {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { text?: unknown; base_rev?: unknown } | null;
    if (typeof body?.text !== "string" || typeof body.base_rev !== "number") return json(req, { error: "Missing text or base_rev." }, 400);
    const { data, error } = await db.rpc("save_watch_notes", { p_id: id, p_text: body.text.slice(0, 200_000), p_base_rev: body.base_rev });
    if (error) throw new Error(error.message);
    const row = (data as { ok: boolean; new_text: string; new_rev: number }[] | null)?.[0];
    if (!row) return json(req, { error: "That item is gone." }, 404);
    return json(req, { ok: row.ok, notes: row.new_text, rev: row.new_rev });
  });
}
