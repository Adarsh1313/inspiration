"use server";

import { revalidatePath } from "next/cache";
import { isJobStatus } from "@/lib/jobs";
import { removeJob, updateJobStatus } from "@/lib/jobs-store";
import { serverClient } from "@/lib/supabase";
import { AGENT_PREFIX, AGENT_SCOPES, hashToken, newToken, type AgentScope } from "@/lib/ext-token";
import { RUN_LABEL, STAGES, isPersonRole, type RunKind, type Stage } from "@/lib/jobs/pipeline";
import { logAction } from "@/lib/actions-log";
import { jobFromHtml, sourceOfUrl } from "@/lib/jobs/job-html";
import { resolveExperience } from "@/lib/jobs/experience";
import { JOB_TABS, PAUSED_KEY, readPaused, type JobTabKey } from "@/lib/jobs/tabs";
import { addFoundRole, addUncheckedLink } from "@/lib/jobs/store";

export type JobActionResult = { ok: true } | { ok: false; error: string };

export async function setJobStatus(id: string, status: string): Promise<JobActionResult> {
  if (!isJobStatus(status)) return { ok: false, error: "Unknown status." };
  const done = await updateJobStatus(await serverClient(), id, status);
  if (!done) return { ok: false, error: "That did not save. Try again." };
  revalidatePath("/jobs");
  return { ok: true };
}

export async function deleteJob(id: string): Promise<JobActionResult> {
  const done = await removeJob(await serverClient(), id);
  if (!done) return { ok: false, error: "Could not delete that posting." };
  revalidatePath("/", "layout");
  return { ok: true };
}

// ---- Pipeline ----

const FAILED: JobActionResult = { ok: false, error: "That did not save. Try again." };

export const REJECT_REASONS = ["too-senior", "wrong-domain", "other"] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

/** Start outreach (the only yes) or skip with a reason. Start outreach queues people → teardown → drafts at once. */
export async function triageRole(id: string, decision: "yes" | "no", reason?: RejectReason): Promise<JobActionResult> {
  const supabase = await serverClient();
  const now = new Date().toISOString();
  const patch =
    decision === "no"
      ? { triage: decision, skipped_at: now, reject_reason: reason && REJECT_REASONS.includes(reason) ? reason : null }
      : { triage: decision, outreach_started_at: now, skipped_at: null };
  const { data, error } = await supabase.from("job_postings").update(patch).eq("id", id).select("company,role").single();
  if (error) return FAILED;
  await logAction(supabase, { category: "jobs", kind: "triage", title: `${decision === "yes" ? "Outreach started" : "Skipped"}: ${data?.company} · ${data?.role}`, url: "/jobs?tab=new", ref_id: id });
  if (decision === "yes") await queueAfterYes(supabase);
  revalidatePath("/jobs");
  return { ok: true };
}

/** Undo a skip: back to undecided. */
export async function undoSkip(id: string): Promise<JobActionResult> {
  const { error } = await (await serverClient()).from("job_postings").update({ triage: "new", skipped_at: null, reject_reason: null }).eq("id", id).eq("triage", "no");
  if (error) return FAILED;
  revalidatePath("/jobs");
  return { ok: true };
}

/** "Skip all 7+ days old": every undecided role found a week or more ago. */
export async function skipStale(): Promise<JobActionResult> {
  const supabase = await serverClient();
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase.from("job_postings").update({ triage: "no", skipped_at: new Date().toISOString(), reject_reason: "other" }).eq("triage", "new").is("parked", null).lte("found_at", cutoff).select("id");
  if (error) return FAILED;
  await logAction(supabase, { category: "jobs", kind: "triage", title: `Skipped ${data?.length ?? 0} roles left undecided for 7+ days`, url: "/jobs?tab=new" });
  revalidatePath("/jobs");
  return { ok: true };
}

/**
 * Start outreach runs people + teardown + drafts with no further click. A run already queued absorbs the new start;
 * one already working does not, so a new one is queued. No delay: drafting starts on the runner's next tick.
 */
async function queueAfterYes(supabase: Awaited<ReturnType<typeof serverClient>>) {
  const { data: waiting } = await supabase.from("run_requests").select("id").eq("kind", "after-yes").eq("status", "queued").limit(1);
  if (waiting?.length) return;
  const { error } = await supabase.from("run_requests").insert({ kind: "after-yes", trigger: "auto" });
  if (!error) await logAction(supabase, { category: "runs", kind: "after-yes", title: "People, teardown and drafts queued", status: "queued", url: "/jobs?tab=pipeline" });
}

