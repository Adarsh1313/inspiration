// pnpm jobs:import [--dry-run] <tab.csv…>: import the old jobs sheet (CSV export per tab) into the hub.
// Tab kind comes from the file name: "reached" / "sent" → reached out; "yc" → YC companies; drafts are read from
// any tab with a draft column. Runs as hub_worker: inserts and updates only.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import type pg from "pg";
import { companyKey, csvRowsToImport, parseCsv, roleKey, ycBatch, type ImportRow } from "../../site/src/lib/jobs/pipeline";
import { cli, connect } from "./env";

async function company(client: pg.Client, name: string, yc: boolean): Promise<string> {
  const key = companyKey(name);
  const batch = ycBatch(name);
  const clean = name.replace(/\s*\(YC\s+[A-Z]\d{2}\)/i, "").trim();
  const { rows } = await client.query<{ id: string }>(
    `insert into public.companies (name, name_key, sources, yc, yc_batch) values ($1, $2, '{import}', $3, $4)
     on conflict (name_key) do update set sources = (select array(select distinct unnest(companies.sources || '{import}'))),
       yc = companies.yc or excluded.yc, yc_batch = coalesce(companies.yc_batch, excluded.yc_batch)
     returning id`,
    [clean, key, yc || !!batch, batch],
  );
  return rows[0].id;
}

function foundAt(date: string | null): string | null {
  if (!date) return null;
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

async function importRow(client: pg.Client, r: ImportRow, yc: boolean): Promise<{ role: boolean; contacts: number; draft: boolean }> {
  const companyId = await company(client, r.company, yc);
  const key = `role:${roleKey(r.company, r.role)}`;
  const stage = r.reachedOut ? "reached-out" : r.emails.length ? "ready" : "people";
  const ins = await client.query<{ id: string }>(
    `insert into public.job_postings (canonical_key, company, company_id, role, source_url, source, fit_note, triage, stage, found_at)
     values ($1, $2, $3, $4, $5, 'import', $6, 'yes', $7, coalesce($8::timestamptz, now()))
     on conflict (canonical_key) do nothing returning id`,
    [key, r.company.replace(/\s*\(YC\s+[A-Z]\d{2}\)/i, "").trim(), companyId, r.role, r.url, r.fitNote, stage, foundAt(r.date)],
  );
  const jobId = ins.rows[0]?.id ?? (await client.query<{ id: string }>("select id from public.job_postings where canonical_key = $1", [key])).rows[0].id;
  if (r.reachedOut && !ins.rows[0]) await client.query("update public.job_postings set stage = 'reached-out' where id = $1 and stage in ('people','ready','drafted')", [jobId]);

  let contacts = 0;
  for (const email of r.emails) {
    const c = await client.query(
      "insert into public.contacts (company_id, email, email_source) values ($1, $2, 'import') on conflict (company_id, email) do nothing",
      [companyId, email],
    );
    contacts += c.rowCount ?? 0;
  }
  let draft = false;
  if (r.draft) {
    const exists = await client.query("select 1 from public.drafts where job_id = $1 and subject = $2", [jobId, r.subject ?? ""]);
    if (!exists.rowCount) {
      await client.query("insert into public.drafts (job_id, subject, body, status) values ($1, $2, $3, $4)", [jobId, r.subject ?? "", r.draft, r.reachedOut ? "sent" : "drafted"]);
      draft = true;
    }
  }
  return { role: !!ins.rows[0], contacts, draft };
}

cli(async () => {
  const args = process.argv.slice(2);
  const dry = args.includes("--dry-run");
  const files = args.filter((a) => !a.startsWith("--"));
  if (!files.length) throw new Error("Usage: pnpm jobs:import [--dry-run] <tab.csv…>");

  const plan = files.map((f) => {
    const name = basename(f).toLowerCase();
    const reachedOut = /reached|sent/.test(name);
    const yc = /\byc\b|yc[-_ ]/.test(name);
    return { f, yc, rows: csvRowsToImport(parseCsv(readFileSync(f, "utf8")), { reachedOut }) };
  });
  for (const p of plan) {
    const contacts = p.rows.reduce((n, r) => n + r.emails.length, 0);
    const drafts = p.rows.filter((r) => r.draft).length;
    console.log(`${basename(p.f)}: ${p.rows.length} roles, ${contacts} contact emails, ${drafts} drafts${p.yc ? " (YC)" : ""}${p.rows[0]?.reachedOut ? " (reached out)" : ""}`);
  }
  if (dry) return console.log("Dry run: nothing written.");

  const client = await connect();
  try {
    let roles = 0, contacts = 0, drafts = 0;
    for (const p of plan)
      for (const r of p.rows) {
        const x = await importRow(client, r, p.yc);
        roles += Number(x.role);
        contacts += x.contacts;
        drafts += Number(x.draft);
      }
    console.log(`Imported ${roles} new roles, ${contacts} contacts, ${drafts} drafts (existing ones kept).`);
  } finally {
    await client.end();
  }
});
