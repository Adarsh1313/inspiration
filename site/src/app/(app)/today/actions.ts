"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { runBrief } from "@/lib/brief-data";
import { serverClient } from "@/lib/supabase";

/** Rebuild today's brief now (no email). */
export async function buildNow(): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const h = await headers();
    const base = process.env.HUB_URL ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    await runBrief(await serverClient(), new Date(), base, false);
    revalidatePath("/today");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not build the brief." };
  }
}

type DueKind = "loop" | "idea" | "issue";
type Done = { ok: true } | { ok: false; error: string };

/** Long due › Done: closes the loop, or marks the project note done. */
export async function dueDone(kind: DueKind, id: string): Promise<Done> {
  const db = await serverClient();
  const now = new Date().toISOString();
  const { error } = kind === "loop"
    ? await db.from("loops").update({ status: "closed", closed_at: now }).eq("id", id)
    : await db.from("project_entries").update({ done_at: now }).eq("id", id);
  if (error) return { ok: false, error: "Could not mark it done." };
  revalidatePath("/today");
  return { ok: true };
}

/** Long due › Snooze 1 day: the loop, or every stale note of that project. */
export async function dueSnooze(kind: DueKind, id: string): Promise<Done> {
  const db = await serverClient();
  const until = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const { error } = kind === "loop"
    ? await db.from("loops").update({ snoozed_until: until }).eq("id", id)
    : await db.from("projects").update({ idea_snoozed_until: until }).eq("id", id);
  if (error) return { ok: false, error: "Could not snooze it." };
  revalidatePath("/today");
  return { ok: true };
}
