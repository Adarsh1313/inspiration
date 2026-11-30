"use server";

import { revalidatePath } from "next/cache";
import { parseLocalUrl, parseRepo } from "@/lib/projects/day-blocks";
import { addAvoid, parseLines } from "@/lib/projects/design";
import { serverClient } from "@/lib/supabase";

export type ActionResult = { ok: true } | { ok: false; error: string };

const FAIL: ActionResult = { ok: false, error: "That did not save. Try again." };

function nav() {
  revalidatePath("/", "layout"); // the side nav shows the active count
}

/** Edit a past block's text from its menu. Blank text is refused: use Delete. */
export async function editEntry(id: string, text: string): Promise<ActionResult> {
  if (text.trim() === "") return { ok: false, error: "A block can't be empty. Delete it instead." };
  const supabase = await serverClient();
  const cur = await supabase.from("project_entries").select("rev").eq("id", id).maybeSingle();
  if (cur.error || !cur.data) return FAIL;
  const { error } = await supabase.from("project_entries").update({ text, rev: cur.data.rev + 1, updated_at: new Date().toISOString() }).eq("id", id);
  return error ? FAIL : { ok: true };
}

export async function deleteEntry(id: string): Promise<ActionResult> {
  const { error } = await (await serverClient()).from("project_entries").delete().eq("id", id);
  return error ? FAIL : { ok: true };
}

export async function archiveProject(id: string): Promise<ActionResult> {
  const { error } = await (await serverClient()).from("projects").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) return FAIL;
  nav();
  return { ok: true };
}

export async function restoreProject(id: string): Promise<ActionResult> {
  const supabase = await serverClient();
  const last = await supabase.from("projects").select("position").is("archived_at", null).order("position", { ascending: false }).limit(1);
  const position = (last.data?.[0]?.position ?? -1) + 1;
  const { error } = await supabase.from("projects").update({ archived_at: null, position }).eq("id", id);
  if (error) return FAIL;
  nav();
  return { ok: true };
}

/** `ids` is the new order of the active projects. */
export async function reorderProjects(ids: string[]): Promise<ActionResult> {
  const supabase = await serverClient();
  const results = await Promise.all(ids.map((id, position) => supabase.from("projects").update({ position }).eq("id", id)));
  return results.some((r) => r.error) ? FAIL : { ok: true };
}

/** Accepts `owner/name` or a GitHub URL, and a local dev address (`3000`, `localhost:3000`). Empty values clear them. */
export async function setProjectLinks(id: string, repoInput: string, localInput: string): Promise<ActionResult & { repo?: string | null; local_url?: string | null }> {
  const repo = repoInput.trim() === "" ? null : parseRepo(repoInput);
  if (repoInput.trim() !== "" && !repo) return { ok: false, error: "Use owner/name, like Adarsh1313/resurface." };
  const local_url = localInput.trim() === "" ? null : parseLocalUrl(localInput);
  if (localInput.trim() !== "" && !local_url) return { ok: false, error: "Use a local address like localhost:3000." };
  const { error } = await (await serverClient()).from("projects").update({ repo, local_url }).eq("id", id);
  return error ? FAIL : { ok: true, repo, local_url };
}

/** Approve or reject a design pick. A reject reason joins the project's avoid list (deduped). */
export async function decidePick(id: string, status: "approved" | "rejected", rejectReason?: string): Promise<ActionResult & { avoid?: string[] }> {
  const supabase = await serverClient();
  const reason = rejectReason?.trim().slice(0, 200) || null;
  const { data: pick, error } = await supabase
    .from("design_picks")
    .update({ status, reject_reason: status === "rejected" ? reason : null, decided_at: new Date().toISOString() })
    .eq("id", id)
    .select("project_id")
    .single();
  if (error || !pick) return FAIL;
  if (status !== "rejected" || !reason) return { ok: true };
  const { data: project } = await supabase.from("projects").select("design_avoid").eq("id", pick.project_id).single();
  const avoid = addAvoid((project?.design_avoid as string[] | undefined) ?? [], reason);
  const { error: e2 } = await supabase.from("projects").update({ design_avoid: avoid }).eq("id", pick.project_id);
  return e2 ? FAIL : { ok: true, avoid };
}

export async function setWantsAvoid(id: string, wantsText: string, avoidText: string): Promise<{ ok: true; wants: string[]; avoid: string[] } | { ok: false; error: string }> {
  const wants = parseLines(wantsText).slice(0, 50);
  const avoid = parseLines(avoidText).slice(0, 50);
  const { error } = await (await serverClient()).from("projects").update({ design_wants: wants, design_avoid: avoid }).eq("id", id);
  return error ? { ok: false, error: "That did not save. Try again." } : { ok: true, wants, avoid };
}
