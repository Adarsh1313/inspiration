# Spec: Projects revamp (one action card per project)

Status: in progress
Source: wireframe Projects.dc.html, the user's decisions. Builds on docs/specs/active-projects.md and docs/specs/projects-agent.md.

## Problem Statement

A project card holds ideas but none of the actions the user takes most: start the app locally, open the live site or repo, see what is next and which issues are open.

## Solution

Each card on `/projects` shows, above the fold: name, a chip (open loops, open issues), four buttons, **Next** and **Open issues**. The ideas dump and "turn into issue" stay, folded under the card.

- **▶ Run locally**: the hub inserts a `run_requests` row (`project-run`, payload `{project_id, action: "start"}`). The laptop runner starts `pnpm dev` in the project's `local_path` (detached), finds the port from its output, and writes `project_servers`. The card shows "● Running :3000" with an Open link; clicking again queues `stop`, and the runner kills the process tree. Only works while the laptop runner is on; the card says so when no request was picked up for a minute.
- **Live ↗** (`live_url`), **Repo ↗** (`github.com/<repo>`), **Open in Claude**: copies `cd "<local_path>"; claude` (and links the newest loop's chat when it has one). A project without the field hides the button.
- **Next**: the first open loop's "left" line for that project (from Loops).
- **Open issues**: up to three titles with numbers, "all ↗" to GitHub. The runner pulls them with `gh issue list --repo <repo> --state open --json number,title,url` every 15 minutes and on demand, cached on the project row.

## User Stories

1. As Adarsh, I want one click to start a project's dev server and one to stop it.
2. As Adarsh, I want live, repo and Claude one click away.
3. As Adarsh, I want to see what is next and the open issues without opening GitHub.
4. As Adarsh, I want my ideas dump kept.

## Implementation Decisions

- Migration 0033: `project_servers` (`project_id pk`, `status` (`starting|running|stopping|stopped|failed`), `pid`, `port`, `url`, `note`, `updated_at`), `projects.issues jsonb`, `projects.issues_synced_at`; run kinds `project-run`, `project-sync`. Worker select/insert/update; owner full.
- Pure (tested): `extractPort(logText)`, `startArgs(project)`, `runnerLiveness(lastSeen, now)`, `topIssues`, `nextLine(loops)`, `claudeCommand(project)`, `serverLabel(server)`.
- Runner (`tools/src/projects-run.ts`): handles `project-run` and `project-sync` before the heavy run is claimed, so a stop request is never queued behind a 25 minute Find. Windows: `spawn("pnpm", ["dev"], {detached, shell})`, kill with `taskkill /PID <pid> /T /F`.
- Safety: only a project's own registered `local_path` is used, `pnpm dev` is the only command, `gh` is read-only.

## Testing Decisions

- Vitest on the pure helpers. By hand: start and stop the hub's own dev server from its card (port 3000 is the running preview, so the test uses another registered project or the runner against a scratch folder), issues appear after `project-sync`.

## Out of Scope

- Running arbitrary commands, build or deploy, remote machines.

## Progress

- [x] **A. Migration 0033 + pure helpers + tests.**
- [x] **B. Runner**: `project-run`, `project-sync` handlers, liveness.
- [ ] **C. Card UI**: buttons, Next, issues, ideas folded under the card, run state polling.
