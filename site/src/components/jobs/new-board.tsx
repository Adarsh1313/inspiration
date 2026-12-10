"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { skipStale, triageLink, triageRole, undoSkip, type RejectReason } from "@/app/(app)/jobs/actions";
import { Logo } from "@/components/jobs/logo";
import { JdBody, useAct } from "@/components/jobs/pipeline";
import { formatDate } from "@/lib/format";
import { yearsLabel } from "@/lib/jobs/experience";
import { SectionHeading } from "@/components/ui/section-heading";
import { daysOld } from "@/lib/jobs/new-tab";
import type { Role, UncheckedLink } from "@/lib/jobs/store";

type Item = { kind: "role"; id: string; role: Role } | { kind: "link"; id: string; link: UncheckedLink };
const REASONS: [RejectReason, string][] = [["too-senior", "Too senior"], ["wrong-domain", "Wrong domain"], ["other", "Other"]];

function ExpChip({ r }: { r: Role }) {
  const label = r.exp_bucket === "unknown" || !r.exp_bucket ? "Doesn't say" : yearsLabel(r.years_min, r.years_max) || "Looks senior";
  return <span className="chip" data-exp={r.exp_bucket ?? "unknown"}>{label}</span>;
}

function Evidence({ r }: { r: Role }) {
  if (!r.exp_evidence || r.exp_bucket === "unknown") return null;
  return <span className="jrow-note jmuted">{r.exp_source === "jd" || r.exp_source === "llm" ? `“${r.exp_evidence}”` : r.exp_evidence}</span>;
}

export type Sections = { today: Role[]; deciding: Role[]; skipped: Role[]; senior: number };

