import { json, preflight, withExtension } from "@/lib/ext-auth";
import { addFoundRole } from "@/lib/jobs/store";
import { logAction } from "@/lib/actions-log";

export const OPTIONS = preflight;

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** POST { url, role, company, jd_text } → a role you saved yourself lands in the Inbox as high fit. */
export async function POST(req: Request) {
  return withExtension(req, async (db) => {
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const url = text(b?.url, 2000);
    const role = text(b?.role, 160);
    const company = text(b?.company, 120);
    if (!url || !/^https?:\/\//.test(url)) return json(req, { error: "Missing the page URL." }, 400);
    if (!role || !company) return json(req, { error: "Couldn't read the role and company from this page. Fill them in." }, 400);
    const r = await addFoundRole(db, { company, role, url, source: /linkedin\.com/.test(url) ? "linkedin" : "extension", fit: "high", fit_note: "Saved from the extension", jd_text: text(b?.jd_text, 20000) ?? undefined });
    if (r.created) await logAction(db, { category: "jobs", kind: "save", title: `Saved role: ${company} · ${role}`, url: "/jobs?tab=inbox", ref_id: r.id });
    return json(req, { id: r.id, created: r.created }, r.created ? 201 : 200);
  });
}
