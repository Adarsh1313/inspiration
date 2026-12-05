"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Play, Square, Terminal } from "lucide-react";
import { runProject } from "@/app/(app)/projects/actions";
import { claudeCommand, serverLabel, topIssues, type ServerRow } from "@/lib/projects/local";
import { copyText } from "@/lib/projects/download";
import type { Project } from "@/lib/projects/store";

export type ProjectExtra = { server: ServerRow | null; next: { line: string; open: number } | null; runner: "on" | "off" };

/** Run locally, Live, Repo, Open in Claude, Next and the open issues: the things done most, above the ideas. */
export function ProjectActions({ project, extra }: { project: Project; extra: ProjectExtra }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const label = serverLabel(extra.server, extra.runner);
  const issues = topIssues(project.issues);
  const claude = claudeCommand(project);

  // While a start/stop is in flight, look again every few seconds.
  useEffect(() => {
    if (label.action !== "wait") return;
    const id = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(id);
  }, [label.action, router]);

  const stale = label.action === "wait" && extra.server && Date.now() - new Date(extra.server.updated_at).getTime() > 90_000;

  return (
    <div className="pact">
      <div className="pact-btns">
        {project.local_path && label.action !== "wait" ? (
          <button type="button" className="chip chip-btn" disabled={pending} onClick={() => start(async () => { const r = await runProject(project.id, label.action === "stop" ? "stop" : "start"); setMsg(r.ok ? null : r.error); router.refresh(); })}>
            {label.action === "stop" ? <Square size={12} strokeWidth={1.5} aria-hidden /> : <Play size={12} strokeWidth={1.5} aria-hidden />} {label.text}
          </button>
        ) : label.action === "wait" ? (
          <span className="chip chip-muted">{label.text}</span>
        ) : null}
        {label.href && <a className="chip chip-btn chip-idle" href={label.href} target="_blank" rel="noopener noreferrer">Open <ExternalLink size={12} strokeWidth={1.5} aria-hidden /></a>}
        {project.live_url && <a className="chip chip-btn chip-idle" href={project.live_url} target="_blank" rel="noopener noreferrer">Live <ExternalLink size={12} strokeWidth={1.5} aria-hidden /></a>}
        {project.repo && <a className="chip chip-btn chip-idle" href={`https://github.com/${project.repo}`} target="_blank" rel="noopener noreferrer">Repo <ExternalLink size={12} strokeWidth={1.5} aria-hidden /></a>}
        {claude && (
          <button type="button" className="chip chip-btn chip-idle" title={claude} onClick={() => void copyText(claude).then(() => setMsg("Copied. Paste it in a terminal."))}>
            <Terminal size={12} strokeWidth={1.5} aria-hidden /> Open in Claude
          </button>
        )}
      </div>
      {stale && <p className="hint">No answer yet. The laptop runner may be off.</p>}
      {extra.server?.status === "failed" && extra.server.note && <p className="error" role="alert">{extra.server.note}</p>}
      {msg && <p className="hint" role="status">{msg}</p>}
      <p className="pact-line">
        <span className="mono">Next</span> {extra.next ? <>{extra.next.line} <span className="jmuted">· {extra.next.open} open {extra.next.open === 1 ? "loop" : "loops"}</span></> : <span className="jmuted">No open loops. They come from Loops.</span>}
      </p>
      <div className="pact-line">
        <span className="mono">Open issues</span>{" "}
        {issues.total === 0 ? (
          <span className="jmuted">{project.repo ? "None." : "Add the GitHub repo to see them."}</span>
        ) : (
          <>
            <ul className="pact-issues">
              {issues.shown.map((i) => (
                <li key={i.number}>
                  <a className="link" href={i.url} target="_blank" rel="noopener noreferrer">#{i.number} {i.title}</a>
                </li>
              ))}
            </ul>
            {project.repo && <a className="link" href={`https://github.com/${project.repo}/issues`} target="_blank" rel="noopener noreferrer">all {issues.total} ↗</a>}
          </>
        )}
      </div>
    </div>
  );
}
