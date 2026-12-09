// Pure: the Sources panel in the Jobs settings drawer, from the source_runs rows of recent fetch runs.
export type SourceRun = { source: string; seen: number; opened: number; blocked: number; has_date: number; has_experience: number; passed: number; shortlisted: number; note: string; created_at: string };
export type SourceLine = SourceRun & { runs: number; zeroRuns: number };

/** Latest row per source, plus how many of its last three runs passed nothing (a hint to drop it). */
export function latestPerSource(rows: SourceRun[]): SourceLine[] {
  const by = new Map<string, SourceRun[]>();
  for (const r of [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))) by.set(r.source, [...(by.get(r.source) ?? []), r]);
  return [...by.values()].map((list) => {
    const last3 = list.slice(0, 3);
    return { ...list[0], runs: list.length, zeroRuns: last3.filter((r) => r.passed === 0).length };
  });
}

export const isOff = (s: Pick<SourceRun, "note">) => /^Off/.test(s.note);
export const sourceLine = (s: SourceLine) => isOff(s) ? s.note : `${s.passed} kept / ${s.seen} seen${s.blocked ? ` · ${s.blocked} blocked` : ""}${s.seen ? ` · ${s.has_date} dated` : ""}`;
export const dropHint = (s: SourceLine) => !isOff(s) && s.runs >= 3 && s.zeroRuns === 3;
