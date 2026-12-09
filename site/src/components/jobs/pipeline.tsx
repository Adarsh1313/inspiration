"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Send } from "lucide-react";
import { addContact, sendNow, setPersonRole, setReachedOut, setStage } from "@/app/(app)/jobs/actions";
import { jdBlocks } from "@/lib/jobs/jd";
import { PERSON_ROLES, PERSON_ROLE_LABEL, STAGES, STAGE_LABEL, groupByCompany, guessPersonRole, yearsInfo, type PersonRole, type Stage } from "@/lib/jobs/pipeline";
import type { Contact, Draft, Role } from "@/lib/jobs/store";

/** Runs a server action, refreshes the page on success, and returns its error (if any) for display. */
export function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      // A thrown action (network drop, a stale tab after a deploy) must not take the page down.
      const r = await fn().catch(() => ({ ok: false, error: "That did not reach the server. Reload and try again." }));
      setError(r.ok ? null : (r.error ?? "That did not work."));
      if (r.ok) router.refresh();
    });
  return { act, pending, error };
}

export function Jd({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <details className="jd">
      <summary>Job description</summary>
      <p className="jd-text">{text}</p>
    </details>
  );
}

export function YearsChip({ years }: { years: string | null }) {
  const y = yearsInfo(years);
  if (!y) return <span className="chip jyears" data-state="unknown">Years not stated</span>;
  return <span className="chip jyears" data-state={y.stretch ? "stretch" : "fit"}>{y.label}{y.stretch ? " · Stretch" : ""}</span>;
}

export function JdBody({ text }: { text: string | null }) {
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
        {c.reached_out ? "Reached out" : "Mark reached out"}
      </button>
    </li>
  );
}

export function People({ companyId, contacts }: { companyId: string | null; contacts: Contact[] }) {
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
