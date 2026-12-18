# Post-round-6 amendment: builder change removed

User decision after round 6: "i think builder is a dead end. its gonna be impossible to be perfect". This reverses the round-5 "add builder to scope" decision. Venues the existing builder gives no door are excluded under the catalog exclusion rule. Base: design-reviewed-r6.md plus goldfish-r6-applied-changes.md (design), and the audit as left by goldfish-r6-audit-changes.md.

## Edit 1 (design; remove-builder, exclusion-rule)

Before:

> The scoped quest-frontage change to shop-types.js and buildings.js gives builder-excluded venues an owned door where an exterior wall allows one. Catalog exclusion rule: a venue that still has no structurally valid door after that change (a house record, a sign only on a party or courtyard wall, a door blocked by building details or fixed street furniture, or an unplaced quest sign) is excluded

After:

> The existing builder decides which walls get shop bays and doors, and this design does not change it. Catalog exclusion rule: a venue the existing builder gives no owned, structurally valid door (for example a sign on a building class the existing frontage rule leaves without shop walls, such as University, city, or low buildings; a house record; a sign only on a party or courtyard wall; a wall too narrow for the 2.4 m minimum bay; a sign too far from or not facing any wall; or a door blocked by building details or fixed street furniture) is excluded

## Edit 2 (design; remove-builder, alternatives)

Before:

> Rejected: after the scoped builder fix, a venue that still has no valid door is excluded from the draw and listed in the inspection output and audit, so one unfixable venue cannot disable a quest. Venues with valid doors are never dropped.

After:

> Rejected: a venue the existing builder gives no valid door is excluded from the draw and listed in the inspection output and audit, so one doorless venue cannot disable a quest. Venues with valid doors are never dropped.
> - **Change the builder so every quest venue gets a door.** Rejected: the shader draws no storefront in a bay narrower than 2.4 m (tsl-materials.js, step(2.4, width)); a quest bay makes its whole wall a shop wall, adding shop windows to University and city facades; reserving bays changes other businesses' storefronts; and party and courtyard walls still cannot hold a door. No rule covered every venue reliably, so doorless venues are excluded instead.

## Edit 3 (design; remove-builder, scope)

Before:

> The implementation scope is the twenty-two files below: five new game modules, ten existing game/page integration files (including the builder file buildings.js),

After:

> The implementation scope is the twenty-one files below: five new game modules, nine existing game/page integration files,

## Edit 4 (design; remove-builder, read-only table)

Before:

> | `Web/js/buildings.js` (also changed below) and `Web/js/houses.js` (read-only) |

After:

> | `Web/js/buildings.js` and `Web/js/houses.js` (read-only) |

## Edit 5 (design; remove-builder, scope)

Before:

> Reading these files does not add them to the twenty-two-file implementation scope; buildings.js is in scope for its own change section.

After:

> Reading these files does not add them to the twenty-one-file implementation scope.

## Edit 6 (design; remove-builder, amendment rule)

Before:

> houses.js, and builder edits beyond the scoped quest-frontage change require an amendment

After:

> houses.js, buildings.js, and bay-allocation edits require an amendment

## Edit 7 (design; remove-builder, shop-types)

Before:

> must not import quest definitions or change shaders or furniture.

After:

> must not import quest definitions or change bay allocation, shaders, or furniture.

## Edit 8 (design; remove-builder, shop-types)

Before:

> must not import quest definitions or change bay allocation, shaders, or furniture.
>
> Quest frontage: accept a sign-index set and wall assignments through setQuestFrontSigns(indices, assignments). Main calls it before buildings are built and before every rebuild, with drink-quests.js's exported in-radius manifest sign indices (62 signs: 39 cafe, 23 bar) and the assignments buildings.js computes. A quest sign without an assignment is left entirely to the existing logic. An assigned quest sign uses a relaxed test only on its assigned wall: |d − 0.18| ≤ 1.5 m with d ≥ 0 (outward side), 0 ≤ s ≤ W along the wall, and facing within 45° of the wall normal (cosine ≥ 0.707), where d and s are shopWallRow's existing offset and along-wall values. The 2.4 m minimum bay width is unchanged, because the shader draws no storefront in a narrower bay (tsl-materials.js, step(2.4, width)). On its assigned wall an assigned sign is placed before that wall's other signs, and is drawn like any placed sign: re-centred on its bay, 0.18 m off the wall, facing along the wall normal. Reserve one bay-texture row for each assigned sign not yet placed: ordinary walls stop allocating when nextRow plus unplaced assigned signs reaches SHOP_BAY_ROWS. On a quest-only record (see buildings.js), place only assigned quest signs. Non-quest businesses' bays change only on walls that carry an assigned quest sign; inspection lists those walls. A quest sign still unplaced after building has no valid door and is excluded from the draw and listed, under the catalog exclusion rule.

