import { describe, expect, it } from "vitest";
import { runMorning, type MorningStep } from "./morning";

function fakeDb() {
  const rows: { id: string; kind: string; status?: string; log?: string }[] = [];
  return {
    rows,
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.startsWith("insert")) {
        const id = String(rows.length + 1);
        rows.push({ id, kind: String(params[0]) });
        return { rows: [{ id }] };
      }
      const r = rows.find((x) => x.id === params[0])!;
      r.status = String(params[1]);
      r.log = String(params[2]);
      return { rows: [] };
    },
  };
}

describe("morning batch", () => {
  it("runs the steps in order and writes one row each", async () => {
    const db = fakeDb();
    const order: string[] = [];
    const steps: MorningStep[] = ["a", "b", "c"].map((k) => ({ kind: k, label: k, run: async () => (order.push(k), `${k} ok`) }));
    const res = await runMorning(db as never, steps);
    expect(order).toEqual(["a", "b", "c"]);
    expect(db.rows.map((r) => [r.kind, r.status, r.log])).toEqual([["a", "done", "a ok\n"], ["b", "done", "b ok\n"], ["c", "done", "c ok\n"]]);
    expect(res).toHaveLength(3);
  });

  it("when one step fails the rest still run and the failure is logged", async () => {
    const db = fakeDb();
    const steps: MorningStep[] = [
      { kind: "loops-sync", label: "Loops", run: async () => "fine" },
      { kind: "project-sync", label: "Projects", run: async () => { throw new Error("gh logged out"); } },
      { kind: "brief", label: "Brief", run: async () => ({ status: "skipped", line: "no change" }) },
    ];
    const res = await runMorning(db as never, steps);
    expect(res.map((r) => r.status)).toEqual(["done", "failed", "skipped"]);
    expect(db.rows[1]).toMatchObject({ kind: "project-sync", status: "failed", log: "gh logged out\n" });
  });
});
