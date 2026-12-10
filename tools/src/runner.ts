// The laptop runner for the jobs pipeline (Task Scheduler). Runs as hub_worker; Claude never touches the database:
// each step's JSON answer is validated here and written by this script.
//   pnpm runner tick       claim the oldest queued run (not nudges: the cloud sync does those) and run it
//   pnpm runner loops      summarise Claude Code sessions into /loops (--dry-run prints what it read)
//   pnpm runner morning    daily 6:00: Loops, Projects, Design, Cold email tracking, then the brief (one run_requests row each)
//   pnpm runner schedule   daily 5:45: queue the Jobs fetch (skipped if one ran in the last 12 hours)
//   pnpm runner design     Design batch on its own, only when cards changed (the morning batch runs it too)
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type pg from "pg";
import { pickPeople } from "../../site/src/lib/jobs/people";
import { apolloBudget, parseFoundRoles, roleKey, shouldSchedule, companyKey, ycBatch, type FoundRole } from "../../site/src/lib/jobs/pipeline";
import { cli, connect, repoRoot, waitForDns } from "./env";
import { runMorning } from "./morning";
import { morningSteps } from "./morning-steps";
import { cliResult, extractJson, modelFor, parseContacts, parseDrafts, parseTeardowns, remainingSteps, stepPrompt, STALE_RUN_MINUTES, toolsFor, usageLimitRetry, type RunKind, type Step, type StepStatus } from "./runner-core";
import { DRAFT_LEASE_MINUTES, draftPrompt, parseDraft } from "../../site/src/lib/projects/draft";
import { S3MediaStore } from "./worker/media-store";
import { LIGHT_KINDS, runLight } from "./light-runs";
import { syncLoops } from "./loops";
import { syncIssues } from "./projects-run";
import { classifyReplies } from "./reply-classify";
import { designBatch } from "./design-batch";

type Run = { id: string; kind: RunKind; payload: Record<string, unknown>; steps: StepStatus };
const STEP_TIMEOUT_MS = 25 * 60_000;

function prompt(step: Step): string {
  return readFileSync(join(repoRoot, "docs", "routines", step === "enrich" ? "design" : "jobs", `${step}.md`), "utf8");
}

/** Run one Claude step headless in Chrome-enabled mode and return its JSON answer. */
function claude(step: Step, context: unknown, draftModel: "haiku" | "sonnet"): Promise<{ json: unknown; costUsd: number | null }> {
  const gmail = (process.env.RUNNER_GMAIL_TOOLS ?? "").split(/[\s,]+/).filter(Boolean);
  const args = ["-p", "--output-format", "json", "--model", modelFor(step, draftModel), "--chrome", "--allowedTools", toolsFor(step, gmail).join(",")];
  return new Promise((resolve, reject) => {
    const child = spawn("claude", args, { cwd: repoRoot, shell: process.platform === "win32", stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill(), STEP_TIMEOUT_MS);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const r = cliResult(out);
        if (r.isError || code !== 0) return reject(new Error(`claude exited ${code}: ${(r.text || err).slice(0, 500)}`));
        resolve({ json: extractJson(r.text), costUsd: r.costUsd });
      } catch (e) {
        reject(new Error(`${e instanceof Error ? e.message : e} ${err.slice(0, 300)}`));
      }
    });
    child.stdin.end(stepPrompt(prompt(step), context));
  });
}

async function setting<T>(client: pg.Client, key: string, fallback: T): Promise<T> {
  const { rows } = await client.query<{ value: T }>("select value from public.hub_settings where key = $1", [key]);
  return rows[0]?.value ?? fallback;
}

async function log(client: pg.Client, id: string, line: string) {
  console.log(line);
  await client.query("update public.run_requests set log = log || $2 where id = $1", [id, `${new Date().toISOString().slice(11, 19)} ${line}\n`]);
}

/** Best effort: the today spec's action log (skipped if the table isn't there yet). */
async function action(client: pg.Client, title: string, status: "done" | "failed", detail = "") {
  await client.query("insert into public.action_events (category, kind, title, detail, status) values ('runs', 'run', $1, $2, $3)", [title, detail, status]).catch(() => undefined);
}

