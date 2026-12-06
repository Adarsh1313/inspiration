# Design pipeline: master plan

Date: 2026-12-05. Scope: how every project (new or existing) gets its own brand and its own UI/UX, built from my inspiration hub, my skills and outside tools.

## 1. Diagnosis: what I have today

The pieces are good. The order is not written down, and three of them do the same job.

| Piece | What it does | Problem |
| --- | --- | --- |
| `design-grill` | Interviews me, writes `design/DESIGN.md`, `tokens.css`, `system.html` | Overlaps with `design-system` |
| `design-system` (Taste Engine) | Asks 5 questions, builds 2–3 directions, writes `tokens.css`, `design-brief.md`, `design-system.html` | Same job, different file names |
| `impeccable` | Shape, critique, polish, can also write `DESIGN.md` | Third writer of `DESIGN.md` |
| `design-library` + `/design-picks` | Picks 2–3 cards from my hub, records wants/avoid | Good. Runs too late (after the grill) |
| `my-motion`, `emil-design-eng`, `animate` | Motion | Good. Owns motion |
| `checklist-design`, `web-design-guidelines`, slop-indicators card | Review | Good. No fixed slot in the flow |
| `prototype` (Matt Pocock) | Throwaway UI options | Good. Not tied to flows |

Gaps:
- **No brand layer.** Nothing asks what the product stands for, who it is up against, or its personality before colour and type. That is why systems drift toward "nice but generic".
- **No UX layer.** Nothing maps user journeys and key flows before screens. Brand gets attention, flows don't.
- **Landing page and app treated as one thing.** They need the same tokens at different volumes.

## 2. What the YouTube short recommends

