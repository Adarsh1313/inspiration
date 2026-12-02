// Pure: turning a Send to Claude request into a structured issue draft (hub v3 R3). Shared by the laptop runner and the cloud routine's API.
import { AGENT_LABEL, requestText, type ClaudeRequest } from "./requests";

export const DRAFT_LEASE_MINUTES = 20;

/** The prompt for the Haiku draft step, run in the project's folder with read-only tools. */
export function draftPrompt(r: Pick<ClaudeRequest, "ask" | "payload">, projectName: string): string {
  return [
    `You are drafting a GitHub issue for the project "${projectName}". You are in its repo folder. Read only what you need (CLAUDE.md, the files the note points at). Do not edit anything.`,
    "",
    "The owner's note" + (r.ask?.trim() ? ` (ask: ${r.ask.trim()})` : "") + ":",
    requestText(r) || "(empty)",
    "",
    "Reply with only a JSON object:",
    '{ "title": "short imperative title", "problem": "what is wrong or wanted", "evidence": ["what you saw in the code, with file paths"], "fix": "proposed change", "acceptance": ["checkable criteria"], "files": ["files likely touched"] }',
  ].join("\n");
}

const list = (v: unknown, max = 12): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, max).map((x) => x.trim()) : []);
const bullets = (items: string[]) => items.map((i) => `- ${i}`).join("\n");

/** A draft from Claude's JSON answer. Null if it has no usable title or problem. */
export function parseDraft(raw: unknown): { title: string; body: string } | null {
  const d = raw as Record<string, unknown> | null;
  const title = typeof d?.title === "string" ? d.title.replace(/\s+/g, " ").trim().slice(0, 100) : "";
  const problem = typeof d?.problem === "string" ? d.problem.trim() : "";
  if (!title || !problem) return null;
  const fix = typeof d?.fix === "string" ? d.fix.trim() : "";
  const sections = [
    `## Problem\n\n${problem}`,
    list(d?.evidence).length ? `## Evidence in the code\n\n${bullets(list(d?.evidence))}` : "",
    fix ? `## Proposed fix\n\n${fix}` : "",
    list(d?.acceptance).length ? `## Acceptance criteria\n\n${list(d?.acceptance).map((i) => `- [ ] ${i}`).join("\n")}` : "",
    list(d?.files).length ? `## Files likely touched\n\n${bullets(list(d?.files).map((f) => `\`${f}\``))}` : "",
  ].filter(Boolean);
  return { title, body: sections.join("\n\n") };
}

/** The issue body Github gets: the approved draft plus the standard hub footer. */
export function draftIssue(title: string, body: string, today: string): { title: string; body: string } {
  return { title, body: `${body}\n\n---\nFrom Inspiration hub · ${today} · label \`${AGENT_LABEL}\`: the nightly routine opens a PR for this issue and never merges.` };
}
