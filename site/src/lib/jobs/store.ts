// Server-side reads and writes for the jobs pipeline (owner session or service role).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExpBucket, ExpSource, Experience } from "./experience";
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
  years_min: number | null;
  years_max: number | null;
  exp_evidence: string | null;
  exp_source: ExpSource | null;
  exp_bucket: ExpBucket | null;
  reject_reason: string | null;
  added_by_me: boolean;
  posted_on: string | null;
};
export type UncheckedLink = { id: string; url: string; title: string; company: string | null; source: string; reason: string; status: "new" | "pulled" | "dismissed"; seen_at: string };
export type Draft = { id: string; job_id: string | null; contact_id: string | null; subject: string; status: string; gmail_url: string | null; created_at: string };
export type Run = { id: string; kind: string; status: string; trigger: string; log: string; created_at: string; started_at: string | null; finished_at: string | null; result: unknown };

export const ROLE_COLUMNS = "id,company_id,company,role,source_url,source,fit,fit_note,jd_text,years_asked,triage,stage,found_at,years_min,years_max,exp_evidence,exp_source,exp_bucket,reject_reason,added_by_me,posted_on";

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
export async function addFoundRole(db: SupabaseClient, r: FoundRole, opts: { triage?: "new" | "yes"; exp?: Experience; added_by_me?: boolean; posted_on?: string | null } = {}): Promise<{ id: string; created: boolean }> {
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
      years_min: opts.exp?.min ?? null,
      years_max: opts.exp?.max ?? null,
      exp_evidence: opts.exp?.evidence ?? null,
      exp_source: opts.exp?.source ?? null,
      exp_bucket: opts.exp?.bucket ?? null,
      added_by_me: opts.added_by_me ?? false,
      posted_on: opts.posted_on ?? null,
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

/** Keep a link the bot saw but could not open. A link seen before keeps its status. */
export async function addUncheckedLink(db: SupabaseClient, l: { url: string; title?: string; company?: string | null; source?: string; reason?: string }): Promise<boolean> {
  const { error } = await db.from("unchecked_links").upsert(
    { url: l.url, title: (l.title ?? "").slice(0, 200), company: l.company ?? null, source: l.source ?? "web", reason: l.reason ?? "other" },
    { onConflict: "url", ignoreDuplicates: true },
  );
  return !error;
}

export async function readUnchecked(db: SupabaseClient, status: "new" | "pulled" | "dismissed" = "new"): Promise<UncheckedLink[]> {
  const { data } = await db.from("unchecked_links").select("id,url,title,company,source,reason,status,seen_at").eq("status", status).order("seen_at", { ascending: false }).limit(300);
  return (data ?? []) as UncheckedLink[];
}

/** What the Jobs home needs: light role rows, outreach rows, the unchecked count and the last runs. */
export async function readHome(db: SupabaseClient, now: Date) {
  const [roles, mail, unchecked, runs, srcRuns] = await Promise.all([
    db.from("job_postings").select("company,triage,stage,exp_bucket,found_at").neq("triage", "no").order("found_at", { ascending: false }).limit(1000),
    db.from("outreach_emails").select("job_id,recipient_name,recipient,company,replied,bounced,sent_at,archived_at,first_open_at,last_activity_at,opens,nudge_status,reply_at,nudge1_at,nudge2_at").order("sent_at", { ascending: false }).limit(500),
    db.from("unchecked_links").select("id", { count: "exact", head: true }).eq("status", "new"),
    db.from("run_requests").select("id,kind,status,trigger,log,created_at,started_at,finished_at,result").order("created_at", { ascending: false }).limit(5),
    db.from("source_runs").select("source,seen,opened,blocked,has_date,has_experience,passed,shortlisted,note,created_at").order("created_at", { ascending: false }).limit(60),
  ]);
  const { nudgeDue } = await import("../outreach");
  const funnel: import("./funnel").FunnelInput = {
    roles: (roles.data ?? []) as import("./funnel").FunnelRole[],
    mail: ((mail.data ?? []) as (import("../outreach").Outreach & { archived_at: string | null })[]).map((m) => ({
      job_id: m.job_id,
      recipient_name: m.recipient_name,
      recipient: m.recipient,
      company: m.company,
      replied: !!m.reply_at,
      bounced: m.bounced,
      sent_at: m.sent_at,
      archived_at: m.archived_at,
      opens: m.opens,
      due: nudgeDue(m, now) > 0,
    })),
    uncheckedNew: unchecked.count ?? 0,
    now,
  };
  return { funnel, sources: ((await import("./sources")).latestPerSource((srcRuns.data ?? []) as import("./sources").SourceRun[])), runs: (runs.data ?? []) as Run[], lastRunAt: (runs.data?.[0]?.created_at as string | undefined) ?? null };
}

/** One job set for the cumulative funnel: every found job (skipped ones too) with its earliest send and real reply. */
export async function readCumulative(db: SupabaseClient) {
  const [roles, mail, drafts] = await Promise.all([
    db.from("job_postings").select("id,found_at,outreach_started_at").order("found_at", { ascending: false }).limit(5000),
    db.from("outreach_emails").select("job_id,sent_at,reply_at").not("job_id", "is", null).limit(5000),
    db.from("drafts").select("job_id,sent_at").eq("status", "sent").not("job_id", "is", null).limit(5000),
  ]);
  const { joinMail } = await import("./funnel");
  const sent = [
    ...((mail.data ?? []) as { job_id: string | null; sent_at: string | null; reply_at: string | null }[]),
    ...((drafts.data ?? []) as { job_id: string | null; sent_at: string | null }[]).map((d) => ({ ...d, reply_at: null })),
  ];
  return joinMail((roles.data ?? []) as { id: string; found_at: string; outreach_started_at: string | null }[], sent);
}
