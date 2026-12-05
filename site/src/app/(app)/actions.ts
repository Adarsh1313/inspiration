"use server";

import { revalidatePath } from "next/cache";
import { logAction } from "@/lib/actions-log";
import { CONTROL_KINDS, type ControlKind } from "@/lib/controls";
import { serverClient } from "@/lib/supabase";

/** Command center › Controls: queue one run for the laptop runner or the nightly routine. */
export async function runControl(kind: ControlKind): Promise<{ ok: true } | { ok: false; error: string }> {
  const c = CONTROL_KINDS[kind];
  if (!c) return { ok: false, error: "Unknown run." };
  const db = await serverClient();
  const { data: busy } = await db.from("run_requests").select("id").eq("kind", kind).in("status", ["queued", "running", "waiting-limit"]).limit(1);
  if (busy?.length) return { ok: false, error: `${c.label} is already queued.` };
  const { error } = await db.from("run_requests").insert({ kind, payload: {}, trigger: "manual" });
  if (error) return { ok: false, error: "Could not queue it." };
  await logAction(db, { category: "runs", kind, title: `${c.label} queued`, status: "queued", url: "/" });
  revalidatePath("/");
  return { ok: true };
}
