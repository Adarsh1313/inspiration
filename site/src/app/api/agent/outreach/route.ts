import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import type { Stage } from "@/lib/jobs/pipeline";
import { matchOutreach, parseSummaries, stageFromOutreach } from "@/lib/outreach";
import { logAction } from "@/lib/actions-log";

export const OPTIONS = preflight;

/** GET ?check=replies → threads the nightly Gmail check should look at: no real reply yet, not archived or bounced, last 60 days. */
export async function GET(req: Request) {
  return withAgent(req, "cold-email", async (db) => {
    const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await db
      .from("outreach_emails")
      .select("id,recipient,subject,thread_id,sent_at,reply_checked_at")
      .is("reply_at", null).is("archived_at", null).eq("bounced", false).gte("sent_at", since)
      .order("sent_at", { ascending: false }).limit(300);
    if (error) throw new Error(error.message);
    return json(req, { emails: data ?? [] });
  });
}

/** POST { emails: [...] } from the email-tracker: upsert by tracker_id, link roles/contacts, move linked roles forward. */
export async function POST(req: Request) {
  return withAgent(req, "cold-email", async (db) => {
    const emails = parseSummaries(await req.json().catch(() => null));
    if (!emails.length) return json(req, { upserted: 0 });
    const [contacts, companies, roles] = await Promise.all([
      db.from("contacts").select("id,company_id,email").not("email", "is", null),
      db.from("companies").select("id,name"),
      db.from("job_postings").select("id,company_id,stage,triage").eq("triage", "yes"),
    ]);
    const roleList = (roles.data ?? []) as { id: string; company_id: string | null; stage: Stage; triage: string }[];
    // General emails never link to a role or move a stage. A null archived_at is left out so a hub-side Archive is not undone by the next sync.
    const rows = emails.map(({ archived_at, ...e }) => ({
      ...e,
      ...(archived_at ? { archived_at } : {}),
      ...(e.kind === "general" ? { job_id: null, contact_id: null } : matchOutreach({ recipient: e.recipient, company: e.company ?? null }, contacts.data ?? [], companies.data ?? [], roleList)),
      updated_at: new Date().toISOString(),
    }));
    const { error } = await db.from("outreach_emails").upsert(rows, { onConflict: "tracker_id" });
    if (error) throw new Error(error.message);

    let moved = 0;
    for (const r of rows) {
      const role = r.job_id ? roleList.find((x) => x.id === r.job_id) : null;
      const next = role ? stageFromOutreach({ replied: !!r.replied, bounced: !!r.bounced }, role.stage) : null;
      if (role && next) {
        await db.from("job_postings").update({ stage: next }).eq("id", role.id);
        role.stage = next;
        moved++;
      }
    }
    if (moved) await logAction(db, { category: "cold-email", kind: "sync", title: `${moved} ${moved === 1 ? "role" : "roles"} moved by email activity`, url: "/jobs?tab=pipeline" });
    return json(req, { upserted: rows.length, moved });
  });
}