After:

> must not import quest definitions or change bay allocation, shaders, or furniture.

## Edit 9 (design; remove-builder, buildings.js section)

Before:

> **Why:** Reuse the actual visible door and business-opening identity without a browser dependency in the quest's pure rule code.
>
> ### `Web/js/buildings.js` (changed)
> 
> **What changes:** Before createBuildingFootprints, compute quest-sign wall assignments over the surveyed records' outer-ring walls that are not party walls. For each quest-frontage sign: if a wall of a record that already gets shop or sign frontage passes the existing strict shopWallRow test (|d − 0.18| ≤ 0.7, facing cosine ≥ 0.9, inside the wall span, bay width ≥ 2.4 m), make no assignment. Otherwise choose the wall that passes the strict test, or failing that the relaxed test in shop-types.js, ordering by smallest |d − 0.18|, then larger facing cosine, then lower record index, then lower wall index; record {signIndex, recordIndex, wallIndex}. This picks the nearest suitable wall rather than the first in build order. The existing frontage rule `!storefronts && kind !== 5 && kind !== 6 && (bucket < 5 || bucket > 7) && height >= 3.1` (bucket is the surveyedBuckets index) keeps its result. Only a record with both storefronts and signFronts false that owns an assigned wall becomes `signFronts = 'quest'` (quest-only); storefront records are never marked quest-only, so other businesses on them keep their bays. building-footprints.js already treats any truthy signFronts as a shop-wall candidate on outer-ring walls, so it needs no change.
> 
> A wall that receives a quest bay becomes a shop wall along its whole ground floor, because the shader chooses storefronts per wall. On University, city, and other non-shop buildings this visibly adds shop windows; that is accepted, and inspection lists every such wall. Main adds drink-quests.js to the buildings cache's source-file list so a manifest change rebuilds frontages. Not fixed here, and therefore excluded and listed: venues on house records (houses.js), signs whose only nearby walls are party walls or courtyard (inner-ring) walls, and doors later found blocked by building details such as scaffold sheds or by fixed street furniture. No other building, facade, or streaming behavior changes.
> 
> **Why:** Every in-radius quest venue needs an owned, purchasable door where an exterior wall allows one, and the existing eligibility rule excludes whole building classes.

After:

> **Why:** Reuse the actual visible door and business-opening identity without a browser dependency in the quest's pure rule code.

## Edit 10 (design; remove-builder, tests)

Before:

> Assert that the exported quest-frontage sign set equals the 62 in-radius manifest signs, and test the assignment ordering with fixtures where the strict and relaxed tests pick different walls. In the running game, confirm every quest-frontage sign either gets an owned bay or is listed as excluded with its reason, that non-quest businesses' bays are unchanged except on the listed walls carrying an assigned quest sign, and record every non-shop wall that gained shop windows.

After:

> In the running game, record which in-radius venues the existing builder gives an owned door, list every excluded venue with its reason, and confirm no excluded venue is ever drawn.

## Edit 11 (audit; remove-builder, audit scope)

Before:

> The implementation scope has 22 explicit paths, including a Node VM module loader for production-module tests and the buildings.js quest-frontage change.

After:

> The implementation scope has 21 explicit paths, including a Node VM module loader for production-module tests; buildings.js is read-only.

## Edit 12 (audit; remove-builder, audit exclusion)

Before:

> Venues that still have no valid door after the quest-frontage change are excluded from the draw and must be listed below with their reason; they do not block their quest. Non-shop walls that gain shop windows from a quest bay must also be listed.

After:

> Venues the existing builder gives no valid door are excluded from the draw and must be listed below with their reason; they do not block their quest. The builder is not changed (decision after round 6).
