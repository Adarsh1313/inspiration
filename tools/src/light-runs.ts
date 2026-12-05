// Light run kinds: quick laptop jobs that need no Claude-in-Chrome step. Claimed before the heavy pipeline runs.
import type pg from "pg";
import { HANDLERS, LIGHT_KINDS, registerLight, type Light } from "./light-registry";
import { fetchJobs } from "./jobs-fetch/run";
import { trialSources } from "./jobs-fetch/trial-sources";
import { summariseLoop, syncLoops } from "./loops";
import "./projects-run";

export { LIGHT_KINDS };

registerLight("fetch-jobs", async (c, p) => {
  const line = await fetchJobs(c, { runId: String(p._run_id ?? "") || null, extra: trialSources });
  await c.query("insert into public.action_events (category, kind, title, detail, status) values ('runs', 'run', 'fetch-jobs finished', $1, 'done')", [line.slice(-300)]).catch(() => undefined);
  return line;
});
registerLight("loops-sync", (c) => syncLoops(c));
registerLight("loop-summary", summariseLoop);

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
    await finish("done", await h(client, { ...(run.payload ?? {}), _run_id: run.id }));
  } catch (e) {
    await finish("failed", e instanceof Error ? e.message : String(e));
  }
  return true;
}
