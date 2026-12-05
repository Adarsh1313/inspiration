// Pure: the run-locally button's brains (port sniffing, liveness, issue lines, "Open in Claude"). No I/O.
export type ServerRow = { status: "starting" | "running" | "stopping" | "stopped" | "failed"; port: number | null; url: string | null; note: string; updated_at: string };
export type Issue = { number: number; title: string; url: string };

/** The port a dev server announced: "Local: http://localhost:3000", "http://127.0.0.1:5173/", "port 4000". */
export function extractPort(log: string): number | null {
  const m = log.match(/https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0):(\d{2,5})/i) ?? log.match(/\bport[:\s]+(\d{2,5})\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 80 && n <= 65535 ? n : null;
}

/** Only `pnpm dev` is ever run, and only in the project's own registered folder. */
export function startArgs(project: { local_path: string | null }): { cmd: string; args: string[]; cwd: string } | null {
  const cwd = (project.local_path ?? "").trim();
  if (!cwd || /[;&|`$<>\n]/.test(cwd)) return null;
  return { cmd: "pnpm", args: ["dev"], cwd };
}

export const RUNNER_ALIVE_MS = 3 * 60_000;
/** The runner ticks every minute; a run request waits more than ~3 minutes only when the laptop is off. */
export function runnerLiveness(lastSeen: string | null, now: Date): "on" | "off" {
  if (!lastSeen) return "off";
  const t = new Date(lastSeen).getTime();
  return Number.isFinite(t) && now.getTime() - t <= RUNNER_ALIVE_MS ? "on" : "off";
}

export function topIssues(issues: unknown, n = 3): { shown: Issue[]; total: number } {
  const list = (Array.isArray(issues) ? issues : []).filter((i): i is Issue => !!i && typeof i.number === "number" && typeof i.title === "string" && typeof i.url === "string");
  return { shown: list.slice(0, n), total: list.length };
}

export function parseIssues(json: string): Issue[] {
  try {
    const arr = JSON.parse(json);
    return (Array.isArray(arr) ? arr : []).filter((i) => i && typeof i.number === "number" && typeof i.title === "string" && /^https:\/\/github\.com\//.test(String(i.url))).map((i) => ({ number: i.number, title: String(i.title).slice(0, 140), url: String(i.url) }));
  } catch {
    return [];
  }
}

export const nextLine = (left: string | null | undefined, title?: string | null) => (left?.trim() || title?.trim() || "");

/** PowerShell-friendly: the folder, then claude. */
export function claudeCommand(project: { local_path: string | null }): string | null {
  const p = (project.local_path ?? "").trim().replace(/"/g, "");
  return p ? `cd "${p}"; claude` : null;
}

export function serverLabel(s: ServerRow | null | undefined, runner: "on" | "off"): { text: string; action: "start" | "stop" | "wait"; href: string | null } {
  if (!s || s.status === "stopped") return { text: runner === "off" ? "Run locally (laptop runner is off)" : "Run locally", action: "start", href: null };
  if (s.status === "starting") return { text: "Starting…", action: "wait", href: null };
  if (s.status === "stopping") return { text: "Stopping…", action: "wait", href: null };
  if (s.status === "failed") return { text: "Failed, try again", action: "start", href: null };
  return { text: `Running${s.port ? ` :${s.port}` : ""}`, action: "stop", href: s.url ?? (s.port ? `http://localhost:${s.port}` : null) };
}
