import { describe, expect, it } from "vitest";
import { draftIssue, draftPrompt, parseDraft } from "./draft";

describe("issue drafts", () => {
  it("builds a structured body from Claude's answer", () => {
    const d = parseDraft({ title: " Fix the  dictionary ", problem: "to becomes tWo", evidence: ["dict.ts:12 adds it"], fix: "Delete the entry", acceptance: ["No tWo"], files: ["dict.ts"] })!;
    expect(d.title).toBe("Fix the dictionary");
    expect(d.body).toContain("## Problem\n\nto becomes tWo");
    expect(d.body).toContain("- [ ] No tWo");
    expect(d.body).toContain("- `dict.ts`");
  });

  it("rejects a draft with no title or problem", () => {
    expect(parseDraft({ title: "x" })).toBeNull();
    expect(parseDraft(null)).toBeNull();
  });

  it("puts the note and ask in the prompt and the footer on the issue", () => {
    expect(draftPrompt({ ask: "fix it", payload: { text: "bad entry" } }, "LocalFlow")).toContain("bad entry");
    expect(draftIssue("T", "B", "2026-12-02").body).toContain("hub-agent");
  });
});
