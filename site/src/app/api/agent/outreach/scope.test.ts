import { describe, expect, it } from "vitest";
import { POST as reply } from "./[id]/reply/route";
import { POST as nudged } from "./[id]/nudged/route";

const params = { params: Promise.resolve({ id: "x" }) };
const req = (auth?: string) => new Request("http://localhost/api/agent/outreach/x/reply", { method: "POST", headers: auth ? { authorization: auth } : {}, body: "{}" });

describe("cold-email agent routes need an agent token", () => {
  for (const [name, route] of [["reply", reply], ["nudged", nudged]] as const) {
    it(`${name} refuses a missing or non-agent token`, async () => {
      expect((await route(req(), params)).status).toBe(401);
      expect((await route(req("Bearer not-an-agent-token"), params)).status).toBe(401);
    });
  }
});