export async function setStage(id: string, stage: string): Promise<JobActionResult> {
  if (!STAGES.includes(stage as Stage)) return { ok: false, error: "Unknown stage." };
  const { error } = await (await serverClient()).from("job_postings").update({ stage }).eq("id", id);
  if (error) return FAILED;
  revalidatePath("/jobs");
  return { ok: true };
}

/** Park a role in To be filtered (its New or Pipeline list), or bring it back with null. */
export async function parkJob(id: string, to: "new" | "pipeline" | null): Promise<JobActionResult> {
  const { error } = await (await serverClient()).from("job_postings").update({ parked: to, parked_at: to ? new Date().toISOString() : null }).eq("id", id);
  if (error) return FAILED;
  revalidatePath("/jobs");
  return { ok: true };
}

/** Add a person to a company: a LinkedIn URL, a name, or "Name <email>". */
export async function addContact(companyId: string, input: string, role: string = "founder", reachedOut = false): Promise<JobActionResult> {
  const text = input.trim();
  if (!text) return { ok: false, error: "Type a name or paste a LinkedIn URL." };
  const supabase = await serverClient();
  const { count } = await supabase.from("contacts").select("id", { count: "exact", head: true }).eq("company_id", companyId);
  if ((count ?? 0) >= 8) return { ok: false, error: "Eight people per company is the limit." };
  const linkedin = text.match(/https?:\/\/(www\.)?linkedin\.com\/in\/[^\s/?#]+/i)?.[0] ?? null;
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.toLowerCase() ?? null;
  const name = linkedin ? "" : text.replace(/<[^>]*>/, "").replace(email ?? "", "").trim();
  const person_role = isPersonRole(role) ? role : "other";
  const { error } = await supabase.from("contacts").insert({ company_id: companyId, name, linkedin_url: linkedin, email, email_source: email ? "manual" : null, person_role, reached_out: reachedOut });
  if (error) return { ok: false, error: error.code === "23505" ? "That person is already listed." : "That did not save. Try again." };
  // Roles at this company waiting for people can be drafted once someone has an email.
  await logAction(supabase, { category: "jobs", kind: "contact", title: `Contact added${name ? `: ${name}` : ""}`, url: "/jobs?tab=companies" });
  if (email && !reachedOut) await supabase.from("job_postings").update({ stage: "ready" }).eq("company_id", companyId).eq("stage", "people").eq("triage", "yes");
  revalidatePath("/jobs");
  return { ok: true };
}

/** Mark a person as already contacted (or undo it). Reached-out people are skipped when drafting. */
export async function setReachedOut(contactId: string, reached: boolean): Promise<JobActionResult> {
  const { error } = await (await serverClient()).from("contacts").update({ reached_out: reached }).eq("id", contactId);
  if (error) return FAILED;
  revalidatePath("/jobs");
  return { ok: true };
}

export async function setPersonRole(contactId: string, role: string): Promise<JobActionResult> {
  if (!isPersonRole(role)) return { ok: false, error: "Unknown role." };
  const { error } = await (await serverClient()).from("contacts").update({ person_role: role }).eq("id", contactId);
  if (error) return FAILED;
  revalidatePath("/jobs");
  return { ok: true };
}

export async function queueRun(kind: RunKind, payload: Record<string, unknown> = {}): Promise<JobActionResult> {
  const supabase = await serverClient();
  const { data: running } = await supabase.from("run_requests").select("id").eq("kind", kind).in("status", ["queued", "running", "waiting-limit"]).limit(1);
  if (running?.length) return { ok: false, error: `${RUN_LABEL[kind]} is already queued.` };
  const { error } = await supabase.from("run_requests").insert({ kind, payload, trigger: "manual" });
  if (error) return FAILED;
  await logAction(supabase, { category: "runs", kind, title: `${RUN_LABEL[kind]} queued`, status: "queued", url: "/jobs?tab=runs" });
  revalidatePath("/jobs");
  return { ok: true };
}

/** Send one draft now: mark it and queue a send-now run for the laptop. */
export async function sendNow(draftId: string): Promise<JobActionResult> {
  const supabase = await serverClient();
  const { error } = await supabase.from("drafts").update({ status: "send-queued" }).eq("id", draftId).eq("status", "drafted");
  if (error) return FAILED;
  const { error: e2 } = await supabase.from("run_requests").insert({ kind: "send-now", payload: { draft_id: draftId }, trigger: "manual" });
  if (e2) return FAILED;
  await logAction(supabase, { category: "jobs", kind: "send-now", title: "Draft queued to send", status: "queued", url: "/jobs?tab=pipeline", ref_id: draftId });
  revalidatePath("/jobs");
  return { ok: true };
}

export async function uploadResume(form: FormData): Promise<JobActionResult> {
  const file = form.get("resume");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a PDF." };
  if (file.size > 3.5 * 1024 * 1024) return { ok: false, error: "That PDF is over 3.5 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") return { ok: false, error: "That file isn't a PDF." };
  const supabase = await serverClient();
  const path = `resume/resume-${Date.now()}.pdf`;
  const { error } = await supabase.storage.from("media").upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (error) return { ok: false, error: "Could not upload the resume." };
  const { error: e2 } = await supabase.from("hub_settings").upsert({ key: "resume", value: { path, name: file.name, uploaded_at: new Date().toISOString() } });
  if (e2) return FAILED;
  revalidatePath("/jobs");
  return { ok: true };
}

export type AgentToken = { id: string; name: string; hint: string | null; scopes: string[]; created_at: string; last_used_at: string | null; revoked_at: string | null };

export async function listAgentTokens(): Promise<AgentToken[]> {
  const { data } = await (await serverClient()).from("agent_tokens").select("id,name,hint,scopes,created_at,last_used_at,revoked_at").order("created_at", { ascending: false });
  return (data ?? []) as AgentToken[];
}

/**
 * A new agent token, replacing (revoking) any live token with the same name, so "Cloud sync" and "Email tracker"
 * each have exactly one. Returns the plain token once, plus the fresh list in the same round trip.
 */
export async function createAgentToken(name: string, scopes: string[]): Promise<{ ok: true; token: string; tokens: AgentToken[] } | { ok: false; error: string }> {
  const valid = scopes.filter((s): s is AgentScope => (AGENT_SCOPES as readonly string[]).includes(s));
  if (!valid.length) return { ok: false, error: "Pick at least one scope." };
  const token = newToken(AGENT_PREFIX);
  const clean = name.trim().slice(0, 60) || "agent";
  const supabase = await serverClient();
  await supabase.from("agent_tokens").update({ revoked_at: new Date().toISOString() }).eq("name", clean).is("revoked_at", null);
  const { error } = await supabase.from("agent_tokens").insert({ name: clean, scopes: valid, token_hash: hashToken(token), hint: token.slice(-4) });
  return error ? { ok: false, error: "Could not create a token." } : { ok: true, token, tokens: await listAgentTokens() };
}

export async function revokeAgentToken(id: string): Promise<JobActionResult> {
  const { error } = await (await serverClient()).from("agent_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", id).is("revoked_at", null);
  return error ? FAILED : { ok: true };
}

// ---- To review: links, unchecked links ----

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/i;

/** Paste a job link on the home page: read the page, keep the role in To review as "added by me". A page that can't be read is kept as an unchecked link. */
export async function addRoleByLink(input: string): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { ok: false, error: "That is not a link." };
  }
  if (!/^https?:$/.test(url.protocol) || PRIVATE_HOST.test(url.hostname)) return { ok: false, error: "Paste a public http(s) job link." };
  const supabase = await serverClient();
  let html = "";
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; personal-hub)" }, signal: AbortSignal.timeout(10_000), redirect: "follow" });
    if (res.ok) html = (await res.text()).slice(0, 2_000_000);
  } catch {
    /* fall through to the unchecked lane */
  }
  const job = html ? jobFromHtml(html, url.href) : null;
  if (!job) {
    await addUncheckedLink(supabase, { url: url.href, title: url.pathname.split("/").filter(Boolean).pop()?.replace(/[-_]+/g, " ") ?? url.hostname, source: sourceOfUrl(url.href), reason: html ? "no-jd" : "blocked" });
    revalidatePath("/jobs");
    return { ok: true, message: "Could not read that page, so it is kept in Unchecked links." };
  }
  const exp = resolveExperience({ title: job.role, boardField: job.years_text, jd: job.jd_text });
  const r = await addFoundRole(supabase, { company: job.company, role: job.role, url: url.href, source: sourceOfUrl(url.href), fit: "medium", fit_note: "Added by me", jd_text: job.jd_text ?? undefined }, { exp, added_by_me: true, posted_on: job.posted_on });
  await logAction(supabase, { category: "jobs", kind: "save", title: `Added role: ${job.company} · ${job.role}`, url: "/jobs?tab=new", ref_id: r.id });
  revalidatePath("/jobs");
  return { ok: true, message: r.created ? `Added ${job.role} at ${job.company} to New.` : "That role is already in the hub." };
}

