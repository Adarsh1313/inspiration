# Spec: Projects agent

Status: ready-for-agent
Source: docs/research/hub-v2-grill.md, "Settled" → Projects and "Cloud routines write drafts only". Builds on Active projects (/projects, `projects`, `project_entries`, `/hub-tickets`) and the `claude_requests` queue added by docs/specs/thoughts-v2.md.

## Problem Statement

Ideas for a project live in day blocks on /projects and, since Thoughts v2, in pending `claude_requests` from the wall. Turning them into work still means opening a terminal and running `/hub-tickets`, and nothing builds overnight. Adarsh wants to approve work in the hub and wake up to PRs, without anything merging or running unapproved.

## Solution

- **Send to Claude on a day block:** a block's menu gets "Send to Claude". It creates a pending `claude_requests` row (`source = 'projects'`, the block's text, its project) with an optional one-line ask, like the Thoughts sheet.
- **Claude queue on /projects:** a section above the cards lists pending requests from Thoughts and day blocks: source, project (changeable), the text, the ask, Approve and Reject. A badge in the side nav shows the pending count.
- **Approve → issue now:** Approve creates a GitHub issue in the project's linked repo from the hub (title from the ask or the first line, body with the quoted text and a footer), labelled `hub-agent`. The request becomes `approved` with the issue URL; a day block becomes ticketed. A project with no repo can't be approved (the button says "Link a repo first"). Reject marks it `rejected`.
- **Nightly PRs:** a Claude cloud routine at 12:00 am IST runs only if there are open `hub-agent` issues without a PR in linked repos. For each, it works on a new branch `hub-agent/<issue-number>-<slug>`, opens one PR that closes the issue, and never merges or pushes to the default branch. It skips an issue it can't finish and comments why.
- **Status from GitHub:** the queue's "Approved" tab shows each request with its issue and, read live from GitHub, whether a PR is open, merged or closed.

## User Stories

1. As Adarsh, I want "Send to Claude" on a day block, so that a project idea becomes queued work in one click.
2. As Adarsh, I want one queue on /projects for requests from Thoughts and day blocks, so that I approve everything in one place.
3. As Adarsh, I want to change a request's project before approving, so that a Thoughts request lands in the right repo.
4. As Adarsh, I want Approve to create the GitHub issue straight away with my text quoted, so that I can see exactly what Claude will work on.
5. As Adarsh, I want Reject to drop a request without touching GitHub, so that stray ideas cost nothing.
6. As Adarsh, I want a project without a linked repo to be blocked from approval with a clear reason, so that nothing goes to the wrong place.
7. As Adarsh, I want a nightly routine to open one PR per approved issue on its own branch, so that I wake up to reviewable work.
8. As Adarsh, I want the routine never to merge, push to main or touch unlinked repos, so that I stay in control.
9. As Adarsh, I want the routine to skip nights with nothing queued, so that it doesn't use my Claude usage for nothing.
10. As Adarsh, I want to see each approved request's issue and PR state in the hub, so that I know what is waiting for review.
11. As Adarsh, I want a pending count in the side nav, so that I notice new requests.

## Implementation Decisions

**Schema (one migration)**
- `claude_requests`: `source` check gains `projects`; add `entry_id` (nullable FK → `project_entries`, set null), `issue_url` (text), `issue_number` (int), `decided_at`.

**GitHub from the hub**
- `GITHUB_TOKEN` env (fine-grained PAT: Issues read/write and Pull requests read on the linked repos only). Server-only module `site/src/lib/github.ts`: `createIssue(repo, title, body, labels)`, `issuePrState(repo, number)` (finds a linked PR via the issue timeline / search `is:pr <number> in:body`), using `fetch` against api.github.com. The label `hub-agent` is created on first use (422 "already exists" ignored).
- Pure `issueFromRequest(request, project, today)` → `{ title, body }`: title = the ask, else the first non-empty line, trimmed to 70 chars; body = **Goal**, **From the hub** (text quoted, one `>` per line), source and date footer. Tested.
- Server actions: `approveRequest(id, projectId)`, `rejectRequest(id)`, `setRequestProject(id, projectId)`. Approve is idempotent: if `issue_url` is set it returns it.

**Routine**
- `docs/routines/projects-agent.md`: the routine's prompt (work is found with `gh search issues --label hub-agent`, which only exists on linked repos; rules: one PR per issue, branch name, never merge, never push to default, skip with a comment when blocked, stop if nothing is open). Adarsh creates it once with `/schedule` (12:00 am IST daily); this spec only ships the prompt (setup notes are at its top).
- `/hub-tickets` stays for the terminal flow; it ignores requests (it reads entries only) and still marks blocks ticketed.

**UI**
- /projects: "Claude queue" section (Pending / Approved tabs, hidden when both are empty), each request as a row card using existing tokens. Day block menu: "Send to Claude" opens the same sheet pattern as Thoughts (project fixed, optional ask).
- Side nav Projects row shows the pending count in Mono, like other counts.
- Every write logs a `Projects` action event if the action-events table exists; otherwise skip.

## Testing Decisions

- Vitest: `issueFromRequest` (ask vs first line, 70-char trim, quoting, footer), repo guard (no repo → refused), approve idempotency through the pure decision helper.
- `github.ts` against a stubbed `fetch`: create issue posts the right payload; label 422 ignored; PR state mapping (none / open / merged / closed).
- By hand: send a day block, approve it, see the issue on GitHub with the label; reject one; run the routine prompt once by hand in a test repo and see a PR that closes the issue.

## Out of Scope

- Auto-merge, CI babysitting, or review by the routine.
- Running anything locally from the hub (the local hub worker belongs to the jobs-pipeline spec).
- Editing issues from the hub after approval.

## Further Notes

- Grill answer: approve creates the issue at once from the hub; the PR comes from the nightly routine.
- Adarsh must add `GITHUB_TOKEN` to Vercel (and `site/.env.local` for local use).

## Progress

- [x] **A. Queue and approve**: migration, `issueFromRequest` + tests, `github.ts` + tests, Claude queue on /projects (pending, approve, reject, change project), nav count.
- [x] **B. Day block Send to Claude**: block menu item and sheet, `entry_id` link, ticketed on approve.
- [x] **C. Approved tab + routine**: issue / PR state from GitHub, `docs/routines/projects-agent.md` with `/schedule` setup notes.
