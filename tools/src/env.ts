// Shared setup for the CLI scripts: load .env.local from the repo root and open the worker's database connection.
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lookup } from "node:dns/promises";
import pg from "pg";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const envFile = join(repoRoot, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** Connects as the limited hub_worker role (HUB_DATABASE_URL). */
export async function connect(): Promise<pg.Client> {
  const url = process.env.HUB_DATABASE_URL;
  if (!url) throw new Error("HUB_DATABASE_URL is not set (see .env.example).");
  const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await client.connect();
  return client;
}

/** Runs a CLI main(), printing a clean message instead of a stack on failure. */
export function cli(main: () => Promise<void>): void {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}

/** After a wake the network is often not up yet (ENOTFOUND on the pooler). Wait up to `maxMs` for DNS before touching the database. */
export async function waitForDns(maxMs = 120_000, host = databaseHost()): Promise<void> {
  if (!host) return;
  const until = Date.now() + maxMs;
  for (;;) {
    try {
      await lookup(host);
      return;
    } catch (e) {
      if (Date.now() >= until) throw new Error(`No network for ${Math.round(maxMs / 1000)}s (${e instanceof Error ? e.message : e}).`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

function databaseHost(): string | null {
  try {
    return process.env.HUB_DATABASE_URL ? new URL(process.env.HUB_DATABASE_URL).hostname : null;
  } catch {
    return null;
  }
}