/** Y pulls an unchecked link in as a shortlisted role; N dismisses it with a reason. */
export async function triageLink(id: string, decision: "yes" | "no", reason?: RejectReason): Promise<JobActionResult> {
  const supabase = await serverClient();
  const { data: link } = await supabase.from("unchecked_links").select("url,title,company,source").eq("id", id).single();
  if (!link) return FAILED;
  if (decision === "no") {
    const { error } = await supabase.from("unchecked_links").update({ status: "dismissed", reject_reason: reason && REJECT_REASONS.includes(reason) ? reason : null }).eq("id", id);
    if (error) return FAILED;
  } else {
    const r = await addFoundRole(supabase, { company: link.company || new URL(link.url).hostname.replace(/^www\./, ""), role: link.title || "Role", url: link.url, source: link.source, fit: "medium", fit_note: "Pulled in from an unchecked link" }, { triage: "yes", added_by_me: true });
    await supabase.from("unchecked_links").update({ status: "pulled" }).eq("id", id);
    await supabase.from("job_postings").update({ triage: "yes", outreach_started_at: new Date().toISOString() }).eq("id", r.id);
    await queueAfterYes(supabase);
  }
  revalidatePath("/jobs");
  return { ok: true };
}

export async function setCompanyNotes(companyId: string, notes: string): Promise<JobActionResult> {
  const { error } = await (await serverClient()).from("companies").update({ notes: notes.trim().slice(0, 2000) || null }).eq("id", companyId);
  if (error) return FAILED;
  revalidatePath("/jobs/companies");
  return { ok: true };
}

