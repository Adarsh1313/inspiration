import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import { parseDraft } from "@/lib/projects/draft";

export const OPTIONS = preflight;

/** POST { draft: { title, problem, evidence, fix, acceptance, files } } or { error } → store the drafted issue for approval in the hub. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAgent(req, "jobs", async (db) => {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { draft?: unknown; error?: unknown } | null;
    if (typeof body?.error === "string") {
      await db.from("claude_requests").update({ status: "pending", draft_error: body.error.slice(0, 300), claimed_by: null, lease_until: null }).eq("id", id).eq("status", "drafting");
      return json(req, { ok: true });
    }
    const draft = parseDraft(body?.draft);
    if (!draft) return json(req, { error: "The draft needs a title and a problem." }, 400);
    const { data } = await db.from("claude_requests").update({ status: "drafted", draft_title: draft.title, draft_body: draft.body, draft_error: null, claimed_by: null, lease_until: null }).eq("id", id).eq("status", "drafting").select("id").maybeSingle();
    return data ? json(req, { ok: true }) : json(req, { error: "That request is not waiting for a draft." }, 409);
  });
}
