import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { NudgeButton } from "@/components/jobs/nudge-button";
import { formatDate } from "@/lib/format";
import { DEFAULT_OUTREACH_FILTER, OUTREACH_FILTERS, daysWaiting, filterOutreach, needsFollowUp, waitLevel, type Outreach, type OutreachFilter } from "@/lib/outreach";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Cold email" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter: raw } = await searchParams;
  const filter: OutreachFilter = OUTREACH_FILTERS.some(([f]) => f === raw) ? (raw as OutreachFilter) : DEFAULT_OUTREACH_FILTER;
  const supabase = await serverClient();
  const [{ data, error }, roles] = await Promise.all([
    supabase.from("outreach_emails").select("*").order("sent_at", { ascending: false }).limit(500),
    supabase.from("job_postings").select("id,company,role"),
  ]);
  const all = (data ?? []) as Outreach[];
  const now = new Date();
  const shown = filterOutreach(all, filter, now);
  const roleOf = new Map((roles.data ?? []).map((r) => [r.id as string, `${r.company} · ${r.role}`]));
  const chip = (on: boolean) => (on ? "chip chip-btn" : "chip chip-btn chip-idle");

  return (
    <>
      <PageHeader title="Cold email" lede="Emails tied to a role, with opens and replies. Nudge queues a follow-up draft for tonight; nothing is sent for you. Other threads sit under All." />
      {error && <p className="error" role="alert">Could not load outreach. Apply migration 0018, then refresh.</p>}
      <nav className="filter-row jtabs" aria-label="Filter">
        {OUTREACH_FILTERS.map(([f, label]) => (
          <Link key={f} replace scroll={false} href={`/jobs/cold-email?filter=${f}`} className={chip(filter === f)} aria-current={filter === f ? "page" : undefined}>
            {label} · {filterOutreach(all, f, now).length}
          </Link>
        ))}
      </nav>
      {all.length === 0 ? (
        <div className="placeholder">Nothing synced yet. In the email-tracker&apos;s options, add the hub URL and an agent token with the cold-email scope (made on /jobs → Settings).</div>
      ) : shown.length === 0 ? (
        <div className="placeholder">Nothing here.</div>
      ) : (
        <ul className="jlist">
          {shown.map((e) => (
            <li key={e.id} className="jrow jrow-wait" data-wait={e.replied || e.bounced ? "ok" : waitLevel(daysWaiting(e, now))}>
              <div className="jrow-main">
                <p className="jrow-title">
                  <strong>{e.recipient_name || e.recipient}</strong>
                  {e.company && <span className="jmuted">· {e.company}</span>}
                  {e.replied && <span className="chip">Replied</span>}
                  {e.bounced && <span className="chip" data-status="failed">Bounced</span>}
                </p>
                <p className="jrow-note">{e.subject || "(no subject)"}</p>
                <p className="jrow-meta mono">
                  {!e.replied && !e.bounced && <>waiting {daysWaiting(e, now)} d · </>}sent {formatDate(e.sent_at)} · {e.opens} {e.opens === 1 ? "open" : "opens"}
                  {e.last_activity_at ? ` · last ${formatDate(e.last_activity_at)}` : ""}
                </p>
                {e.job_id && roleOf.get(e.job_id) && (
                  <Link className="link jrow-meta" href="/jobs?tab=pipeline">{roleOf.get(e.job_id)}</Link>
                )}
              </div>
              <NudgeButton id={e.id} status={e.nudge_status} due={needsFollowUp(e, 3, now)} replied={e.replied} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
