# Hub v4 gap audit (9 Dec 2026)

Compared the approved canvas ("Hub redesign wireframes", 10 boards) with production (inspiration-tau.vercel.app) and the code. All 8 slices of docs/specs/hub-redesign-v4.md are ticked, yet these gaps remain.

## Shared (every page home)
- Shortcuts render twice on Jobs and Loops homes: the page's own Shortcuts block plus PageTools' Controls block (components/page-tools.tsx:35).
- "How it works" is a collapsed `<details>` with one line; the canvas shows the You / Hub / Side paths / Remember lanes open on the home.
- Titles don't match the nav: Projects says "Active projects", Watch notes says "YouTube and X notes". Design uses a bare h1 with no lede.
- "Last run" shows an absolute date ("9 Dec 2026"), canvas says relative ("2h ago").
- Working chips are blue; canvas uses green for working, yellow for paused.
- Count chips lack a space: "Needs follow-up36", "All168".
- Raw px media queries (globals.css 1070–1099) and a dead duplicate `.jhome` rule.

## Today
- Stored brief is in the pre-v4 shape (per-email Cold email rows, "Yesterday", "Everything else waiting is in the Command center"). Code is v4-correct; the brief just needs a rebuild, and old briefs in History keep the old shape.
- "Long view 0" heading while one item is listed.
- "Jobs fetch: 1865 found · 0 kept": kept=0 on a big fetch needs checking.
- Needs you says "Approve 25 roles (waiting 17 days)" while Jobs › New shows 1. Counts disagree.
- Calendar reads only loop reminders; stray "Updated <date>" line.
- "and N more" always links to /jobs.

## Jobs home
- Subtitle differs from canvas ("Find roles that fit, then reach the people behind them.").
- No Main action card: the job-link input sits at the bottom of the page as "Add a role you found".
- Funnel has no arrows and isn't monotonic (Sent 9 > Started 8 in 7D).
- Tile labels wrong: History "188 emails sent" (canvas: skipped, archived and closed roles); Cold email tile "0 need a follow-up" while the tracker says 36.
- Paused tiles hide their count ("–"); canvas keeps the count with a pause mark.
- Tile order: Cold email before To be filtered (canvas has the reverse).
- Extra "Draft all ready · Never run" control not on canvas.

## Jobs subpages (Pipeline, History…)
- No breadcrumb "Jobs › Pipeline"; title is the tab name with the home's lede repeated.
- Tab pills have no counts.
- Funnel sits on the left under the tabs; canvas puts funnel + range + Settings on the right, one line.
- Pipeline: Swym shows Draft done, Sent done, but "Not sent". Tile says 11 in progress, list shows 20.
- Company logos render as empty squares on most rows.
- Phone: tab pills wrap mid-word ("To / be / filtered") and clip.

## Cold email
- Missing header: "Checked at …", "↻ Check now" (Sync tracking sits at the page bottom).
- Missing flow strip (approve → Apollo → Gmail draft → you send → opened → replied).
- Sent dates in the future ("14 Dec" when today is 9 Dec); first open before sent.
- Test rows in Job outreach (own address "Schedule send tracking test", northwindrobotics.example.com).
- Duplicate rows for the same thread (Swym ×2).
- 7D funnel (Sent 9) sits above a table of 168 sent; the range doesn't apply to the table.

## Projects
- Title "Active projects", stale lede "Ideas are folded under each card".
- No "+ Add project".
- Claude queue strip not visible on load (empty state hides it).
- Send to Claude is enabled with 0 to-dos; label gets a double space.
- "Sync issues · Never run".
- Open-project panel uses a mustard fill that isn't in tokens.

## Loops
- Close what's due is a link to Today, enabled when nothing is due.
- "Sync loops · Never run", while Today says Loops ran at 12:00 am.
- Duplicate shortcuts (see Shared).

## Watch notes
- Approved home not built: no "Save a video or page" card, no Alt N / Enter keys, no how-it-works, no Videos / Pages / All notes tiles.

## Design
- Grid tiles show a title footer always; canvas says previews only, title on hover.
- Permanent "Add a reference" bar instead of a "+ Add" button.
- Filter popover lacks Variance, Motion and Density (canvas has them; spec dropped them).
- Some tiles render blank or as cropped text posters.

## Thoughts
- Matches canvas.
