# Round 6 audit-file changes

Date: 2026-12-17. `docs/audits/coffee-shop-quest.md` was stale against the design (A1, B36, C8). Pre-change copy: `audit-before-r6-update.md`.

## Audit edit 1

Before:

> - Spawn is the deterministic 0.5 m State Street sidewalk-grid search within 20 m; coordinates/heading are runtime outputs to inspect.
> - The implementation scope has 21 explicit paths, including a Node VM module loader for production-module tests.

After:

> - Spawn is the deterministic 0.5 m State Street sidewalk-grid search within 40 m (widened from 20 m in design round 5); coordinates/heading are runtime outputs to inspect.
> - The implementation scope has 22 explicit paths, including a Node VM module loader for production-module tests and the buildings.js quest-frontage change.
> - Each trio's time limit is max(240 s, the specified tour-based formula); there is no upper cap. Abandoning, or leaving the page, after control unlock costs $5.
> - Venues that still have no valid door after the quest-frontage change are excluded from the draw and must be listed below with their reason; they do not block their quest. Non-shop walls that gain shop windows from a quest bay must also be listed.

## Audit edit 2

Before:

> verify intended State Street side within 20 m. |

After:

> verify intended State Street side within 40 m. |
