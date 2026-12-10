# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
One user: Adarsh, the owner. He runs a job search, cold outreach and several side projects, mostly through Claude Code sessions. He uses the hub on a laptop first and checks it on his phone now and then.

## Product Purpose
A private hub on Vercel that holds his work in one place: a design reference library, jobs and cold email, projects, Claude Code loops, watch notes, thoughts and a notepad. Success means he can see what needs him today on one screen without scrolling, and agents produce less generic design because they read his curated references.

## Positioning
It is built around one person's real workflow. Claude Code transcripts become loops, a laptop runner does the nightly and morning jobs, and the design library is exposed to agents through a small index and machine routes.

## Operating Context
- Sessions get switched at about 50-60% context, so many sessions stay open. Only the newest few per project are really pending.
- A laptop runner (scheduled tasks) syncs loops, fetches jobs, enriches design cards and runs the morning batch.
- Supabase is the source of truth; design-library/ is a generated mirror.

## Capabilities and Constraints
- Next.js App Router on Vercel, with Supabase for Postgres, Storage and Auth (one allowed email).
- Everything is private: robots disallow all, and machine routes need the access token.
- Shared shell on every page, modelled on Hairline's /figures (MIT).
- Clips load on hover only and posters lazy-load; LCP under 2.5 s.

## Brand Commitments
Quiet, near-monochrome reading room; references supply the colour. See design/DESIGN.md.

## Evidence on Hand
Real data lives in Supabase (cards, jobs, outreach, loops, projects). There are no testimonials or public claims, and none should be invented.

## Product Principles
- One screen first: show what needs him now; push explanation behind a disclosure.
- Icons over labels for secondary actions, always with a tooltip and an accessible name.
- Recency is the signal: the newest work is what is pending, and older work closes on its own but can be reopened.
- One number, one function: every count comes from one shared helper.

## Accessibility & Inclusion
Honour prefers-reduced-motion. Keep keyboard paths and visible focus on every control.
