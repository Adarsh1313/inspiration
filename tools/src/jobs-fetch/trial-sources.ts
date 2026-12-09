import type { RawJob } from "./types";

/** LinkedIn, Naukri (jobspy, no proxies: always 0) and Cutshort (no listings in the page data) are switched off.
 *  They are listed as "Off" so Settings says so instead of a silent 0. The code in trials.ts stays for when they are fixed. */
export async function trialSources(_log: (s: string) => void): Promise<{ source: string; jobs: RawJob[]; note?: string }[]> {
  return [
    { source: "linkedin", jobs: [], note: "Off: jobspy gets blocked without proxies" },
    { source: "naukri", jobs: [], note: "Off: jobspy gets blocked without proxies" },
    { source: "cutshort", jobs: [], note: "Off: the page has no listings to read" },
  ];
}
