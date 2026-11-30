import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import { logAction } from "@/lib/actions-log";

export const OPTIONS = preflight;

/** POST → the nightly sync drafted the follow-up for this email. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAgent(req, "cold-email", async (db) => {
    const { id } = await params;
    const { data, error } = await db.from("outreach_emails").update({ nudge_status: "drafted", nudged_at: new Date().toISOString() }).eq("id", id).select("id").maybeSingle();
    if (error) throw new Error(error.message);
    if (data) await logAction(db, { category: "cold-email", kind: "nudged", title: "Follow-up drafted in Gmail", url: "/jobs/cold-email", ref_id: id });
    return data ? json(req, { ok: true }) : json(req, { error: "No such email." }, 404);
  });
}
