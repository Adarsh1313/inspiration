---
target_identity: "file:C:\\Users\\Adarsh\\inspiration\\site\\src\\app\\(app)\\loops\\page.tsx"
target_fingerprint: "sha256:0e84e62c944a74c78ec308138fa035868102cb923a8a6139027b2dc1faca2490"
target_path: "C:\\Users\\Adarsh\\inspiration\\site\\src\\app\\(app)\\loops\\page.tsx"
timestamp: 2026-12-10T06-07-46Z
slug: site-src-app-app-loops-page-tsx
---
# Critique: /loops (neighbours /jobs, /design), 2026-12-10
Method: two isolated sub-agents (A design review, B detector + browser overlay).

## Design Health Score: 25/40
| # | Heuristic | Score |
|---|---|---|
| 1 | Visibility of system status | 3 |
| 2 | Match with real world | 2 |
| 3 | User control and freedom | 2 |
| 4 | Consistency and standards | 3 |
| 5 | Error prevention | 2 |
| 6 | Recognition vs recall | 2 |
| 7 | Flexibility and efficiency | 3 |
| 8 | Aesthetic and minimalist design | 2 |
| 9 | Error recovery | 3 |
| 10 | Help and documentation | 3 |

## Design specificity
The data model is grounded in the product (grouping by project, the 3 newest waiting). The page chrome is generic: stacked cards plus 4 KPI tiles.

## Priority issues
1. P1: The loop list is below the fold at every width. The chrome (action card, tips, How it works, 4 tiles, banner) sits above it.
2. P1: The amber action card shouts "Nothing due today". Warning colour is spent on an empty state.
3. P2: Group labels are raw slugs or hashes (b387a8, 0db7bb, project).
4. P2: The group count has no visible unit, and the open group repeats its first row as the lead. Rows are 4 lines tall.
5. P2: Close is one tap with no undo, and tooltips are hover-only on touch.

## Detector
CLI: 0 findings. Overlay: low-contrast #67696c (--ink-faint, dark) on shell version tag and nav counts, 3.0-3.6:1.

## Minor
Empty state copy is wrong when everything is closed; zero tiles are wasted; StateChip uses glyphs, not Lucide; the top bar is translucent over the sticky shelf head.
