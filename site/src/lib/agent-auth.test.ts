import { describe, expect, it } from "vitest";
import { checkAgent } from "./agent-auth";
import { hashToken } from "./ext-token";

const rows: Record<string, { id: string; scopes: string[]; revoked_at: string | null }> = {
  [hashToken("huba_jobs")]: { id: "1", scopes: ["jobs"], revoked_at: null },
  [hashToken("huba_old")]: { id: "2", scopes: ["jobs", "cold-email"], revoked_at: "2026-11-01T00:00:00Z" },
};
const lookup = async (h: string) => rows[h] ?? null;

describe("checkAgent (every /api/agent route)", () => {
  it("accepts a live token with the scope", async () => {
    expect(await checkAgent("Bearer huba_jobs", "jobs", lookup)).toMatchObject({ id: "1" });
  });
  it.each([
    ["missing", null, "jobs"],
    ["an extension token", "Bearer hubx_jobs", "jobs"],
    ["out of scope", "Bearer huba_jobs", "cold-email"],
    ["revoked", "Bearer huba_old", "jobs"],
    ["unknown", "Bearer huba_nope", "jobs"],
  ] as const)("refuses %s", async (_, header, scope) => {
    expect(await checkAgent(header, scope, lookup)).toBeNull();
  });
});