[Short](https://youtube.com/shorts/4IYe3bZytgs): "Claude designs like a pro with 5 free plugins." Verdict on each:

| Tool | What it is | Role for me | Adopt? |
| --- | --- | --- | --- |
| [Astryx](https://github.com/meta/astryx) (Meta) | Open-source React 19 + StyleX design system, 150+ themeable components, CLI + MCP, agent-ready docs. Beta | A **base component kit** for app-heavy projects (tables, forms, dialogs) that I re-theme with my tokens | Try on one app project. Beta and StyleX lock-in: not a default yet |
| [Hallmark](https://github.com/Nutlope/hallmark) (Together AI) | Anti-slop design skill, ~20–50 named themes in 4 genres, rotates themes and layouts, logs past runs to avoid repeats | **Direction generator.** Good at giving 2–3 distinct starting points fast | Yes, as an input to the directions step, never as the final system |
| [21st MCP](https://21st.dev/mcp) (was Magic MCP) | Search 10k+ shadcn/Tailwind components, themes, templates from the editor. Needs a new API key | **Component sourcing** for landing pages (heroes, shaders, sections) | Yes, for landing pages. Restyle to tokens after pasting |
| [Hairline](https://hairline.lucasmarkes.com) | 33 isometric SVG line figures that react to the pointer, plus 10 rules | Already my hub shell reference. Good as an **asset style** option, not a pipeline step | Already in. Keep as a library card |
| [Unslop](https://github.com/heydamir/unslop) | Audits AI-looking UI and rebuilds a screen across 9 axes: spacing, colour, icons, copy, type, layout, details, visuals, motion | **Review gate** after build | Yes. Overlaps `impeccable critique`; try both on one screen and keep the better one |

Takeaway: the short is about tools, not process. None of them decides brand or user journeys. They fit as inputs (Hallmark, 21st), a base kit (Astryx) and a gate (Unslop) inside a pipeline I own.

## 3. Best practice from research

1. **Strategy before pixels.** Positioning and personality first; visual identity is the output of that, not a starting point ([Smashing, Jul 2026](https://smashingmagazine.com/2026/07/how-turn-brand-strategy-into-visual-direction/), [Viget](https://www.viget.com/articles/why-your-mvp-needs-a-brand-strategy/), [Fabrik](https://fabrikbrands.com/branding-matters/digital-marketing/why-digital-branding-strategy-comes-first/)).
2. **Map journeys before visual treatment** ([Fabrik](https://fabrikbrands.com/branding-matters/digital-marketing/why-digital-branding-strategy-comes-first/)).
3. **Two token tiers are enough for small systems.** Primitive (raw values) → semantic (intent: `--surface`, `--ink-muted`, `--accent`). Add component tokens only when a component truly needs its own knob ([Figma](https://www.figma.com/resource-library/design-token-architecture/)). The semantic layer is a design decision, not engineering.
4. **DESIGN.md is becoming a standard.** Google open-sourced the [DESIGN.md spec](https://blog.google/innovation-and-ai/models-and-research/google-labs/stitch-design-md/) (Apache 2.0, alpha): YAML frontmatter with tokens + markdown prose on how to apply them. The `@google/design.md` CLI lints it (incl. WCAG AA contrast), diffs versions and exports to Tailwind/DTCG. Agents read it as one file.
5. **Show, don't describe.** Directions must be rendered side by side; a non-designer can't judge hex codes.
6. **Anti-slop is a reviewer, not a builder.** Write-ups on Unslop recommend a design skill to build and the anti-slop skill to review ([claudecodehq](https://claudecodehq.com/playbooks/unslop-ui)).

## 4. The alternatives

| Option | How it works | Good | Bad |
| --- | --- | --- | --- |
| **A. Fully bespoke** (today) | Grill → own tokens → hand-built components | Most unique | Slow; components reinvented every project; UX gaps |
| **B. Theme picker** | Hallmark/21st theme → tweak | Fastest | Projects look like other people's projects; no brand thinking |
| **C. Base kit + own brand layer** (recommended) | Brand + UX decided by me → own tokens → borrowed component *behaviour* (shadcn/Radix or Astryx) re-skinned by my tokens | Unique look, proven accessibility and states, fast | Must keep the kit from leaking its default look |

**Pick C.** Brand, tokens and flows are bespoke per project. Component behaviour (focus, keyboard, dialogs, tables) is borrowed. Default kit: shadcn/Radix (Tailwind-friendly, works with 21st). Astryx only for data-heavy apps, after one trial.

## 5. The pipeline (every project)

One entry point: `/design-grill` (merged skill, see §6). Stages are files, so a fresh session can resume.

| # | Stage | Output (in `design/`) | Tools | Gate |
| --- | --- | --- | --- | --- |
| 0 | **Brief**: problem, users, the one job (persuade / operate / read / experience), 3–5 key journeys, competitors, 3 personality words, anti-references | `brief.md` | grilling | I confirm in ≤15 lines |
| 1 | **References**: 2–3 hub cards + optional outside picks | `## References` in `DESIGN.md` | `design-library`, `/design-picks`, 21st search, Hallmark themes | I approve picks |
| 2 | **Directions**: 2–3 directions that differ on type, colour temperature, density and motion; each shows a landing hero **and** one key app screen | `directions.html` | `design-system` direction step, Hallmark as seed | I pick one (≤2 rounds) |
| 3 | **System**: tokens (primitive + semantic), DESIGN.md in Google format, live showcase of every component state | `DESIGN.md`, `tokens.css`, `system.html` | merged grill skill, `npx @google/design.md lint` | Lint passes; I react to `system.html` |
| 4 | **Flows**: each journey → screens list → low-fi wireframes of the 2–3 critical flows; empty, loading, error states named | `flows.md` (+ prototype pages) | `prototype` skill | I click through |
| 5 | **Spec + build**: per feature, `/to-spec` then `/implement` | code | base kit + tokens only, `my-motion`, `emil-design-eng` | Tokens only, no raw hex/px |
| 6 | **Review**: per screen | fixes | Unslop or `impeccable critique`, `checklist-design`, slop-indicators card, `/impeccable polish` | All pass, kept slop named |

**Landing vs app, same system:** one `tokens.css`. Landing pages use the "loud" end (display type, signature element, one orchestrated motion moment). The app uses the "quiet" end (body type, dense spacing, hover/press motion only). `DESIGN.md` gets a short "Volume" table saying which tokens each surface may use.

**What makes each project different** (checked at stage 3): the personality words, the signature element, the type pairing, the neutral cast and the one accent rule. `DESIGN.md` must list 3 choices that set it apart from my other projects.

## 6. Clean-up of my own setup

1. **Merge `design-grill` and `design-system`** into one `design-grill` skill: design-system's 2–3 rendered directions and anti-slop list + design-grill's question tree and file names. Add stage 0 (brief/journeys) and stage 4 (flows). Retire `design-system` (or make it a one-line pointer).
2. **One file set** everywhere: `design/brief.md`, `DESIGN.md` (Google format: YAML tokens + prose), `tokens.css`, `directions.html`, `system.html`, `flows.md`.
3. **Impeccable** reads `DESIGN.md`, never rewrites it except via `impeccable-documenter` after a build.
4. **Move `design-library` picks before the grill** (stage 1), so references shape directions instead of decorating them.
5. **Update `~/.claude/CLAUDE.md` Design section** to name the 7 stages and the single entry point.
6. **Install, trial-only:** Hallmark (`npx skills add nutlope/hallmark -g`), Unslop, 21st MCP (`npx @21st-dev/cli@latest init --client claude`, new key). Astryx only when a data-heavy app starts.

## 7. Existing projects (retrofit)

1. Run stage 0 quickly from what exists (PRD + current UI) → `brief.md`.
2. Convert current `DESIGN.md` to the Google format; lint it.
3. Write `flows.md` for the top 3 journeys; find the broken steps.
4. Review stage on the worst 3 screens first; fix per screen, not a big-bang restyle.

### Retrofit order (checked 2026-12-05)

Ranked by what a recruiter sees from the resume and how big the gap is. 6 of 8 hub projects already have `design/DESIGN.md` + `tokens.css`; the work is mostly landing pages, not new systems.

| # | Project | On resume? | State | Work |
| --- | --- | --- | --- | --- |
| 1 | FamilyAtlas | PDF: live link | Strong look, but the first screen is a suitcase and "scroll to unpack": no headline or product shot above the fold | Headline + one real product screen in the first viewport, then Unslop pass |
| 2 | LocalFlow | V4: GitHub link only | Has a design system, no landing page | Build a landing page from its `design/` (persuade + show the dictation working) |
| 3 | Agent Kanban | PDF: landing, V4: GitHub | "The Pass" landing, live, distinct | Unslop / critique pass only |
| 4 | Resurface | PDF: live, V4: GitHub | Distinct "lost and found" landing, live | Unslop / critique pass only |
| 5 | Portfolio | Not linked | No `design/` | Full `design-grill` only if it goes on the resume |
| 6 | Email Tracker | Not linked | Has `design/`, no landing | Landing only if it goes on the resume |
| — | TabDesk, Inspiration | No | Old / private | Skip |

The two resumes disagree: the PDF links live landings, V4 links GitHub repos. Recruiters click live pages more than repos; point both at landings once LocalFlow has one.

### Retrofit to-dos

Status 2026-12-06: merged family-atlas#1 (but live page is the static prototype; port PR pending), local-flow#7 (into project-setup), resurface#13 (deployed). Agent Kanban site has no git remote; deploy needs a decision.

Each item runs in a new session inside that project's repo. Tick here when done.

- [x] **FamilyAtlas**: put a headline and one real product screen in the first viewport (keep the suitcase as the signature element below it). Run `/unslop` on the landing page. Then run `checklist-design`.
- [x] **LocalFlow**: build a landing page from the existing `design/` that shows dictation working. Use `/design-grill` revamp mode (landing = loud end of tokens), then `/to-spec`, `/implement`, `/unslop`.
- [x] **Resumes**: point the V4 resume at live landings (Agent Kanban, Resurface, LocalFlow once live) instead of GitHub repos. Make the PDF and V4 match. (V5 docx written 2026-12-06; re-export the PDF from it.)
- [x] **Agent Kanban**: full landing revamp ("Company" hero) on branch `claude/landing-revamp-fcce4a` in agent-kanban-site. Not pushed or deployed.
- [x] **Resurface**: full landing revamp on branch `claude/landing-revamp-7e96b0` in resurface. Not pushed or deployed.
- [ ] **Portfolio** (only if it goes on the resume): run the full `/design-grill`.
- [ ] **Email Tracker** (only if it goes on the resume): build a landing page from its `design/`.

## 8. Open questions

- Default base kit: shadcn/Radix, or trial Astryx first?
- Should the brief (stage 0) live in `design/` or in `docs/prd.md` for projects that already have a PRD?
- Unslop vs `impeccable critique`: keep both, or pick one after a side-by-side on one screen?
