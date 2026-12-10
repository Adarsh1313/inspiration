import type { Metadata } from "next";
import { LoopsBoard } from "@/components/loops-board";
import { PageHeader } from "@/components/page-header";
import { RunButton } from "@/components/command/run-button";
import { ago } from "@/lib/format";
import { yesterdayLine, type Loop } from "@/lib/loops/loops";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Loops" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const supabase = await serverClient();
  const now = new Date();
  const y = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [loops, projects, day, sync] = await Promise.all([
    supabase.from("loops").select("*").order("updated_at", { ascending: false }).limit(300),
    supabase.from("projects").select("id,name").is("archived_at", null).order("name"),
    supabase.from("loop_days").select("line").eq("day", y).maybeSingle(),
    supabase.from("run_requests").select("created_at,finished_at,status").eq("kind", "loops-sync").in("status", ["done", "failed"]).order("created_at", { ascending: false }).limit(1),
  ]);
  const all = (loops.data ?? []) as Loop[];
  const lastSync = (sync.data?.[0]?.finished_at as string | undefined) ?? (sync.data?.[0]?.created_at as string | undefined) ?? null;
  return (
    <>
      <PageHeader title="Loops" lede="What is left in each project, newest sessions first." />
      {loops.error && <p className="error" role="alert">Could not load loops. Apply migration 0032, then refresh.</p>}
      <LoopsBoard loops={all} projects={(projects.data ?? []) as { id: string; name: string }[]} banner={yesterdayLine(all, (day.data?.line as string | undefined) ?? null, now)} nowIso={now.toISOString()} sync={<RunButton kind="loops-sync" label="Sync" last={lastSync ? (ago(lastSync, now) ?? "") : "Never run"} />} />
    </>
  );
}
