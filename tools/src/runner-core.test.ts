import { describe, expect, it } from "vitest";
import { cliResult, extractJson, modelFor, parseContacts, parseDrafts, remainingSteps, stepPrompt, stepsFor, toolsFor, usageLimitRetry } from "./runner-core";

describe("runner hardening", () => {
  it("resumes a run from its failed step", () => {
    expect(remainingSteps("run-all", { "find-jobs": "done", "find-people": "done", brief: "done", draft: "failed" })).toEqual(["draft"]);
    expect(remainingSteps("find-jobs", {})).toEqual(["find-jobs"]);
  });

  it("recognises the usage limit and when it resets", () => {
    const now = new Date(2026, 11, 2, 10, 0);
    expect(usageLimitRetry("claude exited 1: usage limit reached. Your limit resets at 3pm", now)).toEqual(new Date(2026, 11, 2, 15, 0));
    expect(usageLimitRetry("usage limit reached, resets 9am", now)).toEqual(new Date(2026, 11, 3, 9, 0));
    expect(usageLimitRetry("usage limit reached", now)).toEqual(new Date(2026, 11, 2, 11, 0));
    expect(usageLimitRetry("claude exited 1: bad JSON", now)).toBeNull();
  });
});

describe("runner core", () => {
  it("plans steps and models", () => {
    expect(stepsFor("run-all")).toEqual(["find-jobs", "find-people", "brief", "draft"]);
    expect(stepsFor("after-yes")).toEqual(["find-people", "teardown", "brief", "draft"]);
    expect(stepsFor("draft-all")).toEqual(["brief", "draft"]);
    expect(modelFor("brief")).toBe("sonnet");
    expect(modelFor("draft")).toBe("haiku");
    expect(modelFor("draft", "sonnet")).toBe("sonnet");
  });

  it("only drafting and send-now get Gmail tools", () => {
    expect(toolsFor("find-jobs", ["mcp__gmail"])).not.toContain("mcp__gmail");
    expect(toolsFor("draft", ["mcp__gmail"])).toContain("mcp__gmail");
  });

  it("builds the prompt and reads JSON back", () => {
    expect(stepPrompt("Do it.", { a: 1 })).toContain('"a": 1');
    expect(extractJson('Here:\n```json\n{"roles":[]}\n```')).toEqual({ roles: [] });
    expect(extractJson('ok {"x": {"y": 2}} done')).toEqual({ x: { y: 2 } });
    expect(() => extractJson("nothing")).toThrow();
    expect(cliResult('{"result":"hi","is_error":false,"total_cost_usd":0.12}')).toEqual({ text: "hi", isError: false, costUsd: 0.12 });
  });

  it("keeps only valid contacts for known companies", () => {
    const out = parseContacts({ contacts: [
      { company_id: "c1", name: "A", email: "A@x.co" },
      { company_id: "c1", name: "B", linkedin_url: "https://www.linkedin.com/in/b" },
      { company_id: "c2", name: "C", email: "c@x.co" },
      { company_id: "c1", name: "D", email: "not-an-email" },
    ] }, new Set(["c1"]));
    expect(out.map((c) => c.name)).toEqual(["A", "B"]);
    expect(out[0].email).toBe("a@x.co");
  });

  it("keeps only drafts for known roles with a Gmail URL from Gmail", () => {
    const out = parseDrafts({ drafts: [
      { job_id: "j1", contact_id: "k", subject: "S", body: "B", gmail_url: "https://mail.google.com/mail/#drafts/1" },
      { job_id: "j1", contact_id: "k", subject: "S", body: "B", gmail_url: "https://evil.example/" },
      { job_id: "j9", contact_id: "k", subject: "S", body: "B" },
    ] }, new Set(["j1"]));
    expect(out).toHaveLength(2);
    expect(out[1].gmail_url).toBeUndefined();
  });
});

import { parseTeardowns } from "./runner-core";
describe("parseTeardowns", () => {
  it("keeps one long-enough markdown per known company", () => {
    const long = "x".repeat(250);
    expect(parseTeardowns({ teardowns: [{ company_id: "c1", markdown: long }, { company_id: "zz", markdown: long }, { company_id: "c1", markdown: "short" }] }, new Set(["c1"]))).toEqual([{ company_id: "c1", markdown: long }]);
  });
});
