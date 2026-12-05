import type { Metadata } from "next";
import Link from "next/link";
import { ArchiveButton } from "@/components/jobs/archive-button";
import { NudgeButton } from "@/components/jobs/nudge-button";
import { SettingsDrawer } from "@/components/jobs/settings-drawer";
import { PageHeader } from "@/components/page-header";
import { formatDate } from "@/lib/format";
import { OUTREACH_VIEWS, daysWaiting, needsFollowUp, urgencyColumns, viewOutreach, waitLevel, type Outreach, type OutreachView } from "@/lib/outreach";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Cold email" };
export const dynamic = "force-dynamic";

type Focus = "replied" | "follow-up";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string; focus?: string }> }) {
  const sp = await searchParams;
  const view: OutreachView = OUTREACH_VIEWS.some(([v]) => v === sp.view) ? (sp.view as OutreachView) : "job";
  const focus: Focus | null = sp.focus === "replied" || sp.focus === "follow-up" ? sp.focus : null;
  const supabase = await serverClient();
  const [{ data, error }, roles, resumeRow] = await Promise.all([
    supabase.from("outreach_emails").select("*").order("sent_at", { ascending: false }).limit(500),
    supabase.from("job_postings").select("id,company,role"),
    supabase.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
  ]);
  const all = (data ?? []) as Outreach[];
  const now = new Date();
  const roleOf = new Map((roles.data ?? []).map((r) => [r.id as string, `${r.company} · ${r.role}`]));
  const shown = viewOutreach(all, view);
  const cols = urgencyColumns(shown, now);
  const live = viewOutreach(all, "job");
  const opened = live.filter((e) => e.first_open_at).length;
  const replied = live.filter((e) => e.replied).length;
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const chip = (on: boolean) => (on ? "chip chip-btn" : "chip chip-btn chip-idle");

  const Row = ({ e }: { e: Outreach }) => (
    <li className="jrow jrow-wait" data-wait={e.replied || e.bounced ? "ok" : waitLevel(daysWaiting(e, now))}>
      <div className="jrow-main">
        <p className="jrow-title">
          <strong>{e.recipient_name || e.recipient}</strong>
          {e.company && <span className="jmuted">· {e.company}</span>}
        </p>
        <p className="jrow-note">{e.subject || "(no subject)"}</p>
        <p className="jrow-meta mono">
          {!e.replied && !e.bounced && <>waiting {daysWaiting(e, now)} d · </>}sent {formatDate(e.sent_at)} · {e.opens} {e.opens === 1 ? "open" : "opens"}
        </p>
        {e.job_id && roleOf.get(e.job_id) && <Link className="link jrow-meta" href="/jobs/stage/shortlisted">{roleOf.get(e.job_id)}</Link>}
        <ArchiveButton id={e.id} archived={!!e.archived_at} />
      </div>
      <NudgeButton id={e.id} status={e.nudge_status} due={needsFollowUp(e, 3, now)} replied={e.replied} />
    </li>
  );
  const Column = ({ title, hint, items, hl }: { title: string; hint?: string; items: Outreach[]; hl?: boolean }) => (
    <section className="jcol" data-hl={hl || undefined}>
      <h2 className="jstage-title">{title} <span className="mono">{items.length}</span></h2>
      {hint && <p className="hint">{hint}</p>}
      {items.length === 0 ? <p className="hint">Nothing here.</p> : <ul className="jlist">{items.map((e) => <Row key={e.id} e={e} />)}</ul>}
    </section>
  );

  return (
    <>
      <div className="watch-head">
        <PageHeader title="Cold email" lede={`${live.length} sent · ${live.length ? Math.round((opened / live.length) * 100) : 0}% opened · ${replied} replied. Nudge queues a follow-up draft for tonight; nothing is sent for you.`} />
        <SettingsDrawer page="cold-email" resume={resume} />
      </div>
      {error && <p className="error" role="alert">Could not load outreach. Apply migration 0030, then refresh.</p>}
      <nav className="filter-row jtabs" aria-label="View">
        {OUTREACH_VIEWS.map(([v, label]) => (
          <Link key={v} replace scroll={false} href={`/jobs/cold-email?view=${v}`} className={chip(view === v)} aria-current={view === v ? "page" : undefined}>
            {label} · {viewOutreach(all, v).length}
          </Link>
        ))}
      </nav>
      {all.length === 0 ? (
        <div className="placeholder">Nothing synced yet. In the email-tracker&apos;s options, add the hub URL and an agent token with the cold-email scope (made in this page&apos;s Settings).</div>
      ) : shown.length === 0 ? (
        <div className="placeholder">{view === "archived" ? "Nothing archived." : "Nothing here."}</div>
      ) : view === "archived" ? (
        <ul className="jlist">{shown.map((e) => <Row key={e.id} e={e} />)}</ul>
      ) : (
        <>
          {focus && <p className="hint">Showing only {focus === "replied" ? "replies" : "follow-ups"}. <Link className="link" href={`/jobs/cold-email?view=${view}`}>Show all columns</Link></p>}
          <div className="jcols" data-focus={focus || undefined}>
            {(!focus || focus === "replied") && <Column title="1 · Reply now" hint="They answered. Archive it once handled." items={cols.reply} hl />}
            {(!focus || focus === "follow-up") && <Column title="2 · Follow up" hint="Quiet 3+ days, warm (opened) first." items={cols.follow} />}
            {!focus && <Column title="3 · Waiting" hint="Sent less than 3 days ago. Nothing to do." items={cols.waiting} />}
          </div>
          {!focus && cols.bounced.length > 0 && (
            <details className="jd">
              <summary>Bounced ({cols.bounced.length})</summary>
              <ul className="jlist">{cols.bounced.map((e) => <Row key={e.id} e={e} />)}</ul>
            </details>
          )}
        </>
      )}
    </>
  );
}