/** New: From today's run, Still deciding, Skipped. One row shape. J/K move, Y = Start outreach, N = Skip (asks why). */
export function NewBoard({ side, sections, links, domains, now, staleCount, showSenior }: { side: React.ReactNode; sections: Sections; links: UncheckedLink[]; domains: Record<string, string>; now: string; staleCount: number; showSenior: boolean }) {
  const { act, pending, error } = useAct();
  const [cursor, setCursor] = useState(0);
  const [asking, setAsking] = useState(false);
  // Decided rows leave the list at once; the server refresh catches up behind them.
  const [gone, setGone] = useState<string[]>([]);
  const at = new Date(now);
  const items: Item[] = [
    ...sections.today.map((role): Item => ({ kind: "role", id: role.id, role })),
    ...links.map((link): Item => ({ kind: "link", id: link.id, link })),
    ...sections.deciding.map((role): Item => ({ kind: "role", id: role.id, role })),
  ].filter((it) => !gone.includes(it.id));
  const idx = Math.min(cursor, Math.max(items.length - 1, 0));
  const cur = items[idx];
  const decide = (it: Item, d: "yes" | "no", reason?: RejectReason) => {
    setAsking(false);
    setGone((g) => [...g, it.id]);
    act(async () => {
      const r = await (it.kind === "role" ? triageRole(it.id, d, reason) : triageLink(it.id, d, reason)).catch(() => ({ ok: false as const, error: "That did not reach the server. Reload and try again." }));
      if (!r.ok) setGone((g) => g.filter((id) => id !== it.id));
      return r;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (asking) {
        const hit = REASONS[Number(k) - 1];
        if (hit && cur) decide(cur, "no", hit[0]);
        else if (k === "escape") setAsking(false);
        return;
      }
      if (!cur) return;
      if (k === "j" || k === "k") {
        e.preventDefault();
        setCursor(Math.min(Math.max(idx + (k === "j" ? 1 : -1), 0), items.length - 1));
      } else if (k === "y" && !pending) decide(cur, "yes");
      else if (k === "n" && !pending) setAsking(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const Row = ({ it, i }: { it: Item; i: number }) => {
    const active = i === idx;
    if (it.kind === "link") {
      return (
        <li className="nrow" data-active={active || undefined} data-lane>
          <button type="button" className="nrow-open" onClick={() => { setCursor(i); setAsking(false); }}>
            <Logo name={it.link.company ?? it.link.title} domain={null} />
            <span className="nrow-main">
              <span className="nrow-title"><strong>{it.link.title || it.link.url}</strong>{it.link.company ? <span className="jmuted"> · {it.link.company}</span> : null}</span>
              <span className="nrow-meta"><span className="chip chip-muted">unchecked link</span> <span className="mono">{it.link.source} · {it.link.reason}</span></span>
            </span>
          </button>
          <div className="nrow-actions">
            <a className="link" href={it.link.url} target="_blank" rel="noopener noreferrer">Posting</a>
            <button type="button" className="btn" disabled={pending} onClick={() => decide(it, "yes")}>Start outreach</button>
            <button type="button" className="btn secondary" disabled={pending} onClick={() => { setCursor(i); setAsking(true); }}>Skip</button>
          </div>
        </li>
      );
    }
    const r = it.role;
    return (
      <li className="nrow" data-active={active || undefined}>
        <button type="button" className="nrow-open" onClick={() => { setCursor(i); setAsking(false); }}>
          <Logo name={r.company} domain={r.company_id ? (domains[r.company_id] ?? null) : null} />
          <span className="nrow-main">
            <span className="nrow-title"><strong>{r.role}</strong>{r.company ? <span className="jmuted"> · {r.company}</span> : null}{r.added_by_me && <span className="chip chip-muted">added by me</span>}</span>
            <span className="nrow-meta"><ExpChip r={r} /> <span className="mono">{r.source} · {formatDate(r.posted_on ?? r.found_at)}{daysOld(r, at) >= 2 ? ` · ${daysOld(r, at)} d undecided` : ""}</span></span>
            <Evidence r={r} />
          </span>
        </button>
        <div className="nrow-actions">
          {r.source_url && <a className="link" href={r.source_url} target="_blank" rel="noopener noreferrer">Posting</a>}
          <button type="button" className="btn" disabled={pending} onClick={() => decide(it, "yes")}>Start outreach</button>
          <button type="button" className="btn secondary" disabled={pending} onClick={() => { setCursor(i); setAsking(true); }}>Skip</button>
        </div>
      </li>
    );
  };

  const todayItems = items.filter((it) => it.kind === "link" || sections.today.some((r) => r.id === it.id));
  const decidingItems = items.slice(todayItems.length);
  return (
    <div data-own-keys>
      <p className="hint jkeys">
        <kbd className="key">J</kbd> <kbd className="key">K</kbd> move · <kbd className="key">Y</kbd> start outreach · <kbd className="key">N</kbd> skip, then <kbd className="key">1</kbd> <kbd className="key">2</kbd> <kbd className="key">3</kbd> for why
        {sections.senior > 0 && <> · <a className="link" href={showSenior ? "/jobs?tab=new" : "/jobs?tab=new&senior=1"}>{showSenior ? "Hide" : "Show"} {sections.senior} that look senior</a></>}
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {asking && cur && (
        <div className="nask" role="group" aria-label="Why skip?">
          <span className="hint">Why skip {cur.kind === "role" ? cur.role.role : "this link"}?</span>
          {REASONS.map(([r, label], n) => <button key={r} type="button" className="btn secondary" disabled={pending} onClick={() => decide(cur, "no", r)}>{n + 1} · {label}</button>)}
          <button type="button" className="link" onClick={() => setAsking(false)}>Cancel</button>
        </div>
      )}
      <div className="layout-side" data-wide>
        <div className="layout-main sections">
          <section aria-labelledby="sec-today">
            <SectionHeading id="sec-today" title="From today's run" count={todayItems.length} />
            {todayItems.length === 0 ? <p className="hint">Nothing new in the last 24 hours.</p> : <ul className="nlist">{todayItems.map((it) => <Row key={it.id} it={it} i={items.indexOf(it)} />)}</ul>}
          </section>
          <section aria-labelledby="sec-deciding">
            <SectionHeading id="sec-deciding" title="Still deciding" count={decidingItems.length}>
              {staleCount > 0 && <button type="button" className="btn secondary small" disabled={pending} onClick={() => act(skipStale)}>Skip all 7+ days old · {staleCount}</button>}
            </SectionHeading>
            {decidingItems.length === 0 ? <p className="hint">Nothing waiting on a decision.</p> : <ul className="nlist">{decidingItems.map((it) => <Row key={it.id} it={it} i={items.indexOf(it)} />)}</ul>}
          </section>
          <details className="nskipped">
            <summary className="sh-title">Skipped <span className="mono">{sections.skipped.length}</span> <span className="hint">· kept 30 days</span></summary>
            {sections.skipped.length === 0 ? <p className="hint">Nothing skipped lately.</p> : (
              <ul className="nlist">
                {sections.skipped.map((r) => (
                  <li key={r.id} className="nrow">
                    <span className="nrow-open">
                      <Logo name={r.company} domain={r.company_id ? (domains[r.company_id] ?? null) : null} />
                      <span className="nrow-main">
                        <span className="nrow-title"><strong>{r.role}</strong>{r.company ? <span className="jmuted"> · {r.company}</span> : null}</span>
                        <span className="nrow-meta mono">skipped {formatDate(r.skipped_at)}{r.reject_reason ? ` · ${r.reject_reason}` : ""}</span>
                      </span>
                    </span>
                    <div className="nrow-actions"><button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => undoSkip(r.id))}>Undo</button></div>
                  </li>
                ))}
              </ul>
            )}
          </details>
        </div>
        <aside className="side">
        {side}
        {cur && (
          <section className="review-detail" aria-label="Selected">
            <h2 className="drawer-title">{cur.kind === "role" ? cur.role.role : cur.link.title || "Unchecked link"}</h2>
            <p className="drawer-sub">{cur.kind === "role" ? cur.role.company : (cur.link.company ?? "")}</p>
            {cur.kind === "role" ? (
              <>
                {cur.role.source_url && <a className="link drawer-apply" href={cur.role.source_url} target="_blank" rel="noopener noreferrer">Open the posting <ExternalLink size={12} strokeWidth={1.5} /></a>}
                <JdBody text={cur.role.jd_text} />
              </>
            ) : (
              <p className="hint">The bot saw this link but could not open it ({cur.link.reason}). Start outreach pulls it in as a role.</p>
            )}
          </section>
        )}
        </aside>
      </div>
    </div>
  );
}
