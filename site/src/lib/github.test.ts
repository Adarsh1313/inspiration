import { describe, expect, it } from "vitest";
import { createIssue, prStateFrom } from "./github";

function stub(responses: [number, unknown][]) {
  const calls: { url: string; body: unknown }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const [status, json] = responses.shift() ?? [500, {}];
    return new Response(JSON.stringify(json), { status });
  }) as typeof fetch;
  return { f, calls };
}

describe("createIssue", () => {
  it("creates the label (ignoring 'already exists') then posts the issue", async () => {
    const { f, calls } = stub([
      [422, {}],
      [201, { number: 7, html_url: "https://github.com/a/b/issues/7" }],
    ]);
    const r = await createIssue("a/b", "T", "B", ["hub-agent"], "tok", f);
    expect(r).toEqual({ number: 7, url: "https://github.com/a/b/issues/7" });
    expect(calls[0].url).toBe("https://api.github.com/repos/a/b/labels");
    expect(calls[1].body).toEqual({ title: "T", body: "B", labels: ["hub-agent"] });
  });

  it("explains a token without access", async () => {
    const { f } = stub([[201, {}], [403, {}]]);
    await expect(createIssue("a/b", "T", "B", ["hub-agent"], "tok", f)).rejects.toThrow("can't open issues in a/b");
  });
});

describe("prStateFrom", () => {
  const pr = (state: "open" | "closed", merged: string | null, url = "u") => ({ state, pull_request: { merged_at: merged }, html_url: url });
  it("maps none, open, merged and closed", () => {
    expect(prStateFrom([]).state).toBe("none");
    expect(prStateFrom([{ state: "open", html_url: "issue" }]).state).toBe("none");
    expect(prStateFrom([pr("open", null)]).state).toBe("open");
    expect(prStateFrom([pr("closed", null), pr("closed", "2026-11-30", "m")])).toEqual({ state: "merged", url: "m" });
    expect(prStateFrom([pr("closed", null)]).state).toBe("closed");
  });
});
