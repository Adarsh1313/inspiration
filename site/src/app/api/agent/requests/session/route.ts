import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";

export const OPTIONS = preflight;

/** POST { issue_url, session_url } from the midnight routine → store the Claude Code session link on the approved request. */
export async function POST(req: Request) {
  return withAgent(req, "jobs", async (db) => {
    const body = (await req.json().catch(() => null)) as { issue_url?: unknown; session_url?: unknown } | null;
    const issue = typeof body?.issue_url === "string" ? body.issue_url : "";
    const session = typeof body?.session_url === "string" && /^https:\/\//.test(body.session_url) ? body.session_url.slice(0, 500) : "";
    if (!issue || !session) return json(req, { error: "Send issue_url and an https session_url." }, 400);
    const { data } = await db.from("claude_requests").update({ session_url: session }).eq("issue_url", issue).select("id");
    return json(req, { ok: true, updated: data?.length ?? 0 });
  });
}