async function companyId(client: pg.Client, r: FoundRole): Promise<string> {
  const batch = ycBatch(r.company);
  const { rows } = await client.query<{ id: string }>(
    `insert into public.companies (name, name_key, sources, yc, yc_batch, about, site) values ($1, $2, array[$3], $4, $5, $6, $7)
     on conflict (name_key) do update set sources = (select array(select distinct unnest(companies.sources || array[$3]))), yc = companies.yc or excluded.yc,
       about = coalesce(companies.about, excluded.about), site = coalesce(companies.site, excluded.site)
     returning id`,
    [r.company.replace(/\s*\(YC\s+[A-Z]\d{2}\)/i, "").trim(), companyKey(r.company), r.source, !!r.yc || !!batch, batch, r.about ?? null, r.site ?? null],
  );
  return rows[0].id;
}

// ---- Steps ----

async function findJobs(client: pg.Client, run: Run, draftModel: "haiku" | "sonnet") {
  const { rows: known } = await client.query<{ canonical_key: string }>("select canonical_key from public.job_postings where found_at > now() - interval '60 days'");
  const { json, costUsd } = await claude("find-jobs", { known_keys: known.map((k) => k.canonical_key), max_pages_per_search: 5, max_age_days: 5 }, draftModel);
  const roles = parseFoundRoles(json).filter((r) => r.fit === "high");
  let created = 0;
  const found: { id: string | null; company: string; role: string; url: string; years: string | null }[] = [];
  for (const r of roles) {
    const key = `role:${roleKey(r.company, r.role)}`;
    const cid = await companyId(client, r);
    const ins = await client.query(
      `insert into public.job_postings (canonical_key, company, company_id, role, source_url, source, fit, fit_note, jd_text, years_asked, triage, stage)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'new', 'people') on conflict (canonical_key) do nothing returning id`,
      [key, r.company.replace(/\s*\(YC\s+[A-Z]\d{2}\)/i, "").trim(), cid, r.role, r.url, r.source, r.fit, r.fit_note || null, r.jd_text ?? null, r.years_asked ?? null],
    );
    created += ins.rowCount ?? 0;
    found.push({ id: (ins.rows[0]?.id as string | undefined) ?? null, company: r.company, role: r.role, url: r.url, years: r.years_asked ?? null });
  }
  // Coverage per source, so a run that only touched LinkedIn shows in Runs instead of hiding.
  const raw = (json as { coverage?: unknown }).coverage;
  const coverage = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  const cov = coverage.map((c) => `${c.source}: ${c.seen ?? 0} seen, ${c.opened ?? 0} opened, ${c.passed ?? 0} passed${c.note ? ` (${c.note})` : ""}`).join("; ");
  const names = roles.map((r) => `${r.company} – ${r.role}`).join(", ");
  await log(client, run.id, `Find jobs: ${roles.length} high-fit roles returned${names ? ` (${names})` : ""}, ${created} new in the Inbox${costUsd ? `, API-equivalent cost $${costUsd.toFixed(2)}` : ""}.`);
  await log(client, run.id, cov ? `Coverage: ${cov}.` : "Coverage: not reported by the step.");
  const result = {
    found,
    coverage: coverage.map((c) => ({ source: String(c.source ?? ""), seen: Number(c.seen ?? 0), opened: Number(c.opened ?? 0), passed: Number(c.passed ?? 0), note: String(c.note ?? "") })),
    inbox_adds: created,
    cost_usd: costUsd || null,
  };
  await client.query("update public.run_requests set result = $2 where id = $1", [run.id, JSON.stringify(result)]);
}

async function findPeople(client: pg.Client, run: Run, draftModel: "haiku" | "sonnet") {
  const { rows: roles } = await client.query(
    `select j.id, j.company_id, j.company, j.role, j.source_url, c.domain, c.linkedin_url,
            coalesce((select json_agg(json_build_object('name', p.name, 'email', p.email, 'linkedin_url', p.linkedin_url)) from public.contacts p where p.company_id = j.company_id), '[]') as contacts
       from public.job_postings j join public.companies c on c.id = j.company_id
      where j.triage = 'yes' and j.stage = 'people' order by j.found_at limit 15`,
  );
  if (!roles.length) return log(client, run.id, "Find people: nobody needed.");
  const cap = await setting(client, "apollo_cap", 20);
  const { json, costUsd } = await claude("find-people", { roles, apollo_reveals_left: apolloBudget(0, cap), people_per_role: "up to 3: the founder, the hiring manager, then one person close to the role" }, draftModel);
  const contacts = parseContacts(json, new Set(roles.map((r) => r.company_id as string)));
  let added = 0;
  for (const c of contacts) {
    const ins = await client.query(
      `insert into public.contacts (company_id, name, title, linkedin_url, email, email_source) values ($1, $2, $3, $4, $5, $6)
       on conflict do nothing`,
      [c.company_id, c.name, c.title ?? null, c.linkedin_url ?? null, c.email ?? null, c.email_source ?? null],
    );
    added += ins.rowCount ?? 0;
  }
  await client.query(
    "update public.job_postings j set stage = 'ready' where j.stage = 'people' and j.triage = 'yes' and exists (select 1 from public.contacts p where p.company_id = j.company_id and p.email is not null)",
  );
  await log(client, run.id, `Find people: ${added} new contacts${costUsd ? ` ($${costUsd.toFixed(2)})` : ""}.`);
}

