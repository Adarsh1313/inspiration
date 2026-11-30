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
