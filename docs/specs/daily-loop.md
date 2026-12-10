# Daily loop: right the next morning, with nothing stale

Hub v5 made the runs dependable: on 10 Dec the 6:00 morning batch, the 6:30 Jobs fetch and the every-minute tick all ran. A walk of the whole day (runs, then Today, then acting, then closing) against live data still found five places where the hub is wrong or noisy the next morning. This spec fixes those five places.

## Evidence (live data, 10 Dec)
- The brief is built at 6:02, but the Jobs fetch only starts at 6:30. So the brief's "new roles" are always a day old. The fetch itself takes about 1 minute.
- Needs you shows one item per reply row. Swymcorp has 4 reply rows in one thread, so it fills 4 of the 5 slots. A reply also stays for 7 days even after you answered it.
- Loops groups chats by the last part of the folder name. So `inspiration\tools` becomes a project called "tools" (32 chats), `family-atlas` becomes "atlas", and worktrees become hashes ("b387a8", "landing-page-a304b3"). That leaves 47 open loops and none closed.
- Design: one card (`ai-design-skills-landing-page-skill`) is queued to enrich every morning and fails every time with "Claude returned no cards". That puts a red failed run in Overnight runs each day.

## Decisions (self-grilled, 10 Dec; the user asked for grill, spec and build in one go)
1. **The fetch runs before the brief.** HubRunnerSchedule moves from 6:30 to 5:45. The fetch takes about a minute, so the 6:00 brief counts today's roles. Nothing else about the batch changes.
2. **A reply needs you once per thread, while the last word is theirs.** Reply rows are grouped by thread (the recipient when there is no thread). A thread shows in Needs you only if its newest reply is later than your newest sent email in that thread. The 7-day window stays.
3. **A chat belongs to the repo it ran in.** A subfolder or a worktree counts as its parent repo. Matching tries the folder path after the drive and home folder, from the left: the first run of path parts that starts with a project's name or slug wins (`inspiration-tools` → Inspiration, `family-atlas--claude-worktrees-…` → FamilyAtlas, `Claude-Code-resurface` → Resurface). With no match, the label is the whole remainder (`open-project`, `career-ops`), never the last word or a hash.
4. **One-time cleanup.** Open loops filed under labels that rule 3 no longer produces are closed, so the next sync starts clean. They are closed, not deleted, and Undo or reopen still works.
5. **A card that can't be enriched stops failing.** If Claude's reply has no card list, it counts as "could not read": the run is done, with a line pointing to Design health. The morning batch also won't re-queue a card it already queued in the last 7 days.

Out of scope: closing a loop straight from Today (the Loops page already closes with Undo), and the shell contrast fix (a separate small change).

## Slices
1. **Fetch before brief**: change the time in tools/scripts/install-runner.ps1 and its header comment, then re-run the installer. Done when HubRunnerSchedule's next run is 5:45.
2. **Replies once per thread**: a pure `openReplies()` in lib/today/needs.ts with tests (the 4 Swym rows become 1 item; an answered thread drops out), used by readNeedsRaw and by the brief through the same function.
3. **Loops by repo**: rewrite `matchProject` / label in lib/loops with tests for each folder shape above, run the cleanup, then run `pnpm runner` loops sync once. Done when open loops are at most 3 per project and no group is named after a hash or "tools".
4. **Enrich stops failing**: a runner change plus a design-batch query that skips recently queued slugs. Done when a re-run on that card ends "done".
5. **Proof**: typecheck, tests and build pass. Walk Today and Loops in the browser at desktop and 375 px, then deploy.

## Progress
- [x] 1 Fetch before brief (5:45)
- [x] 2 Replies once per thread, only while the last word is theirs
- [x] 3 Loops grouped by repo + one-time cleanup
- [x] 4 Unreadable card no longer fails or re-queues
- [x] 5 Proof and deploy (typecheck, site tests 377/377 and build pass; deployed bd81d00. Browser walk pending: the pane needs your login. Tools: 10 real-ffmpeg media tests time out at 5 s, untouched by this spec)
