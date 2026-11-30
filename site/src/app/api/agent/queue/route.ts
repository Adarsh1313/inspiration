import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";

export const OPTIONS = preflight;

/** What the 12am action sync has to do: queued runs (drafts, nudges) and drafts waiting to be sent now. */
export async function GET(req: Request) {
  return withAgent(req, "jobs", async (db) => {
    const [runs, sends] = await Promise.all([
      db.from("run_requests").select("id,kind,payload,trigger,created_at").eq("status", "queued").order("created_at"),
      db.from("drafts").select("id,job_id,contact_id,subject,gmail_draft_id,gmail_url").eq("status", "send-queued"),
    ]);
    return json(req, { runs: runs.data ?? [], send: sends.data ?? [], empty: !(runs.data?.length || sends.data?.length) });
  });
}
