"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Play, Send, Settings, X } from "lucide-react";
import {
  addContact, createAgentToken, listAgentTokens, queueRun, revokeAgentToken, sendNow, setPersonRole, setReachedOut, setStage, triageRole, uploadResume, type AgentToken,
} from "@/app/(app)/jobs/actions";
import { formatDate } from "@/lib/format";
import { useJobsTab } from "@/components/jobs/jobs-tabs";
import { jdBlocks } from "@/lib/jobs/jd";
import {
  PERSON_ROLES, PERSON_ROLE_LABEL, RUN_LABEL, STAGES, STAGE_LABEL, groupByCompany, guessPersonRole, parseRunResult, yearsInfo, type PersonRole, type RunKind, type Stage,
} from "@/lib/jobs/pipeline";
import type { Company, Contact, Draft, Role, Run } from "@/lib/jobs/store";

/** Runs a server action, refreshes the page on success, and returns its error (if any) for display. */
function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      setError(r.ok ? null : (r.error ?? "That did not work."));
      if (r.ok) router.refresh();
    });
  return { act, pending, error };
}

function Jd({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <details className="jd">
      <summary>Job description</summary>
      <p className="jd-text">{text}</p>
    </details>
  );
}

function YearsChip({ years }: { years: string | null }) {
  const y = yearsInfo(years);
  if (!y) return <span className="chip jyears" data-state="unknown">Years not stated</span>;
  return <span className="chip jyears" data-state={y.stretch ? "stretch" : "fit"}>{y.label}{y.stretch ? " · Stretch" : ""}</span>;
}