/** Founder-only teardown, once per company: companies of started roles that have a founder with an email and no teardown yet. */
async function teardowns(client: pg.Client, run: Run, draftModel: "haiku" | "sonnet") {
  const { rows: companies } = await client.query(
    `select c.id as company_id, c.name, c.domain, c.site, c.about,
            (select json_agg(json_build_object('role', j.role, 'url', j.source_url, 'jd', left(coalesce(j.jd_text, ''), 3000))) from public.job_postings j
              where j.company_id = c.id and j.triage = 'yes' and j.stage in ('people', 'ready')) as roles
       from public.companies c
      where c.teardown_md is null
        and exists (select 1 from public.job_postings j where j.company_id = c.id and j.triage = 'yes' and j.stage in ('people', 'ready'))
        and exists (select 1 from public.contacts p where p.company_id = c.id and p.email is not null and not p.reached_out
                     and (p.person_role = 'founder' or p.title ~* '(founder|ceo)'))
      limit 5`,
  );
  if (!companies.length) return log(client, run.id, "Teardown: no founder to write one for.");
  const { json, costUsd } = await claude("teardown", { companies }, draftModel);
  const list = parseTeardowns(json, new Set(companies.map((c) => c.company_id as string)));
  for (const t of list) await client.query("update public.companies set teardown_md = $2, teardown_at = now() where id = $1", [t.company_id, t.markdown]);
  await log(client, run.id, `Teardown: ${list.length} of ${companies.length} companies${costUsd ? ` ($${costUsd.toFixed(2)})` : ""}.`);
}

async function resumeFile(client: pg.Client): Promise<string | null> {
  const r = await setting<{ path?: string } | null>(client, "resume", null);
  const store = S3MediaStore.fromEnv();
  if (!r?.path || !store) return null;
  const dir = mkdtempSync(join(tmpdir(), "hub-resume-"));
  const file = join(dir, "resume.pdf");
  writeFileSync(file, await store.get(r.path));
  return file;
}

async function draftAll(client: pg.Client, run: Run, draftModel: "haiku" | "sonnet") {
  const { rows: all } = await client.query(
    `select j.id as job_id, j.company_id, j.company, j.role, j.source_url, left(coalesce(j.jd_text, ''), 6000) as jd_text, j.fit_note,
            p.id as contact_id, p.id, p.name, p.title, p.email, p.linkedin_url, p.person_role, p.reached_out,
            exists (select 1 from public.drafts d where d.job_id = j.id and d.contact_id = p.id) as drafted
       from public.job_postings j join public.contacts p on p.company_id = j.company_id
      where j.triage = 'yes' and j.stage = 'ready' and p.email is not null
      order by j.found_at`,
  );
  // At most 3 relevant people per role (founder, hiring manager, someone close); only founders get the teardown.
  const byJob = new Map<string, typeof all>();
  for (const r of all) byJob.set(r.job_id, [...(byJob.get(r.job_id) ?? []), r]);
  const tdDir = mkdtempSync(join(tmpdir(), "hub-teardown-"));
  const { rows: tds } = await client.query<{ id: string; name: string; teardown_md: string }>(
    "select id, name, teardown_md from public.companies where teardown_md is not null and id = any($1)",
    [[...new Set(all.map((r) => r.company_id as string))]],
  );
  const tdPath = new Map(
    tds.map((t) => {
      const f = join(tdDir, `${t.name.replace(/[^a-z0-9]+/gi, "-")}-teardown.md`);
      writeFileSync(f, t.teardown_md);
      return [t.id, f] as const;
    }),
  );
  const targets = [...byJob.values()]
    .flatMap((rows) =>
      pickPeople(rows, rows[0].role as string)
        .filter((p) => !p.drafted)
        .map((p) => ({
          ...p,
          skill: p.tier === "founder" ? "founder-job-outreach-email" : "hr-job-outreach-email",
          teardown_path: p.tier === "founder" ? (tdPath.get(p.company_id as string) ?? null) : null,
        })),
    )
    .slice(0, 20);
  if (!targets.length) return log(client, run.id, "Draft all: nothing ready to draft.");
  const briefs = await claude("brief", { targets }, draftModel);
  const resume = await resumeFile(client);
  const { json, costUsd } = await claude("draft", { briefs: briefs.json, resume_path: resume, skill: "use each target's `skill`; attach `teardown_path` only when it is set (founders)" }, draftModel);
  const drafts = parseDrafts(json, new Set(targets.map((t) => t.job_id as string)));
  for (const d of drafts) {
    await client.query(
      "insert into public.drafts (job_id, contact_id, subject, body, brief, model, gmail_draft_id, gmail_url, teardown) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [d.job_id, d.contact_id, d.subject, d.body, JSON.stringify(d.brief ?? null), draftModel, d.gmail_draft_id ?? null, d.gmail_url ?? null, targets.some((t) => t.contact_id === d.contact_id && !!t.teardown_path)],
    );
    await client.query("update public.job_postings set stage = 'drafted' where id = $1 and stage in ('people', 'ready')", [d.job_id]);
  }
  await log(client, run.id, `Draft all: ${drafts.length} Gmail drafts for ${targets.length} people${resume ? "" : " (no resume uploaded)"}${costUsd ? ` ($${costUsd.toFixed(2)})` : ""}.`);
}

