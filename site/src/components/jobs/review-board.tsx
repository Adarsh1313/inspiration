"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, X } from "lucide-react";
import { triageLink, triageRole, type RejectReason } from "@/app/(app)/jobs/actions";
import { useAct, JdBody } from "@/components/jobs/pipeline";
import { formatDate } from "@/lib/format";
import { groupReview, yearsLabel } from "@/lib/jobs/experience";
import type { Role, UncheckedLink } from "@/lib/jobs/store";

type Item = { kind: "role"; id: string; role: Role } | { kind: "link"; id: string; link: UncheckedLink };
const REASONS: [RejectReason, string][] = [["too-senior", "Too senior"], ["wrong-domain", "Wrong domain"], ["other", "Other"]];

function Evidence({ r }: { r: Role }) {
  const label = yearsLabel(r.years_min, r.years_max);
  if (r.exp_bucket === "unknown" || !r.exp_bucket) {
    return <span className="jrow-note">Experience: <strong>doesn&apos;t say</strong> <span className="jmuted">· not stated by the board or the description</span></span>;
  }
  return (
    <span className="jrow-note">
      Experience: <strong>{label || "looks senior"}</strong>
      {r.exp_evidence && <span className="jmuted"> — {r.exp_source === "jd" || r.exp_source === "llm" ? `“${r.exp_evidence}”` : r.exp_evidence}{r.exp_source === "board" ? " (board field)" : ""}</span>}
    </span>
  );
}

/** To review: experience groups, unchecked links, J/K/Y/N. N asks why. */
export function ReviewBoard({ roles, links, showAll, showLinks }: { roles: Role[]; links: UncheckedLink[]; showAll: boolean; showLinks: boolean }) {
  const { act, pending, error } = useAct();
  const groups = useMemo(() => groupReview(roles), [roles]);
  const mine = roles.filter((r) => r.added_by_me);
  const [view, setView] = useState<"default" | "mine">("default");
  const [senior, setSenior] = useState(showAll);
  const [lane, setLane] = useState(showLinks);
  const [cursor, setCursor] = useState(0);
  const [asking, setAsking] = useState(false);

  const shownRoles = view === "mine" ? mine : [...groups.junior, ...groups.unknown, ...(senior ? groups.senior : [])];
  const items: Item[] = [
    ...shownRoles.map((role): Item => ({ kind: "role", id: role.id, role })),
    ...(lane ? links.map((link): Item => ({ kind: "link", id: link.id, link })) : []),
  ];
  const idx = Math.min(cursor, Math.max(items.length - 1, 0));
  const cur = items[idx];

  const decide = (it: Item, d: "yes" | "no", reason?: RejectReason) => {
    setAsking(false);
    act(() => (it.kind === "role" ? triageRole(it.id, d, reason) : triageLink(it.id, d, reason)));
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

  const pill = (on: boolean) => (on ? "chip chip-btn" : "chip chip-btn chip-idle");
  const total = groups.junior.length + groups.unknown.length;
  return (
    <>
      <p className="hint jkeys mono">J / K move · Y shortlist · N not for me (asks why, then press 1 2 or 3)</p>
      <div className="filter-row" role="group" aria-label="Show">
        <span className="hint">Experience:</span>
        <button type="button" className={pill(view === "default")} aria-pressed={view === "default"} onClick={() => setView("default")}>Says 0–2 yrs · {groups.junior.length}</button>
        <span className="chip">Doesn&apos;t say · {groups.unknown.length}</span>
        <button type="button" className={pill(senior)} aria-pressed={senior} onClick={() => setSenior((v) => !v)}>Looks senior · {groups.senior.length}{senior ? "" : " (hidden)"}</button>
        <span className="hint">Also:</span>
        <button type="button" className={pill(view === "mine")} aria-pressed={view === "mine"} onClick={() => setView(view === "mine" ? "default" : "mine")}>Added by me · {mine.length}</button>
        <button type="button" className={pill(lane)} aria-pressed={lane} onClick={() => setLane((v) => !v)}>Unchecked links · {links.length}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {items.length === 0 ? (
        <div className="placeholder">{total === 0 ? "Nothing to review. Press Find jobs now in Settings, paste a link, or press Alt+J on a job page." : "Nothing in this view."}</div>
      ) : (
        <div className="review">
          <ul className="jlist">
            {items.map((it, i) => (
              <li key={it.id} className="jrow jrow-inbox" data-active={i === idx || undefined} data-lane={it.kind === "link" || undefined}>
                <button type="button" className="jrow-open" onClick={() => { setCursor(i); setAsking(false); }}>
                  {it.kind === "role" ? (
                    <>
                      <span className="jrow-title"><strong>{it.role.role}</strong> · {it.role.company}{it.role.added_by_me && <span className="chip">Added by me</span>}</span>
                      <span className="jrow-meta mono">{it.role.source} · {formatDate(it.role.posted_on ?? it.role.found_at)}</span>
                      <Evidence r={it.role} />
                    </>
                  ) : (
                    <>
                      <span className="jrow-title"><strong>{it.link.title || it.link.url}</strong>{it.link.company ? ` · ${it.link.company}` : ""}<span className="chip">unchecked</span></span>
                      <span className="jrow-meta mono">{it.link.source} · {it.link.reason}</span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {cur && (
            <aside className="review-detail" aria-label="Selected role">
              <h2 className="drawer-title">{cur.kind === "role" ? cur.role.role : cur.link.title || "Unchecked link"}</h2>
              <p className="drawer-sub">{cur.kind === "role" ? cur.role.company : cur.link.company ?? ""}</p>
              {cur.kind === "role" ? (
                <>
                  <p><Evidence r={cur.role} /></p>
                  {cur.role.source_url && <a className="link drawer-apply" href={cur.role.source_url} target="_blank" rel="noopener noreferrer">Open the posting <ExternalLink size={12} strokeWidth={1.5} /></a>}
                  <JdBody text={cur.role.jd_text} />
                </>
              ) : (
                <>
                  <p className="hint">The bot saw this link but could not open it ({cur.link.reason}). Look at it yourself: Y pulls it in as a shortlisted role.</p>
                  <a className="link drawer-apply" href={cur.link.url} target="_blank" rel="noopener noreferrer">Open the link <ExternalLink size={12} strokeWidth={1.5} /></a>
                </>
              )}
              <div className="drawer-foot">
                {asking ? (
                  <>
                    <span className="hint">Why not?</span>
                    {REASONS.map(([r, label], n) => <button key={r} type="button" className="btn secondary" disabled={pending} onClick={() => decide(cur, "no", r)}>{n + 1} · {label}</button>)}
                    <button type="button" className="link" onClick={() => setAsking(false)}>Cancel</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn" disabled={pending} onClick={() => decide(cur, "yes")}><Check size={14} strokeWidth={1.5} /> Y · Shortlist</button>
                    <button type="button" className="btn secondary" disabled={pending} onClick={() => setAsking(true)}><X size={14} strokeWidth={1.5} /> N · Not for me</button>
                  </>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </>
  );
}
