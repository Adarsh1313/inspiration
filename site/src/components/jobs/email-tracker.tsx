"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { ArchiveButton } from "@/components/jobs/archive-button";
import { NudgeButton } from "@/components/jobs/nudge-button";
import { Suggestion } from "@/components/jobs/suggestion";
import { PageHeader } from "@/components/page-header";
import { SectionHeading } from "@/components/ui/section-heading";
import { Tabs } from "@/components/ui/tabs";
import { addBusinessDays } from "@/lib/business-days";
import { ago } from "@/lib/format";
import { NUDGE1_DAYS, NUDGE2_DAYS, bucketOf, gmailUrl, nudgeDue, statusCell, turnOf, type Outreach, type Turn } from "@/lib/outreach";
import { openSuggestion } from "@/lib/reply-suggest";

type View = "job" | "general" | "archived" | "stats";
const SENT: [string, string, number | null][] = [["all", "Any time", null], ["7", "Last 7 days", 7], ["15", "Last 15 days", 15], ["30", "Last 30 days", 30]];
const GROUPS: [Turn, string, string][] = [["yours", "Your turn", "No replies waiting on you."], ["nudge", "Nudge due", "No nudges due."], ["theirs", "Their turn", "Nothing waiting on them."], ["closed", "Bounced", ""]];

// Dates are the tracker's sent time in IST, never the server or browser zone.
const short = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "—");

function Timeline({ e }: { e: Outreach }) {
  const steps: { label: string; at: string | null; note?: string | null }[] = [
    { label: "Sent", at: short(e.sent_at) },
    { label: "Opened", at: e.first_open_at ? short(e.first_open_at) : null, note: e.opens > 1 ? `${e.opens} opens` : null },
    { label: "Nudge 1", at: e.nudge1_at ? short(e.nudge1_at) : null, note: e.nudge1_at || e.reply_at ? null : `due ${short(addBusinessDays(e.sent_at, NUDGE1_DAYS).toISOString())}` },
    { label: "Nudge 2", at: e.nudge2_at ? short(e.nudge2_at) : null, note: e.nudge2_at || e.reply_at ? null : `due ${short(addBusinessDays(e.sent_at, NUDGE2_DAYS).toISOString())}` },
    { label: "Reply", at: e.reply_at ? short(e.reply_at) : null, note: e.reply_snippet },
  ];
  return (
    <ol className="otl" aria-label="Timeline">
      {steps.map((s) => (
        <li key={s.label} className="otl-step" data-done={s.at ? true : undefined}>
          <span className="otl-label">{s.label}</span>
          <span className="mono">{s.at ?? "—"}</span>
          {s.note && <span className="otl-note">{s.note}</span>}
        </li>
      ))}
    </ol>
  );
}

function Row({ e, turn, role, now, general }: { e: Outreach; turn: Turn; role: string | undefined; now: Date; general: boolean }) {
  const [open, setOpen] = useState(false);
  const status = statusCell(e, now);
  const suggestion = general ? null : openSuggestion(e);
  return (
    <li className="erow">
      <div className="row-item" data-row>
        <button type="button" className="row-text erow-open" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span className="row-title"><strong>{e.recipient_name || e.recipient}</strong>{role || e.company ? <span className="jmuted"> · {role ?? e.company}</span> : null}</span>
          <span className="row-meta"><span className="erow-subj">{e.subject || "(no subject)"}</span><span className="mono">{ago(e.sent_at, now) ?? "—"}</span><span>{status.label}</span></span>
        </button>
        <div className="row-acts-end">
          {turn === "nudge" && !general ? (
            <NudgeButton id={e.id} step={nudgeDue(e, now)} queued={e.nudge_status === "queued"} />
          ) : (
            <a className={turn === "yours" ? "btn" : "btn secondary"} href={gmailUrl(e)} target="_blank" rel="noreferrer">{turn === "yours" ? "Reply" : "Open"}</a>
          )}
        </div>
      </div>
      {suggestion && <Suggestion id={e.id} suggestion={suggestion} reason={e.reply_suggestion_reason ?? null} />}
      {open && (
        <div className="erow-body swap">
          <Timeline e={e} />
          <div className="orow-actions">
            <a className="btn secondary small" href={gmailUrl(e)} target="_blank" rel="noreferrer">Gmail</a>
            {!general && <ArchiveButton id={e.id} archived={!!e.archived_at} />}
          </div>
        </div>
      )}
    </li>
  );
}

type Props = { rows: Outreach[]; general: Outreach[]; roles: Record<string, string>; nowIso: string; lede: string; actions: ReactNode; side: ReactNode };

