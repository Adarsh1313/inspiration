// Backs /design-picks. Runs as the limited hub_worker role: it reads projects, cards and picks, and inserts picks.
//   pnpm design-picks context <project>            project, wants / avoid, past decisions and the library as JSON
//   pnpm design-picks add <project> <card-slug> "<reason>"   a pending pick (idempotent per card)
//   pnpm design-picks approved <project>           approved picks as JSON (for the implementing session)
//   pnpm design-picks sync <project> <DESIGN.md>   write the wants / avoid block into that file
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type pg from "pg";
import { replaceBlock, wantsAvoidBlock } from "../../site/src/lib/projects/design";
import { cli, connect } from "./env";

type Project = { id: string; slug: string; name: string; repo: string | null; design_wants: string[]; design_avoid: string[] };

async function project(client: pg.Client, slug: string): Promise<Project> {
  const { rows } = await client.query<Project>("select id, slug, name, repo, design_wants, design_avoid from public.projects where slug = $1", [slug]);
  if (!rows[0]) throw new Error(`No project "${slug}". See pnpm projects list.`);
  return rows[0];
}

async function picks(client: pg.Client, projectId: string, status?: string) {
  const { rows } = await client.query(
    `select p.card_slug, p.reason, p.status, p.reject_reason, c.title, c.kind, c.shelf, c.source_url
       from public.design_picks p left join public.cards c on c.slug = p.card_slug
      where p.project_id = $1 ${status ? "and p.status = $2" : ""} order by p.created_at`,
    status ? [projectId, status] : [projectId],
  );
  return rows;
}

cli(async () => {
  const [cmd, slug, ...rest] = process.argv.slice(2);
  if (!cmd || !slug) throw new Error("Usage: pnpm design-picks context|add|approved|sync <project> …");
  const client = await connect();
  try {
    const p = await project(client, slug);
    if (cmd === "context") {
      const { rows: cards } = await client.query(
        "select slug, title, kind, shelf, tags, mood, summary, reuse, fits from public.cards where status = 'active' order by shelf, slug",
      );
      console.log(JSON.stringify({ project: { slug: p.slug, name: p.name, repo: p.repo }, wants: p.design_wants, avoid: p.design_avoid, decided: await picks(client, p.id), cards }, null, 2));
    } else if (cmd === "add") {
      const [card, reason = ""] = rest;
      if (!card) throw new Error('Usage: pnpm design-picks add <project> <card-slug> "<reason>"');
      const { rowCount: known } = await client.query("select 1 from public.cards where slug = $1", [card]);
      if (!known) throw new Error(`No card "${card}".`);
      const { rowCount } = await client.query(
        "insert into public.design_picks (project_id, card_slug, reason) values ($1, $2, $3) on conflict (project_id, card_slug) do nothing",
        [p.id, card, reason.trim().slice(0, 300)],
      );
      console.log(rowCount ? `Pending pick: ${card} for ${p.slug}.` : `${card} was already picked for ${p.slug}.`);
    } else if (cmd === "approved") {
      console.log(JSON.stringify(await picks(client, p.id, "approved"), null, 2));
    } else if (cmd === "sync") {
      const [file] = rest;
      if (!file) throw new Error("Usage: pnpm design-picks sync <project> <path/to/design/DESIGN.md>");
      const before = existsSync(file) ? readFileSync(file, "utf8") : "";
      writeFileSync(file, replaceBlock(before, wantsAvoidBlock(p.design_wants, p.design_avoid)));
      console.log(`Wrote wants / avoid into ${file}.`);
    } else throw new Error(`Unknown command "${cmd}".`);
  } finally {
    await client.end();
  }
});
