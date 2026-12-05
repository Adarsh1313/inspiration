import { runCutshort, runJobSpy } from "./trials";
import type { RawJob } from "./types";

/** The trial sources as one list for the orchestrator. JobSpy rows are split by site so each gets its own funnel line. */
export async function trialSources(log: (s: string) => void): Promise<{ source: string; jobs: RawJob[]; note?: string }[]> {
  const spy = runJobSpy(log);
  const out: { source: string; jobs: RawJob[]; note?: string }[] = [];
  for (const site of ["linkedin", "naukri"]) out.push({ source: site, jobs: spy.filter((j) => j.source === site), note: "jobspy trial, no proxies" });
  const c = await runCutshort(log);
  out.push({ source: "cutshort", jobs: c.jobs, note: c.note });
  return out;
}
