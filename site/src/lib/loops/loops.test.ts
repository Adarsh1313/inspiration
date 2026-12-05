import { describe, expect, it } from "vitest";
import { filterLoops, loopCounts, loopKey, matchProject, nextLoop, parseLoops, parseTranscript, projectKeyFromFolder, shouldSkipFolder, yesterdayLine, type Loop } from "./loops";

const L = (o: Partial<Loop>): Loop => ({ id: "1", project_id: null, project_label: "hub", key: null, title: "t", done: "", left_text: "", tag: "", source: "manual", chat_url: null, note: "", remind_on: null, status: "open", sessions: 1, last_session_at: "2026-12-04T10:00:00Z", closed_at: null, summary_state: "none", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-04T10:00:00Z", ...o });
const now = new Date("2026-12-05T10:00:00Z");

describe("parseTranscript", () => {
  it("takes the first real user text and the last assistant text", () => {
    const jsonl = [
      JSON.stringify({ type: "user", sessionId: "s1", cwd: "C:/x", timestamp: "2026-12-04T09:00:00Z", message: { role: "user", content: "<system-reminder>noise</system-reminder>" } }),
      JSON.stringify({ type: "user", timestamp: "2026-12-04T09:01:00Z", message: { role: "user", content: [{ type: "text", text: "Build the funnel" }] } }),
      JSON.stringify({ type: "assistant", timestamp: "2026-12-04T09:05:00Z", message: { role: "assistant", content: [{ type: "text", text: "Done A" }] } }),
      "{broken",
      JSON.stringify({ type: "assistant", timestamp: "2026-12-04T09:09:00Z", message: { role: "assistant", content: "Done B" } }),
    ].join("\n");
    expect(parseTranscript(jsonl)).toEqual({ sessionId: "s1", cwd: "C:/x", firstUser: "Build the funnel", lastAssistant: "Done B", startedAt: "2026-12-04T09:00:00Z", endedAt: "2026-12-04T09:09:00Z" });
  });
});

describe("folders", () => {
  it("derives a project key and skips observer and temp folders", () => {
    expect(projectKeyFromFolder("C--Users-Adarsh-inspiration--claude-worktrees-hub-redesign-648472")).toBe("hub-redesign-648472");
    expect(projectKeyFromFolder("C--Users-Adarsh-inspiration")).toBe("inspiration");
    expect(shouldSkipFolder("C--Users-Adarsh--claude-mem-observer-sessions")).toBe(true);
    expect(shouldSkipFolder("C--Users-Adarsh-AppData-Local-Temp-x")).toBe(true);
    expect(shouldSkipFolder("C--Users-Adarsh-inspiration")).toBe(false);
  });
  it("matches a project by name or slug", () => {
    const ps = [{ id: "p1", name: "Inspiration hub", slug: "inspiration" }, { id: "p2", name: "Resumes" }];
    expect(matchProject("C--Users-Adarsh-inspiration", ps)).toEqual({ id: "p1", name: "Inspiration hub" });
    expect(matchProject("C--Users-Adarsh-resumes", ps)?.id).toBe("p2");
    expect(matchProject("C--Users-Adarsh-other", ps)).toBeNull();
  });
});

describe("parseLoops", () => {
  it("reads fenced JSON, caps at three, drops bad rows", () => {
    const r = parseLoops('```json\n{"yesterday":"Built jobs funnel","loops":[{"title":"A","done":"x","left":"y","tag":"review"},{"nope":1},{"title":"B","tag":"weird"},{"title":"C"},{"title":"D"}]}\n```');
    expect(r.loops.map((l) => l.title)).toEqual(["A", "B", "C"]);
    expect(r.loops[0].tag).toBe("review");
    expect(r.loops[1].tag).toBe("");
    expect(r.yesterday).toBe("Built jobs funnel");
    expect(parseLoops("no json")).toEqual({ loops: [], yesterday: "" });
  });
  it("keys by project and title", () => {
    expect(loopKey("Hub", "Fix the  Funnel!")).toBe("hub::fix the funnel");
  });
});

describe("filters", () => {
  const loops = [L({ id: "a" }), L({ id: "b", tag: "review" }), L({ id: "c", status: "closed", closed_at: "2026-12-03T00:00:00Z" }), L({ id: "d", status: "closed", closed_at: "2026-11-01T00:00:00Z" }), L({ id: "e", remind_on: "2026-12-05" })];
  it("open, waiting and closed this week", () => {
    expect(filterLoops(loops, "open", now).map((l) => l.id).sort()).toEqual(["a", "b", "e"]);
    expect(filterLoops(loops, "waiting", now).map((l) => l.id).sort()).toEqual(["b", "e"]);
    expect(filterLoops(loops, "closed", now).map((l) => l.id)).toEqual(["c"]);
    expect(loopCounts(loops, now)).toEqual({ open: 3, waiting: 2, closed: 1 });
  });
  it("yesterday line prefers the stored one", () => {
    expect(yesterdayLine(loops, "Stored", now)).toBe("Stored");
    expect(yesterdayLine([L({ project_label: "hub" })], null, now)).toBe("1 loop moved in hub.");
    expect(yesterdayLine([], null, now)).toBe("");
  });
  it("nextLoop gives the left line and open count", () => {
    expect(nextLoop([L({ project_id: "p1", left_text: "Ship G" }), L({ id: "z", project_id: "p1", status: "closed" })], "p1")).toEqual({ line: "Ship G", open: 1 });
    expect(nextLoop([], "p1")).toBeNull();
  });
});