async function sendDraft(client: pg.Client, run: Run, draftModel: "haiku" | "sonnet") {
  const { rows } = await client.query("select id, job_id, subject, gmail_draft_id, gmail_url from public.drafts where id = $1 and status = 'send-queued'", [run.payload.draft_id]);
  if (!rows[0]) return log(client, run.id, "Send now: that draft is no longer waiting to send.");
  const { json } = await claude("send-now", { draft: rows[0] }, draftModel);
  const sent = (json as { sent?: boolean }).sent === true;
  await client.query("update public.drafts set status = $2, sent_at = case when $2 = 'sent' then now() end where id = $1", [rows[0].id, sent ? "sent" : "failed"]);
  if (sent) await client.query("update public.job_postings set stage = 'reached-out' where id = $1 and stage in ('people','ready','drafted')", [rows[0].job_id]);
  await log(client, run.id, sent ? `Sent "${rows[0].subject}".` : "Send now: Claude could not send it; it is marked failed.");
}

/** Fix with Claude (Design health): read each card's source, write the enrichment, apply it with the same CLI /enrich-cards uses. */
async function enrichCards(client: pg.Client, run: Run) {
  const slugs = Array.isArray(run.payload.slugs) ? (run.payload.slugs as unknown[]).filter((s): s is string => typeof s === "string" && /^[a-z0-9-]+$/.test(s)).slice(0, 10) : [];
  if (!slugs.length) return log(client, run.id, "Enrich: no cards named.");
  const shell = process.platform === "win32";
  const listed = execFileSync("pnpm", ["--dir", repoRoot, "enrich", "list", "--all", "--slugs", slugs.join(",")], { encoding: "utf8", shell, maxBuffer: 20_000_000 });
  const cards = JSON.parse(listed.slice(listed.indexOf("["))) as unknown[];
  if (!cards.length) return log(client, run.id, "Enrich: none of those cards exist any more.");
  const { json, costUsd } = await claude("enrich", { cards }, "sonnet");
  const list = (json as { cards?: unknown }).cards;
  if (!Array.isArray(list)) throw new Error("Enrich: Claude returned no cards.");
  // The prompt says to skip cards it cannot read, so an empty list is a finished run, not a failure.
  if (!list.length) return log(client, run.id, `Enrich: none of ${cards.length} cards could be read; check their source links in Design health.`);
  const file = join(mkdtempSync(join(tmpdir(), "hub-enrich-")), "enrich.json");
  writeFileSync(file, JSON.stringify(list));
  execFileSync("pnpm", ["--dir", repoRoot, "enrich", "apply", file], { encoding: "utf8", shell });
  await log(client, run.id, `Enrich: ${list.length} of ${cards.length} cards updated${costUsd ? ` (API-equivalent $${costUsd.toFixed(2)})` : ""}.`);
}

