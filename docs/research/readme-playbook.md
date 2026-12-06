# README playbook

How every README in my GitHub is written. Agreed 2026-12-06. Use it for any repo, new or old.

## Who reads it

Any curious person who lands on the repo. Not a hiring-manager lens, not a founder lens. Plain enough that a non-engineer gets the problem and the idea; deep enough lower down that an engineer can judge the work.

## No templates

Every project solves a different problem with different tools, so every README has its own shape. What stays the same is the bar below, not the headings.

## The bar

1. **The first screen is the whole pitch.** Hook line, one plain sentence on what it is, then a visual. Most people never scroll past this.
2. **Problem before solution.** Open on a moment the reader recognises, not the tech stack.
3. **Show, don't list.** A screenshot or GIF of the real thing beats feature bullets. Every README has at least one real asset, captured from the running project with demo data.
4. **Layered depth.** Plain story up top, then deeper as you scroll: how it works, how it's built, run it. Each layer is a fine place to stop. Big projects push deep detail to `docs/ARCHITECTURE.md`.
5. **First person.** "I built this because…", not "X is a solution that…".
6. **Claims come from the code.** The old README is a draft that may be stale. Read the code; setup steps must work on a fresh machine.
7. **Cut the filler.** No badge walls, no contributing/licence essays, no table of contents on short READMEs.
8. **No apology lists.** No "not built yet". At most a "Where it's going" with 2-3 items phrased as direction, or nothing.
9. **End on a human line.** Setup and tables go in the middle; the last thing read is why I built it or where it's heading.

## Storytelling moves

| Source | Lesson | README move |
|---|---|---|
| Jobs, iPhone launch 2007 | Build tension, then reveal | Describe the familiar pain first; the project is the reveal |
| Jobs, Stanford 2005 | "Three stories", announced up front | Keep the body to about three parts |
| Obama, DNC 2004 | One personal, specific story that stands for everyone's | Open on my moment, written so the reader sees theirs |
| Nancy Duarte, *Resonate* | Swing between "what is" and "what could be" | Before/after contrast, especially beside visuals |
| Hans Rosling, TED 2006 | Show people they are wrong about what they think they know | Data repos lead with the surprising finding |
| Heath brothers, *Made to Stick* | Simple, unexpected, concrete, credible, emotional, story | "12,000 photos" beats "large photo collections" |
| Randy Olson, ABT | And, But, Therefore | Pitch paragraph: situation, but problem, therefore this |
| Journalism (lede + nut graf) | Line one hooks, line two says why it matters | Hook line, then what it is |
| Short-form video | The first seconds decide; open a loop | The hook raises a question the visual answers |
| Kahneman, peak-end rule | People remember the peak and the end | Don't end on a settings table |
| Pixar story spine | Every day… until one day… because of that… | Shape of the "why I built it" part |

## Opening shape

```
# Name
small tagline

> Hook: a concrete scene with a person in it. (Family Atlas: "Mum remembers the night safari. Dad remembers the hotel. Nobody can find a single photo from Singapore.")

One plain sentence: what it is.

[hero screenshot or GIF]
```

## Per-repo extras

- **`DECISIONS.md`** at the root. One line per decision: "X over Y, because Z." Linked from the README with one quiet line. If the repo has ADRs, summarise and link them.
- **Data projects**: framed as a question I wanted answered, with the dataset and the answer up top. Never framed as coursework or an assignment.
- **Assets** live in `docs/assets/` (or the repo's existing public folder). Demo data only, never real personal photos.

## Process

1. Read the code, docs and any ADRs.
2. Run it with demo data; capture a hero image and, where motion helps, a short GIF.
3. Write README + DECISIONS.md against the bar above.
4. Review with me, then commit to `main`.
