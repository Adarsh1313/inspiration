import { describe, expect, it } from "vitest";
import { buildNeeds, names, openReplies } from "./needs";

describe("buildNeeds", () => {
  it("ranks replies, drafts, roles, loops and caps at 5", () => {
    const r = buildNeeds({
      replies: [{ who: "Arvind", subject: "S" }, { who: "Bea", subject: "T" }],
      drafts: [{ company: "X" }, { company: "Y" }],
      roles: 6,
      loops: [{ title: "a", project: "P", url: null }, { title: "b", project: "P", url: null }, { title: "c", project: "P", url: null }],
    });
    expect(r.items.map((i) => i.kind)).toEqual(["reply", "reply", "draft", "role", "loop"]);
    expect(r.more).toBe(2);
  });
  it("caps names at 3", () => expect(names(["a", "b", "c", "d"])).toBe("a, b, c and 1 more"));
});

describe("openReplies", () => {
  const row = (thread_id: string | null, sent_at: string, reply_at: string | null, recipient = "a@x.com") => ({ thread_id, recipient, sent_at, replied: !!reply_at, reply_at });
  it("counts a thread once, by its newest reply", () => {
    const r = openReplies([row("t1", "2026-12-07T05:00Z", "2026-12-08T06:00Z"), row("t1", "2026-12-08T07:00Z", "2026-12-09T10:00Z"), row("t1", "2026-12-08T08:00Z", "2026-12-08T06:00Z")]);
    expect(r).toHaveLength(1);
    expect(r[0].reply_at).toBe("2026-12-09T10:00Z");
  });
  it("drops a thread you answered after their reply", () => {
    expect(openReplies([row("t1", "2026-12-07T05:00Z", "2026-12-08T06:00Z"), row("t1", "2026-12-09T05:00Z", null)])).toHaveLength(0);
  });
  it("groups by recipient when there is no thread", () => {
    expect(openReplies([row(null, "2026-12-07T05:00Z", "2026-12-08T06:00Z"), row(null, "2026-12-07T06:00Z", "2026-12-08T07:00Z")])).toHaveLength(1);
  });
});
