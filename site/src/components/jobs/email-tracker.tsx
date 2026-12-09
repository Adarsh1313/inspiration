"use client";

import { useMemo, useState } from "react";
import { Columns3, Search } from "lucide-react";
import { ArchiveButton } from "@/components/jobs/archive-button";
import { NudgeButton } from "@/components/jobs/nudge-button";
import { Suggestion } from "@/components/jobs/suggestion";
import { addBusinessDays } from "@/lib/business-days";
import { ago } from "@/lib/format";
import { NUDGE1_DAYS, NUDGE2_DAYS, bucketOf, gmailUrl, nudgeDue, statusCell, type Outreach } from "@/lib/outreach";
import { openSuggestion } from "@/lib/reply-suggest";

type Section = "job" | "general" | "archived";
type Chip = "all" | "follow-up" | "opened" | "replied" | "not-opened" | "bounced";
const CHIPS: [Chip, string][] = [["all", "All"], ["follow-up", "Needs follow-up"], ["opened", "Opened"], ["replied", "Replied"], ["not-opened", "Not opened"], ["bounced", "Bounced"]];
const SENT: [string, string, number | null][] = [["all", "Any time", null], ["7", "Last 7 days", 7], ["15", "Last 15 days", 15], ["30", "Last 30 days", 30]];
const COLS = [["status", "Status"], ["to", "To"], ["subject", "Subject"], ["sent", "Sent"], ["open", "First open"], ["last", "Last activity"]] as const;
type Col = (typeof COLS)[number][0];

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

function matches(e: Outreach, chip: Chip, now: Date): boolean {
  if (chip === "all") return true;
  const b = bucketOf(e, now);
  if (chip === "follow-up") return b === "nudgeNow";
  if (chip === "opened") return !!e.first_open_at;
  if (chip === "replied") return !!e.reply_at;
  if (chip === "not-opened") return !e.first_open_at && !e.bounced;
  return !!e.bounced;
}

