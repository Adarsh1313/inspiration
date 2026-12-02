"use client";

import { useState } from "react";
import { JobCard } from "@/components/jobs/job-card";
import { JOB_STATUSES, JOB_STATUS_LABEL, countByStatus, type JobRow, type JobStatus } from "@/lib/jobs";

/** Saved postings with a client-side status filter. */
export function SavedList({ jobs }: { jobs: JobRow[] | null }) {
  const [status, setStatus] = useState<JobStatus | undefined>();
  const chip = (on: boolean) => (on ? "chip chip-btn" : "chip chip-btn chip-idle");
  if (!jobs) return <p className="error" role="alert">Could not load your postings. If this is the first run, apply migration 0008 in Supabase, then refresh.</p>;
  const counts = countByStatus(jobs);
  const shown = jobs.filter((j) => !status || j.status === status);
  return (
    <>
      <div className="filters" role="group" aria-label="Status">
        <div className="filter-row">
          <button type="button" className={chip(!status)} aria-pressed={!status} onClick={() => setStatus(undefined)}>All · {jobs.length}</button>
          {JOB_STATUSES.map((s) => (
            <button key={s} type="button" className={chip(status === s)} aria-pressed={status === s} onClick={() => setStatus(s)}>
              {JOB_STATUS_LABEL[s]} · {counts[s]}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 && <div className="placeholder">{status ? `Nothing marked ${JOB_STATUS_LABEL[status].toLowerCase()}.` : "No postings yet. Paste a link above."}</div>}
      {shown.length > 0 && (
        <ul className="jobs" aria-label="Saved postings">
          {shown.map((j) => <JobCard key={j.id} job={j} />)}
        </ul>
      )}
    </>
  );
}
