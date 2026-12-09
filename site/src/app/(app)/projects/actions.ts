"use server";

import { revalidatePath } from "next/cache";
import { parseLiveUrl, parseLocalUrl, parseRepo, todayIST } from "@/lib/projects/day-blocks";
import { AGENT_LABEL, approveBlocker, issueFromRequest, type ClaudeRequest, type PrState } from "@/lib/projects/requests";
import { GitHubError, createIssue, githubToken, issuePrState, labelIssue } from "@/lib/github";
import { addAvoid, parseLines } from "@/lib/projects/design";
import { serverClient } from "@/lib/supabase";
import { logAction } from "@/lib/actions-log";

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

/** Add a project from the board. Slug comes from the name; the repo is optional. */
export async function addProject(nameInput: string, repoInput: string): Promise<ActionResult> {
  const name = nameInput.trim();
  if (!name) return { ok: false, error: "Give the project a name." };
  const repo = repoInput.trim() === "" ? null : parseRepo(repoInput);
  if (repoInput.trim() !== "" && !repo) return { ok: false, error: "Use owner/name, like Adarsh1313/resurface." };
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
  const supabase = await serverClient();
  const last = await supabase.from("projects").select("position").is("archived_at", null).order("position", { ascending: false }).limit(1);
  const position = (last.data?.[0]?.position ?? -1) + 1;
  const { error } = await supabase.from("projects").insert({ slug, name, repo, position });
  if (error) return { ok: false, error: error.code === "23505" ? "A project with that name exists." : "That did not save. Try again." };
  nav();
  revalidatePath("/projects");
  return { ok: true };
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
export async function setProjectLinks(id: string, repoInput: string, localInput: string, pathInput = "", liveInput = ""): Promise<ActionResult & { repo?: string | null; local_url?: string | null; local_path?: string | null; live_url?: string | null }> {
  const repo = repoInput.trim() === "" ? null : parseRepo(repoInput);
  if (repoInput.trim() !== "" && !repo) return { ok: false, error: "Use owner/name, like Adarsh1313/resurface." };
  const local_url = localInput.trim() === "" ? null : parseLocalUrl(localInput);
  if (localInput.trim() !== "" && !local_url) return { ok: false, error: "Use a local address like localhost:3000." };
  const local_path = pathInput.trim().replace(/["]/g, "") || null;
  const live_url = liveInput.trim() === "" ? null : parseLiveUrl(liveInput);
  if (liveInput.trim() !== "" && !live_url) return { ok: false, error: "Use the landing page address, like myapp.vercel.app." };
  const { error } = await (await serverClient()).from("projects").update({ repo, local_url, local_path, live_url }).eq("id", id);
  return error ? FAIL : { ok: true, repo, local_url, local_path, live_url };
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
  await logAction(supabase, { category: "design", kind: "pick", title: status === "approved" ? "Design pick approved" : "Design pick rejected", detail: reason, url: "/projects" });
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

// ---- Claude queue (projects agent) ----

const REQUEST_COLUMNS = "id,source,project_id,entry_id,ask,payload,status,issue_url,issue_number,created_at,draft_title,draft_body,draft_error,session_url,sent_at";

export async function setRequestProject(id: string, projectId: string | null): Promise<ActionResult> {
  const { error } = await (await serverClient()).from("claude_requests").update({ project_id: projectId }).eq("id", id).in("status", ["pending", "drafted"]);
  return error ? FAIL : { ok: true };
}

export async function rejectRequest(id: string): Promise<ActionResult> {
  const supabase = await serverClient();
  const { error } = await supabase
    .from("claude_requests")
    .update({ status: "rejected", decided_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["pending", "drafting", "drafted"]);
  if (error) return FAIL;
  await logAction(supabase, { category: "projects", kind: "reject", title: "Rejected a Claude request", ref_id: id });
  nav();
  return { ok: true };
}

/** Approve: create the GitHub issue now (idempotent), mark the request approved and a day block ticketed. */
export async function approveRequest(id: string, projectId: string | null): Promise<ActionResult & { issue_url?: string; issue_number?: number }> {
  const supabase = await serverClient();
  const { data: req } = await supabase.from("claude_requests").select(REQUEST_COLUMNS).eq("id", id).single();
  if (!req) return { ok: false, error: "That request is gone." };
  const r = req as ClaudeRequest;
  if (r.issue_url) return { ok: true, issue_url: r.issue_url, issue_number: r.issue_number ?? undefined };

  const pid = projectId ?? r.project_id;
  const { data: project } = pid ? await supabase.from("projects").select("id,repo").eq("id", pid).single() : { data: null };
  const blocker = approveBlocker(project as { repo: string | null } | null);
  if (blocker) return { ok: false, error: blocker };

  let issue: { number: number; url: string };
  try {
    const { title, body } = issueFromRequest(r, todayIST(new Date()));
    issue = await createIssue((project as { repo: string }).repo, title, body, [], githubToken());
  } catch (e) {
    return { ok: false, error: e instanceof GitHubError ? e.message : "Could not reach GitHub." };
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("claude_requests")
    .update({ status: "approved", project_id: pid, issue_url: issue.url, issue_number: issue.number, decided_at: now })
    .eq("id", id);
  if (error) return { ok: false, error: `Issue #${issue.number} was created, but the hub did not save it. Refresh before approving again.` };

  if (r.entry_id) {
    const { data: entry } = await supabase.from("project_entries").select("issues").eq("id", r.entry_id).single();
    const issues = [...((entry?.issues as unknown[]) ?? []), { number: issue.number, title: issueFromRequest(r, "").title, url: issue.url }];
    await supabase.from("project_entries").update({ ticketed_at: now, issues }).eq("id", r.entry_id);
  }
  await logAction(supabase, { category: "projects", kind: "issue", title: `Approved: issue #${issue.number} created`, url: issue.url, ref_id: id });
  nav();
  return { ok: true, issue_url: issue.url, issue_number: issue.number };
}

/** A day block → a pending request for its project. */
export async function sendBlockToClaude(entryId: string, ask: string): Promise<ActionResult> {
  const supabase = await serverClient();
  const { data: entry } = await supabase.from("project_entries").select("project_id,text").eq("id", entryId).single();
  if (!entry) return { ok: false, error: "That block is gone." };
  const { error } = await supabase.from("claude_requests").insert({
    source: "projects",
    project_id: entry.project_id,
    entry_id: entryId,
    ask: ask.trim().slice(0, 500) || null,
    payload: { text: entry.text },
  });
  if (error) return FAIL;
  await logAction(supabase, { category: "projects", kind: "send", title: "Day block sent to Claude", detail: entry.text.slice(0, 120), status: "pending", url: "/projects" });
  nav();
  return { ok: true };
}

/** Hand approved to-dos to Claude: label each issue hub-agent (the nightly routine only picks up labelled ones) and stamp sent_at. */
export async function sendRequestsToClaude(ids: string[]): Promise<ActionResult & { sent?: number }> {
  const list = [...new Set(ids)].slice(0, 50);
  if (list.length === 0) return { ok: false, error: "Pick at least one to-do." };
  const supabase = await serverClient();
  const { data: reqs } = await supabase.from("claude_requests").select("id,project_id,issue_number,status,sent_at").in("id", list);
  const todo = (reqs ?? []).filter((r) => r.status === "approved" && r.issue_number && !r.sent_at);
  if (todo.length === 0) return { ok: false, error: "Those are already with Claude." };
  const { data: projects } = await supabase.from("projects").select("id,repo").in("id", [...new Set(todo.map((r) => r.project_id).filter(Boolean))]);
  const repoOf = new Map((projects ?? []).map((p) => [p.id as string, p.repo as string | null]));
  let token: string;
  try {
    token = githubToken();
  } catch (e) {
    return { ok: false, error: e instanceof GitHubError ? e.message : "GitHub is not set up." };
  }
  let sent = 0;
  for (const r of todo) {
    const repo = r.project_id ? repoOf.get(r.project_id) : null;
    if (!repo) continue;
    try {
      await labelIssue(repo, r.issue_number as number, AGENT_LABEL, token);
    } catch (e) {
      return { ok: false, error: e instanceof GitHubError ? e.message : "Could not reach GitHub." };
    }
    await supabase.from("claude_requests").update({ sent_at: new Date().toISOString() }).eq("id", r.id);
    sent++;
  }
  if (sent === 0) return { ok: false, error: "Link a repo on the project first." };
  await logAction(supabase, { category: "projects", kind: "send", title: `${sent} to-do${sent === 1 ? "" : "s"} sent to Claude`, status: "pending", url: "/projects" });
  nav();
  return { ok: true, sent };
}

/** Live PR state for approved requests, read from GitHub. */
export async function requestPrStates(items: { id: string; repo: string; issue: number }[]): Promise<Record<string, { state: PrState; url: string | null }>> {
  let token: string;
  try {
    token = githubToken();
  } catch {
    return {};
  }
  const out: Record<string, { state: PrState; url: string | null }> = {};
  await Promise.all(items.slice(0, 20).map(async (i) => (out[i.id] = await issuePrState(i.repo, i.issue, token))));
  return out;
}

/** Edit the drafted issue before approving it. */
export async function saveDraft(id: string, title: string, body: string): Promise<ActionResult> {
  if (!title.trim() || !body.trim()) return { ok: false, error: "A draft needs a title and a body." };
  const { error } = await (await serverClient()).from("claude_requests").update({ draft_title: title.trim().slice(0, 100), draft_body: body.trim() }).eq("id", id).in("status", ["pending", "drafted"]);
  return error ? FAIL : { ok: true };
}

/** Put a request back in line for drafting (after a failed draft or when the draft is not what you wanted). */
export async function redraftRequest(id: string): Promise<ActionResult> {
  const { error } = await (await serverClient()).from("claude_requests").update({ status: "pending", draft_title: null, draft_body: null, draft_error: null, claimed_by: null, lease_until: null }).eq("id", id).in("status", ["pending", "drafted", "drafting"]);
  nav();
  return error ? FAIL : { ok: true };
}

/** Queue start or stop of a project's dev server for the laptop runner. */
export async function runProject(projectId: string, action: "start" | "stop"): Promise<ActionResult> {
  const supabase = await serverClient();
  const { data: p } = await supabase.from("projects").select("id,name,local_path").eq("id", projectId).maybeSingle();
  if (!p) return { ok: false, error: "That project is gone." };
  if (action === "start" && !p.local_path) return { ok: false, error: "Add the local folder first (Edit links)." };
  const { error } = await supabase.from("run_requests").insert({ kind: "project-run", trigger: "manual", payload: { project_id: projectId, action } });
  if (error) return { ok: false, error: "Could not queue that." };
  await supabase.from("project_servers").upsert({ project_id: projectId, status: action === "start" ? "starting" : "stopping", updated_at: new Date().toISOString() });
  revalidatePath("/projects");
  return { ok: true };
}
