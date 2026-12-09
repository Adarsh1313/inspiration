import type { Metadata } from "next";
import Link from "next/link";
import { GeneralList, OutreachTable } from "@/components/jobs/outreach-table";
import { SettingsDrawer } from "@/components/jobs/settings-drawer";
import { PageHeader } from "@/components/page-header";
import { PageTools } from "@/components/page-tools";
import { BUCKET_TABS, bucketOutreach, byKind, type BucketKey, type Outreach } from "@/lib/outreach";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Cold email" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string; bucket?: string }> }) {
  const sp = await searchParams;
  const kind = sp.kind === "general" ? "general" : "job";
  const bucket = BUCKET_TABS.find(([k]) => k === sp.bucket)?.[0] ?? null;
  const supabase = await serverClient();
  const [{ data, error }, roles, resumeRow] = await Promise.all([
    supabase.from("outreach_emails").select("*").order("sent_at", { ascending: false }).limit(500),
    supabase.from("job_postings").select("id,company,role"),
    supabase.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
  ]);
  const all = (data ?? []) as Outreach[];
  const now = new Date();
  const roleOf = new Map((roles.data ?? []).map((r) => [r.id as string, `${r.company} · ${r.role}`]));
  const jobs = byKind(all, "job");
  const general = byKind(all, "general");
  const b = bucketOutreach(jobs, now);
  const live = jobs.filter((e) => !e.archived_at);
  const rows: Outreach[] = bucket ? b[bucket] : [...b.nudgeNow, ...b.replied, ...b.notOpened, ...b.waiting, ...b.quiet];
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const href = (o: { kind?: string; bucket?: BucketKey | null }) => {
    const q = new URLSearchParams();
    if ((o.kind ?? kind) === "general") q.set("kind", "general");
    if (o.bucket) q.set("bucket", o.bucket);
    const s = q.toString();
    return `/jobs/cold-email${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <div className="watch-head">
        <PageHeader title="Cold email" lede={`${live.length} sent · ${b.replied.length} replied · ${b.nudgeNow.length} to nudge. The hub only saves Gmail drafts; you send.`} />
        <SettingsDrawer page="cold-email" resume={resume} />
      </div>
      {error && <p className="error" role="alert">Could not load outreach.</p>}
      <nav className="seg" aria-label="Kind">
        <Link replace scroll={false} href={href({ kind: "job", bucket: null })} className="seg-btn" aria-current={kind === "job" ? "page" : undefined}>Jobs <span className="mono">{live.length}</span></Link>
        <Link replace scroll={false} href={href({ kind: "general", bucket: null })} className="seg-btn" aria-current={kind === "general" ? "page" : undefined}>General <span className="mono">{general.length}</span></Link>
      </nav>
      {kind === "general" ? (
        general.length === 0 ? <div className="placeholder">No general emails yet.</div> : <GeneralList rows={general} />
      ) : all.length === 0 ? (
        <div className="placeholder">Nothing synced yet. In the email-tracker&apos;s options, add the hub URL and an agent token with the cold-email scope (made in this page&apos;s Settings).</div>
      ) : (
        <>
          <nav className="btabs" aria-label="Buckets">
            {BUCKET_TABS.map(([k, label]) => (
              <Link key={k} replace scroll={false} href={href({ bucket: bucket === k ? null : k })} className="btab" aria-current={bucket === k ? "page" : undefined} data-bucket={k}>
                <span className="btab-count mono">{b[k].length}</span>
                <span className="btab-label">{label}</span>
              </Link>
            ))}
          </nav>
          <p className="hint">
            {bucket ? <Link className="link" href={href({ bucket: null })}>Show all live emails</Link> : <>All live emails · {b.waiting.length} waiting{b.bounced.length ? ` · ${b.bounced.length} bounced` : ""}. Pick a bucket to narrow it.</>}
          </p>
          {rows.length === 0 ? <div className="placeholder">Nothing here.</div> : <OutreachTable rows={rows} roleOf={roleOf} now={now} />}
          {!bucket && b.bounced.length > 0 && (
            <details className="jd">
              <summary>Bounced ({b.bounced.length})</summary>
              <OutreachTable rows={b.bounced} roleOf={roleOf} now={now} />
            </details>
          )}
        </>
      )}
      <PageTools area="cold-email" />
    </>
  );
}
