import Link from "next/link";
import type { Issue, IssueKind } from "@hub/capture";
import { formatDate } from "@/lib/format";

const LABEL: Record<IssueKind, string> = {
  "dead-link": "Dead link",
  "missing-poster": "No poster",
  "missing-clip": "No clip",
  "not-enriched": "Not enriched",
  "needs-review": "Needs review",
};

/** "n issues" from the latest design:health run, opening a list that links to each card. */
export function HealthChip({ issues, ranAt }: { issues: Issue[]; ranAt: string | null }) {
  if (!ranAt && issues.length === 0) return null;
  return (
    <details className="health">
      <summary className="chip chip-btn chip-idle health-chip" data-clean={issues.length === 0}>
        <span className="mono">{issues.length}</span> {issues.length === 1 ? "issue" : "issues"}
      </summary>
      <div className="health-panel">
        <p className="hint">Last full check {formatDate(ranAt) ?? "never"}. Run <code className="mono">pnpm design:health</code> to refresh.</p>
        {issues.length === 0 ? (
          <p className="hint">Every card looks healthy.</p>
        ) : (
          <ul className="health-list">
            {issues.map((i) => (
              <li key={`${i.slug}-${i.kind}`}>
                <Link className="link" href={`/r/${i.slug}`}>{i.slug}</Link>
                <span className="health-kind">{LABEL[i.kind]}</span>
                <span className="health-detail">{i.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
