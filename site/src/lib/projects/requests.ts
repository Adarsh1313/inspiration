// Pure: Claude requests (from Thoughts and day blocks) and the GitHub issue an approved one becomes.

export type RequestPayload = { notes?: { id: string; text: string }[]; group_name?: string | null; text?: string };

export type ClaudeRequest = {
  id: string;
  source: "thoughts" | "projects";
  project_id: string | null;
  entry_id: string | null;
  ask: string | null;
  payload: RequestPayload;
  status: "pending" | "drafting" | "drafted" | "approved" | "rejected" | "done";
  draft_title?: string | null;
  draft_body?: string | null;
  draft_error?: string | null;
  issue_url: string | null;
  issue_number: number | null;
  /** Claude Code session that worked on it, written back by the midnight routine. */
  session_url?: string | null;
  /** When "Send to Claude" handed it over (the issue gets its hub-agent label then). */
  sent_at?: string | null;
  created_at: string;
};

export const AGENT_LABEL = "hub-agent";
const TITLE_MAX = 70;

/** The request's text: a day block's text, or the notes (one per paragraph) from Thoughts. */
export function requestText(r: Pick<ClaudeRequest, "payload">): string {
  if (typeof r.payload.text === "string") return r.payload.text.trim();
  return (r.payload.notes ?? []).map((n) => n.text.trim()).filter(Boolean).join("\n\n");
}

function trimTitle(s: string): string {
  const one = s.replace(/\s+/g, " ").replace(/^[-*>#\d.\s]+/, "").trim();
  return one.length > TITLE_MAX ? `${one.slice(0, TITLE_MAX - 1).trimEnd()}…` : one;
}

/** Title: the ask, else the first non-empty line. Body: goal, quoted text and a footer. */
export function issueFromRequest(r: Pick<ClaudeRequest, "ask" | "payload" | "source"> & { draft_title?: string | null; draft_body?: string | null }, today: string): { title: string; body: string } {
  if (r.draft_title && r.draft_body) return { title: r.draft_title, body: `${r.draft_body}

---
From Inspiration hub · ${today} · label `+"`"+AGENT_LABEL+"`"+`: the nightly routine opens a PR for this issue and never merges.` };
  const text = requestText(r);
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const title = trimTitle(r.ask?.trim() || first) || "Hub request";
  const quoted = text ? text.split(/\r?\n/).map((l) => (l.trim() ? `> ${l}` : ">")).join("\n") : "> (no text)";
  const from = r.source === "thoughts" ? `Thoughts wall${r.payload.group_name ? ` · group “${r.payload.group_name}”` : ""}` : "Active projects · day block";
  const body = [
    `**Goal:** ${r.ask?.trim() || trimTitle(first) || "See the notes below."}`,
    "",
    "**From the hub:**",
    "",
    quoted,
    "",
    "---",
    `From Inspiration hub · ${from} · ${today} · label \`${AGENT_LABEL}\`: the nightly routine opens a PR for this issue and never merges.`,
  ].join("\n");
  return { title, body };
}

/** Why a request can't be approved yet, or null. */
export function approveBlocker(project: { repo: string | null } | null | undefined): string | null {
  if (!project) return "Pick a project first.";
  if (!project.repo) return "Link a repo first.";
  return null;
}

export type PrState = "none" | "open" | "merged" | "closed";