// ---- Pipeline: Add person ----

const ADD_ROLES = { founder: { person_role: "founder", title: "Founder" }, manager: { person_role: "other", title: "Hiring manager" }, close: { person_role: "pm", title: "Close to the role" }, hr: { person_role: "hr", title: "HR" } } as const;
export type AddRole = keyof typeof ADD_ROLES;

/** Add someone to a started role when Apollo found nobody: writes the contact and queues their draft at once. */
export async function addPerson(jobId: string, p: { name: string; email: string; role: AddRole; linkedin: string }): Promise<JobActionResult> {
  const email = p.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Add a valid email." };
  const linkedin = p.linkedin.trim();
  if (linkedin && !/^https?:\/\/(www\.)?linkedin\.com\/in\//i.test(linkedin)) return { ok: false, error: "That isn't a LinkedIn profile link." };
  const kind = ADD_ROLES[p.role] ?? ADD_ROLES.close;
  const supabase = await serverClient();
  const { data: job } = await supabase.from("job_postings").select("company_id,company,role").eq("id", jobId).single();
  if (!job?.company_id) return { ok: false, error: "That role has no company." };
  const { error } = await supabase.from("contacts").insert({ company_id: job.company_id, name: p.name.trim().slice(0, 120), title: kind.title, email, email_source: "manual", linkedin_url: linkedin || null, person_role: kind.person_role, source: "manual" });
  if (error) return { ok: false, error: error.code === "23505" ? "That person is already listed." : "That did not save. Try again." };
  await supabase.from("job_postings").update({ stage: "ready" }).eq("id", jobId).in("stage", ["people", "drafted"]);
  await logAction(supabase, { category: "jobs", kind: "contact", title: `Person added: ${p.name || email} · ${job.company}`, url: "/jobs?tab=pipeline", ref_id: jobId });
  await queueAfterYes(supabase);
  revalidatePath("/jobs");
  return { ok: true };
}

/** Jobs Settings: switch one tab between Working and Paused. Paused turns that tab's runs and counts off. */
export async function setTabPaused(tab: JobTabKey, paused: boolean): Promise<JobActionResult> {
  if (!JOB_TABS.some((t) => t.key === tab)) return { ok: false, error: "Unknown tab." };
  const db = await serverClient();
  const cur = await readPaused(db);
  const next = JOB_TABS.map((t) => t.key).filter((k) => (k === tab ? paused : cur.includes(k)));
  const { error } = await db.from("hub_settings").upsert({ key: PAUSED_KEY, value: next, updated_at: new Date().toISOString() });
  if (error) return FAILED;
  revalidatePath("/jobs", "layout");
  return { ok: true };
}
