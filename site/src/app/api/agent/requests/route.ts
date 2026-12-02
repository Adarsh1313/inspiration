import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import { DRAFT_LEASE_MINUTES } from "@/lib/projects/draft";

export const OPTIONS = preflight;

/** GET → claim up to 5 requests that need an issue draft (the 12 am cloud routine's fallback for when the laptop did not get to them).
 * Each claimed request carries its project's repo; a lease keeps the laptop and the cloud from drafting the same one. */
export async function GET(req: Request) {
  return withAgent(req, "jobs", async (db) => {
    const now = new Date();
    const { data: open } = await db
      .from("claude_requests")
      .select("id,ask,payload,project_id,status,lease_until")
      .or(`status.eq.pending,and(status.eq.drafting,lease_until.lt.${now.toISOString()})`)
      .order("created_at")
      .limit(5);
    const claimed: Record<string, unknown>[] = [];
    for (const r of open ?? []) {
      const { data: project } = r.project_id ? await db.from("projects").select("name,repo").eq("id", r.project_id).maybeSingle() : { data: null };
      if (!project?.repo) {
        await db.from("claude_requests").update({ draft_error: r.project_id ? "Link a repo first." : "Pick a project first." }).eq("id", r.id);
        continue;
      }
      const lease = new Date(now.getTime() + DRAFT_LEASE_MINUTES * 60_000).toISOString();
      const { data: won } = await db.from("claude_requests").update({ status: "drafting", claimed_by: "cloud", lease_until: lease, draft_error: null }).eq("id", r.id).eq("status", r.status).select("id").maybeSingle();
      if (won) claimed.push({ id: r.id, ask: r.ask, payload: r.payload, project: project.name, repo: project.repo });
    }
    return json(req, { requests: claimed, empty: claimed.length === 0 });
  });
}
