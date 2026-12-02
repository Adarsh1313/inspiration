// Server-side reads and writes for the jobs pipeline (owner session or service role).
import type { SupabaseClient } from "@supabase/supabase-js";
import { companyKey, roleKey, ycBatch, type FoundRole, type PersonRole, type Stage } from "./pipeline";

export type Company = { id: string; name: string; name_key: string; domain: string | null; sources: string[]; yc: boolean; yc_batch: string | null; linkedin_url: string | null; about: string | null; site: string | null };
export type Contact = { id: string; company_id: string; name: string; title: string | null; linkedin_url: string | null; email: string | null; email_source: string | null; person_role: PersonRole | null; reached_out: boolean };
export type Role = {
  id: string;
  company_id: string | null;
  company: string | null;
  role: string;
  source_url: string | null;
  source: string;
  fit: "high" | "medium" | "low" | null;
  fit_note: string | null;
  jd_text: string | null;
  years_asked: string | null;
  triage: "new" | "yes" | "no";
  stage: Stage;
  found_at: string;
};
export type Draft = { id: string; job_id: string | null; contact_id: string | null; subject: string; status: string; gmail_url: string | null; created_at: string };
export type Run = { id: string; kind: string; status: string; trigger: string; log: string; created_at: string; started_at: string | null; finished_at: string | null; result: unknown };

export const ROLE_COLUMNS = "id,company_id,company,role,source_url,source,fit,fit_note,jd_text,years_asked,triage,stage,found_at";

/** Find or create a company by its key, adding the source. */
export async function upsertCompany(db: SupabaseClient, name: string, source: string, yc = false, info: { about?: string | null; site?: string | null } = {}): Promise<string> {
  const key = companyKey(name);
  const { data: existing } = await db.from("companies").select("id,sources,yc,about,site").eq("name_key", key).maybeSingle();
  const batch = ycBatch(name);
  const clean = name.replace(/\s*\(YC\s+[A-Z]\d{2}\)/i, "").trim();
  if (existing) {
    const sources = [...new Set([...(existing.sources as string[]), source])];
    await db.from("companies").update({ sources, yc: existing.yc || yc || !!batch, ...(batch ? { yc_batch: batch } : {}), ...(!existing.about && info.about ? { about: info.about } : {}), ...(!existing.site && info.site ? { site: info.site } : {}) }).eq("id", existing.id);
    return existing.id as string;
  }
  const { data, error } = await db.from("companies").insert({ name: clean, name_key: key, sources: [source], yc: yc || !!batch, yc_batch: batch, about: info.about ?? null, site: info.site ?? null }).select("id").single();
  if (error?.code === "23505") return upsertCompany(db, name, source, yc, info);
  if (error) throw new Error(error.message);
  return data.id as string;
}

/** Add a found role to the Inbox unless the same company + role is already known (including discarded ones). */
export async function addFoundRole(db: SupabaseClient, r: FoundRole, opts: { triage?: "new" | "yes" } = {}): Promise<{ id: string; created: boolean }> {
  const key = `role:${roleKey(r.company, r.role)}`;
  const { data: dup } = await db.from("job_postings").select("id").eq("canonical_key", key).maybeSingle();
  if (dup) return { id: dup.id as string, created: false };
  const company_id = await upsertCompany(db, r.company, r.source, r.yc, { about: r.about, site: r.site });
  const { data, error } = await db
    .from("job_postings")
    .insert({
      canonical_key: key,
      company: r.company.replace(/\s*\(YC\s+[A-Z]\d{2}\)/i, "").trim(),
      company_id,
      role: r.role,
      source_url: r.url,
      source: r.source,
      fit: r.fit,
      fit_note: r.fit_note || null,
      jd_text: r.jd_text ?? null,
      years_asked: r.years_asked ?? null,
      triage: opts.triage ?? "new",
      stage: "people",
    })
    .select("id")
    .single();
  if (error?.code === "23505") return { id: (await db.from("job_postings").select("id").eq("canonical_key", key).single()).data!.id as string, created: false };
  if (error) throw new Error(error.message);
  return { id: data.id as string, created: true };
}

export async function readPipeline(db: SupabaseClient) {
  const [roles, companies, contacts, drafts, runs] = await Promise.all([
    db.from("job_postings").select(ROLE_COLUMNS).neq("triage", "no").order("found_at", { ascending: false }).limit(500),
    db.from("companies").select("id,name,name_key,domain,sources,yc,yc_batch,linkedin_url,about,site").order("name"),
    db.from("contacts").select("id,company_id,name,title,linkedin_url,email,email_source,person_role,reached_out").order("created_at"),
    db.from("drafts").select("id,job_id,contact_id,subject,status,gmail_url,created_at").order("created_at", { ascending: false }),
    db.from("run_requests").select("id,kind,status,trigger,log,created_at,started_at,finished_at,result").order("created_at", { ascending: false }).limit(30),
  ]);
  return {
    roles: (roles.data ?? []) as Role[],
    companies: (companies.data ?? []) as Company[],
    contacts: (contacts.data ?? []) as Contact[],
    drafts: (drafts.data ?? []) as Draft[],
    runs: (runs.data ?? []) as Run[],
  };
}