const STEP: Record<Step, ((c: pg.Client, r: Run, m: "haiku" | "sonnet") => Promise<unknown>) | null> = {
  "find-jobs": findJobs,
  "find-people": findPeople,
  teardown: teardowns,
  brief: null, // runs inside draftAll, with "draft"
  draft: draftAll,
  "send-now": sendDraft,
  enrich: enrichCards,
};

/** Read-only Haiku session in a project folder: drafts the structured issue for a Send to Claude request. */
function claudeIn(cwd: string, prompt: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn("claude", ["-p", "--output-format", "json", "--model", "haiku", "--allowedTools", "Read,Grep,Glob"], { cwd, shell: process.platform === "win32", stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill(), 5 * 60_000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        const r = cliResult(out);
        if (r.isError || code !== 0) return reject(new Error(`claude exited ${code}: ${(r.text || err).slice(0, 300)}`));
        resolve(extractJson(r.text));
      } catch (e) {
        reject(new Error(`${e instanceof Error ? e.message : e} ${err.slice(0, 200)}`));
      }
    });
    child.stdin.end(prompt);
  });
}

/** Claim and draft pending Send to Claude requests whose project has a local_path. Others wait for the 12 am cloud routine. */
async function draftRequests(client: pg.Client) {
  for (let i = 0; i < 5; i++) {
    const { rows } = await client.query<{ id: string; ask: string | null; payload: Record<string, unknown>; name: string; repo: string | null; local_path: string }>(
      `update public.claude_requests c set status = 'drafting', claimed_by = 'laptop', lease_until = now() + make_interval(mins => $1), draft_error = null
        from public.projects p
       where c.id = (select r.id from public.claude_requests r join public.projects pr on pr.id = r.project_id
                      where pr.local_path is not null and pr.repo is not null and r.draft_error is null and (r.status = 'pending' or (r.status = 'drafting' and r.lease_until < now()))
                      order by r.created_at limit 1 for update of r skip locked)
         and p.id = c.project_id
       returning c.id, c.ask, c.payload, p.name, p.repo, p.local_path`,
      [DRAFT_LEASE_MINUTES],
    );
    const r = rows[0];
    if (!r) return;
    try {
      const draft = parseDraft(await claudeIn(r.local_path, draftPrompt({ ask: r.ask, payload: r.payload }, r.name)));
      if (!draft) throw new Error("The draft had no title or problem.");
      await client.query("update public.claude_requests set status = 'drafted', draft_title = $2, draft_body = $3, claimed_by = null, lease_until = null where id = $1", [r.id, draft.title, draft.body]);
      console.log(`Drafted issue: ${draft.title}`);
    } catch (e) {
      await client.query("update public.claude_requests set status = 'pending', draft_error = $2, claimed_by = null, lease_until = null where id = $1", [r.id, (e instanceof Error ? e.message : String(e)).slice(0, 300)]);
      return; // stop on a failure so it is not retried in a loop this tick
    }
  }
}

/** Tell the hub the laptop is alive (Command center shows "runner offline since ..." when this goes stale). */
async function beat(client: pg.Client) {
  await client.query(
    "insert into public.hub_settings (key, value, updated_at) values ('runner_seen_at', to_jsonb(now()::text), now()) on conflict (key) do update set value = excluded.value, updated_at = now()",
  );
}

/** A run left 'running' by a shutdown: requeue it once, then fail it with the reason. */
async function recoverStale(client: pg.Client) {
  const { rows } = await client.query<{ id: string; attempts: number }>(
    `select id, attempts from public.run_requests
      where status = 'running' and coalesce(heartbeat_at, started_at) < now() - make_interval(mins => $1)`,
    [STALE_RUN_MINUTES],
  );
  for (const r of rows) {
    if (r.attempts < 1) {
      await client.query("update public.run_requests set status = 'queued', attempts = attempts + 1, heartbeat_at = null where id = $1", [r.id]);
      await log(client, r.id, "Runner stopped mid-run (laptop shut down?). Requeued once.");
    } else {
      await client.query("update public.run_requests set status = 'failed', finished_at = now() where id = $1", [r.id]);
      await log(client, r.id, "Failed: the runner stopped mid-run twice.");
    }
  }
}

/** Refresh each project's cached open issues at most every 15 minutes (read-only gh). */
async function maybeSyncIssues(client: pg.Client) {
  const { rows } = await client.query("select 1 from public.projects where archived_at is null and repo is not null and (issues_synced_at is null or issues_synced_at < now() - interval '15 minutes') limit 1");
  if (rows.length) await syncIssues(client);
}

