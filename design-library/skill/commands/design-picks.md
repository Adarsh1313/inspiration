---
description: Suggest 3–5 design-library cards for a project and queue them as pending picks on its hub card
argument-hint: <project slug> [--approved]
---

Suggest design references for one project from Adarsh's design library and queue them in the hub for approval. You never approve or reject picks yourself; Adarsh does that on /projects.

Hub repo: `C:\Users\Adarsh\inspiration`. Run every `pnpm` command with `--dir C:\Users\Adarsh\inspiration`.

## With `--approved`

Run `pnpm design-picks approved <slug>` and print the approved picks (title, kind, link `/r/<slug>`, reason). Use them as the references for the work at hand. Stop.

## Otherwise

1. **Context:** `pnpm design-picks context <slug>`. It prints the project, its `wants` and `avoid` lists, picks already decided (with reject reasons), and every active card (slug, title, kind, shelf, tags, mood, summary, reuse, fits).
2. **Choose 3–5 cards** that fit the wants and the project, and steer clear of everything in avoid and every rejected pick's reason. Skip cards already picked for this project. Prefer variety (not five cards from one shelf).
3. **Show one table** for approval: card slug, title, shelf, and a one-line reason that names what to take from it. Wait for Adarsh's go-ahead; he may drop or swap rows.
4. **Queue them:** for each kept row, `pnpm design-picks add <slug> <card-slug> "<reason>"`.
5. **Sync the lists:** if the current directory is that project's repo (its git remote matches the project's repo), run `pnpm design-picks sync <slug> "<repo>/design/DESIGN.md"`. It only replaces the block between `<!-- hub:wants-avoid -->` markers.
6. Tell Adarsh in one line: how many picks are pending, and to approve them on /projects.
