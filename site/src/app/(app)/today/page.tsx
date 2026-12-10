import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { BuildNowButton } from "@/components/today/build-now";
import { LongDue } from "@/components/today/long-due";
import { NeedsList } from "@/components/today/needs-list";
import { SectionHeading } from "@/components/ui/section-heading";
import { buildNeeds, readNeedsRaw } from "@/lib/today/needs";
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
  const [needs, health, brief, history, reqs, fetches, tracker, loops, projects, entries, design, cal] = await Promise.all([
    day < today ? Promise.resolve(null) : readNeedsRaw(db, now).then(buildNeeds).catch(() => null),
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

  const section = (items: BriefSection["items"]) => (
    <ul className="side-list">
      {items.map((i, n) => (
        <li key={n} data-tone={i.tone}>{i.url ? (i.url.startsWith("/") ? <Link className="link" href={i.url}>{i.text}</Link> : <a className="link" href={i.url} target="_blank" rel="noopener noreferrer">{i.text}</a>) : i.text}</li>
      ))}
    </ul>
  );
  const byPage = !isPast && isCurrentShape(sections) ? sections[1] : null;

  return (
    <>
      <PageHeader
        crumbs={isPast ? [{ label: "Today", href: "/today" }, { label: dayTitle(day) }] : undefined}
        title="Today"
        lede={isPast ? `Brief for ${dayTitle(day)}` : dayTitle(today)}
        actions={
          <details className="thist">
            <summary className="btn secondary">History</summary>
            <ul>
              {past.length === 0 ? <li className="hint">No past briefs.</li> : past.map((h) => (
                <li key={h.day as string}><Link className="link" href={`/today?brief=${h.day}`}>{dayTitle(h.day as string)}</Link></li>
              ))}
            </ul>
          </details>
        }
        primary={isPast ? undefined : <BuildNowButton />}
      />
      <div className="layout-side">
        <div className="layout-main sections">
          {isPast ? (
            !brief.data ? (
              <p className="empty">No brief that day.</p>
            ) : !isCurrentShape(sections) ? (
              <p className="empty">This day was saved in an older layout, so it is not shown here.</p>
            ) : (
              sections.map((s) => (
                <section key={s.id}>
                  <SectionHeading title={s.title} />
                  {s.items.length === 0 ? <p className="hint">{s.empty}</p> : section(s.items)}
                </section>
              ))
            )
          ) : (
            <section aria-labelledby="needs-h">
              <SectionHeading id="needs-h" title="Needs you" count={needs ? needs.items.length + needs.more : undefined} />
              {!needs ? (
                <p className="error" role="alert">Could not load what needs you. Reload to try again.</p>
              ) : needs.items.length === 0 ? (
                <p className="empty">Nothing needs you right now.</p>
              ) : (
                <NeedsList items={needs.items} />
              )}
              {needs && needs.more > 0 && <p className="hint"><Link className="link" href={needs.moreHref}>and {needs.more} more</Link></p>}
            </section>
          )}
        </div>
        <aside className="side">
          <section className="pane" aria-labelledby="tc-h">
            <SectionHeading id="tc-h" title="Calendar" />
            {events.length === 0 ? <p className="hint">Nothing dated in the next 7 days.</p> : (
              <ul className="side-list">
                {events.map((e, n) => <li key={n}><span className="mono hint">{dayTitle(e.remind_on)}</span> {e.title}</li>)}
              </ul>
            )}
          </section>
          <section className="pane" aria-labelledby="tr-h">
            <SectionHeading id="tr-h" title="Overnight runs" />
            <ul className="side-list trun">
              {runs.map((r) => (
                <li key={r.key} data-state={r.state}>
                  <span className="mono hint">{r.at ? clock(r.at) : "—"}</span>
                  <span><span className="trun-dot" aria-hidden />{r.label}: {r.result}{r.href && <> · <Link className="link" href={r.href}>details</Link></>}</span>
                </li>
              ))}
            </ul>
            <ul className="side-list" aria-label="System health">
              {health.map((h) => (
                <li key={h.id} className="health" data-ok={h.ok}>{h.label}: {h.detail}{h.cta && <> · <Link className="link" href={h.cta.href}>{h.cta.label}</Link></>}</li>
              ))}
            </ul>
          </section>
          {byPage && (
            <section className="pane" aria-labelledby="bp-h">
              <SectionHeading id="bp-h" title={byPage.title}>{brief.data && <span className="hint">written {clock(brief.data.built_at as string)}</span>}</SectionHeading>
              {byPage.items.length === 0 ? <p className="hint">{byPage.empty}</p> : section(byPage.items)}
            </section>
          )}
          <LongDue items={due} extra={extra} />
        </aside>
      </div>
    </>
  );
}
