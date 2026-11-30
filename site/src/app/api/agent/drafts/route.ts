import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import { logAction } from "@/lib/actions-log";

export const OPTIONS = preflight;
const STATUSES = new Set(["drafted", "sent", "failed"]);

/**
 * POST { id?, job_id, contact_id?, subject, body, gmail_draft_id?, gmail_url?, model?, status? }
 * Records a Gmail draft the routine made (or updates one by id, e.g. to mark it sent). Never sends anything.
 */
export async function POST(req: Request) {
  return withAgent(req, "jobs", async (db) => {
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!b) return json(req, { error: "Missing body." }, 400);
    const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
    const status = typeof b.status === "string" && STATUSES.has(b.status) ? b.status : undefined;
    const row = {
      job_id: str(b.job_id, 64),
      contact_id: str(b.contact_id, 64),
      subject: str(b.subject, 300),
      body: str(b.body, 20000),
      gmail_draft_id: str(b.gmail_draft_id, 200),
      gmail_url: str(b.gmail_url, 500),
      model: str(b.model, 60),
      ...(status ? { status } : {}),
      ...(status === "sent" ? { sent_at: new Date().toISOString() } : {}),
    };
    const clean = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as Record<string, string>;
    if (typeof b.id === "string") {
      const { error } = await db.from("drafts").update(clean).eq("id", b.id);
      if (error) throw new Error(error.message);
      return json(req, { id: b.id });
    }
    if (!clean.job_id) return json(req, { error: "job_id is required." }, 400);
    const { data, error } = await db.from("drafts").insert([clean] as never).select("id").single();
    if (error) throw new Error(error.message);
    await logAction(db, { category: "jobs", kind: "draft", title: `Gmail draft: ${clean.subject ?? "untitled"}`, url: clean.gmail_url ?? "/jobs?tab=pipeline", ref_id: data.id });
    await db.from("job_postings").update({ stage: "drafted" }).eq("id", clean.job_id).in("stage", ["people", "ready"]);
    return json(req, { id: data.id }, 201);
  });
}
