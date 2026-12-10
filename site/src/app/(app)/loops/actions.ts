"use server";

import { revalidatePath } from "next/cache";
import { serverClient } from "@/lib/supabase";
import { loopKey } from "@/lib/loops/loops";

type R = { ok: true } | { ok: false; error: string };

export async function addLoop(input: { title: string; chat_url?: string; summarise: boolean; note?: string; remind_on?: string; project_id?: string }): Promise<R> {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Give the loop a title." };
  const url = input.chat_url?.trim() || null;
  if (url && !/^https?:\/\//i.test(url) && !/^[0-9a-f-]{36}$/i.test(url)) return { ok: false, error: "The chat link should start with https:// (or be a Claude Code session id)." };
  const supabase = await serverClient();
  let label = "";
  if (input.project_id) {
    const { data: p } = await supabase.from("projects").select("name").eq("id", input.project_id).maybeSingle();
    label = (p?.name as string | undefined) ?? "";
  }
  const wantsSummary = input.summarise && !!url;
  const { data, error } = await supabase
    .from("loops")
    .insert({ title, chat_url: url, note: input.note?.trim() ?? "", remind_on: input.remind_on || null, project_id: input.project_id || null, project_label: label, key: loopKey(label || "manual", title) + `::${Date.now()}`, source: "manual", summary_state: wantsSummary ? "queued" : "none" })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "That did not save. Try again." };
  if (wantsSummary) await supabase.from("run_requests").insert({ kind: "loop-summary", trigger: "manual", payload: { loop_id: data.id, chat_url: url } });
  revalidatePath("/loops");
  return { ok: true };
}

export async function setLoopStatus(id: string, status: "open" | "waiting" | "closed"): Promise<R> {
  // Reopening pins the loop as "waiting", so the nightly auto-close leaves it alone.
  if (status === "open") status = "waiting";
  const { error } = await (await serverClient()).from("loops").update({ status, closed_at: status === "closed" ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "That did not save. Try again." };
  revalidatePath("/loops");
  revalidatePath("/projects");
  return { ok: true };
}
