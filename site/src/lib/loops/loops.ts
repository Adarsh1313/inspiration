// Pure: Claude Code transcript parsing, project matching, loop keys, filters and the yesterday line. No I/O.
export type Transcript = { sessionId: string | null; cwd: string | null; firstUser: string; lastAssistant: string; startedAt: string | null; endedAt: string | null };
export type LoopTag = "" | "review" | "decide" | "next step";
export type LoopStatus = "open" | "waiting" | "closed";
export type Loop = {
  id: string;
  project_id: string | null;
  project_label: string;
  key: string | null;
  title: string;
  done: string;
  left_text: string;
  tag: LoopTag;
  source: "claude-code" | "manual";
  chat_url: string | null;
  note: string;
  remind_on: string | null;
  status: LoopStatus;
  sessions: number;
  last_session_at: string | null;
  closed_at: string | null;
  summary_state: "none" | "queued" | "done" | "failed";
  created_at: string;
  updated_at: string;
};

const textOf = (c: unknown): string => {
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((p) => (p && typeof p === "object" && (p as { type?: string }).type === "text" ? String((p as { text?: string }).text ?? "") : "")).join("\n");
  return "";
};
const isNoise = (t: string) => !t.trim() || /^<(system-reminder|command-|local-command|ide_|user-prompt)/.test(t.trim()) || t.startsWith("Caveat:");

/** One .jsonl transcript: first real user message, last assistant text, first/last timestamps, cwd, session id. */
export function parseTranscript(jsonl: string): Transcript {
  const out: Transcript = { sessionId: null, cwd: null, firstUser: "", lastAssistant: "", startedAt: null, endedAt: null };
  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let o: Record<string, any>;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (!out.sessionId && typeof o.sessionId === "string") out.sessionId = o.sessionId;
    if (!out.cwd && typeof o.cwd === "string") out.cwd = o.cwd;
    if (typeof o.timestamp === "string") {
      if (!out.startedAt) out.startedAt = o.timestamp;
      out.endedAt = o.timestamp;
    }
    const role = o.message?.role ?? o.type;
    const text = textOf(o.message?.content).trim();
    if (!text) continue;
    if (role === "user" && !out.firstUser && !isNoise(text) && !o.isSidechain) out.firstUser = text.slice(0, 1200);
    if (role === "assistant" && !o.isSidechain) out.lastAssistant = text.slice(0, 1200);
  }
  return out;
}

/** The folder's path after the drive and home folder, worktrees folded into their repo:
 * "C--Users-Adarsh-inspiration--claude-worktrees-hub-redesign-648472" -> "inspiration"; "C--Users-Adarsh-open-project" -> "open-project". */
export function projectKeyFromFolder(folder: string): string {
  if (/scratch-workspaces/i.test(folder)) return "scratch"; // desktop-app scratch chats: one group, not one per hashed folder
  const rest = folder.replace(/--claude-worktrees-.*$/, "").replace(/^[A-Za-z]--/, "").replace(/^Users-[^-]+-?/, "");
  return rest.replace(/^-+|-+$/g, "").toLowerCase() || "home";
}

export function shouldSkipFolder(folder: string): boolean {
  const f = folder.toLowerCase();
  return f.includes("claude-mem-observer") || /(^|-)temp(-|$)/.test(f) || f.includes("appdata-local-temp") || f.includes("scratchpad");
}

/** Which hub project a folder belongs to. A subfolder or worktree counts as its repo: path parts are tried from the left,
 * and the first run of parts that starts with a project's name or slug wins ("inspiration-tools" -> Inspiration). */
export function matchProject(folder: string, projects: { id: string; name: string; slug?: string | null }[]): { id: string; name: string } | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const parts = projectKeyFromFolder(folder).split("-").filter(Boolean);
  const named = projects
    .flatMap((p) => [p.name, p.slug ?? ""].map(norm).filter((n) => n.length >= 3).map((n) => ({ n, p })))
    .sort((x, y) => y.n.length - x.n.length);
  for (let i = 0; i < parts.length; i++) {
    const run = norm(parts.slice(i).join(""));
    const hit = named.find(({ n }) => run.startsWith(n));
    if (hit) return { id: hit.p.id, name: hit.p.name };
  }
  return null;
}

