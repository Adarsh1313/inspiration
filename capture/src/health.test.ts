import { describe, expect, it } from "vitest";
import { cardIssues, isDead, type HealthCard } from "./health";

const ok: HealthCard = {
  slug: "orbkit",
  kind: "animation",
  source_url: "https://example.com",
  poster_sm: "p.webp",
  preview: "c.mp4",
  media_status: "ready",
  media_error: null,
  summary: "A thing",
  tags: ["motion"],
  mood: { motion: 7 },
  needs_review: false,
};
const kinds = (c: HealthCard, status: number | null = 200) => cardIssues(c, { linkStatus: status }).map((i) => i.kind);

describe("cardIssues", () => {
  it("finds nothing on a healthy card", () => expect(kinds(ok)).toEqual([]));

  it("counts 404, 410, 5xx and no response as dead, but not bot blocks", () => {
    for (const s of [0, 404, 410, 503]) expect(isDead(s)).toBe(true);
    for (const s of [200, 301, 401, 403, 429, null]) expect(isDead(s)).toBe(false);
    expect(kinds(ok, 404)).toEqual(["dead-link"]);
  });

  it("flags missing poster, missing clip on motion cards, enrichment and review", () => {
    expect(kinds({ ...ok, poster_sm: null })).toEqual(["missing-poster"]);
    expect(kinds({ ...ok, preview: null })).toEqual(["missing-clip"]);
    expect(kinds({ ...ok, kind: "layout", preview: null })).toEqual([]);
    expect(kinds({ ...ok, tags: [] })).toEqual(["not-enriched"]);
    expect(kinds({ ...ok, needs_review: true })).toEqual(["needs-review"]);
  });

  it("does not blame media while capture is still pending", () => {
    expect(kinds({ ...ok, media_status: "pending", poster_sm: null, preview: null })).toEqual([]);
  });
});