/** Cold email: header with the section tabs, then threads grouped by who owes the next move. */
export function EmailTracker({ rows, general, roles, nowIso, lede, actions, side }: Props) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const [view, setView] = useState<View>("job");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [sent, setSent] = useState("all");

  const live = rows.filter((e) => !e.archived_at);
  const archived = rows.filter((e) => e.archived_at);
  const pool = view === "general" ? general : view === "archived" ? archived : live;
  const days = SENT.find((s) => s[0] === sent)?.[2] ?? null;
  const filtered = pool.filter((e) => {
    if (days && now.getTime() - new Date(e.sent_at).getTime() > days * 86_400_000) return false;
    if (role !== "all" && (e.job_id ? roles[e.job_id] : "") !== role) return false;
    const hay = `${e.recipient_name ?? ""} ${e.recipient} ${e.subject} ${e.company ?? ""}`.toLowerCase();
    return !q.trim() || hay.includes(q.trim().toLowerCase());
  });
  const roleList = [...new Set(live.concat(archived).map((e) => (e.job_id ? roles[e.job_id] : "")).filter(Boolean))].sort();
  const list = (items: Outreach[]) => (
    <ul className="rows">
      {items.map((e) => <Row key={e.id} e={e} turn={turnOf(e, now)} role={e.job_id ? roles[e.job_id] : undefined} now={now} general={view === "general"} />)}
    </ul>
  );

  return (
    <>
      <PageHeader
        title="Cold email"
        lede={lede}
        actions={actions}
        toolbar={
          <Tabs
            label="Sections"
            current={view}
            onSelect={(k) => setView(k as View)}
            items={[
              { key: "job", label: "Job outreach", count: live.length },
              { key: "general", label: "General", count: general.length },
              { key: "archived", label: "Archived", count: archived.length },
              { key: "stats", label: "Stats" },
            ]}
          />
        }
      />
      <div className="layout-side">
        <div className="layout-main sections">
          {view === "stats" ? (
            <Stats list={live} now={now} />
          ) : (
            <>
              <div className="etrk-bar">
                <label className="etrk-search"><Search size={14} strokeWidth={1.5} aria-hidden /><span className="visually-hidden">Search emails</span><input className="input" type="search" placeholder="Search person, subject, company" value={q} onChange={(e) => setQ(e.target.value)} /></label>
                {view !== "general" && (
                  <label className="etrk-sel"><span className="hint">Role</span>
                    <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                      <option value="all">All roles</option>
                      {roleList.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </label>
                )}
                <label className="etrk-sel"><span className="hint">Sent</span>
                  <select className="input" value={sent} onChange={(e) => setSent(e.target.value)}>
                    {SENT.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </label>
              </div>
              {view === "general" && <p className="hint">Business emails sent from 1 Dec that match no role. Read only: they never become a Pipeline row.</p>}
              {filtered.length === 0 ? (
                <p className="empty">{pool.length === 0 ? "Nothing here yet." : "No emails match these filters."}</p>
              ) : view !== "job" ? (
                list(filtered)
              ) : (
                GROUPS.map(([turn, title, empty]) => {
                  const items = filtered.filter((e) => turnOf(e, now) === turn);
                  if (turn === "closed" && !items.length) return null;
                  return (
                    <section key={turn}>
                      <SectionHeading title={title} count={items.length} />
                      {items.length ? list(items) : <p className="hint">{empty}</p>}
                    </section>
                  );
                })
              )}
            </>
          )}
        </div>
        <aside className="side">{side}</aside>
      </div>
    </>
  );
}

function Stats({ list, now }: { list: Outreach[]; now: Date }) {
  const sent = list.length;
  const opened = list.filter((e) => e.first_open_at).length;
  const replied = list.filter((e) => e.reply_at).length;
  const bounced = list.filter((e) => e.bounced).length;
  const follow = list.filter((e) => bucketOf(e, now) === "nudgeNow").length;
  const pct = (n: number) => (sent ? `${Math.round((n / sent) * 100)}%` : "0%");
  const stats: [string, string, string][] = [["Sent", String(sent), ""], ["Opened", String(opened), pct(opened)], ["Replied", String(replied), pct(replied)], ["Bounced", String(bounced), pct(bounced)], ["Needs follow-up", String(follow), ""]];
  const perDay = new Map<string, number>();
  for (const e of list) perDay.set(e.sent_at.slice(0, 10), (perDay.get(e.sent_at.slice(0, 10)) ?? 0) + 1);
  const days = [...perDay].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
  const max = Math.max(1, ...days.map((d) => d[1]));
  return (
    <div className="estats">
      <ul className="jtiles" aria-label="Totals">
        {stats.map(([label, n, p]) => <li key={label} className="jtile"><span className="jtile-name">{label}</span><span className="jtile-count mono">{n}</span><span className="hint">{p || " "}</span></li>)}
      </ul>
      <h2 className="dpicks-label">Sent per day</h2>
      <ul className="estats-days">
        {days.map(([d, n]) => (
          <li key={d}><span className="mono hint">{short(d)}</span><span className="estats-bar" style={{ inlineSize: `${(n / max) * 100}%` }} /><span className="mono">{n}</span></li>
        ))}
        {days.length === 0 && <li className="hint">Nothing sent yet.</li>}
      </ul>
    </div>
  );
}
