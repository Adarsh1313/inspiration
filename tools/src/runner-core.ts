// Pure helpers for the laptop runner: which steps a run has, how a step calls Claude, and reading its answer.

export type Step = "find-jobs" | "find-people" | "teardown" | "brief" | "draft" | "send-now" | "enrich";
export type RunKind = "find-jobs" | "find-people" | "draft-all" | "run-all" | "after-yes" | "send-now" | "enrich-cards";

/** Steps per run kind, in order. Drafting is two steps: Sonnet writes a brief, Haiku writes the email. */
export function stepsFor(kind: RunKind): Step[] {
  switch (kind) {
    case "find-jobs":
      return ["find-jobs"];
    case "find-people":
      return ["find-people"];
    case "draft-all":
      return ["brief", "draft"];
    case "run-all":
      return ["find-jobs", "find-people", "brief", "draft"];
    case "after-yes":
      return ["find-people", "teardown", "brief", "draft"];
    case "send-now":
      return ["send-now"];
    case "enrich-cards":
      return ["enrich"];
  }
}

/** Sonnet for research and runs, Haiku for the basic step (turning a brief into an email), unless overridden. */
export function modelFor(step: Step, draftModel: "haiku" | "sonnet" = "haiku"): "sonnet" | "haiku" {
  return step === "draft" ? draftModel : "sonnet";
}

/** Tools each step may use. Gmail tools come from RUNNER_GMAIL_TOOLS (names depend on how Gmail is connected). */
export function toolsFor(step: Step, gmailTools: string[]): string[] {
  const chrome = "mcp__claude-in-chrome";
  const reach = "Bash(agent-reach:*)";
  switch (step) {
    case "find-jobs":
      return ["WebSearch", "WebFetch", chrome, reach];
    case "find-people":
      return ["WebSearch", "WebFetch", chrome, reach];
    case "teardown":
      return ["WebSearch", "WebFetch", chrome];
    case "enrich":
      return ["WebSearch", "WebFetch", "Read"];
    case "brief":
      return ["WebSearch", "WebFetch", chrome];
    case "draft":
      return ["Read", ...gmailTools];
    case "send-now":
      return [chrome, ...gmailTools];
  }
}

/** The prompt sent on stdin: the step's instructions, then its context as JSON. */
export function stepPrompt(instructions: string, context: unknown): string {
  return `${instructions.trim()}\n\n## Context (JSON)\n\n\`\`\`json\n${JSON.stringify(context, null, 2)}\n\`\`\`\n\nReply with only the JSON object described above.`;
}

/** The JSON object in a Claude reply: a ```json block, else the outermost {...}. Throws if there is none. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced?.[1] ?? text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  if (!candidate.trim()) throw new Error("No JSON in Claude's reply.");
  return JSON.parse(candidate);
}

/** `claude -p --output-format json` prints { result, is_error, total_cost_usd, ... }. */
export function cliResult(stdout: string): { text: string; isError: boolean; costUsd: number | null } {
  const out = JSON.parse(stdout) as { result?: string; is_error?: boolean; total_cost_usd?: number };
  return { text: out.result ?? "", isError: !!out.is_error, costUsd: typeof out.total_cost_usd === "number" ? out.total_cost_usd : null };
}

/** Pro usage limit hit? Returns when to retry (parsed "resets 3pm", else one hour out), or null if the error is something else. */
export function usageLimitRetry(message: string, now: Date): Date | null {
  if (!/usage limit|limit reached|out of (?:usage|messages)|rate limit/i.test(message)) return null;
  const m = message.match(/resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (m) {
    let h = Number(m[1]) % 12;
    if (m[3].toLowerCase() === "pm") h += 12;
    const at = new Date(now);
    at.setHours(h, Number(m[2] ?? 0), 0, 0);
    if (at <= now) at.setDate(at.getDate() + 1);
    return at;
  }
  return new Date(now.getTime() + 60 * 60_000);
}

export type StepStatus = Partial<Record<Step, "done" | "failed">>;

/** Steps still to run: everything not already marked done (a retry resumes at the failed step). */
export function remainingSteps(kind: RunKind, status: StepStatus): Step[] {
  return stepsFor(kind).filter((s) => status[s] !== "done");
}

export const STALE_RUN_MINUTES = 45;

export type FoundContact = { company_id: string; name: string; title?: string; linkedin_url?: string; email?: string; email_source?: "apollo" | "manual" };

export function parseContacts(raw: unknown, companyIds: Set<string>): FoundContact[] {
  const list = (raw as { contacts?: unknown })?.contacts;
  if (!Array.isArray(list)) return [];
  return list.flatMap((x) => {
    const c = x as Record<string, unknown>;
    if (typeof c.company_id !== "string" || !companyIds.has(c.company_id)) return [];
    const email = typeof c.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email) ? c.email.toLowerCase() : undefined;
    const linkedin = typeof c.linkedin_url === "string" && /^https:\/\/(www\.)?linkedin\.com\/in\//.test(c.linkedin_url) ? c.linkedin_url : undefined;
    if (!email && !linkedin) return [];
    return [{ company_id: c.company_id, name: typeof c.name === "string" ? c.name.slice(0, 120) : "", title: typeof c.title === "string" ? c.title.slice(0, 120) : undefined, linkedin_url: linkedin, email, email_source: email ? "apollo" : undefined }];
  });
}

export type MadeDraft = { job_id: string; contact_id: string; subject: string; body: string; gmail_draft_id?: string; gmail_url?: string; brief?: unknown; teardown?: boolean };

export function parseDrafts(raw: unknown, jobIds: Set<string>): MadeDraft[] {
  const list = (raw as { drafts?: unknown })?.drafts;
  if (!Array.isArray(list)) return [];
  return list.flatMap((x) => {
    const d = x as Record<string, unknown>;
    if (typeof d.job_id !== "string" || !jobIds.has(d.job_id) || typeof d.contact_id !== "string") return [];
    if (typeof d.subject !== "string" || typeof d.body !== "string") return [];
    return [{
      job_id: d.job_id,
      contact_id: d.contact_id,
      subject: d.subject.slice(0, 300),
      body: d.body.slice(0, 20000),
      gmail_draft_id: typeof d.gmail_draft_id === "string" ? d.gmail_draft_id : undefined,
      gmail_url: typeof d.gmail_url === "string" && d.gmail_url.startsWith("https://mail.google.com/") ? d.gmail_url : undefined,
      brief: d.brief,
      teardown: d.teardown === true,
    }];
  });
}

/** Teardowns from the teardown step: one markdown write-up per company in the run. */
export function parseTeardowns(raw: unknown, companyIds: Set<string>): { company_id: string; markdown: string }[] {
  const list = (raw as { teardowns?: unknown })?.teardowns;
  if (!Array.isArray(list)) return [];
  return list.flatMap((x) => {
    const t = x as Record<string, unknown>;
    if (typeof t.company_id !== "string" || !companyIds.has(t.company_id) || typeof t.markdown !== "string" || t.markdown.trim().length < 200) return [];
    return [{ company_id: t.company_id, markdown: t.markdown.trim().slice(0, 40000) }];
  });
}
