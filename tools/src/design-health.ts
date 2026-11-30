// pnpm design:health [--slug <slug>]: check design cards and record one health run in the hub.
import { cardIssues, type HealthCard, type Issue } from "@hub/capture";
import { cli, connect } from "./env";

const TIMEOUT_MS = 5000;
const PARALLEL = 4;

async function linkStatus(url: string): Promise<number> {
  const init = { redirect: "follow" as const, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": "Mozilla/5.0 (hub design:health)" } };
  try {
    const head = await fetch(url, { ...init, method: "HEAD" });
    // Some servers reject HEAD; ask again with GET before calling the link dead.
    if (head.status === 405 || head.status === 501) return (await fetch(url, { ...init, method: "GET" })).status;
    return head.status;
  } catch {
    return 0;
  }
}

/** Runs `fn` over items, at most `n` at a time. */
async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

export async function runHealth(slug?: string): Promise<{ checked: number; issues: Issue[] }> {
  const client = await connect();
  try {
    const { rows } = await client.query<HealthCard>(
      `select slug, kind, source_url, poster_sm, preview, media_status, media_error, summary, tags, mood, needs_review
         from public.cards where status <> 'archived' ${slug ? "and slug = $1" : ""} order by slug`,
      slug ? [slug] : [],
    );
    const statuses = await pool(rows, PARALLEL, (c) => (c.source_url ? linkStatus(c.source_url) : Promise.resolve(null)));
    const issues = rows.flatMap((c, i) => cardIssues(c, { linkStatus: statuses[i] }));
    await client.query("insert into public.design_health (scope, checked, issues) values ($1, $2, $3::jsonb)", [slug ?? "all", rows.length, JSON.stringify(issues)]);
    await client
      .query("insert into public.action_events (category, kind, title, status, url) values ('design', 'health', $1, $2, '/design')", [
        `Health check: ${issues.length} ${issues.length === 1 ? "issue" : "issues"} in ${rows.length} ${rows.length === 1 ? "card" : "cards"}`,
        issues.length ? "pending" : "done",
      ])
      .catch(() => undefined);
    return { checked: rows.length, issues };
  } finally {
    await client.end();
  }
}

const isMain = process.argv[1]?.replace(/\\/g, "/").endsWith("design-health.ts");
if (isMain) {
  cli(async () => {
    const i = process.argv.indexOf("--slug");
    const slug = i > -1 ? process.argv[i + 1] : undefined;
    const { checked, issues } = await runHealth(slug);
    console.log(`Checked ${checked} card${checked === 1 ? "" : "s"}: ${issues.length} issue${issues.length === 1 ? "" : "s"}.`);
    for (const x of issues) console.log(`  ${x.slug}  ${x.kind}  ${x.detail}`);
  });
}
