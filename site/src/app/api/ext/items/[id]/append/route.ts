import { json, preflight, withExtension } from "@/lib/ext-auth";
import { logAction } from "@/lib/actions-log";

export const OPTIONS = preflight;

/** POST { line } → appends one line to the item's notes server-side (the note box never conflicts). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withExtension(req, async (db) => {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { line?: unknown } | null;
    const line = typeof body?.line === "string" ? body.line.replace(/\r?\n+$/, "").slice(0, 4000) : "";
    if (!line.trim()) return json(req, { error: "Nothing to add." }, 400);
    const { data, error } = await db.rpc("append_watch_note", { p_id: id, p_line: line });
    if (error) throw new Error(error.message);
    const row = (data as { new_text: string; new_rev: number }[] | null)?.[0];
    if (!row) return json(req, { error: "That item is gone." }, 404);
    await logAction(db, { category: "watch", kind: "note", title: "Note added from the extension", detail: line.slice(0, 120), url: `/watch?item=${id}`, ref_id: id });
    return json(req, { notes: row.new_text, rev: row.new_rev });
  });
}
