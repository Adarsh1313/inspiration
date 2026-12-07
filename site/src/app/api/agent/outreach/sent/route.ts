import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import { logAction } from "@/lib/actions-log";
import { ALLOWED_EMAIL } from "@/lib/env";
import { classifySentMail, matchDraft, parseSentBatch, type KnownCompany } from "@/lib/outreach-import";

export const OPTIONS = preflight;

/**
 * POST { messages: [{ thread_id, to, to_name?, subject, body, sent_at }] } — sent mail read from Gmail by the nightly sync
 * (last 2 days) or by Re-import Gmail (everything since 7 Dec). Each message:
 * 1. marks the hub draft it came from as sent (Sent detection), and
 * 2. is kept as cold-email history when it is cold mail (job or general); personal mail is dropped.
 * Rows are keyed on the Gmail thread: a thread the tracker already sent is only filled in, never duplicated.
 */
export async function POST(req: Request) {
  return withAgent(req, "cold-email", async (db) => {
    const messages = parseSentBatch(await req.json().catch(() => null));
    if (!messages.length) return json(req, { seen: 0 });
    const [companies, drafts, roles, existing] = await Promise.all([
      db.from("companies").select("id,name,domain"),
      db.from("drafts").select("id,job_id,contact_id,subject,status,thread_id,contacts(email,name)").in("status", ["drafted", "send-queued", "sent"]),
      db.from("job_postings").select("id,company_id,stage,triage").eq("triage", "yes"),
      db.from("outreach_emails").select("id,thread_id,job_id").in("thread_id", messages.map((m) => m.thread_id)),
    ]);
    const known = (companies.data ?? []) as KnownCompany[];
    const draftList = (drafts.data ?? []).map((d) => {
      const c = (Array.isArray(d.contacts) ? d.contacts[0] : d.contacts) as { email: string | null; name: string | null } | null;
      return { id: d.id as string, job_id: d.job_id as string | null, contact_id: d.contact_id as string | null, subject: d.subject as string, status: d.status as string, thread_id: d.thread_id as string | null, to: c?.email ?? null, name: c?.name ?? null };
    });
    const byThread = new Map((existing.data ?? []).map((e) => [e.thread_id as string, e]));
    const openRole = (companyId: string) => {
      const rs = (roles.data ?? []).filter((r) => r.company_id === companyId && r.stage !== "closed");
      return rs.length === 1 ? (rs[0].id as string) : null;
    };
    let sent = 0;
    let kept = 0;
    let skipped = 0;
    for (const m of messages) {
      const draft = matchDraft(m, draftList);
      if (draft && draft.status !== "sent") {
        await db.from("drafts").update({ status: "sent", sent_at: m.sent_at, thread_id: m.thread_id }).eq("id", draft.id);
        if (draft.job_id) await db.from("job_postings").update({ stage: "reached-out" }).eq("id", draft.job_id).in("stage", ["people", "ready", "drafted"]);
        draft.status = "sent";
        sent++;
      }
      const c = classifySentMail(m, known, ALLOWED_EMAIL);
      if (!draft && c.kind === "skip") {
        skipped++;
        continue;
      }
      const job_id = draft?.job_id ?? (c.company ? openRole(c.company.id) : null);
      const row = {
        recipient: m.to,
        recipient_name: m.to_name ?? draft?.name ?? null,
        company: c.company?.name ?? null,
        subject: m.subject,
        thread_id: m.thread_id,
        sent_at: m.sent_at,
        kind: draft || c.kind === "job" ? "job" : "general",
        job_id,
        contact_id: draft?.contact_id ?? null,
        updated_at: new Date().toISOString(),
      };
      const prior = byThread.get(m.thread_id);
      if (prior) {
        // The tracker already has this thread: fill in only what it lacks.
        if (!prior.job_id && job_id) await db.from("outreach_emails").update({ job_id }).eq("id", prior.id);
      } else {
        const { error } = await db.from("outreach_emails").upsert({ ...row, tracker_id: `gmail:${m.thread_id}`, source: "gmail" }, { onConflict: "tracker_id" });
        if (error) throw new Error(error.message);
        byThread.set(m.thread_id, { id: null, thread_id: m.thread_id, job_id });
      }
      kept++;
    }
    if (sent || kept) await logAction(db, { category: "cold-email", kind: "sync", title: `Gmail sent mail: ${sent} drafts sent, ${kept} kept, ${skipped} skipped`, url: "/jobs?tab=history" });
    return json(req, { seen: messages.length, sent, kept, skipped });
  });
}
