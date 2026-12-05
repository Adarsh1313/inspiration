import type pg from "pg";

export const LIGHT_KINDS = ["fetch-jobs", "loops-sync", "loop-summary", "project-run", "project-sync"] as const;
export type Light = (typeof LIGHT_KINDS)[number];
export type Handler = (client: pg.Client, payload: Record<string, unknown>) => Promise<string>;

export const HANDLERS: Partial<Record<Light, Handler>> = {};
export const registerLight = (kind: Light, h: Handler) => void (HANDLERS[kind] = h);