async function tick() {
  const client = await connect();
  try {
    await beat(client);
    await recoverStale(client);
    await maybeSyncIssues(client).catch(() => undefined);
    await classifyReplies(client).catch((e) => console.error(`Reply read: ${e instanceof Error ? e.message : e}`));
    await draftRequests(client).catch((e) => console.error(`Draft stage: ${e instanceof Error ? e.message : e}`));
    const { rows } = await client.query<Run>(
      `update public.run_requests set status = 'running', started_at = now(), heartbeat_at = now(), retry_after = null
        where id = (select id from public.run_requests
                     where (status = 'queued' or (status = 'waiting-limit' and retry_after <= now())) and kind not in ('nudge', 'gmail-import', 'sync-tracking') and not (kind = any($1))
                       and (not_before is null or not_before <= now())
                     order by created_at limit 1 for update skip locked)
        returning id, kind, payload, steps`,
      [LIGHT_KINDS],
    );
    const run = rows[0];
    if (!run) {
      await runLight(client);
      return;
    }
    const pulse = setInterval(() => void client.query("update public.run_requests set heartbeat_at = now() where id = $1", [run.id]).catch(() => undefined), 60_000);
    const draftModel = await setting<"haiku" | "sonnet">(client, "draft_model", "haiku");
    const done: StepStatus = { ...run.steps };
    const save = () => client.query("update public.run_requests set steps = $2 where id = $1", [run.id, JSON.stringify(done)]);
    let current: Step | null = null;
    try {
      for (const step of remainingSteps(run.kind, run.steps)) {
        current = step;
        await STEP[step]?.(client, run, draftModel);
        done[step] = "done";
        await save();
      }
      await client.query("update public.run_requests set status = 'done', finished_at = now() where id = $1", [run.id]);
      await action(client, `${run.kind} finished`, "done");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (current) done[current] = "failed";
      await save();
      const retry = usageLimitRetry(msg, new Date());
      if (retry) {
        await log(client, run.id, `Pro usage limit reached. Waiting until ${retry.toISOString().slice(11, 16)} UTC, then resuming from "${current}".`);
        await client.query("update public.run_requests set status = 'waiting-limit', retry_after = $2 where id = $1", [run.id, retry]);
        await action(client, `${run.kind} waiting for usage reset`, "failed", msg.slice(0, 300));
      } else {
        await log(client, run.id, `Failed: ${msg}`);
        await client.query("update public.run_requests set status = 'failed', finished_at = now() where id = $1", [run.id]);
        await action(client, `${run.kind} failed`, "failed", msg.slice(0, 300));
      }
    } finally {
      clearInterval(pulse);
    }
  } finally {
    await client.end();
  }
}

async function schedule() {
  const client = await connect();
  try {
    const paused = (await client.query<{ value: string[] }>("select value from public.hub_settings where key = 'tab_paused'")).rows[0]?.value ?? [];
    if (paused.includes("new")) return console.log("Skipped: Jobs New is Paused in Settings.");
    const { rows } = await client.query("select kind, trigger, status, created_at::text from public.run_requests where created_at > now() - interval '1 day'");
    if (!shouldSchedule(rows, new Date())) return console.log("Skipped: a fetch ran in the last 12 hours.");
    await client.query("insert into public.run_requests (kind, trigger) values ('fetch-jobs', 'schedule')");
    console.log("Queued a scheduled fetch-jobs.");
  } finally {
    await client.end();
  }
}

async function loops() {
  const client = await connect();
  try {
    console.log(await syncLoops(client, { dryRun: process.argv.includes("--dry-run") }));
  } finally {
    await client.end();
  }
}

async function morning() {
  const client = await connect();
  try {
    const results = await runMorning(client, morningSteps);
    const failed = results.filter((r) => r.status === "failed");
    if (failed.length) console.log(`Morning finished with ${failed.length} failed step(s): ${failed.map((f) => f.label).join(", ")}.`);
  } finally {
    await client.end();
  }
}

cli(async () => {
  const cmd = process.argv[2];
  await waitForDns();
  if (cmd === "tick") await tick();
  else if (cmd === "morning") await morning();
  else if (cmd === "loops") await loops();
  else if (cmd === "schedule") await schedule();
  else if (cmd === "design") await designBatch();
  else throw new Error("Usage: pnpm runner tick|morning|schedule|design|loops [--dry-run]");
});
