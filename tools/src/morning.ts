// pnpm runner morning: the 6:00 batch. Loops, Projects issues, Design, Cold email tracking, then the brief (last, so Today is fresh).
// Each step writes its own run_requests row (trigger 'morning'), catches its own error, and the batch carries on.
import type pg from "pg";

export type MorningResult = { status: "done" | "skipped" | "failed"; line: string };
export type MorningStep = { kind: string; label: string; run: (client: pg.Client) => Promise<MorningResult | string> };

/** Runs the steps in order. A step that throws is logged as failed and the next step still runs. */
export async function runMorning(client: Pick<pg.Client, "query">, steps: MorningStep[]): Promise<{ label: string; status: string; line: string }[]> {
  const out: { label: string; status: string; line: string }[] = [];
  for (const s of steps) {
    const { rows } = await client.query<{ id: string }>("insert into public.run_requests (kind, trigger, status, started_at) values ($1, 'morning', 'running', now()) returning id", [s.kind]);
    const id = rows[0].id;
    let status: MorningResult["status"] = "done";
    let line: string;
    try {
      const r = await s.run(client as pg.Client);
      if (typeof r === "string") line = r;
      else ({ status, line } = r);
    } catch (e) {
      status = "failed";
      line = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 200);
    }
    await client.query("update public.run_requests set status = $2, finished_at = now(), log = $3 where id = $1", [id, status, `${line}\n`]);
    out.push({ label: s.label, status, line });
    console.log(`Morning › ${s.label}: ${status} · ${line}`);
  }
  return out;
}
