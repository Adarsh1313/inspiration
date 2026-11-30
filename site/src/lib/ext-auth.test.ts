import { describe, expect, it } from "vitest";
import { checkToken } from "./ext-auth";
import { hashToken } from "./ext-token";

const good = "hubx_good";
const revoked = "hubx_revoked";
const rows: Record<string, { id: string; revoked_at: string | null }> = {
  [hashToken(good)]: { id: "1", revoked_at: null },
  [hashToken(revoked)]: { id: "2", revoked_at: "2026-11-01T00:00:00Z" },
};
const lookup = async (hash: string) => rows[hash] ?? null;

describe("checkToken (every /api/ext route)", () => {
  it("accepts a live token", async () => {
    expect(await checkToken(`Bearer ${good}`, lookup)).toEqual({ id: "1", revoked_at: null });
  });
  it.each([
    ["missing", null],
    ["not an extension token", "Bearer something"],
    ["unknown", "Bearer hubx_wrong"],
    ["revoked", `Bearer ${revoked}`],
  ])("refuses a %s token", async (_, header) => {
    expect(await checkToken(header, lookup)).toBeNull();
  });
});
