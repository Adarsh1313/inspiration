// Light run kinds: quick laptop jobs that need no Claude-in-Chrome step. Claimed before the heavy pipeline runs.
import type pg from "pg";
import { summariseLoop, syncLoops } from "./loops";

export const LIGHT_KINDS = ["loops-sync", "loop-summary", "project-run", "project-sync"] as const;
type Light = (typeof LIGHT_KINDS)[number];
type Handler = (client: pg.Client, payload: Record<string, unknown>) => Promise<string>;

const HANDLERS: Partial<Record<Light, Handler>> = {
  "loops-sync": (c) => syncLoops(c),
  "loop-summary": summariseLoop,
};
export const registerLight = (kind: Light, h: Handler) => void (HANDLERS[kind] = h);

/** Claims and runs one queued light run. Returns true when it handled one. */
export async function runLight(client: pg.Client): Promise<boolean> {
  const { rows } = await client.query<{ id: string; kind: Light; payload: Record<string, unknown> }>(
    `update public.run_requests set status = 'running', started_at = now(), heartbeat_at = now()
      where id = (select id from public.run_requests where status = 'queued' and kind = any($1) order by created_at limit 1 for update skip locked)
      returning id, kind, payload`,
    [LIGHT_KINDS],
  );
  const run = rows[0];
  if (!run) return false;
  const finish = (status: "done" | "failed", line: string) => client.query("update public.run_requests set status = $2, finished_at = now(), log = log || $3 where id = $1", [run.id, status, `${line}\n`]);
  try {
    const h = HANDLERS[run.kind];
    if (!h) throw new Error(`No handler for ${run.kind}`);
    await finish("done", await h(client, run.payload ?? {}));
  } catch (e) {
    await finish("failed", e instanceof Error ? e.message : String(e));
  }
  return true;
}