/** Cold email in the Email Tracker's layout: Emails / Stats, Job outreach / General / Archived, status chips, search, Role and Sent filters, Columns. */
export function EmailTracker({ rows, general, roles, nowIso, initialChip = "all" }: { rows: Outreach[]; general: Outreach[]; roles: Record<string, string>; nowIso: string; initialChip?: Chip }) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const [view, setView] = useState<"emails" | "stats">("emails");
  const [section, setSection] = useState<Section>("job");
  const [chip, setChip] = useState<Chip>(initialChip);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [sent, setSent] = useState("all");
  const [cols, setCols] = useState<Set<Col>>(new Set(COLS.map((c) => c[0])));

  const live = rows.filter((e) => !e.archived_at);
  const archived = rows.filter((e) => e.archived_at);
  const pool = section === "job" ? live : section === "archived" ? archived : general;
  const days = SENT.find((s) => s[0] === sent)?.[2] ?? null;
  const filtered = pool.filter((e) => {
    if (section !== "general" && !matches(e, chip, now)) return false;
    if (days && now.getTime() - new Date(e.sent_at).getTime() > days * 86_400_000) return false;
    if (role !== "all" && (e.job_id ? roles[e.job_id] : "") !== role) return false;
    const hay = `${e.recipient_name ?? ""} ${e.recipient} ${e.subject} ${e.company ?? ""}`.toLowerCase();
    return !q.trim() || hay.includes(q.trim().toLowerCase());
  });
  const roleList = [...new Set(live.concat(archived).map((e) => (e.job_id ? roles[e.job_id] : "")).filter(Boolean))].sort();
  const show = (c: Col) => cols.has(c);
  const count = (c: Chip) => pool.filter((e) => matches(e, c, now)).length;

  return (
    <div className="etrk">
      <div className="etrk-top">
        <nav className="seg" aria-label="View">
          {(["emails", "stats"] as const).map((v) => <button key={v} type="button" className="seg-btn" aria-current={view === v ? "page" : undefined} onClick={() => setView(v)}>{v === "emails" ? "Emails" : "Stats"}</button>)}
        </nav>
        <nav className="seg" aria-label="Section">
          <button type="button" className="seg-btn" aria-current={section === "job" ? "page" : undefined} onClick={() => setSection("job")}>Job outreach <span className="mono">{live.length}</span></button>
          <button type="button" className="seg-btn" aria-current={section === "general" ? "page" : undefined} onClick={() => setSection("general")}>General <span className="mono">{general.length}</span></button>
          <button type="button" className="seg-btn" aria-current={section === "archived" ? "page" : undefined} onClick={() => setSection("archived")}>Archived <span className="mono">{archived.length}</span></button>
        </nav>
      </div>

      {view === "stats" ? (
        <Stats list={pool} now={now} />
      ) : (
        <>
          {section !== "general" && (
            <div className="filter-row" role="group" aria-label="Status">
              {CHIPS.map(([k, label]) => (
                <button key={k} type="button" className={`chip chip-btn${chip === k ? "" : " chip-idle"}`} aria-pressed={chip === k} onClick={() => setChip(k)}>{label} <span className="mono">{count(k)}</span></button>
              ))}
            </div>
          )}
          <div className="etrk-bar">
            <label className="etrk-search"><Search size={14} strokeWidth={1.5} aria-hidden /><span className="visually-hidden">Search emails</span><input className="input" type="search" placeholder="Search person, subject, company" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            {section !== "general" && (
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
            <details className="etrk-cols">
              <summary className="btn secondary"><Columns3 size={14} strokeWidth={1.5} aria-hidden /> Columns</summary>
              <ul>
                {COLS.map(([k, label]) => (
                  <li key={k}><label><input type="checkbox" checked={cols.has(k)} onChange={() => setCols((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })} /> {label}</label></li>
                ))}
              </ul>
            </details>
          </div>
          {section === "general" && <p className="hint">Business emails sent from 1 Dec that match no role. Read only: they never become a Pipeline row.</p>}
          {filtered.length === 0 ? <div className="placeholder">{pool.length === 0 ? "Nothing here yet." : "No emails match these filters."}</div> : (
            <div className="otable etrk-table" role="table" aria-label="Cold emails">
              <div className="orow-head" role="row">
                {COLS.filter(([k]) => show(k)).map(([k, label]) => <span key={k} role="columnheader">{label}</span>)}
              </div>
              {filtered.map((e) => (
                <details key={e.id} className="orow" role="row">
                  <summary className="orow-sum">
                    {show("status") && <span role="cell" className="ostatus-cell"><span className="chip ostatus" data-bucket={bucketOf(e, now)}>{statusCell(e, now).label}</span>{statusCell(e, now).sub && <span className="hint ostatus-sub">{statusCell(e, now).sub}</span>}</span>}
                    {show("to") && <span className="orow-person" role="cell"><strong>{e.recipient_name || e.recipient}</strong>{e.job_id && roles[e.job_id] ? <span className="jmuted"> · {roles[e.job_id]}</span> : e.company ? <span className="jmuted"> · {e.company}</span> : null}</span>}
                    {show("subject") && <span className="orow-subj" role="cell">{e.subject || "(no subject)"}</span>}
                    {show("sent") && <span className="mono orow-sent" role="cell">{ago(e.sent_at, now) ?? "—"}</span>}
                    {show("open") && <span className="mono orow-sent" role="cell">{ago(e.first_open_at, now) ?? "—"}</span>}
                    {show("last") && <span className="mono orow-sent" role="cell">{ago(e.last_activity_at ?? e.reply_at ?? e.first_open_at ?? e.sent_at, now) ?? "—"}</span>}
                  </summary>
                  <div className="orow-body">
                    <Timeline e={e} />
                    {section !== "general" && openSuggestion(e) && <Suggestion id={e.id} suggestion={openSuggestion(e)!} reason={e.reply_suggestion_reason ?? null} />}
                    <div className="orow-actions">
                      <a className="btn secondary" href={gmailUrl(e)} target="_blank" rel="noreferrer">Gmail</a>
                      {section !== "general" && <NudgeButton id={e.id} step={nudgeDue(e, now)} queued={e.nudge_status === "queued"} />}
                      {section !== "general" && <ArchiveButton id={e.id} archived={!!e.archived_at} />}
                    </div>
                  </div>
                </details>
              ))}
            </div>
          )}
        </>
      )}
    </div>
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
