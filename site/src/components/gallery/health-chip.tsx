import Link from "next/link";
import type { Issue } from "@hub/capture";
import { HealthFix } from "@/components/gallery/health-fix";
import { fixableSlugs, groupIssues } from "@/lib/design-health";
import { formatDate } from "@/lib/format";

/** "n issues" from the latest design:health run: each type says what is wrong and how it gets fixed. */
export function HealthChip({ issues, ranAt }: { issues: Issue[]; ranAt: string | null }) {
  if (!ranAt && issues.length === 0) return null;
  const groups = groupIssues(issues);
  return (
    <details className="health">
      <summary className="chip chip-btn chip-idle health-chip" data-clean={issues.length === 0}>
        <span className="mono">{issues.length}</span> {issues.length === 1 ? "issue" : "issues"}
      </summary>
      <div className="health-panel">
        <p className="hint">Last full check {formatDate(ranAt) ?? "never"}. Run <code className="mono">pnpm design:health</code> to refresh.</p>
        {groups.length === 0 ? (
          <p className="hint">Every card looks healthy.</p>
        ) : (
          groups.map((g) => (
            <section key={g.kind} className="health-group">
              <div className="health-group-head">
                <h3 className="health-group-title">{g.label} <span className="mono">{g.issues.length}</span></h3>
                {g.fix === "claude" && <HealthFix slugs={fixableSlugs(g.issues)} label={g.issues.length > 10 ? "Fix 10 with Claude" : "Fix with Claude"} />}
              </div>
              <p className="hint">{g.what} {g.how}</p>
              <ul className="health-list">
                {g.issues.map((i) => (
                  <li key={`${i.slug}-${i.kind}`}>
                    <Link className="link" href={`/r/${i.slug}`}>{i.slug}</Link>
                    <span className="health-detail">{i.detail}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </details>
  );
}
