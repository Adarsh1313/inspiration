"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Search, X } from "lucide-react";
import { setCompanyNotes } from "@/app/(app)/jobs/actions";
import { People, useAct } from "@/components/jobs/pipeline";
import { filterBook, friendList, type BookFilter, type BookRow } from "@/lib/jobs/companies";
import type { Contact } from "@/lib/jobs/store";

const host = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** The lookup book: search, four columns, a side panel for people and notes. */
export function CompaniesBook({ rows, contacts }: { rows: BookRow[]; contacts: Contact[] }) {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<BookFilter>("contacts");
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { act, pending, error } = useAct();
  const [notes, setNotes] = useState("");

  const shown = filterBook(rows, { q, mode });
  const open = rows.find((r) => r.id === openId) ?? null;
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    setNotes(open?.notes ?? "");
  }, [open]);

  const count = (m: BookFilter) => filterBook(rows, { q: "", mode: m }).length;
  const pill = (on: boolean) => (on ? "chip chip-btn" : "chip chip-btn chip-idle");
  return (
    <>
      <div className="cbook-tools">
        <label className="cbook-search">
          <Search size={14} strokeWidth={1.5} aria-hidden />
          <input className="input" value={q} placeholder="Search company, person or domain…" aria-label="Search companies" onChange={(e) => setQ(e.target.value)} />
        </label>
        <button
          type="button"
          className="btn secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(friendList(shown));
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Copied" : "Copy list for a friend"}
        </button>
      </div>
      <div className="filter-row" role="group" aria-label="Filter companies">
        <button type="button" className={pill(mode === "contacts")} aria-pressed={mode === "contacts"} onClick={() => setMode("contacts")}>Has contacts · {count("contacts")}</button>
        <button type="button" className={pill(mode === "emailed")} aria-pressed={mode === "emailed"} onClick={() => setMode("emailed")}>Emailed before · {count("emailed")}</button>
        <button type="button" className={pill(mode === "all")} aria-pressed={mode === "all"} onClick={() => setMode("all")}>All · {count("all")}</button>
      </div>
      {shown.length === 0 ? (
        <div className="placeholder">No companies match.</div>
      ) : (
        <div className="cbook" role="table" aria-label="Companies">
          <div className="cbook-row cbook-head" role="row">
            <span role="columnheader">Company</span><span role="columnheader">People</span><span role="columnheader">Last contact</span><span role="columnheader">Links</span>
          </div>
          {shown.slice(0, 100).map((r) => (
            <div key={r.id} className="cbook-row" role="row">
              <span role="cell"><button type="button" className="link cbook-name" onClick={() => setOpenId(r.id)}>{r.name}</button>{r.yc && <span className="chip">YC</span>}</span>
              <span role="cell" className="jmuted">
                {r.people.length === 0 ? <button type="button" className="link" onClick={() => setOpenId(r.id)}>+ add person</button> : r.people.length <= 2 ? r.people.map((p) => p.name || p.email || "—").join(" · ") : <button type="button" className="link" onClick={() => setOpenId(r.id)}>{r.people.length} people</button>}
              </span>
              <span role="cell" className="jmuted">{r.lastLabel}</span>
              <span role="cell">
                {r.site && <a className="link" href={r.site} target="_blank" rel="noopener noreferrer" title={host(r.site)}>site</a>}
                {r.site && r.jobs_url && " · "}
                {r.jobs_url && <a className="link" href={r.jobs_url} target="_blank" rel="noopener noreferrer">jobs</a>}
              </span>
            </div>
          ))}
          {shown.length > 100 && <p className="hint">Showing 100 of {shown.length}. Search to narrow.</p>}
        </div>
      )}
      <dialog ref={dialog} className="drawer" aria-label={open?.name ?? "Company"} onClose={() => setOpenId(null)} onClick={(e) => e.target === dialog.current && setOpenId(null)}>
        {open && (
          <div className="drawer-body">
            <div className="drawer-head">
              <div>
                <h2 className="drawer-title">{open.name}</h2>
                <p className="drawer-sub">{open.lastLabel === "never" ? "Never contacted" : open.lastLabel}</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpenId(null)}><X size={16} strokeWidth={1.5} /></button>
            </div>
            {open.site && <a className="link drawer-apply" href={open.site} target="_blank" rel="noopener noreferrer">{host(open.site)} <ExternalLink size={12} strokeWidth={1.5} /></a>}
            <section className="dsec">
              <h3 className="dsec-title">People ({open.people.length})</h3>
              <People companyId={open.id} contacts={contacts.filter((c) => c.company_id === open.id)} />
            </section>
            <section className="dsec">
              <h3 className="dsec-title">Notes</h3>
              <textarea className="input" rows={4} value={notes} aria-label="Notes" onChange={(e) => setNotes(e.target.value)} />
              <div className="row">
                <button type="button" className="btn secondary" disabled={pending || notes === (open.notes ?? "")} onClick={() => act(() => setCompanyNotes(open.id, notes))}>Save notes</button>
              </div>
              {error && <p className="error" role="alert">{error}</p>}
            </section>
          </div>
        )}
      </dialog>
    </>
  );
}
