// Jobs tabs and their Working / Paused state. Paused is a manual switch in Jobs Settings (hub_settings "tab_paused").
// Paused turns that tab's runs and counts off.
import type { SupabaseClient } from "@supabase/supabase-js";

export const JOB_TABS = [
  { key: "new", label: "New", href: "/jobs?tab=new" },
  { key: "pipeline", label: "Pipeline", href: "/jobs?tab=pipeline" },
  { key: "history", label: "History", href: "/jobs?tab=history" },
  { key: "email", label: "Cold email", href: "/jobs/cold-email" },
  { key: "filter", label: "To be filtered", href: "/jobs?tab=filter" },
  { key: "companies", label: "Companies", href: "/jobs/companies" },
] as const;
export type JobTabKey = (typeof JOB_TABS)[number]["key"];

/** Until you switch them, To be filtered and Companies are Paused. */
export const DEFAULT_PAUSED: JobTabKey[] = ["filter", "companies"];
export const PAUSED_KEY = "tab_paused";

export function parsePaused(v: unknown): JobTabKey[] {
  if (!Array.isArray(v)) return DEFAULT_PAUSED;
  return JOB_TABS.map((t) => t.key).filter((k) => v.includes(k));
}

export async function readPaused(db: SupabaseClient): Promise<JobTabKey[]> {
  const { data } = await db.from("hub_settings").select("value").eq("key", PAUSED_KEY).maybeSingle();
  return data ? parsePaused(data.value) : DEFAULT_PAUSED;
}

export const isPaused = (paused: JobTabKey[], k: JobTabKey) => paused.includes(k);