export const loopKey = (project: string, title: string) => `${project.toLowerCase()}::${title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;

export type ParsedLoop = { title: string; done: string; left: string; tag: LoopTag };
const TAGS: LoopTag[] = ["review", "decide", "next step"];

/** Reads Haiku's reply: a JSON array (maybe fenced) of up to three loops; bad rows are dropped. */
export function parseLoops(text: string): { loops: ParsedLoop[]; yesterday: string } {
  const empty = { loops: [], yesterday: "" };
  const m = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!m) return empty;
  let j: any;
  try {
    j = JSON.parse(m[0]);
  } catch {
    return empty;
  }
  const arr: any[] = Array.isArray(j) ? j : Array.isArray(j.loops) ? j.loops : [];
  const loops = arr
    .filter((x) => x && typeof x.title === "string" && x.title.trim())
    .slice(0, 3)
    .map((x) => ({
      title: String(x.title).trim().slice(0, 120),
      done: String(x.done ?? "").trim().slice(0, 240),
      left: String(x.left ?? x.left_text ?? "").trim().slice(0, 240),
      tag: (TAGS.includes(x.tag) ? x.tag : "") as LoopTag,
    }));
  return { loops, yesterday: typeof j.yesterday === "string" ? j.yesterday.trim().slice(0, 300) : "" };
}

export type LoopFilter = "open" | "waiting" | "closed";
const WEEK = 7 * 24 * 60 * 60 * 1000;
export function filterLoops(loops: Loop[], f: LoopFilter, now: Date): Loop[] {
  const by = (a: Loop, b: Loop) => (b.last_session_at ?? b.updated_at).localeCompare(a.last_session_at ?? a.updated_at);
  if (f === "closed") return loops.filter((l) => l.status === "closed" && l.closed_at && now.getTime() - new Date(l.closed_at).getTime() <= WEEK).sort(by);
  if (f === "waiting") return loops.filter((l) => l.status === "waiting" || (l.status === "open" && (l.tag === "review" || l.tag === "decide" || (l.remind_on != null && l.remind_on <= now.toISOString().slice(0, 10))))).sort(by);
  return loops.filter((l) => l.status !== "closed").sort(by);
}

export const loopCounts = (loops: Loop[], now: Date) => ({ open: filterLoops(loops, "open", now).length, waiting: filterLoops(loops, "waiting", now).length, closed: filterLoops(loops, "closed", now).length });

/** "Yesterday in one line": the stored line, else built from the loops that moved yesterday. */
export function yesterdayLine(loops: Loop[], stored: string | null, now: Date): string {
  if (stored) return stored;
  const y = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const moved = loops.filter((l) => (l.last_session_at ?? "").slice(0, 10) === y);
  if (!moved.length) return "";
  const projects = [...new Set(moved.map((l) => l.project_label).filter(Boolean))];
  return `${moved.length} ${moved.length === 1 ? "loop" : "loops"} moved${projects.length ? ` in ${projects.slice(0, 3).join(", ")}` : ""}.`;
}

/** The next open loop for a project, used by the Projects card. */
export function nextLoop(loops: Loop[], projectId: string): { line: string; open: number } | null {
  const mine = loops.filter((l) => l.project_id === projectId && l.status !== "closed");
  if (!mine.length) return null;
  const first = [...mine].sort((a, b) => (b.last_session_at ?? b.updated_at).localeCompare(a.last_session_at ?? a.updated_at))[0];
  return { line: first.left_text || first.title, open: mine.length };
}

/** A readable project name: worktree hash suffixes go, and a bare hash falls back to the newest loop's title. */
export function groupLabel(raw: string, newestTitle: string): string {
  const name = (raw || "").replace(/-[0-9a-f]{6}$/i, "").trim();
  if (!name || /^[0-9a-f]{6}$/i.test(name)) return newestTitle || "Unsorted";
  return name;
}

export type LoopGroup = { key: string; label: string; waiting: Loop[]; older: Loop[]; lead: string };
const recency = (l: Loop) => l.last_session_at ?? l.created_at ?? "";

/** Loops per project, newest project first. The 3 newest not-closed loops are waiting; the rest (closed or stale) are older. */
export function groupLoops(loops: Loop[], keep = 3): LoopGroup[] {
  const map = new Map<string, Loop[]>();
  for (const l of loops) {
    const k = l.project_id ?? (l.project_label || "other");
    map.set(k, [...(map.get(k) ?? []), l]);
  }
  const groups = [...map.entries()].map(([key, ls]) => {
    const sorted = [...ls].sort((a, b) => recency(b).localeCompare(recency(a)));
    const live = sorted.filter((l) => l.status !== "closed");
    const pinned = live.filter((l) => l.status === "waiting");
    const rest = live.filter((l) => l.status !== "waiting");
    const waiting = [...pinned, ...rest.slice(0, Math.max(0, keep - pinned.length))].sort((a, b) => recency(b).localeCompare(recency(a)));
    const older = sorted.filter((l) => !waiting.includes(l));
    return { key, label: groupLabel(ls[0].project_label, sorted[0]?.title ?? ""), waiting, older, lead: waiting[0]?.left_text || waiting[0]?.title || "" };
  });
  const top = (g: LoopGroup) => recency(g.waiting[0] ?? g.older[0]);
  return groups.sort((a, b) => (b.waiting.length > 0 ? 1 : 0) - (a.waiting.length > 0 ? 1 : 0) || top(b).localeCompare(top(a)));
}
