import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import { logAction } from "@/lib/actions-log";
import { ALLOWED_EMAIL } from "@/lib/env";
import { parseReply, realReply } from "@/lib/outreach";

export const OPTIONS = preflight;

/**
 * POST from the Gmail thread check. Body { from, at, snippet?, subject?, auto_submitted? } records a reply when it is a
 * real one (someone else, not a bounce, not an auto-reply); body { checked: true } only stamps the check.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAgent(req, "cold-email", async (db) => {
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const now = new Date().toISOString();
    const { data: row } = await db.from("outreach_emails").select("id,recipient,recipient_name,company,reply_at").eq("id", id).maybeSingle();
    if (!row) return json(req, { error: "No such email." }, 404);
    if ((body as { checked?: unknown } | null)?.checked === true) {
      await db.from("outreach_emails").update({ reply_checked_at: now }).eq("id", id);
      return json(req, { ok: true, recorded: false });
    }
    const reply = parseReply(body);
    if (!reply) return json(req, { error: "Need from and at." }, 400);
    const verdict = realReply(reply, ALLOWED_EMAIL);
    if (!verdict.ok) {
      await db.from("outreach_emails").update({ reply_checked_at: now }).eq("id", id);
      return json(req, { ok: true, recorded: false, reason: verdict.reason });
    }
    if (row.reply_at && row.reply_at <= reply.at) {
      await db.from("outreach_emails").update({ reply_checked_at: now }).eq("id", id);
      return json(req, { ok: true, recorded: false, reason: "already" });
    }
    const { error } = await db.from("outreach_emails").update({ reply_at: reply.at, reply_from: reply.from, reply_snippet: reply.snippet ?? null, reply_checked_at: now, updated_at: now }).eq("id", id);
    if (error) throw new Error(error.message);
    await logAction(db, { category: "cold-email", kind: "reply", title: `Reply from ${row.recipient_name || row.recipient}`, detail: row.company ?? undefined, url: "/jobs/cold-email?bucket=replied", ref_id: id });
    return json(req, { ok: true, recorded: true });
  });
}
