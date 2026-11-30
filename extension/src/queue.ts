// Writes that failed (offline, hub down) wait here and retry with backoff. Pure: storage is the caller's job.
import type { PageMeta } from "./types";

export type Job =
  | { id: string; kind: "append"; meta: PageMeta; line: string; tries: number; nextAt: number; error?: string }
  | { id: string; kind: "save"; meta: PageMeta; tries: number; nextAt: number; error?: string };

export type NewJob = { kind: "append"; meta: PageMeta; line: string } | { kind: "save"; meta: PageMeta };

const BASE_MS = 30_000;
const MAX_MS = 60 * 60_000;
export const MAX_AGE_MS = 14 * 24 * 60 * 60_000;

/** Wait before retry number `tries` (1-based): 30 s, 1 min, 2 min … capped at an hour. */
export function backoff(tries: number): number {
  return Math.min(MAX_MS, BASE_MS * 2 ** Math.max(0, tries - 1));
}

export function enqueue(queue: Job[], job: NewJob, now: number, id: string): Job[] {
  return [...queue, { ...job, id, tries: 0, nextAt: now } as Job];
}

/** Jobs ready to run now, oldest first. */
export function due(queue: Job[], now: number): Job[] {
  return queue.filter((j) => j.nextAt <= now);
}

export function succeeded(queue: Job[], id: string): Job[] {
  return queue.filter((j) => j.id !== id);
}

export function failed(queue: Job[], id: string, now: number, error: string): Job[] {
  return queue.map((j) => (j.id === id ? { ...j, tries: j.tries + 1, nextAt: now + backoff(j.tries + 1), error } : j));
}

/** Drop jobs queued longer than two weeks; ids are time-prefixed (see `jobId`). */
export function expire(queue: Job[], now: number): Job[] {
  return queue.filter((j) => now - Number(j.id.split("-")[0]) < MAX_AGE_MS);
}

export function jobId(now: number, rand: () => number = Math.random): string {
  return `${now}-${Math.floor(rand() * 1e9).toString(36)}`;
}
