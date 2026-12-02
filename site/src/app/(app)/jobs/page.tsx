import type { Metadata } from "next";
import Link from "next/link";
import { JobsTabs, type TabKey } from "@/components/jobs/jobs-tabs";
import { SavedList } from "@/components/jobs/saved-list";
import { JobPasteBar } from "@/components/jobs/job-paste-bar";
import { PageHeader } from "@/components/page-header";
import { readJobs } from "@/lib/jobs-store";
import { serverClient } from "@/lib/supabase";
import { Companies, Inbox, JobsSettings, Pipeline, Runs } from "@/components/jobs/pipeline";
import { readPipeline } from "@/lib/jobs/store";

const TABS: TabKey[] = ["inbox", "pipeline", "companies", "runs", "saved"];

export const metadata: Metadata = { title: "Jobs" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const tab: TabKey = TABS.includes(sp.tab as TabKey) ? (sp.tab as TabKey) : sp.status ? "saved" : "inbox";
  const supabase = await serverClient();
  const [jobs, data, resumeRow] = await Promise.all([
    readJobs(supabase).catch(() => null),
    readPipeline(supabase).catch(() => null),
    supabase.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
  ]);
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const inbox = data?.roles.filter((r) => r.triage === "new") ?? [];
  const approved = data?.roles.filter((r) => r.triage === "yes" && r.source !== "manual") ?? [];
  const count: Record<TabKey, number | null> = { inbox: inbox.length, pipeline: approved.length, companies: data?.companies.length ?? 0, runs: null, saved: null };

  const panels: { key: TabKey; label: string; count: number | null; panel: React.ReactNode }[] = [
    { key: "inbox", label: "Inbox", count: count.inbox, panel: data ? <Inbox roles={inbox} /> : null },
    { key: "pipeline", label: "Pipeline", count: count.pipeline, panel: data ? <Pipeline roles={approved} contacts={data.contacts} drafts={data.drafts} /> : null },
    { key: "companies", label: "Companies", count: count.companies, panel: data ? <Companies companies={data.companies} contacts={data.contacts} roles={data.roles} /> : null },
    { key: "runs", label: "Runs", count: null, panel: data ? <Runs runs={data.runs} /> : null },
    { key: "saved", label: "Saved", count: null, panel: <><JobPasteBar /><SavedList jobs={jobs} /></> },
  ];

  return (
    <>
      <div className="watch-head">
        <PageHeader title="Jobs" lede="Find roles, approve the good ones, reach the right people. Runs happen on your laptop; drafts land in Gmail." />
        <div className="row">
          <Link className="link ext-link" href="/jobs/cold-email?filter=linked">Outreach</Link>
          <JobsSettings resume={resume} />
        </div>
      </div>
      {!data && <p className="error" role="alert">Could not load the pipeline. Apply migration 0017, then refresh.</p>}
      <JobsTabs initial={tab} tabs={panels} />
    </>
  );
}
