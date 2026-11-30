import { describe, expect, it } from "vitest";
import { approveBlocker, issueFromRequest, requestText } from "./requests";

const block = { source: "projects" as const, ask: null, payload: { text: "- Add dark mode toggle\n- respect system setting" } };

describe("issueFromRequest", () => {
  it("titles from the first line without the bullet, quotes every line", () => {
    const { title, body } = issueFromRequest(block, "2026-11-30");
    expect(title).toBe("Add dark mode toggle");
    expect(body).toContain("> - Add dark mode toggle\n> - respect system setting");
    expect(body).toContain("Active projects · day block · 2026-11-30");
  });

  it("prefers the ask and trims long titles to 70 characters", () => {
    expect(issueFromRequest({ ...block, ask: "Ship it" }, "d").title).toBe("Ship it");
    const long = issueFromRequest({ ...block, ask: "x".repeat(100) }, "d").title;
    expect(long).toHaveLength(70);
    expect(long.endsWith("…")).toBe(true);
  });

  it("joins Thoughts notes and names the group", () => {
    const r = { source: "thoughts" as const, ask: null, payload: { notes: [{ id: "a", text: "one" }, { id: "b", text: "two" }], group_name: "Ideas" } };
    expect(requestText(r)).toBe("one\n\ntwo");
    expect(issueFromRequest(r, "d").body).toContain("Thoughts wall · group “Ideas”");
  });
});

describe("approveBlocker", () => {
  it("needs a project with a repo", () => {
    expect(approveBlocker(null)).toBe("Pick a project first.");
    expect(approveBlocker({ repo: null })).toBe("Link a repo first.");
    expect(approveBlocker({ repo: "a/b" })).toBeNull();
  });
});
