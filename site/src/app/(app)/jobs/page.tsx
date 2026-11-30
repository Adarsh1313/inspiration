import type { Metadata } from "next";
import Link from "next/link";
import { JobCard } from "@/components/jobs/job-card";
import { JobPasteBar } from "@/components/jobs/job-paste-bar";
import { PageHeader } from "@/components/page-header";
import { JOB_STATUSES, JOB_STATUS_LABEL, countByStatus, parseJobFilter } from "@/lib/jobs";
import { readJobs } from "@/lib/jobs-store";
import { serverClient } from "@/lib/supabase";
import { Companies, Inbox, JobsSettings, Pipeline, Runs } from "@/components/jobs/pipeline";
import { readPipeline } from "@/lib/jobs/store";

const TABS = [
  ["inbox", "Inbox"],
  ["pipeline", "Pipeline"],
  ["companies", "Companies"],
  ["runs", "Runs"],
  ["saved", "Saved"],
] as const;
type Tab = (typeof TABS)[number][0];

export const metadata: Metadata = { title: "Jobs" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const tab: Tab = TABS.some(([t]) => t === sp.tab) ? (sp.tab as Tab) : sp.status ? "saved" : "inbox";
  const status = parseJobFilter(typeof sp.status === "string" ? sp.status : undefined);
  const supabase = await serverClient();
  const [jobs, data, resumeRow] = await Promise.all([
    tab === "saved" ? readJobs(supabase).catch(() => null) : Promise.resolve(null),
    readPipeline(supabase).catch(() => null),
    supabase.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
  ]);
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const inbox = data?.roles.filter((r) => r.triage === "new") ?? [];
  const approved = data?.roles.filter((r) => r.triage === "yes" && r.source !== "manual") ?? [];
  const count: Record<Tab, number | null> = { inbox: inbox.length, pipeline: approved.length, companies: data?.companies.length ?? 0, runs: null, saved: null };

  const counts = jobs ? countByStatus(jobs) : null;
  const shown = jobs ? jobs.filter((j) => !status || j.status === status) : [];
  const chip = (on: boolean) => (on ? "chip chip-btn" : "chip chip-btn chip-idle");

  return (
    <>
      <div className="watch-head">
        <PageHeader title="Jobs" lede="Find roles, approve the good ones, reach the right people. Runs happen on your laptop; drafts land in Gmail." />
        <div className="row">
          <Link className="link ext-link" href="/jobs/cold-email?filter=linked">Outreach</Link>
          <JobsSettings resume={resume} />
        </div>
      </div>
      <nav className="filter-row jtabs" aria-label="Jobs views">
        {TABS.map(([t, label]) => (
          <Link key={t} replace scroll={false} href={`/jobs?tab=${t}`} className={chip(tab === t)} aria-current={tab === t ? "page" : undefined}>
            {label}{count[t] !== null ? ` · ${count[t]}` : ""}
          </Link>
        ))}
      </nav>
      {!data && tab !== "saved" && <p className="error" role="alert">Could not load the pipeline. Apply migration 0017, then refresh.</p>}
      {data && tab === "inbox" && <Inbox roles={inbox} />}
      {data && tab === "pipeline" && <Pipeline roles={approved} contacts={data.contacts} drafts={data.drafts} />}
      {data && tab === "companies" && <Companies companies={data.companies} contacts={data.contacts} roles={data.roles} />}
      {data && tab === "runs" && <Runs runs={data.runs} />}
      {tab === "saved" && <JobPasteBar />}

      {tab === "saved" && jobs && counts && (
        <div className="filters" role="group" aria-label="Status">
          <div className="filter-row">
            <Link replace scroll={false} href="/jobs?tab=saved" className={chip(!status)} aria-current={!status ? "true" : undefined}>
              All · {jobs.length}
            </Link>
            {JOB_STATUSES.map((s) => (
              <Link key={s} replace scroll={false} href={`/jobs?tab=saved&status=${s}`} className={chip(status === s)} aria-current={status === s ? "true" : undefined}>
                {JOB_STATUS_LABEL[s]} · {counts[s]}
              </Link>
            ))}
          </div>
        </div>
      )}

      {tab === "saved" && !jobs && <p className="error" role="alert">Could not load your postings. If this is the first run, apply migration 0008 in Supabase, then refresh.</p>}
      {tab === "saved" && jobs && shown.length === 0 && (
        <div className="placeholder">{status ? `Nothing marked ${JOB_STATUS_LABEL[status].toLowerCase()}.` : "No postings yet. Paste a link above."}</div>
      )}
      {shown.length > 0 && (
        <ul className="jobs" aria-label="Saved postings">
          {shown.map((j) => (
            <JobCard key={j.id} job={j} />
          ))}
        </ul>
      )}
    </>
  );
}
