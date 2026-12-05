import { json, preflight, withExtension } from "@/lib/ext-auth";
import { resolveExperience } from "@/lib/jobs/experience";
import { sourceOfUrl } from "@/lib/jobs/job-html";
import { addFoundRole } from "@/lib/jobs/store";
import { logAction } from "@/lib/actions-log";

export const OPTIONS = preflight;

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/**
 * POST { url, role, company, jd_text, years_text?, posted_on? } → a role you saved yourself (Alt+J on any job page,
 * the LinkedIn button, the side panel) lands in To review as "added by me", with its experience worked out.
 */
export async function POST(req: Request) {
  return withExtension(req, async (db) => {
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const url = text(b?.url, 2000);
    const role = text(b?.role, 160);
    const company = text(b?.company, 120);
    if (!url || !/^https?:\/\//.test(url)) return json(req, { error: "Missing the page URL." }, 400);
    if (!role || !company) return json(req, { error: "Couldn't read the role and company from this page. Fill them in." }, 400);
    const jd = text(b?.jd_text, 20000);
    const posted = text(b?.posted_on, 10);
    const exp = resolveExperience({ title: role, boardField: text(b?.years_text, 60), jd });
    const r = await addFoundRole(
      db,
      { company, role, url, source: sourceOfUrl(url), fit: "medium", fit_note: "Saved from the extension", jd_text: jd ?? undefined },
      { exp, added_by_me: true, posted_on: posted && /^\d{4}-\d{2}-\d{2}$/.test(posted) ? posted : null },
    );
    if (r.created) await logAction(db, { category: "jobs", kind: "save", title: `Saved role: ${company} · ${role}`, url: "/jobs/review", ref_id: r.id });
    return json(req, { id: r.id, created: r.created, experience: exp.bucket }, r.created ? 201 : 200);
  });
}
