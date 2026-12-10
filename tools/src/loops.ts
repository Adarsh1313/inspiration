// Loops: read Claude Code transcripts, ask Haiku for done/left per project, upsert into public.loops.
//   pnpm runner loops [--dry-run]   the nightly job
// Also the `loop-summary` / `loops-sync` run kinds, handled by light-runs.ts.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type pg from "pg";
import { loopKey, matchProject, parseLoops, parseTranscript, projectKeyFromFolder, shouldSkipFolder, type Transcript } from "../../site/src/lib/loops/loops";
import { askHaiku } from "./haiku";

const ROOT = join(homedir(), ".claude", "projects");
const DAY = 24 * 60 * 60 * 1000;

export type FolderSessions = { folder: string; sessions: Transcript[] };

/** Sessions touched since `since`, grouped by project folder. Skips the observer and temp folders. */
export function readSessions(since: Date, root = ROOT): FolderSessions[] {
  if (!existsSync(root)) return [];
  const out: FolderSessions[] = [];
  for (const folder of readdirSync(root)) {
    if (shouldSkipFolder(folder)) continue;
    const dir = join(root, folder);
    let files: string[];
    try {
      files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
    } catch {
      continue;
    }
    const sessions: Transcript[] = [];
    for (const f of files) {
      const p = join(dir, f);
      if (statSync(p).mtimeMs < since.getTime()) continue;
      const t = parseTranscript(readFileSync(p, "utf8"));
      if (t.firstUser) sessions.push({ ...t, sessionId: t.sessionId ?? f.replace(/\.jsonl$/, "") });
    }
    if (sessions.length) out.push({ folder, sessions });
  }
  return out;
}

const brief = (s: Transcript) => `- ${s.endedAt?.slice(0, 16) ?? "?"} | asked: ${s.firstUser.replace(/\s+/g, " ").slice(0, 400)} | ended with: ${s.lastAssistant.replace(/\s+/g, " ").slice(0, 500)}`;

function projectPrompt(label: string, sessions: Transcript[]): string {
  return `You summarise one person's Claude Code sessions for the project "${label}". Sessions:\n${sessions.map(brief).join("\n")}\n\nReply with JSON only: {"loops":[{"title":"short name of a piece of work","done":"one line: what got finished","left":"one line: what is still left","tag":"review|decide|next step"}]}. At most 3 loops. Plain words, no jargon, no italics. If nothing is unfinished, say what the next step would be.`;
}

export async function syncLoops(client: pg.Client, opts: { dryRun?: boolean; days?: number } = {}): Promise<string> {
  const since = new Date(Date.now() - (opts.days ?? 1.5) * DAY);
  const groups = readSessions(since);
  const { rows: projects } = await client.query<{ id: string; name: string; slug: string | null }>("select id, name, slug from public.projects where archived_at is null").catch(async () => (await client.query<{ id: string; name: string; slug: string | null }>("select id, name, null as slug from public.projects")));
  const lines: string[] = [];
  for (const g of groups) {
    const match = matchProject(g.folder, projects);
    const label = match?.name ?? projectKeyFromFolder(g.folder);
    if (opts.dryRun) {
      lines.push(`${label}: ${g.sessions.length} sessions\n${g.sessions.slice(0, 3).map(brief).join("\n")}`);
      continue;
    }
    const parsed = parseLoops(await askHaiku(projectPrompt(label, g.sessions)));
    const last = g.sessions.map((s) => s.endedAt).filter(Boolean).sort().pop() ?? null;
    for (const l of parsed.loops) {
      const key = loopKey(label, l.title);
      // A loop the user closed stays closed: only text and counters move.
      await client.query(
        `insert into public.loops (project_id, project_label, key, title, done, left_text, tag, source, sessions, last_session_at, summary_state)
         values ($1,$2,$3,$4,$5,$6,$7,'claude-code',$8,$9,'done')
         on conflict (key) do update set done = excluded.done, left_text = excluded.left_text, tag = excluded.tag, sessions = excluded.sessions,
           last_session_at = excluded.last_session_at, updated_at = now()`,
        [match?.id ?? null, label, key, l.title, l.done, l.left, l.tag, g.sessions.length, last],
      );
    }
    lines.push(`${label}: ${parsed.loops.length} loops from ${g.sessions.length} sessions`);
  }
  if (!opts.dryRun) {
    // Only the 3 newest open loops per project stay open; sessions get switched often, so older ones are stale. Pinned ("waiting") loops are left alone.
    const { rowCount } = await client.query(
      `update public.loops set status = 'closed', closed_at = now(), updated_at = now() where id in (
         select id from (select id, row_number() over (partition by coalesce(project_id::text, project_label) order by coalesce(last_session_at, created_at) desc) rn
         from public.loops where status = 'open') t where rn > 3)`,
    );
    if (rowCount) lines.push(`Auto-closed ${rowCount} older loops`);
  }
  if (!opts.dryRun && groups.length) {
    const y = new Date(Date.now() - DAY).toISOString().slice(0, 10);
    const all = groups.map((g) => `${matchProject(g.folder, projects)?.name ?? projectKeyFromFolder(g.folder)}: ${g.sessions.map((s) => s.firstUser.replace(/\s+/g, " ").slice(0, 100)).join("; ")}`).join("\n");
    const line = (await askHaiku(`In one plain sentence (max 30 words, no italics), say what this person got done yesterday across projects:\n${all}\nReply with the sentence only.`)).trim().replace(/^["']|["']$/g, "").slice(0, 300);
    if (line) await client.query("insert into public.loop_days (day, line) values ($1, $2) on conflict (day) do update set line = excluded.line", [y, line]);
  }
  return lines.join("\n") || "No sessions in the last day.";
}

/** loop-summary: a Claude Code session id (or a local transcript link) is read from disk; a claude.ai link needs Chrome and is marked failed with a clear note. */
export async function summariseLoop(client: pg.Client, payload: Record<string, unknown>): Promise<string> {
  const id = String(payload.loop_id ?? "");
  const ref = String(payload.chat_url ?? "").trim();
  const mark = (state: "done" | "failed") => client.query("update public.loops set summary_state = $2, updated_at = now() where id = $1", [id, state]);
  const sid = ref.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  if (!sid || /^https?:\/\/claude\.ai/i.test(ref)) {
    await mark("failed");
    return "Only Claude Code session ids can be summarised on the laptop for now. Write the done/left lines by hand.";
  }
  let file: string | null = null;
  if (existsSync(ROOT)) for (const f of readdirSync(ROOT)) if (existsSync(join(ROOT, f, `${sid}.jsonl`))) file = join(ROOT, f, `${sid}.jsonl`);
  if (!file) {
    await mark("failed");
    return `No transcript found for ${sid} on this laptop.`;
  }
  const t = parseTranscript(readFileSync(file, "utf8"));
  const parsed = parseLoops(await askHaiku(projectPrompt("this chat", [t])));
  const first = parsed.loops[0];
  if (!first) {
    await mark("failed");
    return "Haiku gave no usable summary.";
  }
  await client.query("update public.loops set done = $2, left_text = $3, tag = $4, summary_state = 'done', updated_at = now() where id = $1", [id, first.done, first.left, first.tag]);
  return `Summarised ${sid}.`;
}
