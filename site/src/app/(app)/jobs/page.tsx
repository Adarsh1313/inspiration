import { PageTools } from "@/components/page-tools";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CumFunnel } from "@/components/jobs/funnel-view";
import { LinkPaste } from "@/components/jobs/link-paste";
import { logoDomain } from "@/lib/jobs/logo-domain";
import { NewBoard } from "@/components/jobs/new-board";
import { HistoryList, type HistoryItem } from "@/components/jobs/history-list";
import { PipelineBoard, type PipelineRow } from "@/components/jobs/pipeline-board";
import { RowActions } from "@/components/jobs/row-actions";
import { Suggestion } from "@/components/jobs/suggestion";
import { openSuggestion } from "@/lib/reply-suggest";
import { SettingsDrawer } from "@/components/jobs/settings-drawer";
import { PageHeader } from "@/components/page-header";
import { resolveExperience } from "@/lib/jobs/experience";
import { cumulativeFunnel, parseWindow } from "@/lib/jobs/funnel";
import { newTabSections, staleUndecided } from "@/lib/jobs/new-tab";
import { pickPeople, pipelineStatus, rowSteps, type Candidate } from "@/lib/jobs/people";
import { ROLE_COLUMNS, readCumulative, readHome, readUnchecked, type Role } from "@/lib/jobs/store";
import { companyKey } from "@/lib/jobs/pipeline";
import { companyFromDomain, gmailUrl, type Outreach } from "@/lib/outreach";
import { HISTORY_FILTERS, HISTORY_SINCE, historyRows, type HistoryFilter } from "@/lib/outreach-import";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Jobs" };
export const dynamic = "force-dynamic";