function JdBody({ text }: { text: string | null }) {
  const blocks = jdBlocks(text);
  if (!blocks.length) return <p className="hint">No description saved for this role.</p>;
  return (
    <div className="jd-read">
      {blocks.map((b, i) =>
        b.kind === "p" ? <p key={i}>{b.text}</p> : <ul key={i}>{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>,
      )}
    </div>
  );
}

/** Inbox: a compact list; Enter or a click opens the role in a right-side drawer. J/K move, Y/N decide. */
export function Inbox({ roles }: { roles: Role[] }) {
  const { act, pending, error } = useAct();
  const tab = useJobsTab();
  const [openId, setOpenId] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const idx = Math.min(cursor, Math.max(roles.length - 1, 0));
  const open = roles.find((r) => r.id === openId) ?? null;

  const decide = (id: string, d: "yes" | "no") => {
    const at = roles.findIndex((r) => r.id === id);
    const next = roles[at + 1] ?? roles[at - 1] ?? null;
    act(() => triageRole(id, d));
    setOpenId(next && openId ? next.id : null);
    if (!next) dialog.current?.close();
  };

  useEffect(() => {
    const dlg = dialog.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable]")) return;
      if (tab !== "inbox") return;
      const cur = open ?? roles[idx];
      if (!cur) return;
      const k = e.key.toLowerCase();
      if (k === "j" || k === "k") {
        e.preventDefault();
        const n = Math.min(Math.max(idx + (k === "j" ? 1 : -1), 0), roles.length - 1);
        setCursor(n);
        if (open) setOpenId(roles[n].id);
        document.getElementById(`role-${roles[n].id}`)?.scrollIntoView({ block: "nearest" });
      } else if (k === "y" || k === "n") {
        if (!pending) decide(cur.id, k === "y" ? "yes" : "no");
      } else if (k === "enter" && !open && !t?.closest("a, button")) {
        setOpenId(cur.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (roles.length === 0) return <div className="placeholder">Inbox zero. Press Find jobs on the Runs tab, or save a role from the extension.</div>;
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="hint jkeys mono">J / K move · Enter open · Y yes · N no</p>
      <ul className="jlist">
        {roles.map((r, i) => (
          <li key={r.id} id={`role-${r.id}`} className="jrow jrow-inbox" data-active={i === idx || undefined}>
            <button type="button" className="jrow-open" onClick={() => { setCursor(i); setOpenId(r.id); }}>
              <span className="jrow-title"><strong>{r.company}</strong> · {r.role}</span>
              <span className="jrow-meta mono">{r.source} · {r.fit ?? "?"} fit · {formatDate(r.found_at)}</span>
            </button>
            <YearsChip years={r.years_asked} />
            <div className="jrow-actions">
              <button type="button" className="btn" disabled={pending} onClick={() => decide(r.id, "yes")}>
                <Check size={14} strokeWidth={1.5} /> Yes
              </button>
              <button type="button" className="btn secondary" disabled={pending} onClick={() => decide(r.id, "no")}>
                <X size={14} strokeWidth={1.5} /> No
              </button>
            </div>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className="drawer"
        aria-label={open ? `${open.company} · ${open.role}` : "Role"}
        onClose={() => setOpenId(null)}
        onClick={(e) => e.target === dialog.current && setOpenId(null)}
      >
        {open && (
          <div className="drawer-body">
            <div className="drawer-head">
              <div>
                <h2 className="drawer-title">{open.role}</h2>
                <p className="drawer-sub">{open.company}</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpenId(null)}><X size={16} strokeWidth={1.5} /></button>
            </div>
            <div className="drawer-chips">
              <YearsChip years={open.years_asked} />
              <span className="chip">{open.fit ?? "?"} fit</span>
              <span className="chip mono">{open.source}</span>
            </div>
            {open.fit_note && <p className="jrow-note">{open.fit_note}</p>}
            {open.source_url && (
              <a className="link drawer-apply" href={open.source_url} target="_blank" rel="noopener noreferrer">
                Open the posting <ExternalLink size={12} strokeWidth={1.5} />
              </a>
            )}
            <JdBody text={open.jd_text} />
            <div className="drawer-foot">
              <button type="button" className="btn" disabled={pending} onClick={() => decide(open.id, "yes")}><Check size={14} strokeWidth={1.5} /> Yes</button>
              <button type="button" className="btn secondary" disabled={pending} onClick={() => decide(open.id, "no")}><X size={14} strokeWidth={1.5} /> No</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

function AddContact({ companyId, count }: { companyId: string; count: number }) {
  const [value, setValue] = useState("");
  const [role, setRole] = useState<PersonRole>("founder");
  const [reached, setReached] = useState(false);
  const { act, pending, error } = useAct();
  if (count >= 8) return null;
  return (
    <form
      className="jcontact-add"
      onSubmit={(e) => {
        e.preventDefault();
        act(async () => {
          const r = await addContact(companyId, value, role, reached);
          if (r.ok) setValue("");
          return r;
        });
      }}
    >
      <select className="input jrole-pick" value={role} aria-label="Their role" onChange={(e) => setRole(e.target.value as PersonRole)}>
        {PERSON_ROLES.map((r) => <option key={r} value={r}>{PERSON_ROLE_LABEL[r]}</option>)}
      </select>
      <input className="input" value={value} placeholder="Name, LinkedIn URL or name <email>" aria-label="Add a person" onChange={(e) => setValue(e.target.value)} />
      <label className="jscope"><input type="checkbox" checked={reached} onChange={(e) => setReached(e.target.checked)} /> Already reached out</label>
      <button type="submit" className="btn secondary" disabled={pending || !value.trim()}>Add</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

function Person({ c }: { c: Contact }) {
  const { act, pending } = useAct();
  const role = c.person_role ?? guessPersonRole(c.title);
  return (
    <li className="jperson" data-reached={c.reached_out || undefined}>
      <select className="input jrole-pick" value={role} aria-label={`Role of ${c.name || "this person"}`} disabled={pending} onChange={(e) => act(() => setPersonRole(c.id, e.target.value))}>
        {PERSON_ROLES.map((r) => <option key={r} value={r}>{PERSON_ROLE_LABEL[r]}</option>)}
      </select>
      <span className="jperson-main">
        {c.reached_out ? (
          <span>{c.name || "Reached out"}</span>
        ) : (
          <>
            {c.linkedin_url ? <a className="link" href={c.linkedin_url} target="_blank" rel="noopener noreferrer">{c.name || "LinkedIn"}</a> : <span>{c.name || "—"}</span>}
            {c.title && <span className="jmuted"> {"·"} {c.title}</span>}
            {c.email ? <span className="mono jmuted"> {"·"} {c.email}</span> : <span className="jmuted"> {"·"} no email yet</span>}
          </>
        )}
      </span>
      <button type="button" className="link jperson-toggle" disabled={pending} aria-pressed={c.reached_out} onClick={() => act(() => setReachedOut(c.id, !c.reached_out))}>
        {c.reached_out ? "Reached out ✓" : "Mark reached out"}
      </button>
    </li>
  );
}

function People({ companyId, contacts }: { companyId: string | null; contacts: Contact[] }) {
  return (
    <div className="jpeople">
      {contacts.length > 0 && <ul className="jcontacts">{contacts.map((c) => <Person key={c.id} c={c} />)}</ul>}
      {companyId && <AddContact companyId={companyId} count={contacts.length} />}
    </div>
  );
}

export function Pipeline({ roles, contacts, drafts }: { roles: Role[]; contacts: Contact[]; drafts: Draft[] }) {
  const { act, pending, error } = useAct();
  if (roles.length === 0) return <div className="placeholder">No approved roles yet. Say Yes to some in the Inbox.</div>;
  const groups = groupByCompany(roles);
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="jlist">
        {groups.map((g) => {
          const people = contacts.filter((c) => c.company_id === g.companyId);
          const needed = people.filter((c) => !c.reached_out && !c.email).length;
          return (
            <li key={g.key} className="jcompany">
              <div className="jcompany-head">
                <h2 className="jcompany-name">{g.company}</h2>
                <span className="mono jmuted">{g.items.length} {g.items.length === 1 ? "role" : "roles"}{needed ? ` · ${needed} need${needed === 1 ? "s" : ""} an email` : ""}</span>
              </div>
              <ul className="jcompany-roles">
                {g.items.map((r) => {
                  const mine = drafts.filter((d) => d.job_id === r.id);
                  return (
                    <li key={r.id} className="jcrole">
                      <div className="jcrole-main">
                        <p className="jrow-title">
                          {r.role}
                          {r.source_url && (
                            <a className="link" href={r.source_url} target="_blank" rel="noopener noreferrer" aria-label="Open the posting">
                              <ExternalLink size={12} strokeWidth={1.5} />
                            </a>
                          )}
                        </p>
                        {mine.length > 0 && (
                          <ul className="jdrafts">
                            {mine.map((d) => (
                              <li key={d.id}>
                                {d.gmail_url ? <a className="link" href={d.gmail_url} target="_blank" rel="noopener noreferrer">{d.subject || "Gmail draft"}</a> : <span>{d.subject || "Draft"}</span>}
                                <span className="mono jmuted"> {"·"} {d.status}</span>
                                {d.status === "drafted" && (
                                  <button type="button" className="link" disabled={pending} onClick={() => act(() => sendNow(d.id))}>
                                    <Send size={12} strokeWidth={1.5} /> Send now
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                        <Jd text={r.jd_text} />
                      </div>
                      <select className="input jstage-pick" value={r.stage} aria-label={`Stage of ${r.role}`} disabled={pending} onChange={(e) => act(() => setStage(r.id, e.target.value))}>
                        {STAGES.map((st) => <option key={st} value={st}>{STAGE_LABEL[st as Stage]}</option>)}
                      </select>
                    </li>
                  );
                })}
              </ul>
              <People companyId={g.companyId} contacts={people} />
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function Companies({ companies, contacts, roles }: { companies: Company[]; contacts: Contact[]; roles: Role[] }) {
  const [source, setSource] = useState("all");
  const [yc, setYc] = useState(false);
  const sources = [...new Set(companies.flatMap((c) => c.sources))].sort();
  const shown = companies.filter((c) => (source === "all" || c.sources.includes(source)) && (!yc || c.yc));
  return (
    <>
      <div className="filter-row" role="group" aria-label="Filter companies">
        {["all", ...sources].map((s) => (
          <button key={s} type="button" className="chip chip-btn chip-idle" aria-pressed={source === s} onClick={() => setSource(s)}>{s === "all" ? "All sources" : s}</button>
        ))}
        <button type="button" className="chip chip-btn chip-idle" aria-pressed={yc} onClick={() => setYc((v) => !v)}>YC</button>
      </div>
      {shown.length === 0 ? <div className="placeholder">No companies match.</div> : (
        <ul className="jlist">
          {shown.map((c) => {
            const n = roles.filter((r) => r.company_id === c.id).length;
            const people = contacts.filter((p) => p.company_id === c.id);
            return (
              <li key={c.id} className="jrow jcomp">
                <div className="jrow-main">
                  <p className="jrow-title">
                    <strong>{c.name}</strong>
                    {c.yc && <span className="chip">YC{c.yc_batch ? ` ${c.yc_batch}` : ""}</span>}
                    {c.site && (
                      <a className="link" href={c.site} target="_blank" rel="noopener noreferrer" aria-label={`${c.name} website`}>
                        {c.site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")} <ExternalLink size={12} strokeWidth={1.5} />
                      </a>
                    )}
                  </p>
                  <p className="jrow-note">{c.about ?? "No description yet. The next Find jobs run fills it in."}</p>
                  <p className="jrow-meta mono">{c.sources.join(", ")} {"\u00b7"} {n} {n === 1 ? "role" : "roles"}</p>
                  <details className="jd">
                    <summary>People ({people.length})</summary>
                    <People companyId={c.id} contacts={people} />
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function RunDetail({ run }: { run: Run }) {
  const res = parseRunResult(run.result);
  return (
    <>
      {res && (
        <div className="jrun-res">
          <p className="jrow-meta mono">
            {res.found.length} {res.found.length === 1 ? "role" : "roles"} found {"\u00b7"} {res.inbox_adds} new in the Inbox{res.cost_usd ? ` \u00b7 API-equivalent $${res.cost_usd.toFixed(2)} (on Pro this uses your session limit)` : ""}
          </p>
          {res.found.length > 0 && (
            <ul className="jrun-found">
              {res.found.map((f, i) => (
                <li key={f.id ?? i}>
                  {f.url ? <a className="link" href={f.url} target="_blank" rel="noopener noreferrer">{f.company} {"\u00b7"} {f.role}</a> : <span>{f.company} {"\u00b7"} {f.role}</span>}
                  {f.years && <span className="mono jmuted"> {"\u00b7"} {f.years} yrs</span>}
                </li>
              ))}
            </ul>
          )}
          {res.coverage.length > 0 && (
            <table className="jcov">
              <caption className="visually-hidden">Coverage per source</caption>
              <thead><tr><th scope="col">Source</th><th scope="col">Seen</th><th scope="col">Opened</th><th scope="col">Passed</th><th scope="col">Note</th></tr></thead>
              <tbody>
                {res.coverage.map((c) => (
                  <tr key={c.source} data-empty={c.seen === 0 || undefined}>
                    <th scope="row" className="mono">{c.source}</th>
                    <td className="mono">{c.seen}</td><td className="mono">{c.opened}</td><td className="mono">{c.passed}</td>
                    <td>{c.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      {run.log && (
        <details className="jd">
          <summary>Log</summary>
          <pre className="jd-text mono">{run.log.slice(-4000)}</pre>
        </details>
      )}
    </>
  );
}

const BUTTONS: RunKind[] = ["find-jobs", "find-people", "draft-all", "run-all"];

export function Runs({ runs }: { runs: Run[] }) {
  const { act, pending, error } = useAct();
  return (
    <>
      <div className="row jruns-buttons">
        {BUTTONS.map((k) => (
          <button key={k} type="button" className={k === "run-all" ? "btn" : "btn secondary"} disabled={pending} onClick={() => act(() => queueRun(k))}>
            <Play size={14} strokeWidth={1.5} /> {RUN_LABEL[k]}
          </button>
        ))}
      </div>
      <p className="hint">Runs happen on your laptop (Chrome signed in to LinkedIn and Apollo), picked up within a minute. Drafts go to Gmail; nothing is sent unless you press Send now.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {runs.length === 0 ? <div className="placeholder">No runs yet.</div> : (
        <ul className="jlist">
          {runs.map((r) => (
            <li key={r.id} className="jrow">
              <div className="jrow-main">
                <p className="jrow-title"><strong>{RUN_LABEL[r.kind as RunKind] ?? r.kind}</strong> <span className="chip" data-status={r.status}>{r.status}</span></p>
                <p className="jrow-meta mono">{r.trigger} · {formatDate(r.created_at)}{r.finished_at && r.started_at ? ` · ${Math.round((+new Date(r.finished_at) - +new Date(r.started_at)) / 1000)} s` : ""}</p>
                <RunDetail run={r} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The two places an agent token goes. A new one with the same name replaces the old. */
const TOKEN_PRESETS = [
  { name: "Cloud sync", scopes: ["jobs", "cold-email"], use: "Claude cloud environment → HUB_AGENT_TOKEN" },
  { name: "Email tracker", scopes: ["cold-email"], use: "Email-tracker extension → Settings → Inspiration hub" },
] as const;

/** Resume upload and agent tokens (for the cloud sync and the email-tracker). */
export function JobsSettings({ resume }: { resume: { name: string; uploaded_at: string } | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tokens, setTokens] = useState<AgentToken[]>([]);
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const { act, pending, error } = useAct();

  async function open() {
    setFresh(null);
    setTokenError(null);
    dialog.current?.showModal();
    setTokens(await listAgentTokens());
  }

  async function create(preset: (typeof TOKEN_PRESETS)[number]) {
    if (creating) return; // one click, one token
    setCreating(preset.name);
    setTokenError(null);
    const r = await createAgentToken(preset.name, [...preset.scopes]);
    setCreating(null);
    if (!r.ok) return setTokenError(r.error);
    setCopied(false);
    setFresh({ name: preset.name, token: r.token });
    setTokens(r.tokens);
  }

  async function revoke(id: string) {
    setTokens((list) => list.map((t) => (t.id === id ? { ...t, revoked_at: new Date().toISOString() } : t)));
    const r = await revokeAgentToken(id);
    if (!r.ok) {
      setTokenError(r.error);
      setTokens(await listAgentTokens());
    }
  }

  return (
    <>
      <button type="button" className="link ext-link" onClick={open}><Settings size={14} strokeWidth={1.5} aria-hidden /> Settings</button>
      <dialog ref={dialog} className="lightbox" aria-labelledby="jobs-settings" onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
        <div className="lightbox-body">
          <div className="send-head">
            <h2 id="jobs-settings">Jobs settings</h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}><X size={14} strokeWidth={1.5} /></button>
          </div>
          <form className="field" action={(f) => act(() => uploadResume(f))}>
            <label htmlFor="resume">Resume (attached to every draft)</label>
            <p className="hint">{resume ? `Current: ${resume.name}, ${formatDate(resume.uploaded_at)}` : "None uploaded yet."}</p>
            <div className="row">
              <input id="resume" name="resume" type="file" accept="application/pdf" className="input" />
              <button type="submit" className="btn secondary" disabled={pending}>Upload</button>
            </div>
          </form>
          <div className="field">
            <span className="send-label">Agent tokens</span>
            <p className="hint">One per place. Making a new one replaces (revokes) the old one with the same name. Shown once.</p>
            {fresh ? (
              <div className="ext-fresh">
                <span className="hint">{fresh.name} token (ends …{fresh.token.slice(-4)})</span>
                <code className="mono ext-token">{fresh.token}</code>
                <div className="row">
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={async () => {
                      await navigator.clipboard.writeText(fresh.token);
                      setCopied(true);
                    }}
                  >
                    {copied ? "Copied" : "Copy"}
                  </button>
                  <button type="button" className="link" onClick={() => setFresh(null)}>Done</button>
                </div>
              </div>
            ) : (
              <div className="row">
                {TOKEN_PRESETS.map((p) => (
                  <button key={p.name} type="button" className="btn secondary" disabled={!!creating} onClick={() => create(p)} title={p.use}>
                    {creating === p.name ? "Creating…" : `New ${p.name} token`}
                  </button>
                ))}
              </div>
            )}
            {tokenError && <p className="error" role="alert">{tokenError}</p>}
            <ul className="ext-list">
              {tokens.filter((t) => !t.revoked_at).map((t) => (
                <li key={t.id}>
                  <span>{t.name} <span className="mono ext-meta">…{t.hint ?? "????"}</span></span>
                  <span className="mono ext-meta">{t.scopes.join(", ")} · made {formatDate(t.created_at)}{t.last_used_at ? ` · used ${formatDate(t.last_used_at)}` : " · never used"}</span>
                  <button type="button" className="link danger" onClick={() => revoke(t.id)}>Revoke</button>
                </li>
              ))}
            </ul>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      </dialog>
    </>
  );
}
