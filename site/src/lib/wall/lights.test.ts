import { describe, expect, it } from "vitest";
import { noteLights, projectForGroup } from "./lights";

describe("noteLights", () => {
  it("uses the newest request per note and hides rejected ones", () => {
    const lights = noteLights([
      { status: "done", created_at: "2026-12-01T00:00:00Z", payload: { note_ids: ["a", "b"] } },
      { status: "drafted", created_at: "2026-12-02T00:00:00Z", payload: { note_ids: ["a"] } },
      { status: "rejected", created_at: "2026-12-03T00:00:00Z", payload: { note_ids: ["c"] } },
      { status: "pending", created_at: "2026-12-03T00:00:00Z", payload: null },
    ]);
    expect(lights).toEqual({ a: "wait", b: "done" });
  });
});

describe("projectForGroup", () => {
  const projects = [{ id: "p1", name: "Portfolio" }, { id: "p2", name: "Resurface" }];
  it("prefers the remembered project, else matches by name", () => {
    expect(projectForGroup({ name: "x", project_id: "p2" }, projects)).toBe("p2");
    expect(projectForGroup({ name: " portfolio " }, projects)).toBe("p1");
    expect(projectForGroup({ name: "Ideas" }, projects)).toBeNull();
    expect(projectForGroup({ name: "x", project_id: "gone" }, projects)).toBeNull();
    expect(projectForGroup(null, projects)).toBeNull();
  });
});
