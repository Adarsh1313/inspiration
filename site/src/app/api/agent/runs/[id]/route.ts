import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";

export const OPTIONS = preflight;
const STATUSES = new Set(["running", "done", "failed", "skipped"]);

/** POST { status, log? } → the cloud sync reports a run's progress. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAgent(req, "jobs", async (db) => {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { status?: unknown; log?: unknown } | null;
    if (typeof body?.status !== "string" || !STATUSES.has(body.status)) return json(req, { error: "status must be running, done, failed or skipped." }, 400);
    const now = new Date().toISOString();
    const changes: Record<string, unknown> = { status: body.status };
    if (body.status === "running") changes.started_at = now;
    else changes.finished_at = now;
    if (typeof body.log === "string") changes.log = body.log.slice(-20000);
    const { data, error } = await db.from("run_requests").update(changes).eq("id", id).select("id").maybeSingle();
    if (error) throw new Error(error.message);
    return data ? json(req, { ok: true }) : json(req, { error: "No such run." }, 404);
  });
}
