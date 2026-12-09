import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { BuildNowButton } from "@/components/today/build-now";
import { LongDue } from "@/components/today/long-due";
import { istDay, type BriefSection } from "@/lib/brief";
import { dayTitle, addDays } from "@/lib/calendar";
import { currentHealth } from "@/lib/design-health";
import { serverClient } from "@/lib/supabase";
import { readHealth } from "@/lib/today/health";
import { DAY_MS, longDue, type DueEntry, type DueLoop, type DueProject } from "@/lib/today/morning";
import { buildRuns, clock, type RunReq } from "@/lib/today/runs";

export const metadata: Metadata = { title: "Today" };
export const dynamic = "force-dynamic";

/** The v5 brief: exactly Needs you and By page. Older stored briefs had other sections and are not drawn. */
const isCurrentShape = (s: BriefSection[]) => s.length === 2 && s[0]?.id === "needs" && s[1]?.id === "pages";
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function Page({ searchParams }: { searchParams: Promise<{ brief?: string }> }) {
  const sp = await searchParams;
  const now = new Date();
  const today = istDay(now);
  const day = sp.brief && DAY_RE.test(sp.brief) ? sp.brief : today;
  const db = await serverClient();
  const since = new Date(now.getTime() - DAY_MS).toISOString();
  const [health, brief, history, reqs, fetches, tracker, loops, projects, entries, design, cal] = await Promise.all([
    readHealth(db, now).catch(() => []),
    db.from("briefs").select("day,built_at,sections").eq("day", day).maybeSingle(),
    db.from("briefs").select("day").order("day", { ascending: false }).limit(15),
    db.from("run_requests").select("kind,status,created_at,finished_at,log").gte("created_at", since).order("created_at", { ascending: false }).limit(100),
    db.from("source_runs").select("seen,shortlisted,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(100),
    db.from("outreach_emails").select("updated_at").order("updated_at", { ascending: false }).limit(1),
    db.from("loops").select("id,title,project_label,status,remind_on,last_session_at,updated_at,snoozed_until,chat_url").neq("status", "closed").limit(500),
    db.from("projects").select("id,name,slug,archived_at,idea_snoozed_until,issues").is("archived_at", null),
    db.from("project_entries").select("id,project_id,text,created_at,ticketed_at,done_at,issues").is("done_at", null).lt("created_at", new Date(now.getTime() - 7 * DAY_MS).toISOString()).limit(1000),
    currentHealth(db).catch(() => ({ ranAt: null, issues: [] })),
    db.from("loops").select("title,remind_on").neq("status", "closed").gte("remind_on", today).lte("remind_on", addDays(today, 7)).order("remind_on").limit(20),
  ]);
  const fetchRows = (fetches.data ?? []) as { seen: number; shortlisted: number; created_at: string }[];
  const fetched = fetchRows.length ? { at: fetchRows[0].created_at, seen: fetchRows.reduce((s, r) => s + r.seen, 0), kept: fetchRows.reduce((s, r) => s + r.shortlisted, 0) } : null;
  const runs = buildRuns((reqs.data ?? []) as RunReq[], fetched, (tracker.data?.[0] as { updated_at?: string } | undefined)?.updated_at ?? null, now);
  const due = longDue((loops.data ?? []) as DueLoop[], (projects.data ?? []) as DueProject[], (entries.data ?? []) as DueEntry[], now);
  const sections = ((brief.data?.sections ?? []) as BriefSection[]);
  const isPast = day < today;
  const past = (history.data ?? []).filter((h) => h.day !== today);
  const extra = design.issues.length ? [{ text: `${design.issues.length} design ${design.issues.length === 1 ? "card has" : "cards have"} library issues`, href: "/design" }] : [];
  const events = (cal.data ?? []) as { title: string; remind_on: string }[];

  return (
    <>
      <PageHeader title="Today" lede={dayTitle(today)} />
      <section className="thealth" aria-label="System health">
        {health.map((h) => (
          <div key={h.id} className="thealth-card" data-ok={h.ok}>
            <p className="thealth-name"><span className="cc-dot" aria-hidden />{h.label}</p>
            <p className="thealth-detail">{h.detail}{h.cta && <> · <Link className="link" href={h.cta.href}>{h.cta.label}</Link></>}</p>
          </div>
        ))}
      </section>
      <div className="tgrid">
        <section className="tbrief" aria-labelledby="tb-h" data-past={isPast}>
          <div className="tbrief-head">
            <h2 id="tb-h" className="tsec">Brief{isPast && <span className="chip today-past">{dayTitle(day)}</span>}</h2>
            {brief.data && <span className="hint">written {clock(brief.data.built_at as string)}</span>}
            {!isPast && <BuildNowButton />}
            {isPast && <Link className="link" href="/today">Back to today</Link>}
            <details className="thist">
              <summary className="btn secondary bar-btn">History</summary>
              <ul>
                {past.length === 0 ? <li className="hint">No past briefs.</li> : past.map((h) => (
                  <li key={h.day as string}><Link className="link" href={`/today?brief=${h.day}`}>{dayTitle(h.day as string)}</Link></li>
                ))}
              </ul>
            </details>
          </div>
          {!brief.data ? (
            <p className="hint">{day === today ? "Not built yet. It builds at 6:00 am after the morning batch, or press Build now." : "No brief that day."}</p>
          ) : !isCurrentShape(sections) ? (
            <p className="hint">This day was saved in an older layout, so it is not shown here. Today&apos;s brief and every new day use the Needs you and By page layout.</p>
          ) : (
            sections.map((s) => (
              <div key={s.id} className="tbrief-sec">
                <h3 className="tneeds" data-id={s.id}>{s.title}{s.id === "needs" ? ` · ${s.items.filter((i) => !i.text.startsWith("and ")).length}` : ""}</h3>
                {s.items.length === 0 ? <p className="hint">{s.empty}</p> : (
                  <ul className="brief-items tlist">
                    {s.items.map((i, n) => (
                      <li key={n} data-tone={i.tone}>{i.url ? (i.url.startsWith("/") ? <Link className="link" href={i.url}>{i.text}</Link> : <a className="link" href={i.url} target="_blank" rel="noopener noreferrer">{i.text}</a>) : i.text}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </section>
        <div className="tside">
          <section className="tbox" aria-labelledby="tr-h">
            <h2 id="tr-h" className="tsec">Overnight runs</h2>
            <p className="hint">What ran, when, and whether it worked.</p>
            <ul className="trun">
              {runs.map((r) => (
                <li key={r.key} data-state={r.state}>
                  <span className="mono hint">{r.at ? clock(r.at) : "—"}</span>
                  <span><span className="trun-dot" aria-hidden />{r.label}: {r.result}{r.href && <> · <Link className="link" href={r.href}>details</Link></>}</span>
                </li>
              ))}
            </ul>
          </section>
          <LongDue items={due} extra={extra} />
          <section className="tbox" aria-labelledby="tc-h">
            <h2 id="tc-h" className="tsec">Calendar</h2>
            {events.length === 0 ? <p className="hint">Nothing dated in the next 7 days.</p> : (
              <ul className="tlist">
                {events.map((e, n) => <li key={n}><span className="mono hint">{dayTitle(e.remind_on)}</span> {e.title}</li>)}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

