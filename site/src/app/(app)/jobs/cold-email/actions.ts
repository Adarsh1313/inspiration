"use server";

import { revalidatePath } from "next/cache";
import { serverClient } from "@/lib/supabase";
import { logAction } from "@/lib/actions-log";

/** Queue a follow-up draft for the nightly sync. It writes a Gmail draft in the same thread and never sends. */
export async function nudge(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await serverClient();
  const { data: e } = await supabase.from("outreach_emails").select("id,recipient,subject,thread_id,nudge_status").eq("id", id).single();
  if (!e) return { ok: false, error: "That email is gone." };
  if (e.nudge_status !== "none") return { ok: false, error: "Already nudged." };
  const { error } = await supabase.from("run_requests").insert({
    kind: "nudge",
    trigger: "manual",
    payload: { outreach_id: e.id, recipient: e.recipient, subject: e.subject, thread_id: e.thread_id },
  });
  if (error) return { ok: false, error: "Could not queue the nudge." };
  await supabase.from("outreach_emails").update({ nudge_status: "queued" }).eq("id", id);
  await logAction(supabase, { category: "cold-email", kind: "nudge", title: `Nudge queued: ${e.recipient}`, detail: e.subject, status: "queued", url: "/jobs/cold-email" });
  revalidatePath("/jobs/cold-email");
  return { ok: true };
}
