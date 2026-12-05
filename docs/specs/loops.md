# Spec: Loops (Claude Code work, per project)

Status: in progress
Source: wireframe Loops.dc.html (read live), the user's decisions in the hand-over brief.

## Problem Statement

The user works in many Claude Code sessions across projects and loses track of what is done and what is left. Notes live in chat history.

## Solution

A new page `/loops` (side nav, below Projects). Each loop is a card: project chip, title, one line done, one line left, a source line (Claude Code, N sessions, date) and a resume link. A banner at the top says "Yesterday in one line". Filters: Open, Waiting on me, Closed this week.

- **Nightly (automatic)**: the laptop runner job `pnpm runner loops` reads Claude Code transcripts in `~/.claude/projects/*/*.jsonl`, skipping `claude-mem-observer` and temp folders, groups sessions by project folder, and asks Haiku (`claude -p --model haiku`) for up to three loops per project: title, one line done, one line left, a tag (review, decide, next step). Loops are upserted by `(project, title key)`; a loop the user closed stays closed. It also stores the yesterday one-liner.
- **Manual**: "+ Add loop": title, optional chat link (claude.ai or Claude Code), "Summarise the chat for me" or "I'll write it", a note, a reminder date, a project. Closing a loop with ✓ moves it to "Closed this week". Example: WhatsApp API automation.
- **Summarise the chat**: queues a `loop-summary` run for the laptop runner. A Claude Code link or session id is read from the local transcript; a claude.ai link is opened with Claude in Chrome. Haiku writes done / left into the loop.
- **Projects page** reads Loops: each card shows the next open loop's "left" line and the open-loop count.

## User Stories

1. As Adarsh, I want a nightly summary per project so I can pick up where I stopped.
2. As Adarsh, I want one line done and one line left per loop.
3. As Adarsh, I want to add a loop by hand with a link and a reminder.
4. As Adarsh, I want to close a loop with one click.
5. As Adarsh, I want a "yesterday in one line" banner.

## Implementation Decisions

- Migration 0032: `loops` (`id`, `project_id` fk null, `project_label`, `key text unique null`, `title`, `done`, `left_text`, `tag`, `source` (`claude-code|manual`), `chat_url`, `note`, `remind_on date`, `status` (`open|waiting|closed`), `sessions int`, `last_session_at`, `closed_at`, `summary_state` (`none|queued|done|failed`), `created_at`, `updated_at`); run kinds `loops-sync`, `loop-summary`. RLS owner; worker select/insert/update.
- Pure code (tested) in `site/src/lib/loops/`: `parseTranscript(jsonl)` (first user text, last assistant text, timestamps, cwd, session id), `projectKeyFromFolder`, `shouldSkipFolder`, `matchProject`, `loopKey`, `parseLoops(json)`, `yesterdayLine`, `filterLoops`.
- Runner: `tools/src/loops.ts` (nightly job, scheduled 23:30 by the Task Scheduler install script) plus `loop-summary` handled in `tick`.
- Page: server component reading `loops`, a client board with filters, add form (native `<dialog>`), ✓ close. Tokens only, no new motion.

## Testing Decisions

- Vitest on the pure parsers, folder skipping, project matching, `parseLoops`, filters. By hand: add a loop, close it, filter, banner, nightly run against real local transcripts with `--dry-run`.

## Out of Scope

- Editing transcripts, sharing loops, mobile push reminders (the remind date only sorts and highlights).

## Progress

- [x] **A. Migration 0032 + pure logic + tests.**
- [ ] **B. Loops page**: banner, cards, filters, add loop, close, nav entry.
- [ ] **C. Nightly runner job** (`pnpm runner loops`, dry run, Task Scheduler entry) and `loop-summary`.
