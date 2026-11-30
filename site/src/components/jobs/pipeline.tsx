"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Play, Send, Settings, X } from "lucide-react";
import {
  addContact, createAgentToken, listAgentTokens, queueRun, revokeAgentToken, sendNow, setStage, triageRole, uploadResume, type AgentToken,
} from "@/app/(app)/jobs/actions";
import { formatDate } from "@/lib/format";
import { RUN_LABEL, STAGES, STAGE_LABEL, type RunKind, type Stage } from "@/lib/jobs/pipeline";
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

export function Inbox({ roles }: { roles: Role[] }) {
  const { act, pending, error } = useAct();
  if (roles.length === 0) return <div className="placeholder">Inbox zero. Press Find jobs on the Runs tab, or save a role from the extension.</div>;
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="jlist">
        {roles.map((r) => (
          <li key={r.id} className="jrow">
            <div className="jrow-main">
              <p className="jrow-title">
                <strong>{r.company}</strong> · {r.role}
                {r.source_url && (
                  <a className="link" href={r.source_url} target="_blank" rel="noopener noreferrer" aria-label="Open the posting">
                    <ExternalLink size={12} strokeWidth={1.5} />
                  </a>
                )}
              </p>
              <p className="jrow-meta mono">{r.source} · {r.fit ?? "?"} fit · {formatDate(r.found_at)}</p>
              {r.fit_note && <p className="jrow-note">{r.fit_note}</p>}
              <Jd text={r.jd_text} />
            </div>
            <div className="jrow-actions">
              <button type="button" className="btn" disabled={pending} onClick={() => act(() => triageRole(r.id, "yes"))}>
                <Check size={14} strokeWidth={1.5} /> Yes
              </button>
              <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => triageRole(r.id, "no"))}>
                <X size={14} strokeWidth={1.5} /> No
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function AddContact({ companyId, count }: { companyId: string; count: number }) {
  const [value, setValue] = useState("");
  const { act, pending, error } = useAct();
  if (count >= 5) return null;
  return (
    <form
      className="jcontact-add"
      onSubmit={(e) => {
        e.preventDefault();
        act(async () => {
          const r = await addContact(companyId, value);
          if (r.ok) setValue("");
          return r;
        });
      }}
    >
      <input className="input" value={value} placeholder="Name, LinkedIn URL or name <email>" aria-label="Add a person" onChange={(e) => setValue(e.target.value)} />
      <button type="submit" className="btn secondary" disabled={pending || !value.trim()}>Add</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

function People({ companyId, contacts }: { companyId: string | null; contacts: Contact[] }) {
  return (
    <div className="jpeople">
      {contacts.length > 0 && (
        <ul className="jcontacts">
          {contacts.map((c) => (
            <li key={c.id}>
              {c.linkedin_url ? <a className="link" href={c.linkedin_url} target="_blank" rel="noopener noreferrer">{c.name || "LinkedIn"}</a> : <span>{c.name || "—"}</span>}
              {c.title && <span className="jmuted"> · {c.title}</span>}
              {c.email ? <span className="mono jmuted"> · {c.email}</span> : <span className="jmuted"> · no email yet</span>}
            </li>
          ))}
        </ul>
      )}
      {companyId && <AddContact companyId={companyId} count={contacts.length} />}
    </div>
  );
}

export function Pipeline({ roles, contacts, drafts }: { roles: Role[]; contacts: Contact[]; drafts: Draft[] }) {
  const { act, pending, error } = useAct();
  if (roles.length === 0) return <div className="placeholder">No approved roles yet. Say Yes to some in the Inbox.</div>;
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {STAGES.map((stage) => {
        const inStage = roles.filter((r) => r.stage === stage);
        if (!inStage.length) return null;
        return (
          <section key={stage} className="jstage" aria-label={STAGE_LABEL[stage]}>
            <h2 className="jstage-title">{STAGE_LABEL[stage]} <span className="mono">{inStage.length}</span></h2>
            <ul className="jlist">
              {inStage.map((r) => {
                const people = contacts.filter((c) => c.company_id === r.company_id);
                const mine = drafts.filter((d) => d.job_id === r.id);
                return (
                  <li key={r.id} className="jrow">
                    <div className="jrow-main">
                      <p className="jrow-title">
                        <strong>{r.company}</strong> · {r.role}
                        {r.source_url && (
                          <a className="link" href={r.source_url} target="_blank" rel="noopener noreferrer" aria-label="Open the posting">
                            <ExternalLink size={12} strokeWidth={1.5} />
                          </a>
                        )}
                      </p>
                      <People companyId={r.company_id} contacts={people} />
                      {mine.length > 0 && (
                        <ul className="jdrafts">
                          {mine.map((d) => (
                            <li key={d.id}>
                              {d.gmail_url ? <a className="link" href={d.gmail_url} target="_blank" rel="noopener noreferrer">{d.subject || "Gmail draft"}</a> : <span>{d.subject || "Draft"}</span>}
                              <span className="mono jmuted"> · {d.status}</span>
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
                    <select className="input jstage-pick" value={r.stage} aria-label="Stage" disabled={pending} onChange={(e) => act(() => setStage(r.id, e.target.value))}>
                      {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s as Stage]}</option>)}
                    </select>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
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
            return (
              <li key={c.id} className="jrow">
                <div className="jrow-main">
                  <p className="jrow-title"><strong>{c.name}</strong>{c.yc && <span className="chip">YC{c.yc_batch ? ` ${c.yc_batch}` : ""}</span>}</p>
                  <p className="jrow-meta mono">{c.sources.join(", ")} · {n} {n === 1 ? "role" : "roles"}</p>
                  <People companyId={c.id} contacts={contacts.filter((p) => p.company_id === c.id)} />
                </div>
              </li>
            );
          })}
        </ul>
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
                {r.log && (
                  <details className="jd">
                    <summary>Log</summary>
                    <pre className="jd-text mono">{r.log.slice(-4000)}</pre>
                  </details>
                )}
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
