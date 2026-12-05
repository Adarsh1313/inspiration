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

import { POST as sentMail } from "./sent/route";
describe("sent mail import needs an agent token", () => {
  it("refuses a missing token", async () => {
    expect((await sentMail(new Request("http://localhost/api/agent/outreach/sent", { method: "POST", body: "{}" }))).status).toBe(401);
  });
});
