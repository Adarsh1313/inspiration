// Projects: start/stop a project's dev server and cache its open GitHub issues. Handled as light runs, so a stop request
// is never stuck behind a long Find. Only `pnpm dev` runs, only in the project's registered folder; gh is read-only.
import { execFileSync, spawn } from "node:child_process";
import type pg from "pg";
import { extractPort, parseIssues, startArgs } from "../../site/src/lib/projects/local";
import { registerLight } from "./light-registry";

type P = { id: string; name: string; repo: string | null; local_path: string | null };
const PORT_WAIT_MS = 45_000;

async function project(client: pg.Client, id: string): Promise<P> {
  const { rows } = await client.query<P>("select id, name, repo, local_path from public.projects where id = $1", [id]);
  if (!rows[0]) throw new Error("That project is gone.");
  return rows[0];
}

async function setServer(client: pg.Client, id: string, v: { status: string; pid?: number | null; port?: number | null; url?: string | null; note?: string }) {
  await client.query(
    `insert into public.project_servers (project_id, status, pid, port, url, note, updated_at) values ($1,$2,$3,$4,$5,$6,now())
     on conflict (project_id) do update set status = $2, pid = $3, port = $4, url = $5, note = $6, updated_at = now()`,
    [id, v.status, v.pid ?? null, v.port ?? null, v.url ?? null, v.note ?? ""],
  );
}

function kill(pid: number) {
  try {
    if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-pid, "SIGTERM");
  } catch {
    /* already gone */
  }
}
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function start(client: pg.Client, p: P): Promise<string> {
  const { rows } = await client.query<{ status: string; pid: number | null }>("select status, pid from public.project_servers where project_id = $1", [p.id]);
  if (rows[0]?.status === "running" && rows[0].pid && alive(rows[0].pid)) return `${p.name} is already running.`;
  const args = startArgs(p);
  if (!args) {
    await setServer(client, p.id, { status: "failed", note: "Set the project's local folder first (Edit links)." });
    throw new Error("No usable local folder for this project.");
  }
  await setServer(client, p.id, { status: "starting" });
  const child = spawn(args.cmd, args.args, { cwd: args.cwd, shell: process.platform === "win32", detached: true, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let out = "";
  const port = await new Promise<number | null>((resolve) => {
    const done = (n: number | null) => {
      clearTimeout(timer);
      resolve(n);
    };
    const timer = setTimeout(() => done(extractPort(out)), PORT_WAIT_MS);
    const feed = (d: Buffer) => {
      out += d.toString();
      const n = extractPort(out);
      if (n) done(n);
    };
    child.stdout?.on("data", feed);
    child.stderr?.on("data", feed);
    child.on("exit", () => done(extractPort(out)));
  });
  child.stdout?.removeAllListeners("data");
  child.stderr?.removeAllListeners("data");
  child.stdout?.destroy();
  child.stderr?.destroy();
  child.unref();
  if (!port || !child.pid || !alive(child.pid)) {
    if (child.pid) kill(child.pid);
    await setServer(client, p.id, { status: "failed", note: out.trim().split("\n").slice(-3).join(" ").slice(0, 200) || "The dev server did not start." });
    throw new Error(`${p.name}: dev server did not report a port.`);
  }
  await setServer(client, p.id, { status: "running", pid: child.pid, port, url: `http://localhost:${port}` });
  return `${p.name} running on :${port} (pid ${child.pid}).`;
}

async function stop(client: pg.Client, p: P): Promise<string> {
  const { rows } = await client.query<{ pid: number | null }>("select pid from public.project_servers where project_id = $1", [p.id]);
  await setServer(client, p.id, { status: "stopping", pid: rows[0]?.pid ?? null });
  if (rows[0]?.pid) kill(rows[0].pid);
  await setServer(client, p.id, { status: "stopped" });
  return `${p.name} stopped.`;
}

/** gh issue list, read-only, cached on the project row. */
export async function syncIssues(client: pg.Client, only?: string): Promise<string> {
  const { rows } = await client.query<P>("select id, name, repo, local_path from public.projects where archived_at is null and repo is not null" + (only ? " and id = $1" : ""), only ? [only] : []);
  let n = 0;
  for (const p of rows) {
    try {
      const out = execFileSync("gh", ["issue", "list", "--repo", p.repo!, "--state", "open", "--limit", "30", "--json", "number,title,url"], { encoding: "utf8", timeout: 30_000, shell: process.platform === "win32" });
      await client.query("update public.projects set issues = $2, issues_synced_at = now() where id = $1", [p.id, JSON.stringify(parseIssues(out))]);
      n++;
    } catch {
      /* private repo, gh logged out or offline: keep the old cache */
    }
  }
  return `Synced issues for ${n} of ${rows.length} projects.`;
}

registerLight("project-run", async (client, payload) => {
  const p = await project(client, String(payload.project_id ?? ""));
  return payload.action === "stop" ? stop(client, p) : start(client, p);
});
registerLight("project-sync", (client, payload) => syncIssues(client, payload.project_id ? String(payload.project_id) : undefined));
