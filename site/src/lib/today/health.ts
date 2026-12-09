// Today's Health row: live status of the Laptop runner, Email tracker, LinkedIn session and Cloud routines.
import type { SupabaseClient } from "@supabase/supabase-js";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export type HealthItem = { id: string; label: string; ok: boolean; detail: string; cta?: { label: string; href: string } };

export type HealthRaw = {
  runnerSeenAt: string | null;
  trackerSeenAt: string | null;
  briefBuiltAt: string | null;
  waiting: number;
  linkedinNote: string | null;
};

function ago(iso: string | null, now: Date): string {
  if (!iso) return "never";
  const m = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}

export function buildHealth(r: HealthRaw, now: Date): HealthItem[] {
  const runnerOffline = !r.runnerSeenAt || now.getTime() - new Date(r.runnerSeenAt).getTime() > 15 * 60_000;
  const trackerStale = !r.trackerSeenAt || now.getTime() - new Date(r.trackerSeenAt).getTime() > 3 * DAY;
  const cloudOk = !!r.briefBuiltAt && now.getTime() - new Date(r.briefBuiltAt).getTime() < 2 * DAY;
  return [
    {
      id: "runner",
      label: "Laptop runner",
      ok: !runnerOffline,
      detail: runnerOffline ? `Offline${r.runnerSeenAt ? `, seen ${ago(r.runnerSeenAt, now)}` : ""}${r.waiting ? ` · ${r.waiting} waiting` : ""}` : `Seen ${ago(r.runnerSeenAt, now)}`,
    },
    {
      id: "gmail",
      label: "Email tracker",
      ok: !trackerStale,
      detail: r.trackerSeenAt ? `Synced ${ago(r.trackerSeenAt, now)}` : "Never synced",
      cta: trackerStale ? { label: "Reconnect", href: "/jobs/cold-email" } : undefined,
    },
    {
      id: "linkedin",
      label: "LinkedIn session",
      ok: !r.linkedinNote,
      detail: r.linkedinNote ?? "Fine",
      cta: r.linkedinNote ? { label: "Sign in", href: "/jobs" } : undefined,
    },
    { id: "cloud", label: "Cloud routines", ok: cloudOk, detail: r.briefBuiltAt ? `Brief built ${ago(r.briefBuiltAt, now)}` : "No brief yet" },
  ];
}

export async function readHealth(db: SupabaseClient, now: Date): Promise<HealthItem[]> {
  const [runs, lastFind, settings, tracker, brief] = await Promise.all([
    db.from("run_requests").select("status").in("status", ["queued", "waiting-limit"]),
    db.from("run_requests").select("log").eq("kind", "find-jobs").in("status", ["done", "failed"]).order("created_at", { ascending: false }).limit(1),
    db.from("hub_settings").select("value").eq("key", "runner_seen_at").maybeSingle(),
    db.from("outreach_emails").select("updated_at").order("updated_at", { ascending: false }).limit(1),
    db.from("briefs").select("built_at").order("built_at", { ascending: false }).limit(1),
  ]);
  const log = (lastFind.data?.[0] as { log?: string } | undefined)?.log ?? "";
  const linkedin = /linkedin[^;\n]*(signed out|sign in|captcha|login)/i.exec(log);
  void HOUR;
  return buildHealth(
    {
      runnerSeenAt: (settings.data?.value as string | undefined) ?? null,
      trackerSeenAt: (tracker.data?.[0] as { updated_at?: string } | undefined)?.updated_at ?? null,
      briefBuiltAt: (brief.data?.[0] as { built_at?: string } | undefined)?.built_at ?? null,
      waiting: (runs.data ?? []).length,
      linkedinNote: linkedin ? "Looked signed out on the last run" : null,
    },
    now,
  );
}
