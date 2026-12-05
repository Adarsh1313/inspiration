import { describe, expect, it } from "vitest";
import { claudeCommand, extractPort, nextLine, parseIssues, runnerLiveness, serverLabel, startArgs, topIssues } from "./local";

describe("local project helpers", () => {
  it("finds the port in dev server output", () => {
    expect(extractPort("  ▲ Next.js\n  - Local:        http://localhost:3001")).toBe(3001);
    expect(extractPort("VITE ready\n➜  Local:   http://127.0.0.1:5173/")).toBe(5173);
    expect(extractPort("listening on port 4000")).toBe(4000);
    expect(extractPort("compiling…")).toBeNull();
  });
  it("only runs pnpm dev in a clean registered folder", () => {
    expect(startArgs({ local_path: "C:\\Users\\a\\app" })).toEqual({ cmd: "pnpm", args: ["dev"], cwd: "C:\\Users\\a\\app" });
    expect(startArgs({ local_path: null })).toBeNull();
    expect(startArgs({ local_path: "C:\\x; rm -rf /" })).toBeNull();
  });
  it("knows when the runner is off", () => {
    const now = new Date("2026-12-05T10:00:00Z");
    expect(runnerLiveness("2026-12-05T09:59:00Z", now)).toBe("on");
    expect(runnerLiveness("2026-12-05T09:50:00Z", now)).toBe("off");
    expect(runnerLiveness(null, now)).toBe("off");
  });
  it("keeps three issues and the total", () => {
    const issues = [1, 2, 3, 4].map((n) => ({ number: n, title: `t${n}`, url: `https://github.com/a/b/issues/${n}` }));
    expect(topIssues(issues)).toMatchObject({ total: 4, shown: [{ number: 1 }, { number: 2 }, { number: 3 }] });
    expect(topIssues(null)).toEqual({ shown: [], total: 0 });
  });
  it("parses gh output and drops foreign urls", () => {
    expect(parseIssues('[{"number":4,"title":"Fix","url":"https://github.com/a/b/issues/4"},{"number":5,"title":"x","url":"http://evil"}]')).toHaveLength(1);
    expect(parseIssues("nope")).toEqual([]);
  });
  it("builds the Claude command and next line", () => {
    expect(claudeCommand({ local_path: 'C:\\Users\\a\\app' })).toBe('cd "C:\\Users\\a\\app"; claude');
    expect(claudeCommand({ local_path: "" })).toBeNull();
    expect(nextLine("", "Title")).toBe("Title");
  });
  it("labels the button by server state", () => {
    expect(serverLabel(null, "off").text).toContain("runner is off");
    expect(serverLabel({ status: "running", port: 3000, url: null, note: "", updated_at: "" }, "on")).toEqual({ text: "Running :3000", action: "stop", href: "http://localhost:3000" });
    expect(serverLabel({ status: "starting", port: null, url: null, note: "", updated_at: "" }, "on").action).toBe("wait");
  });
});
