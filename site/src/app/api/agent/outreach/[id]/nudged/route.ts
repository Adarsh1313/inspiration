import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import { logAction } from "@/lib/actions-log";

export const OPTIONS = preflight;

/** POST { step: 1 | 2 } → the nightly sync saved nudge 1 or 2 as a Gmail reply draft. Records the draft time; never a third. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAgent(req, "cold-email", async (db) => {
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { step?: unknown } | null;
    const { data: row } = await db.from("outreach_emails").select("id,nudge1_at,nudge2_at").eq("id", id).maybeSingle();
    if (!row) return json(req, { error: "No such email." }, 404);
    // Old syncs send no step: it is the next one not recorded yet.
    const step = body?.step === 1 || body?.step === 2 ? body.step : row.nudge1_at ? 2 : 1;
    if (step === 2 && !row.nudge1_at) return json(req, { error: "Nudge 1 is not recorded yet." }, 409);
    if ((step === 1 && row.nudge1_at) || (step === 2 && row.nudge2_at)) return json(req, { ok: true, already: true });
    const now = new Date().toISOString();
    const { error } = await db.from("outreach_emails").update({ nudge_status: "drafted", nudged_at: now, [`nudge${step}_at`]: now }).eq("id", id);
    if (error) throw new Error(error.message);
    await logAction(db, { category: "cold-email", kind: "nudged", title: `Nudge ${step} drafted in Gmail`, url: "/jobs/cold-email", ref_id: id });
    return json(req, { ok: true, step });
  });
}
