import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { BuildNowButton } from "@/components/today/build-now";
import { DayOverlay } from "@/components/today/day-overlay";
import { LongDue } from "@/components/today/long-due";
import { istDay, type BriefSection } from "@/lib/brief";
import {
  CATEGORIES, CATEGORY_LABEL, STATUS_ORDER, addDays, chipsFor, dayTitle, groupDay, monthGrid, monthTitle, rangeFor, shiftMonth, weekDays,
  type CalEvent, type CalMode, type Category,
} from "@/lib/calendar";
import { formatDate } from "@/lib/format";
import { isSettled } from "@/lib/settled";
import { serverClient } from "@/lib/supabase";
import type { SourceRun } from "@/lib/jobs/sources";
import { DAY_MS, longDue, overnight, runLog, type DueEntry, type DueLoop, type DueProject } from "@/lib/today/morning";

export const metadata: Metadata = { title: "Today" };
export const dynamic = "force-dynamic";

type Params = { view?: string; d?: string; mode?: string; cat?: string; sel?: string; brief?: string };
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CHIPS = 3;

export default async function Page({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const view = sp.view === "actions" ? "actions" : sp.view === "brief" ? "brief" : "morning";
  const today = istDay(new Date());
  const supabase = await serverClient();

  const qs = (patch: Partial<Params>) => {
    const next = { view, d: sp.d, mode: sp.mode, cat: sp.cat, sel: sp.sel, brief: sp.brief, ...patch };
    const p = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    return `/today?${p}`;
  };
  const chip = (on: boolean) => (on ? "chip chip-btn" : "chip chip-btn chip-idle");

  return (
    <>
      <div className="watch-head">
        <PageHeader title="Today" lede="What ran overnight, what is long due, the brief, and a calendar of everything the hub did." />
        <nav className="filter-row" aria-label="View">
          <Link href={qs({ view: "morning", sel: undefined })} className={chip(view === "morning")} aria-current={view === "morning" ? "page" : undefined}>Morning</Link>
          <Link href={qs({ view: "brief", sel: undefined })} className={chip(view === "brief")} aria-current={view === "brief" ? "page" : undefined}>Brief</Link>
          <Link href={qs({ view: "actions" })} className={chip(view === "actions")} aria-current={view === "actions" ? "page" : undefined}>Actions</Link>
        </nav>
      </div>
      {view === "morning" ? <MorningView supabase={supabase} /> : view === "brief" ? <BriefView supabase={supabase} today={today} pick={sp.brief} qs={qs} /> : <ActionsView supabase={supabase} today={today} sp={sp} qs={qs} chip={chip} />}
    </>
  );
}

async function MorningView({ supabase }: { supabase: Awaited<ReturnType<typeof serverClient>> }) {
  const now = new Date();
  const since = new Date(now.getTime() - DAY_MS).toISOString();
  const [runs, events, newJobs, loops, projects, entries] = await Promise.all([
    supabase.from("source_runs").select("source,seen,opened,blocked,has_date,has_experience,passed,shortlisted,note,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(200),
    supabase.from("action_events").select("at,category,kind").gte("at", since).limit(2000),
    supabase.from("job_postings").select("id", { count: "exact", head: true }).eq("triage", "new").is("parked", null),
    supabase.from("loops").select("id,title,project_label,status,remind_on,last_session_at,updated_at,snoozed_until,chat_url").neq("status", "closed").limit(500),
    supabase.from("projects").select("id,name,slug,archived_at,idea_snoozed_until,issues").is("archived_at", null),
    supabase.from("project_entries").select("id,project_id,text,created_at,ticketed_at,done_at,issues").is("done_at", null).lt("created_at", new Date(now.getTime() - 7 * DAY_MS).toISOString()).limit(1000),
  ]);
  const portals = runLog((runs.data ?? []) as SourceRun[], now);
  const areas = overnight((events.data ?? []) as { at: string; category: string; kind: string }[], now);
  const due = longDue((loops.data ?? []) as DueLoop[], (projects.data ?? []) as DueProject[], (entries.data ?? []) as DueEntry[], now);
  const fresh = newJobs.count ?? 0;
  return (
    <div className="morning">
      <div className="morning-main">
        <section className="mrun" aria-labelledby="mrun-h">
          <div className="mrun-head">
            <h2 id="mrun-h" className="dpicks-label">Jobs run, last 24 hours</h2>
            {fresh > 0 && <Link className="btn" href="/jobs?tab=new">Review {fresh} new {fresh === 1 ? "job" : "jobs"}</Link>}
          </div>
          {portals.length === 0 ? (
            <p className="hint">No portal ran in the last 24 hours.</p>
          ) : (
            <table className="mrun-table">
              <thead>
                <tr><th scope="col">Portal</th><th scope="col" className="num">Seen</th><th scope="col" className="num">Passed</th><th scope="col" className="num">New</th><th scope="col">Dropped</th></tr>
              </thead>
              <tbody>
                {portals.map((p) => (
                  <tr key={p.source} data-failed={p.failed || undefined}>
                    <th scope="row">{p.source}</th>
                    {p.failed ? (
                      <td colSpan={4}><span className="chip chip-danger">Failed</span> {p.note}</td>
                    ) : (
                      <>
                        <td className="num mono">{p.seen}</td>
                        <td className="num mono">{p.passed}</td>
                        <td className="num mono">{p.fresh}</td>
                        <td className="hint">{p.drops.join(" · ") || "None"}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="movn" aria-labelledby="movn-h">
          <h2 id="movn-h" className="dpicks-label">Overnight across the hub</h2>
          <ul>
            {areas.map((a) => (
              <li key={a.key}>
                <Link className="movn-area" href={a.href}>
                  <span className="mono movn-n">{a.total}</span>
                  <span>{a.label}</span>
                </Link>
                <span className="hint">{a.kinds.map((k) => `${k.n} ${k.kind}`).join(" · ") || "Quiet"}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <LongDue items={due} />
    </div>
  );
}

async function BriefView({ supabase, today, pick, qs }: { supabase: Awaited<ReturnType<typeof serverClient>>; today: string; pick?: string; qs: (p: Partial<Params>) => string }) {
  const day = pick && DAY_RE.test(pick) ? pick : today;
  const [{ data: brief }, { data: history }] = await Promise.all([
    supabase.from("briefs").select("day,built_at,sections,emailed_at,email_error").eq("day", day).maybeSingle(),
    supabase.from("briefs").select("day,emailed_at").order("day", { ascending: false }).limit(6),
  ]);
  const sections = (brief?.sections ?? []) as BriefSection[];
  const isPast = day < today;
  const queue = day === today ? await readQueueToday(supabase, today) : [];
  const past = (history ?? []).filter((h) => h.day !== today).slice(0, 5);
  return (
    <div className="today-brief" data-past={isPast}>
      <div className="today-main">
        <div className="today-brief-head">
          <h2 className="today-day">{dayTitle(day)}{isPast && <span className="chip today-past">Past brief</span>}</h2>
          {day === today && <BuildNowButton />}
          {isPast && <Link className="link" href={qs({ brief: undefined })}>Back to today</Link>}
        </div>
        {queue.length > 0 && (
          <section className="cq-strip" aria-label="What Claude did today">
            <p className="dpicks-label">Claude today</p>
            <ul>
              {queue.map((q) => (
                <li key={q.id}>
                  <span className="cq-state" data-state={q.state}>{q.label}</span>
                  <span>{q.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {brief ? (
          <p className="hint">
            Built {formatDate(brief.built_at)}
            {brief.emailed_at ? " · emailed" : brief.email_error ? ` · email failed: ${brief.email_error}` : ""}
          </p>
        ) : (
          <p className="hint">{day === today ? "Not built yet. It builds at 7:15, or press Build now." : "No brief that day."}</p>
        )}
        {sections.map((s) => (
          <details key={s.id} className="brief-sec" open={s.items.length > 0}>
            <summary>
              {s.title} <span className="mono">{s.items.length}</span>
            </summary>
            {s.items.length === 0 ? (
              <p className="hint">{s.empty}</p>
            ) : (
              <ul className="brief-items">
                {s.items.map((i, n) => (
                  <li key={n} data-tone={i.tone}>
                    {i.url ? (i.url.startsWith("/") ? <Link className="link" href={i.url}>{i.text}</Link> : <a className="link" href={i.url} target="_blank" rel="noopener noreferrer">{i.text}</a>) : i.text}
                  </li>
                ))}
              </ul>
            )}
          </details>
        ))}
      </div>
      {past.length > 0 && (
        <aside className="brief-history" aria-label="Past briefs">
          <p className="dpicks-label">Past briefs</p>
          <ul>
            {past.map((h) => (
              <li key={h.day as string}>
                <Link className="link" href={qs({ brief: h.day as string })} aria-current={h.day === day ? "page" : undefined}>
                  {dayTitle(h.day as string)}
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}

async function ActionsView({
  supabase, today, sp, qs, chip,
}: {
  supabase: Awaited<ReturnType<typeof serverClient>>;
  today: string;
  sp: Params;
  qs: (p: Partial<Params>) => string;
  chip: (on: boolean) => string;
}) {
  const mode: CalMode = sp.mode === "week" || sp.mode === "day" ? sp.mode : "month";
  const day = sp.d && DAY_RE.test(sp.d) ? sp.d : today;
  const cat = CATEGORIES.includes(sp.cat as Category) ? (sp.cat as Category) : null;
  const sel = sp.sel && DAY_RE.test(sp.sel) ? sp.sel : null;
  const range = rangeFor(mode, day);
  const from = sel && sel < range.from ? sel : range.from;
  const to = sel && sel > range.to ? sel : range.to;

  let q = supabase.from("action_events").select("id,at,day,category,title,status,url,detail").gte("day", from).lte("day", to).order("at");
  if (cat) q = q.eq("category", cat);
  const { data, error } = await q.limit(2000);
  // Day notes count as an action only once settled (R7): read from the entries themselves, not logged on every keystroke.
  const nowDate = new Date();
  const { data: entries } = !cat || cat === "projects" ? await supabase.from("project_entries").select("id,day,text,updated_at").gte("day", from).lte("day", to).limit(500) : { data: [] };
  const noted: CalEvent[] = (entries ?? [])
    .filter((e) => isSettled(e as { text: string; updated_at: string }, nowDate, e.day as string))
    .map((e) => ({ id: `pe-${e.id}`, at: e.updated_at as string, day: e.day as string, category: "projects" as const, title: `Notes: ${String(e.text).replace(/\s+/g, " ").slice(0, 70)}`, status: "done" as const, url: "/projects", detail: null }));
  const events = [...((data ?? []) as CalEvent[]), ...noted];
  const onDay = (d: string) => events.filter((e) => e.day === d);

  const month = day.slice(0, 7);
  const step = (n: number) => (mode === "month" ? `${shiftMonth(month, n)}-01` : addDays(day, n * (mode === "week" ? 7 : 1)));
  const title = mode === "month" ? monthTitle(month) : mode === "week" ? `${dayTitle(weekDays(day)[0])} – ${dayTitle(weekDays(day)[6])}` : dayTitle(day);

  const Chip = ({ e }: { e: CalEvent }) => (
    <details className="cal-chip" data-cat={e.category} data-status={e.status}>
      <summary title={e.title}>{e.title}</summary>
      <div className="cal-pop" role="dialog" aria-label={e.title}>
        <p className="cal-pop-title">{e.title}</p>
        <p className="jrow-meta mono">{CATEGORY_LABEL[e.category]} · {e.status} · {new Date(e.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}</p>
        {e.detail && <p className="jrow-note">{e.detail}</p>}
        {e.url && (e.url.startsWith("/") ? <Link className="link" href={e.url}>Open</Link> : <a className="link" href={e.url} target="_blank" rel="noopener noreferrer">Open</a>)}
      </div>
    </details>
  );

  const Cell = ({ d, full }: { d: string; full?: boolean }) => {
    const list = onDay(d);
    const { shown, more } = full ? { shown: list, more: 0 } : chipsFor(list, MAX_CHIPS);
    return (
      <div className="cal-cell" data-today={d === today} data-out={mode === "month" && d.slice(0, 7) !== month} data-sel={d === sel}>
        <Link className="cal-date mono" href={qs({ sel: d })} aria-label={`Open ${dayTitle(d)}`}>{Number(d.slice(8))}</Link>
        {shown.map((e) => <Chip key={e.id} e={e} />)}
        {more > 0 && <Link className="cal-more" href={qs({ sel: d })}>+{more} more</Link>}
      </div>
    );
  };

  return (
    <div className="cal-wrap" data-panel={!!sel}>
      <div>
        <div className="cal-head">
          <Link className="btn secondary bar-btn" href={qs({ d: today })}>Today</Link>
          <Link className="icon-btn" href={qs({ d: step(-1) })} aria-label="Previous"><ChevronLeft size={16} strokeWidth={1.5} /></Link>
          <Link className="icon-btn" href={qs({ d: step(1) })} aria-label="Next"><ChevronRight size={16} strokeWidth={1.5} /></Link>
          <h2 className="cal-title">{title}</h2>
          <div className="filter-row cal-modes" role="group" aria-label="View">
            {(["month", "week", "day"] as const).map((m) => (
              <Link key={m} href={qs({ mode: m })} className={chip(mode === m)} aria-current={mode === m ? "true" : undefined}>{m[0].toUpperCase() + m.slice(1)}</Link>
            ))}
          </div>
        </div>
        <div className="filter-row" role="group" aria-label="Category">
          <Link href={qs({ cat: undefined })} className={chip(!cat)}>All</Link>
          {CATEGORIES.map((c) => (
            <Link key={c} href={qs({ cat: c })} className={chip(cat === c)} data-cat={c}>{CATEGORY_LABEL[c]}</Link>
          ))}
        </div>
        {error && <p className="error" role="alert">Could not load actions. Apply migration 0019, then refresh.</p>}

        {mode === "month" && (
          <div className="cal-grid" role="grid" aria-label={title}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => <div key={w} className="cal-dow">{w}</div>)}
            {monthGrid(month).flat().map((d) => <Cell key={d} d={d} />)}
          </div>
        )}
        {mode === "week" && (
          <div className="cal-grid cal-week" role="grid" aria-label={title}>
            {weekDays(day).map((d) => <div key={`h${d}`} className="cal-dow">{dayTitle(d).split(" ")[0].slice(0, 3)} {Number(d.slice(8))}</div>)}
            {weekDays(day).map((d) => <Cell key={d} d={d} full />)}
          </div>
        )}
        {mode === "day" && <DayGroups events={onDay(day)} />}
      </div>

      {sel && (
        <DayOverlay title={dayTitle(sel)} closeHref={qs({ sel: undefined })}>
          <Link className="link" href={`/today?view=brief&brief=${sel}`}>That day&apos;s brief</Link>
          <DayGroups events={onDay(sel)} />
        </DayOverlay>
      )}
    </div>
  );
}

function DayGroups({ events }: { events: CalEvent[] }) {
  const groups = groupDay(events);
  if (!groups.length) return <p className="hint">No actions.</p>;
  return (
    <div className="cal-groups">
      {groups.map((g) => (
        <section key={g.category} className="cal-group" data-cat={g.category}>
          <h3 className="cal-group-title">{CATEGORY_LABEL[g.category]}</h3>
          {STATUS_ORDER.map((st) => {
            const b = g.statuses.find((s) => s.status === st);
            if (!b) return null;
            return (
              <div key={st}>
                <p className="dpicks-label">{st === "queued" ? "Queued for nightly sync" : st[0].toUpperCase() + st.slice(1)}</p>
                <ul className="brief-items">
                  {b.events.map((e) => (
                    <li key={e.id} data-tone={e.status === "failed" ? "warn" : undefined}>
                      {e.url ? (e.url.startsWith("/") ? <Link className="link" href={e.url}>{e.title}</Link> : <a className="link" href={e.url} target="_blank" rel="noopener noreferrer">{e.title}</a>) : e.title}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

const QUEUE_LABEL: Record<string, [string, "done" | "open"]> = {
  pending: ["waiting", "open"], drafting: ["picked up", "open"], drafted: ["draft ready", "open"], approved: ["approved", "open"], rejected: ["dropped", "done"], done: ["done", "done"],
};

/** What agents did with Send to Claude today: one line each (the Haiku draft title when there is one). */
async function readQueueToday(supabase: Awaited<ReturnType<typeof serverClient>>, today: string) {
  const since = new Date(`${today}T00:00:00+05:30`).toISOString();
  const { data } = await supabase
    .from("claude_requests")
    .select("id,status,ask,draft_title,payload,created_at,decided_at")
    .or(`created_at.gte.${since},decided_at.gte.${since}`)
    .order("created_at", { ascending: false })
    .limit(8);
  return (data ?? []).map((r) => {
    const [label, state] = QUEUE_LABEL[r.status as string] ?? [r.status as string, "open" as const];
    const raw = (r.draft_title as string | null) ?? (r.ask as string | null) ?? ((r.payload as { text?: string } | null)?.text ?? "Request");
    return { id: r.id as string, label, state, text: raw.replace(/\s+/g, " ").slice(0, 110) };
  });
}
