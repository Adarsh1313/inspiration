// One categorised event per hub write, for /today. Logging never throws: a failed log never fails the write.
import type { SupabaseClient } from "@supabase/supabase-js";

export type ActionCategory = "jobs" | "cold-email" | "projects" | "design" | "watch" | "thoughts" | "runs";
export type ActionStatus = "done" | "queued" | "pending" | "failed";
export type ActionEvent = { category: ActionCategory; kind: string; title: string; detail?: string | null; status?: ActionStatus; url?: string | null; ref_id?: string | null };

export async function logAction(supabase: SupabaseClient, e: ActionEvent): Promise<void> {
  try {
    await supabase.from("action_events").insert({
      category: e.category,
      kind: e.kind,
      title: e.title.slice(0, 200),
      detail: e.detail?.slice(0, 500) ?? null,
      status: e.status ?? "done",
      url: e.url ?? null,
      ref_id: e.ref_id ?? null,
    });
  } catch {
    // The action log is a convenience; the write it describes already happened.
  }
}
