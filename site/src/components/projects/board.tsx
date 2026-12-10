"use client";

import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { addProject, reorderProjects, restoreProject } from "@/app/(app)/projects/actions";
import { InfoFlow } from "@/components/info-flow";
import { PageHeader } from "@/components/page-header";
import { topIssues } from "@/lib/projects/local";
import { formatDate } from "@/lib/format";
import { browserClient } from "@/lib/supabase-browser";
import type { DesignPick, Project, ProjectEntry } from "@/lib/projects/store";
import { ProjectCard } from "./project-card";
import type { ClaudeRequest } from "@/lib/projects/requests";
import type { ProjectExtra } from "./project-actions";

const TICK_MS = 30_000;

type Change = { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> };

export function ProjectsBoard({ initialProjects, initialEntries, initialPicks, extras, requests, queue, controls }: { queue: ReactNode; controls: ReactNode; initialProjects: Project[]; initialEntries: ProjectEntry[]; initialPicks: DesignPick[]; extras: Record<string, ProjectExtra>; requests: ClaudeRequest[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [picks, setPicks] = useState(initialPicks);
  const [projects, setProjects] = useState(initialProjects);
  const [entries, setEntries] = useState(initialEntries);
  const [now, setNow] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRepo, setNewRepo] = useState("");

  // Re-evaluate "today" so a card rolls over at midnight IST while the page is open.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  const upsertEntry = useCallback((e: ProjectEntry) => {
    setEntries((all) => {
      const old = all.find((x) => x.id === e.id);
      if (old && old.rev > e.rev) return all; // stale
      return old ? all.map((x) => (x.id === e.id ? e : x)) : [...all, e];
    });
  }, []);
  const removeEntry = useCallback((id: string) => setEntries((all) => all.filter((x) => x.id !== id)), []);
  const patchProject = useCallback((id: string, patch: Partial<Project>) => setProjects((all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p))), []);

  useEffect(() => {
    const supabase = browserClient();
    const channel = supabase
      .channel("projects")
      .on("postgres_changes", { event: "*", schema: "public", table: "project_entries" }, (p: Change) => {
        if (p.eventType === "DELETE") removeEntry(p.old.id as string);
        else upsertEntry(p.new as unknown as ProjectEntry);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "projects" }, (p: Change) => {
        if (p.eventType === "DELETE") return;
        const row = p.new as unknown as Project;
        setProjects((all) => (all.some((x) => x.id === row.id) ? all.map((x) => (x.id === row.id ? { ...x, ...row } : x)) : [...all, row]));
      })
      .subscribe();
    return () => void supabase.removeChannel(channel);
  }, [upsertEntry, removeEntry]);

  const active = projects.filter((p) => !p.archived_at).sort((a, b) => a.position - b.position);
  const archived = projects.filter((p) => p.archived_at);
  const current = active.find((p) => p.id === selected) ?? active[0];

  async function applyOrder(ids: string[]) {
    setProjects((all) => all.map((p) => (ids.includes(p.id) ? { ...p, position: ids.indexOf(p.id) } : p)));
    const r = await reorderProjects(ids);
    setError(r.ok ? null : r.error);
  }

  function step(id: string, dir: -1 | 1) {
    const ids = active.map((p) => p.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void applyOrder(ids);
  }

  async function restore(p: Project) {
    const r = await restoreProject(p.id);
    if (r.ok) patchProject(p.id, { archived_at: null, position: active.length });
    else setError(r.error);
  }

  async function add() {
    const r = await addProject(newName, newRepo);
    if (!r.ok) return setError(r.error);
    setError(null); setAdding(false); setNewName(""); setNewRepo("");
    router.refresh();
  }

  const addBox = adding ? (
    <form className="padd" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <input className="input" autoFocus placeholder="Name" aria-label="Project name" value={newName} onChange={(e) => setNewName(e.target.value)} />
      <input className="input" placeholder="owner/repo (optional)" aria-label="GitHub repo" value={newRepo} onChange={(e) => setNewRepo(e.target.value)} />
      <span className="padd-act"><button type="submit" className="btn">Add</button><button type="button" className="link" onClick={() => setAdding(false)}>Cancel</button></span>
    </form>
  ) : null;

  return (
    <>
      <PageHeader
        title="Projects"
        lede="Run, open and see what is next. Send the to-dos you pick to Claude."
        info={<InfoFlow page="projects" label="Projects" />}
        primary={<button type="button" className="btn" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>Add project</button>}
      />
      <div className="layout-side">
        <div className="layout-main sections">
          <div>
            {addBox}
            {error && <p className="error" role="alert">{error}</p>}
            {active.length === 0 ? (
              <p className="empty">No active projects yet.</p>
            ) : (
              <ul className="rows" aria-label="Projects">
                {active.map((p) => {
                  const on = p.id === current?.id;
                  const queued = requests.filter((r) => r.project_id === p.id && r.status !== "done" && !r.sent_at).length;
                  const issues = topIssues(p.issues).total;
                  const last = entries.reduce((m, e) => (e.project_id === p.id && e.day > m ? e.day : m), "");
                  return (
                    <Fragment key={p.id}>
                      <li>
                        <button type="button" className="row-item prj-row" data-row data-on={on} aria-expanded={on} onClick={() => setSelected(p.id)}>
                          <span className="row-text row-title">{p.name}</span>
                          <span className="row-meta">
                            <span>{issues} {issues === 1 ? "issue" : "issues"}</span>
                            <span>{queued} with Claude</span>
                            <span className="mono">{last ? formatDate(last) : "no notes"}</span>
                          </span>
                        </button>
                      </li>
                      {on && (
                        <li className="swap">
                          <ProjectCard
                            project={p}
                            requests={requests}
                            entries={entries.filter((e) => e.project_id === p.id)}
                            picks={picks.filter((k) => k.project_id === p.id)}
                            onPicks={(next) => setPicks((all) => [...all.filter((k) => k.project_id !== p.id), ...next])}
                            now={now}
                            extra={extras[p.id] ?? { server: null, next: null, runner: "off" }}
                            onEntry={upsertEntry}
                            onGone={removeEntry}
                            onChange={(patch) => patchProject(p.id, patch)}
                            drag={{ dragging: false, onDragStart: () => {}, onDragEnd: () => {}, onDrop: () => {}, onMove: (dir) => step(p.id, dir) }}
                          />
                        </li>
                      )}
                    </Fragment>
                  );
                })}
              </ul>
            )}
          </div>
          {archived.length > 0 && (
            <details className="parchived">
              <summary>Archived <span className="mono">({archived.length})</span></summary>
              <ul>
                {archived.map((p) => (
                  <li key={p.id}>
                    <span>{p.name}</span>
                    <button type="button" className="btn secondary small" onClick={() => void restore(p)}>Restore</button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <aside className="side">
          {queue}
          {controls}
        </aside>
      </div>
    </>
  );
}
