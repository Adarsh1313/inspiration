"use server";

import { revalidatePath } from "next/cache";
import { serverClient } from "@/lib/supabase";
import { logAction } from "@/lib/actions-log";
import { nudgeDue, type Outreach } from "@/lib/outreach";
import { firstName, renderNudge, subjectTopic, weekdayIST } from "@/lib/nudge-template";

/** Hide a row (or bring it back). History is kept; archived rows live under the Archived view. */
export async function archiveOutreach(id: string, archived: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await (await serverClient()).from("outreach_emails").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { ok: false, error: "That did not save. Try again." };
  revalidatePath("/jobs/cold-email");
  revalidatePath("/jobs");
  return { ok: true };
}

/** Queue nudge 1 or 2 for the nightly sync. It writes a Gmail reply draft on the same thread and never sends. */
export async function nudge(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await serverClient();
  const { data: e } = await supabase.from("outreach_emails").select("*").eq("id", id).single();
  if (!e) return { ok: false, error: "That email is gone." };
  const step = nudgeDue(e as Outreach, new Date());
  if (!step) return { ok: false, error: (e as Outreach).nudge2_at ? "Two nudges already; no third." : "No nudge is due yet." };
  const { data: job } = e.job_id ? await supabase.from("job_postings").select("role,company").eq("id", e.job_id).maybeSingle() : { data: null };
  const body = renderNudge(step, {
    first_name: firstName(e.recipient_name, e.recipient),
    sent_weekday: weekdayIST(e.sent_at),
    role: e.kind === "general" ? null : (job?.role ?? null),
    company: job?.company ?? e.company,
    subject_topic: subjectTopic(e.subject),
  });
  const { error } = await supabase.from("run_requests").insert({
    kind: "nudge",
    trigger: "manual",
    payload: { outreach_id: e.id, step, recipient: e.recipient, subject: e.subject, thread_id: e.thread_id, body },
  });
  if (error) return { ok: false, error: "Could not queue the nudge." };
  await supabase.from("outreach_emails").update({ nudge_status: "queued" }).eq("id", id);
  await logAction(supabase, { category: "cold-email", kind: "nudge", title: `Nudge ${step} queued: ${e.recipient}`, detail: e.subject, status: "queued", url: "/jobs/cold-email" });
  revalidatePath("/jobs/cold-email");
  return { ok: true };
}

/** Confirm Haiku's read of a reply. Only this moves the role: Interview → stage interview, Rejected → closed (rejected). */
export async function confirmSuggestion(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await serverClient();
  const { data: e } = await supabase.from("outreach_emails").select("id,job_id,reply_suggestion,recipient,company").eq("id", id).single();
  if (!e || (e.reply_suggestion !== "interview" && e.reply_suggestion !== "rejected")) return { ok: false, error: "Nothing to confirm." };
  if (e.job_id) {
    const patch = e.reply_suggestion === "interview" ? { stage: "interview" } : { stage: "closed", reject_reason: "rejected" };
    const { error } = await supabase.from("job_postings").update(patch).eq("id", e.job_id);
    if (error) return { ok: false, error: "That did not save. Try again." };
  }
  await supabase.from("outreach_emails").update({ reply_suggestion_state: "confirmed" }).eq("id", id);
  await logAction(supabase, { category: "jobs", kind: "reply", title: `${e.reply_suggestion === "interview" ? "Interview" : "Rejected"}: ${e.company ?? e.recipient}`, url: "/jobs?tab=pipeline", ref_id: e.job_id ?? id });
  revalidatePath("/jobs");
  revalidatePath("/jobs/cold-email");
  return { ok: true };
}

export async function dismissSuggestion(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await (await serverClient()).from("outreach_emails").update({ reply_suggestion_state: "dismissed" }).eq("id", id);
  if (error) return { ok: false, error: "That did not save. Try again." };
  revalidatePath("/jobs");
  revalidatePath("/jobs/cold-email");
  return { ok: true };
}
