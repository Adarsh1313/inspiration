import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailTracker } from "@/components/jobs/email-tracker";
import { JobsTop } from "@/components/jobs/jobs-top";
import { PageTools } from "@/components/page-tools";
import { parseWindow } from "@/lib/jobs/funnel";
import { bucketOutreach, byKind, type Outreach } from "@/lib/outreach";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Cold email" };
export const dynamic = "force-dynamic";

const CHIPS = ["follow-up", "opened", "replied", "not-opened", "bounced"] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ filter?: string; window?: string }> }) {
  const sp = await searchParams;
  const supabase = await serverClient();
  const [{ data, error }, roles] = await Promise.all([
    supabase.from("outreach_emails").select("*").order("sent_at", { ascending: false }).limit(1000),
    supabase.from("job_postings").select("id,company,role"),
  ]);
  const all = (data ?? []) as Outreach[];
  const now = new Date();
  const roleOf = Object.fromEntries((roles.data ?? []).map((r) => [r.id as string, `${r.company} · ${r.role}`]));
  const jobs = byKind(all, "job");
  const general = byKind(all, "general");
  const live = jobs.filter((e) => !e.archived_at);
  const b = bucketOutreach(jobs, now);
  const chip = CHIPS.find((c) => c === sp.filter) ?? "all";
  return (
    <>
      <Suspense fallback={null}>
        <JobsTop current="email" title="Cold email" lede={`${live.length} sent · ${b.replied.length} replied · ${b.nudgeNow.length} to nudge. The hub only saves Gmail drafts; you send.`} window={parseWindow(sp.window)} windowParam={sp.window ?? null} funnel={false} />
      </Suspense>
      {error && <p className="error" role="alert">Could not load outreach.</p>}
      <EmailTracker rows={jobs} general={general} roles={roleOf} nowIso={now.toISOString()} initialChip={chip} />
      <PageTools area="cold-email" />
    </>
  );
}
