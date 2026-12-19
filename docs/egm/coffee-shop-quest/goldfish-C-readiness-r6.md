NOT-READY

1. The 1.6 m bay allowance does not match the shader. In `Web/js/tsl-materials.js` `createStorefront` (around line 760), the storefront mask includes `step(2.4, width)`. Any bay narrower than 2.4 m therefore renders no storefront and no door, even if it has a bay-texture row. The design lets quest signs use bays "as narrow as 1.6 m" (doc §4 `shop-types.js` "Quest frontage" (3)). It also lists tsl-materials.js as read-only and says shader edits need an amendment (§4 reference table, and the "Clock/runtime/generated-data, shader/interior…" paragraph). Should tsl-materials.js join the scope, or should the quest bay minimum stay at 2.4 m? If neither, venues on 1.6–2.4 m walls get a purchasable bay with no visible door.

2. The buildings.js change could take bays away from other businesses on storefront buildings. The doc says "Keep that result. Where it is false, set `signFronts = 'quest'`." In `Web/js/buildings.js:607` that expression is also false for every record with `storefronts === true`. Those records already get shop walls through `record.storefronts` (building-footprints.js:62). Marking them quest-only would mean "place only quest-frontage signs" (shop-types "Quest frontage"). That drops ordinary businesses on storefront buildings that sit near a quest sign, which contradicts "Every other business's bay allocation is unchanged." Should quest-only apply only to records where `!storefronts`? (doc §4 `buildings.js`)

3. Courtyard (inner-ring) walls cannot carry a rendered storefront as described, for two reasons (doc §4 `building-footprints.js` vs §4 `buildings.js`):
   - `Web/js/building-footprints.js` sets `kind = i ? WALL_KINDS.rear : …`, so a ring wall's `signRow` is ignored and no storefront is rendered. Must the wall-kind expression change too? The doc only mentions passing those walls to shopWallRow.
   - buildings.js marks a record quest-only only when a quest sign stands within 1.5 m of one of its *exterior* walls. A building whose only quest sign is on a courtyard wall is never marked quest-only, so the footprints rule never reaches it.

4. Doc §4 `shop-types.js` (2) and §4 `buildings.js` leave the relaxed placement test underspecified:
   - The current test is `Math.abs(d - 0.18) > 0.7`. Does "Up to 1.5 m from the wall" replace 0.7 with 1.5 (that is, |d − 0.18| ≤ 1.5), or mean |d| ≤ 1.5?
   - Does buildings.js's "within 1.5 m of one of the record's exterior walls" also require the along-wall range 0 ≤ s ≤ W, the outward side, and the 45° facing test? Or is it a plain distance-to-segment test?

5. The doc §4 `shop-types.js` ("is placed before other signs…", "Every other business's bay allocation is unchanged") contradicts itself, and so does §4 `tests/drink-quests.test.mjs`, the last paragraph:
   - Putting quest signs "before other signs on the same wall" means a non-quest sign that wanted the same bay moves to a neighbouring bay or is dropped (shopWallRow line ~176). The row reservation can also refuse rows to later ordinary walls.
   - Yet the doc also says "Every other business's bay allocation is unchanged", and acceptance requires "bays of non-quest businesses are unchanged from before the builder change."
   Which rule wins?

6. With the relaxed distance and angle and "the first qualifying wall in build order places it", a quest sign could be claimed by a neighbouring building's wall. Build order follows material buckets (buildings.js `surveyedBuckets.forEach`), not distance. Is that accepted, or should the nearest or best-facing wall win? (doc §4 `shop-types.js` "Quest frontage")

7. Some venues can still never get a door, and the doc gives no way out. A venue on a houses.js record, or with only a party/lot-line wall, "remains a catalog defect". Under the category-blocking rule, that keeps its whole quest (Coffee Run or Bar Run) unavailable until a future amendment. Is permanent category blocking the intended outcome for those cases, or is a policy needed? (doc §4 `buildings.js` last sentence, §4 `building-footprints.js`, §2 "A confirmed structural entrance defect … blocks new Starts for its category")

8. `docs/audits/coffee-shop-quest.md` contradicts the design. It says the spawn search is "within 20 m" (lines 11 and 124), while the design says 40 m. It says the scope has "21 explicit paths", while the design says twenty-three. The design treats this file as the authoritative manifest source and says to commit it with the implementation, but it is not in the 23-file list. Is the implementer expected to correct it? Which values are authoritative until then? (doc §4 intro paragraphs; audit lines 11, 12, 124)

9. The start-spawn sidewalk band rule is ambiguous (doc §4 `drink-quests.js`, "Resolve the start deterministically…"):
   - The closest S State St segment to (598, 106) runs from (625.4, 92.7) to (625.9, 119.3). It is only 26.6 m long, but the 40 m disk covers z ≈ 66–146.
   - The neighbouring S State St segments to the north are 15.8 m wide (half-width 7.9 m), not 11 m.
   - Is "projected distance from the centreline" measured to that segment's infinite line or to the clamped segment?
   - Is the 5.5 m half-width applied across the whole disk, even where the actual road is wider?

10. Which file owns the 0.5 m start-grid search and the sidewalk test? It appears under the drink-quests.js (pure) heading, says "Main supplies…" the road data, and controllers.js separately gets a "dedicated bounded sidewalk placement". `isPointOnSidewalk` is a controllers.js method (controllers.js:2409), not a pure helper. (doc §4 `drink-quests.js` vs §4 `controllers.js`)

11. Door-side mapping to world coordinates is not pinned down. The doc says the door sits "0.24 m from the left edge or at width minus 1.36 m". It does not say which world end of a bay is "left" given:
    - shopWallRow's column order, which runs from point a to point b (shop-types.js), and
    - building-footprints.js's `reverse` tangent flag for the shader's along-wall coordinate.
    shop-interiors.js says "seen from the street", but the doc does not state how `bayDoorLeft` plus bay direction become a door centre. Needs an explicit sign convention. (doc §4 `drink-quests.js` "Compute the rendered door centre…"; §4 table "Door geometry")

12. What time limit does a quest card show before Start, when D is still unknown ("at least 4:00"? nothing?)? Also, index.html still says "The fixed limit is essential", though the limit now varies per draw. Is that wording intended? (doc §4 `quest-ui.js`, §4 `Web/index.html`)

13. The time limit D needs two clarifications (doc §2 "Destination selection", D formula):
    - Is T an open path (spawn → three venues, no return to start)? The doc says "tour … through the three resolved standing points" and "best of the six visiting orders", which suggests open, but does not say so.
    - Does "placed spawn" mean the chosen spawn point or the player's actual position after the final authorized placement? The two can differ by up to 0.5 m and change the 10 s rounding.
