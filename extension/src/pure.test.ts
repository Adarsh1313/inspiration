import { describe, expect, it } from "vitest";
import { backoff, due, enqueue, expire, failed, jobId, MAX_AGE_MS, succeeded, type Job } from "./queue";
import { formatTime } from "./timecode";
import { shouldNudge } from "./nudge";

describe("shouldNudge", () => {
  const base = { playedS: 61, shown: false, dismissed: false, noted: false, hasNotes: false };
  it("nudges after a minute of playback on a video with no notes", () => expect(shouldNudge(base)).toBe(true));
  it("waits for a minute of real playback", () => expect(shouldNudge({ ...base, playedS: 30 })).toBe(false));
  it("stays quiet once shown, dismissed, noted, or when notes exist or are unknown", () => {
    for (const s of [{ shown: true }, { dismissed: true }, { noted: true }, { hasNotes: true }, { hasNotes: null }]) expect(shouldNudge({ ...base, ...s })).toBe(false);
  });
});

describe("formatTime", () => {
  it.each([
    [0, "0:00"],
    [59, "0:59"],
    [60, "1:00"],
    [754.9, "12:34"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3723, "1:02:03"],
  ])("%s s → %s", (s, out) => expect(formatTime(s)).toBe(out));
});

describe("queue", () => {
  const meta = { url: "https://example.com" };
  const t0 = 1_700_000_000_000;

  it("backs off 30 s, 1 min, 2 min … up to an hour", () => {
    expect(backoff(1)).toBe(30_000);
    expect(backoff(2)).toBe(60_000);
    expect(backoff(3)).toBe(120_000);
    expect(backoff(20)).toBe(3_600_000);
  });

  it("runs due jobs oldest first, retries failures later, drops successes", () => {
    let q: Job[] = [];
    q = enqueue(q, { kind: "append", meta, line: "a" }, t0, jobId(t0, () => 0.1));
    q = enqueue(q, { kind: "save", meta }, t0 + 1, jobId(t0 + 1, () => 0.2));
    expect(due(q, t0 + 1).map((j) => j.kind)).toEqual(["append", "save"]);

    q = failed(q, q[0].id, t0 + 2, "offline");
    expect(q[0]).toMatchObject({ tries: 1, nextAt: t0 + 2 + 30_000, error: "offline" });
    expect(due(q, t0 + 3).map((j) => j.kind)).toEqual(["save"]);

    q = succeeded(q, q[1].id);
    expect(q).toHaveLength(1);
    expect(due(q, t0 + 40_000)).toHaveLength(1);
  });

  it("expires jobs older than two weeks", () => {
    const q = enqueue([], { kind: "save", meta }, t0, jobId(t0));
    expect(expire(q, t0 + MAX_AGE_MS - 1)).toHaveLength(1);
    expect(expire(q, t0 + MAX_AGE_MS + 1)).toHaveLength(0);
  });
});
