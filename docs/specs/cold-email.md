# Spec: Cold email

Status: ready-for-agent
Source: docs/research/hub-v2-grill.md (Settled → Cold email; Round 3 "Cold email stays its own page"). Builds on /jobs/cold-email (placeholder), docs/specs/jobs-pipeline.md (`agent_tokens`, `run_requests`, `drafts`, contacts) and Adarsh's email-tracker extension (`C:\Users\Adarsh\email-tracker`, repo Adarsh1313/email-tracker).

## Problem Statement

Sent cold emails and their opens live only inside the email-tracker extension. The hub can't show who opened, who replied or who needs a follow-up, and following up means writing each nudge by hand.

## Solution

- **Push from the tracker:** the email-tracker extension gains a "Hub sync" setting (hub URL + agent token with the `cold-email` scope). After each open sync and each send, it pushes a summary per tracked email to the hub: tracker id, recipient, company (from the domain unless set), subject, sent, first open, last activity, open count, replied, bounced. The tracker's own Worker still stores no names or addresses.
- **/jobs/cold-email:** a list of sent emails, newest first, with filters: Needs follow-up (opened, no reply, older than the tracker's follow-up days), Opened, Not opened, Replied, All. Each row: recipient, company, subject, sent, opens, last activity, the linked role if any.
- **Nudge:** a Nudge button on a row queues a follow-up draft (`run_requests` kind `nudge`). The 12am action sync (cloud) writes the follow-up as a Gmail draft in the same thread and marks it drafted; it never sends. No automatic follow-ups.
- **Jobs → Outreach:** the Pipeline's Reached out / Replied stages read the same rows; a "Outreach" link on /jobs opens /jobs/cold-email filtered to emails linked to roles.
- **Matching:** an email links to a role when its recipient matches a contact's email, else when the company matches a company with one open role.

## User Stories

1. As Adarsh, I want every tracked cold email in the hub with opens and replies, so that I see outreach in one place.
2. As Adarsh, I want a Needs follow-up filter, so that I know whom to nudge.
3. As Adarsh, I want a Nudge button that queues a follow-up draft, so that following up is one click.
4. As Adarsh, I want nudges drafted overnight and never sent, so that I review every message.
5. As Adarsh, I want emails linked to the roles and contacts they belong to, so that the Jobs pipeline updates itself.
6. As Adarsh, I want the tracker to keep its privacy rule (its Worker never stores names or addresses), so that only my private hub holds them.

## Implementation Decisions

**Schema (one migration)**
- `outreach_emails`: `id`, `tracker_id` (unique), `recipient`, `recipient_name`, `company`, `subject`, `thread_id`, `sent_at`, `first_open_at`, `last_activity_at`, `opens int`, `replied boolean`, `bounced boolean`, `job_id` (FK, nullable), `contact_id` (FK, nullable), `nudge_status` (`none`|`queued`|`drafted`), `nudged_at`, `updated_at`. RLS owner-only; agent API writes with the service role.

**Agent API**
- `POST /api/agent/outreach` (scope `cold-email`): upsert a batch of up to 200 summaries by `tracker_id`; links job/contact (pure `matchOutreach`); moves linked roles to `reached-out` / `replied` (pure `stageFromOutreach`).
- `POST /api/agent/outreach/:id/nudged` (scope `cold-email`): the cloud sync marks a nudge drafted.

**Pure module `site/src/lib/outreach.ts` (tested)**: `needsFollowUp(email, days, now)`, `filterOutreach(list, filter, now)`, `matchOutreach(email, contacts, companies, jobs)`, `stageFromOutreach(email)`, `companyFromDomain(address)`.

**email-tracker changes (its repo, its rules)**
- `settings.ts`: `hubUrl`, `hubToken`. Options page: two fields and a "Test" button.
- New `hub-sync.ts`: builds summaries from IndexedDB (emails + opens + reply state) and POSTs them; called after `syncOpens()` and after a send is recorded; failures keep a `hubSyncedAt` cursor so nothing is lost. Optional host permission for the hub origin.
- Tests for the summary builder; a decision note in its `docs/decisions.md`.

**UI**
- /jobs/cold-email replaces the placeholder: filter chips, list rows, Nudge (disabled once queued or drafted, shows state), link to the role.

## Testing Decisions

- Vitest: the outreach module; agent route scope check; email-tracker summary builder.
- By hand: set Hub sync in the tracker, send one tracked email to yourself, see it in the hub; open it, see the open; press Nudge, run the action sync once, see the Gmail draft.

## Out of Scope

- Sending or scheduling follow-ups automatically; click tracking.
- Reading Gmail from the hub.

## Progress

- [ ] **A. Hub side**: migration, outreach module + tests, `/api/agent/outreach` (+ nudged), /jobs/cold-email page with filters and Nudge, Pipeline links.
- [ ] **B. Tracker push**: email-tracker Hub sync settings, summary builder + tests, push after sync and send.
