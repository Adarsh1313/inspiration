// pnpm runner design: the Design morning batch (runs inside the 6:00 morning batch).
// Runs only when cards changed since the last batch: capture media, queue enrichment for new or edited cards, then health.
// Nothing changed = one "no change" row in Today's Overnight runs and no work.
import type pg from "pg";
import { capturePending } from "./capture-pending";
import { runHealth } from "./design-health";
import { connect } from "./env";

const KEY = "design_batch_at";

export type Changed = { newCards: number; queuedCapture: number; unenriched: string[] };

export const hasChanges = (c: Changed) => c.newCards > 0 || c.queuedCapture > 0 || c.unenriched.length > 0;

export async function readChanged(client: pg.Client): Promise<Changed> {
  const last = (await client.query<{ value: string }>("select value from public.hub_settings where key = $1", [KEY])).rows[0]?.value ?? "1970-01-01T00:00:00Z";
  const [fresh, queued, un] = await Promise.all([
    client.query<{ n: string }>("select count(*) as n from public.cards where status <> 'archived' and added_at > $1", [last]),
    client.query<{ n: string }>("select count(*) as n from public.capture_tasks where status = 'queued' or (status = 'running' and locked_at < now() - interval '30 minutes')"),
    client.query<{ slug: string }>(`select slug from public.cards where status <> 'archived' and enriched_at is null and source_url is not null
       and slug not in (select jsonb_array_elements_text(payload->'slugs') from public.run_requests
                        where kind = 'enrich-cards' and payload ? 'slugs' and created_at > now() - interval '7 days')
       order by added_at desc limit 10`),
  ]);
  return { newCards: Number(fresh.rows[0].n), queuedCapture: Number(queued.rows[0].n), unenriched: un.rows.map((r) => r.slug) };
}

async function record(client: pg.Client, status: "done" | "skipped" | "failed", line: string) {
  await client.query("insert into public.run_requests (kind, trigger, status, started_at, finished_at, log) values ('enrich-cards', 'schedule', $1, now(), now(), $2)", [status, `${line}\n`]);
}

/** The batch itself: returns what happened; the caller records it. */
export async function runDesignBatch(client: pg.Client): Promise<{ status: "done" | "skipped"; line: string }> {
  const changed = await readChanged(client);
  if (!hasChanges(changed)) return { status: "skipped", line: "no change" };
  const summary = await capturePending();
  if (changed.unenriched.length) {
    await client.query("insert into public.run_requests (kind, trigger, payload) values ('enrich-cards', 'schedule', $1::jsonb)", [JSON.stringify({ slugs: changed.unenriched })]);
  }
  const health = await runHealth();
  await client.query("insert into public.hub_settings (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()", [KEY, JSON.stringify(new Date().toISOString())]);
  return { status: "done", line: `${summary ? `${summary.cards} cards captured` : "nothing to capture"}, ${changed.unenriched.length} queued to enrich, ${health.issues.length} health ${health.issues.length === 1 ? "issue" : "issues"}` };
}

/** Standalone `pnpm runner design`: runs the batch and records one row. */
export async function designBatch(): Promise<void> {
  const client = await connect();
  try {
    try {
      const r = await runDesignBatch(client);
      await record(client, r.status, r.line);
      console.log(`Design: ${r.line}.`);
    } catch (e) {
      await record(client, "failed", e instanceof Error ? e.message.slice(0, 140) : String(e));
      throw e;
    }
  } finally {
    await client.end();
  }
}
