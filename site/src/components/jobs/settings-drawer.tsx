"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Play, Settings, X } from "lucide-react";
import { createAgentToken, listAgentTokens, queueRun, revokeAgentToken, setTabPaused, uploadResume, type AgentToken } from "@/app/(app)/jobs/actions";
import { useAct } from "@/components/jobs/pipeline";
import { formatDate } from "@/lib/format";
import { parseRunResult, RUN_LABEL, type RunKind } from "@/lib/jobs/pipeline";
import type { Run } from "@/lib/jobs/store";
import { dropHint, isOff, sourceLine, type SourceLine } from "@/lib/jobs/sources";
import { JOB_TABS, type JobTabKey } from "@/lib/jobs/tabs";

export type DrawerPage = "jobs" | "cold-email";

/** The two places an agent token goes. A new one with the same name replaces the old. */
const TOKEN_PRESETS = [
  { name: "Cloud sync", scopes: ["jobs", "cold-email"], use: "Claude cloud environment → HUB_AGENT_TOKEN" },
  { name: "Email tracker", scopes: ["cold-email"], use: "Email-tracker extension → Settings → Inspiration hub" },
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="dsec">
      <h3 className="dsec-title">{title}</h3>
      {children}
    </section>
  );
}

function Tokens({ only }: { only?: string }) {
  const [tokens, setTokens] = useState<AgentToken[]>([]);
  const [fresh, setFresh] = useState<{ name: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => void listAgentTokens().then(setTokens), []);
  const presets = TOKEN_PRESETS.filter((p) => !only || p.name === only);

  async function create(p: (typeof TOKEN_PRESETS)[number]) {
    if (creating) return;
    setCreating(p.name);
    setErr(null);
    const r = await createAgentToken(p.name, [...p.scopes]);
    setCreating(null);
    if (!r.ok) return setErr(r.error);
    setCopied(false);
    setFresh({ name: p.name, token: r.token });
    setTokens(r.tokens);
  }
  async function revoke(id: string) {
    setTokens((l) => l.map((t) => (t.id === id ? { ...t, revoked_at: new Date().toISOString() } : t)));
    const r = await revokeAgentToken(id);
    if (!r.ok) {
      setErr(r.error);
      setTokens(await listAgentTokens());
    }
  }
  return (
    <>
      <p className="hint">One per place. Making a new one replaces the old one with the same name. Shown once.</p>
      {fresh ? (
        <div className="ext-fresh">
          <span className="hint">{fresh.name} token (ends …{fresh.token.slice(-4)})</span>
          <code className="mono ext-token">{fresh.token}</code>
          <div className="row">
            <button type="button" className="btn secondary" onClick={async () => { await navigator.clipboard.writeText(fresh.token); setCopied(true); }}>{copied ? "Copied" : "Copy"}</button>
            <button type="button" className="link" onClick={() => setFresh(null)}>Done</button>
          </div>
        </div>
      ) : (
        <div className="row">
          {presets.map((p) => (
            <button key={p.name} type="button" className="btn secondary" disabled={!!creating} onClick={() => create(p)} title={p.use}>{creating === p.name ? "Creating…" : `New ${p.name} token`}</button>
          ))}
        </div>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <ul className="ext-list">
        {tokens.filter((t) => !t.revoked_at && (!only || t.name === only)).map((t) => (
          <li key={t.id}>
            <span>{t.name} <span className="mono ext-meta">…{t.hint ?? "????"}</span></span>
            <span className="mono ext-meta">{t.scopes.join(", ")} · made {formatDate(t.created_at)}{t.last_used_at ? ` · used ${formatDate(t.last_used_at)}` : " · never used"}</span>
            <button type="button" className="link danger" onClick={() => revoke(t.id)}>Revoke</button>
          </li>
        ))}
      </ul>
    </>
  );
}

function JobsSections({ resume, runs, sources, paused }: { resume: { name: string; uploaded_at: string } | null; runs: Run[]; sources: SourceLine[]; paused: JobTabKey[] }) {
  const { act, pending, error } = useAct();
  const coverage = runs.map((r) => parseRunResult(r.result)).find((r) => r && r.coverage.length)?.coverage ?? [];
  return (
    <>
      <Section title="What I'm looking for">
        <div className="chips">
          {["APM", "Associate PM", "Founder's Office", "Product Analyst"].map((c) => <span key={c} className="chip">{c}</span>)}
        </div>
        <p className="hint">Years 0–2 · India + remote · up to 1000 staff · posted in the last 14 days.</p>
      </Section>
      <Section title="Sources · last run (kept / seen)">
        {sources.length > 0 ? (
          <ul className="ext-list">
            {sources.map((s) => (
              <li key={s.source}>
                <span className="mono">{s.source}</span>
                <span className="mono ext-meta">{sourceLine(s)}{s.note && !isOff(s) ? ` · ${s.note}` : ""}{dropHint(s) ? " · kept nothing in 3 runs, consider dropping" : ""}</span>
              </li>
            ))}
          </ul>
        ) : coverage.length === 0 ? (
          <p className="hint">No source numbers yet. They appear after the next run.</p>
        ) : (
          <ul className="ext-list">
            {coverage.map((c) => (
              <li key={c.source}>
                <span className="mono">{c.source}</span>
                <span className="mono ext-meta">{c.passed} / {c.seen}{c.note ? ` · ${c.note}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Tabs">
        <p className="hint">Working or Paused, set by hand. Paused turns that tab&apos;s runs and counts off.</p>
        <ul className="ext-list">
          {JOB_TABS.map((t) => (
            <li key={t.key}>
              <span>{t.label}</span>
              <button type="button" className="chip chip-btn jtile-state" data-paused={paused.includes(t.key)} disabled={pending} aria-pressed={paused.includes(t.key)} onClick={() => act(() => setTabPaused(t.key, !paused.includes(t.key)))}>{paused.includes(t.key) ? "Paused" : "Working"}</button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Runs">
        <p className="hint">Automatic: every day at 5:45, before the 6:00 brief (the laptop wakes for it), skipped if a fetch ran in the last 12 hours. Runs happen on your laptop, with no browser and no paid tools.</p>
        <div className="row jruns-buttons">
          {(["fetch-jobs", "find-jobs", "find-people", "draft-all"] as RunKind[]).map((k) => (
            <button key={k} type="button" className={k === "fetch-jobs" ? "btn" : "btn secondary"} disabled={pending} onClick={() => act(() => queueRun(k))}>
              <Play size={14} strokeWidth={1.5} /> {k === "fetch-jobs" ? "Find jobs now" : RUN_LABEL[k]}
            </button>
          ))}
        </div>
        {runs.length > 0 && (
          <details className="jd">
            <summary>Last {runs.length} runs</summary>
            <ul className="ext-list">
              {runs.map((r) => (
                <li key={r.id}>
                  <span>{RUN_LABEL[r.kind as RunKind] ?? r.kind} <span className="chip" data-status={r.status}>{r.status}</span></span>
                  <span className="mono ext-meta">{r.trigger} · {formatDate(r.created_at)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Section>
      <Section title="Resume · agent tokens">
        <form className="field" action={(f) => act(() => uploadResume(f))}>
          <p className="hint">{resume ? `Current: ${resume.name}, ${formatDate(resume.uploaded_at)}` : "No resume uploaded yet. It is attached to every draft."}</p>
          <div className="row">
            <input id="resume" name="resume" type="file" accept="application/pdf" className="input" aria-label="Resume PDF" />
            <button type="submit" className="btn secondary" disabled={pending}>Upload</button>
          </div>
        </form>
        <Tokens />
        {error && <p className="error" role="alert">{error}</p>}
      </Section>
      <Section title="Other">
        <Link className="link" href="/jobs/saved">Saved postings (older paste list)</Link>
      </Section>
    </>
  );
}

function ColdEmailSections({ resume }: { resume: { name: string; uploaded_at: string } | null }) {
  return (
    <>
      <Section title="Follow-ups">
        <p className="hint">A nudge is due after 3 quiet days. Nudge writes a Gmail draft in the same thread. It never sends.</p>
      </Section>
      <Section title="Drafting">
        <p className="hint">Founder and HR templates come from the person&apos;s role. Resume attached: {resume ? resume.name : "none uploaded (add it under Jobs settings)"}.</p>
      </Section>
      <Section title="Tracker">
        <Tokens only="Email tracker" />
      </Section>
    </>
  );
}

/** One ⚙ button, one right-hand drawer. Its sections depend on the page. */
export function SettingsDrawer({ page, resume, runs = [], sources = [], paused = [], openOnLoad = false }: { page: DrawerPage; resume: { name: string; uploaded_at: string } | null; runs?: Run[]; sources?: SourceLine[]; paused?: JobTabKey[]; openOnLoad?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (openOnLoad) {
      setOpen(true);
      dialog.current?.showModal();
    }
  }, [openOnLoad]);
  return (
    <>
      <button type="button" className="icon-btn" aria-label="Settings" data-tip="Settings" onClick={() => { setOpen(true); dialog.current?.showModal(); }}>
        <Settings size={16} strokeWidth={1.5} aria-hidden />
      </button>
      <dialog ref={dialog} className="drawer" aria-label={page === "jobs" ? "Jobs settings" : "Cold email settings"} onClose={() => setOpen(false)} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        <div className="drawer-body">
          <div className="drawer-head">
            <h2 className="drawer-title">{page === "jobs" ? "Jobs settings" : "Cold email settings"}</h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}><X size={16} strokeWidth={1.5} /></button>
          </div>
          {open && (page === "jobs" ? <JobsSections resume={resume} runs={runs} sources={sources} paused={paused} /> : <ColdEmailSections resume={resume} />)}
        </div>
      </dialog>
    </>
  );
}