const TABS = [["new", "New"], ["pipeline", "Pipeline"], ["history", "History"], ["filter", "To be filtered"]] as const;
type Tab = (typeof TABS)[number][0];
/** Old ?tab= values from earlier layouts. */
const OLD_TABS: Record<string, string> = { inbox: "/jobs?tab=new", companies: "/jobs/companies", saved: "/jobs/saved", runs: "/jobs?settings=1" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (typeof sp.tab === "string" && OLD_TABS[sp.tab]) redirect(OLD_TABS[sp.tab]);
  if (sp.status) redirect("/jobs/saved");
  const tab: Tab = TABS.some(([t]) => t === sp.tab) ? (sp.tab as Tab) : "new";
  const window = parseWindow(sp.window);
  const now = new Date();
  const q = (t: Tab) => `/jobs?tab=${t}${sp.window ? `&window=${sp.window}` : ""}`;
  const skel = <div className="page-loading" role="status" aria-label="Loading"><div className="skel skel-block" /></div>;

  // The tab strip paints at once; header, funnel and the tab body stream in behind it, so a tab click never waits on a full render.
  return (
    <>
      <Suspense fallback={<div className="watch-head"><PageHeader title="Jobs" lede="Loading…" /></div>}>
        <JobsHead settings={sp.settings === "1"} now={now} />
      </Suspense>
      <div className="jshell-head">
        <nav className="seg" aria-label="Jobs tabs">
          {TABS.map(([t, label]) => (
            <Link key={t} href={q(t)} scroll={false} className="seg-btn" aria-current={tab === t ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <Suspense fallback={null}><Funnel window={window} tab={tab} now={now} /></Suspense>
      </div>
      <Suspense key={`${tab}|${sp.hf ?? ""}|${sp.senior ?? ""}`} fallback={skel}>
        {tab === "new" && <NewTab showSenior={sp.senior === "1"} now={now} />}
        {tab === "pipeline" && <PipelineTab now={now} />}
        {tab === "history" && <HistoryTab filter={HISTORY_FILTERS.find(([f]) => f === sp.hf)?.[0] ?? "all"} now={now} window={typeof sp.window === "string" ? sp.window : null} />}
        {tab === "filter" && <FilterTab />}
      </Suspense>
      <LinkPaste />
      <PageTools area="jobs" />
    </>
  );
}

async function JobsHead({ settings, now }: { settings: boolean; now: Date }) {
  const supabase = await serverClient();
  const [home, resumeRow] = await Promise.all([
    readHome(supabase, now).catch(() => null),
    supabase.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
  ]);
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const last = home?.lastRunAt ? new Date(home.lastRunAt).toLocaleString("en-IN", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "never";
  return (
    <div className="watch-head">
      <PageHeader title="Jobs" lede={`Last run ${last}. Start outreach is the only yes; people, teardown and drafts follow on their own.`} />
      <SettingsDrawer page="jobs" resume={resume} runs={home?.runs ?? []} sources={home?.sources ?? []} openOnLoad={settings} />
    </div>
  );
}

async function Funnel({ window, tab, now }: { window: ReturnType<typeof parseWindow>; tab: Tab; now: Date }) {
  const cum = await readCumulative(await serverClient()).catch(() => null);
  return cum ? <CumFunnel steps={cumulativeFunnel(cum, window, now)} window={window} tab={tab} /> : null;
}

/** Roles found before 25 Nov, parked for a manual check: bring back what is still open, delete the rest. */
async function FilterTab() {
  const supabase = await serverClient();
  const { data, error } = await supabase.from("job_postings").select("id,company,role,source_url,stage,parked,found_at").not("parked", "is", null).order("found_at", { ascending: false }).limit(500);
  if (error) return <p className="error" role="alert">Could not load roles to filter.</p>;
  const rows = data ?? [];
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const section = (key: "new" | "pipeline", title: string, hint: string) => {
    const list = rows.filter((r) => r.parked === key);
    return (
      <section className="filter-sec">
        <h2 className="filter-h">{title} <span className="mono jmuted">{list.length}</span></h2>
        <p className="hint">{hint}</p>
        {list.length === 0 ? <div className="placeholder">Nothing left here.</div> : (
          <ul className="plist">
            {list.map((r) => (
              <li key={r.id} className="prow">
                <div className="prow-sum">
                  <span className="prow-title"><strong>{r.role}</strong>{r.company ? <span className="jmuted"> · {r.company}</span> : null} <span className="mono jmuted">· {day(r.found_at)}{key === "pipeline" ? ` · ${r.stage}` : ""}</span></span>
                  <span className="hrow-links">
                    {r.source_url && <a className="link" href={r.source_url} target="_blank" rel="noopener noreferrer">Posting</a>}
                    <RowActions id={r.id} acts={["unpark", "delete"]} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };
  return (
    <>
      {section("new", "New", "Found before 25 Nov and never started. Bring back the ones still open; they return to New.")}
      {section("pipeline", "Pipeline", "Outreach started before 25 Nov. Bring back to track it in Pipeline again.")}
    </>
  );
}

async function NewTab({ showSenior, now }: { showSenior: boolean; now: Date }) {
  const supabase = await serverClient();
  const skippedSince = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [undecided, skipped, links, companies] = await Promise.all([
    supabase.from("job_postings").select(ROLE_COLUMNS).eq("triage", "new").is("parked", null).order("found_at", { ascending: false }).limit(500),
    supabase.from("job_postings").select(ROLE_COLUMNS).eq("triage", "no").is("parked", null).gte("skipped_at", skippedSince).order("skipped_at", { ascending: false }).limit(200),
    readUnchecked(supabase).catch(() => []),
    supabase.from("companies").select("id,domain,site"),
  ]);
  if (undecided.error) return <p className="error" role="alert">Could not load roles: {undecided.error.message}</p>;
  const roles = [...((undecided.data ?? []) as Role[]).map(withExperience), ...((skipped.data ?? []) as Role[])].map((r) => ({ ...r, skipped_at: r.skipped_at ?? null }));
  const domains = Object.fromEntries((companies.data ?? []).flatMap((c) => { const d = logoDomain(c as { domain: string | null; site: string | null }); return d ? [[c.id as string, d]] : []; }));
  return <NewBoard sections={newTabSections(roles, now, { senior: showSenior })} links={links} domains={domains} now={now.toISOString()} staleCount={staleUndecided(roles, now).length} showSenior={showSenior} />;
}

async function PipelineTab({ now }: { now: Date }) {
  const supabase = await serverClient();
  const [roles, companies, contacts, drafts, mail, run] = await Promise.all([
    supabase.from("job_postings").select("id,company_id,company,role,source_url,stage,reject_reason,outreach_started_at,found_at").eq("triage", "yes").is("parked", null).order("outreach_started_at", { ascending: false, nullsFirst: false }).limit(300),
    supabase.from("companies").select("id,domain,site,teardown_at"),
    supabase.from("contacts").select("id,company_id,name,title,email,person_role,reached_out"),
    supabase.from("drafts").select("job_id,contact_id,status,teardown,gmail_url,created_at"),
    supabase.from("outreach_emails").select("*").not("job_id", "is", null),
    supabase.from("run_requests").select("status,created_at").eq("kind", "after-yes").order("created_at", { ascending: false }).limit(1),
  ]);
  if (roles.error) return <p className="error" role="alert">Could not load the pipeline.</p>;
  const list = (roles.data ?? []).filter((r) => r.stage !== "closed" || r.reject_reason === "rejected");
  if (!list.length) return <div className="placeholder">Nothing in the pipeline. Start outreach on a role in New.</div>;
  const co = new Map((companies.data ?? []).map((c) => [c.id as string, c]));
  const last = run.data?.[0];
  const runState = !last ? null : ["queued", "running", "waiting-limit"].includes(last.status) ? ("active" as const) : ("finished" as const);
  const rows: PipelineRow[] = list.map((r) => {
    // Shown people ignore "reached out": once drafted or sent they still belong to this row.
    const pool = ((contacts.data ?? []) as (Candidate & { company_id: string })[]).filter((c) => c.company_id === r.company_id).map((c) => ({ ...c, reached_out: false }));
    const people = pickPeople(pool, r.role);
    const jobDrafts = (drafts.data ?? []).filter((d) => d.job_id === r.id);
    const emails = ((mail.data ?? []) as Outreach[]).filter((e) => e.job_id === r.id);
    const sent = emails.length > 0 || jobDrafts.some((d) => d.status === "sent");
    const c = r.company_id ? co.get(r.company_id) : undefined;
    // A run that finished before this role was started says nothing about it.
    const rs = runState === "finished" && last && r.outreach_started_at && last.created_at < r.outreach_started_at ? null : runState;
    return {
      id: r.id,
      role: r.role,
      company: r.company ?? "",
      companyId: r.company_id,
      domain: logoDomain(c as { domain: string | null; site: string | null } | undefined),
      posting: r.source_url,
      gmail: emails[0] ? gmailUrl(emails[0]) : (jobDrafts.find((d) => d.gmail_url)?.gmail_url ?? null),
      hasTeardown: !!c?.teardown_at,
      steps: rowSteps({ picked: people, hasTeardown: !!c?.teardown_at, drafts: jobDrafts.length, sent, run: rs }),
      status: pipelineStatus(r, emails, now),
      suggestion: (() => {
        const e = emails.find((x) => openSuggestion(x));
        return e ? <Suggestion id={e.id} suggestion={openSuggestion(e)!} reason={e.reply_suggestion_reason ?? null} /> : null;
      })(),
      people: people.map((p) => {
        const d = jobDrafts.find((x) => x.contact_id === p.id);
        return { id: p.id, name: p.name, title: p.title, email: p.email, tier: p.tier, draft: d ? { status: d.status, teardown: !!d.teardown, gmail_url: d.gmail_url } : null };
      }),
    };
  });
  return <PipelineBoard rows={rows} />;
}

async function HistoryTab({ filter, now, window }: { filter: HistoryFilter; now: Date; window: string | null }) {
  const supabase = await serverClient();
  const [mail, roles, companies] = await Promise.all([
    supabase.from("outreach_emails").select("*").gte("sent_at", HISTORY_SINCE).order("sent_at", { ascending: false }).limit(1000),
    supabase.from("job_postings").select("id,role,company_id,source_url,stage,reject_reason").not("outreach_started_at", "is", null),
    supabase.from("companies").select("id,name,domain,site,teardown_at"),
  ]);
  if (mail.error) return <p className="error" role="alert">Could not load history.</p>;
  const jobs = new Map((roles.data ?? []).map((r) => [r.id as string, r]));
  const byName = new Map((companies.data ?? []).map((c) => [companyKey(c.name as string), c]));
  const byId = new Map((companies.data ?? []).map((c) => [c.id as string, c]));
  const list = historyRows((mail.data ?? []) as Outreach[], jobs, filter, now);
  const items: HistoryItem[] = list.map((e) => {
    const j = e.job_id ? jobs.get(e.job_id) : undefined;
    const c = (j?.company_id ? byId.get(j.company_id) : undefined) ?? (e.company ? byName.get(companyKey(e.company)) : undefined);
    return {
      e,
      role: j?.role ?? null,
      domain: logoDomain(c as { domain: string | null; site: string | null } | undefined) ?? (companyFromDomain(e.recipient) ? (e.recipient.split("@")[1] ?? null) : null),
      posting: j?.source_url ?? null,
      teardownCompanyId: c?.teardown_at ? (c.id as string) : null,
      outcome: j?.stage === "interview" ? "interview" : j?.stage === "closed" && j.reject_reason === "rejected" ? "rejected" : null,
    };
  });
  const href = (f: HistoryFilter) => `/jobs?tab=history${f === "all" ? "" : `&hf=${f}`}${window ? `&window=${window}` : ""}`;
  return (
    <>
      <div className="filter-row" role="group" aria-label="Filter">
        {HISTORY_FILTERS.map(([f, label]) => (
          <Link key={f} href={href(f)} scroll={false} className={`chip chip-btn${f === filter ? "" : " chip-idle"}`} aria-current={f === filter ? "true" : undefined}>{label}</Link>
        ))}
        <span className="hint filter-end">Every cold email sent from Gmail since 7 Dec · {list.length}</span>
      </div>
      {items.length === 0 ? <div className="placeholder">{filter === "all" ? "Nothing yet. Re-import Gmail from Cold email to pull in mail sent since 7 Dec." : "Nothing here."}</div> : <HistoryList items={items} now={now} />}
    </>
  );
}

/** Roles saved before experience was resolved get it worked out on read (nothing is written). */
function withExperience(r: Role): Role {
  if (r.exp_bucket) return r;
  const e = resolveExperience({ title: r.role, boardField: r.years_asked, jd: r.jd_text });
  return { ...r, years_min: e.min, years_max: e.max, exp_evidence: e.evidence, exp_source: e.source, exp_bucket: e.bucket };
}
