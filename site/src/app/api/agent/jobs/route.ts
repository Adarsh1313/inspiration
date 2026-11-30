import { json, preflight } from "@/lib/ext-auth";
import { withAgent } from "@/lib/agent-auth";
import { parseFoundRoles } from "@/lib/jobs/pipeline";
import { addFoundRole } from "@/lib/jobs/store";

export const OPTIONS = preflight;

/** POST { roles: FoundRole[] } → new roles land in the Inbox; known ones (even discarded) are skipped. */
export async function POST(req: Request) {
  return withAgent(req, "jobs", async (db) => {
    const roles = parseFoundRoles(await req.json().catch(() => null)).slice(0, 200);
    let created = 0;
    for (const r of roles) if ((await addFoundRole(db, r)).created) created++;
    return json(req, { received: roles.length, created });
  });
}
