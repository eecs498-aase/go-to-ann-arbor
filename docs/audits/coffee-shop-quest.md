# Café and bar quest implementation verification

Status: **implementation acceptance pending; design contracts resolved**. Updated 2026-12-17. This artifact records checked source inputs and the running-game results to collect while implementing `docs/designs/coffee-shop-quest.md`. It does not require nonexistent implementation results before final design review.

## Settled decisions

- Browser release is required; Lamp preview is optional. Supported preview plays/reloads/instances share a persistent project wallet.
- Required release test baseline: one recorded desktop Chromium/WebGL 2 environment on full and streaming tiers. Record exact versions, OS/device/GPU/backend and inputs during implementation testing; no runtime environment is claimed tested here.
- Elapsed adapter: performance time plus a retained high-water wall/performance offset. Forward wall adjustments/sleep consume time; a backward discrepancy over 2,000 ms or source reset fails.
- Purchases use exterior-level point checks, clear endpoint person bodies, and a short reach segment. Continuous walking-surface topology and swept walking-corridor certification are outside this version.
- Spawn is the deterministic 0.5 m State Street sidewalk-grid search within 40 m (widened from 20 m in design round 5); coordinates/heading are runtime outputs to inspect.
- The implementation scope has 21 explicit paths, including a Node VM module loader for production-module tests; buildings.js is read-only.
- Each trio's time limit is max(240 s, the specified tour-based formula); there is no upper cap. Abandoning, or leaving the page, after control unlock costs $5. Unlock saves a wall-clock deadline, so new-page recovery charges only an unlocked attempt whose saved deadline has not passed; a run that timed out while the page was gone is a free timeout.
- Venues the existing builder gives no valid door are excluded from the draw and must be listed below with their reason; they do not block their quest. The builder is not changed (decision after round 6).

## Checked source inputs

These observations were obtained by parsing the current checked-in source files, not by rendering the game.

| Input | Checked result |
| --- | --- |
| Geography/classification | 761 complete sign rows and classification entries; 78 cafe/bar sources globally. |
| In-radius source counts | 39 cafe signs; 23 bar signs. |
| Deterministic source groups | 38 cafe groups; 23 bar groups. TeaHaus 274/275 is the only merged in-radius duplicate group under the specified fallback rule. |
| Group overrides | Empty for this source revision. Curious Coffee sources 32/467 and Sweetwaters 182/295/424 remain separate. |
| Pair SHA-256 | `d0d0e6e384580669d8f268c2a713aaeecfeb28b7aee1275fb1270011aa24e55d` |
| Hash input | UTF-8 JSON.stringify([GEO.signs.names, GEO.signs.list, rawTypes.types, rawTypes.list]); the hash is an audit reference, not a browser crypto dependency. |
| Address | Packed `[598,106,318]`; no fixed sidewalk y/heading is inferred. |

## Source inventory consumed by implementation

The following exact ordered manifest is the approved design input for this source revision. Embed it in drink-quests.js; validate runtime raw inputs against it before grouping. Tests compare actual raw inputs and the embedded manifest, fixed counts/duplicate cases, and the source-pair digest. Coordinates and display spelling are retained exactly. No rendered ownership or accessibility is claimed by this inventory.

```json
[[0,"bar","Casey's Tavern",334.4,-912.1],[5,"cafe","Starbucks",4974,2666.6],[7,"bar","Good Time Charley's",1119.3,527.6],[12,"bar","Ashley's Ann Arbor",616.8,174],[19,"bar","Gandy Dancer Jazz",528.9,-843.3],[32,"cafe","Curious Coffee",-16.6,-368],[34,"cafe","Starbucks",614.4,19.4],[42,"bar","Old German",-106.2,-129.6],[45,"bar","Jolly Pumpkin",-8.1,54.4],[55,"bar","Conor O'Neill's",-34,82.1],[70,"cafe","Amer's Delicatessen",615.8,91.8],[71,"cafe","Chicago Reds",615.9,98.9],[73,"cafe","Sharetea",615.6,76.5],[82,"bar","Scorekeepers",514.7,81.5],[83,"cafe","UniTea",505.1,211.6],[89,"cafe","Afternoon Delight",175.6,2.1],[91,"cafe","Fireside Roast",2522.8,-1225.3],[96,"cafe","Bert's Cafe",930.4,488.9],[99,"cafe","M-36 Coffee Roasters",1052.7,507.5],[111,"cafe","Juicy Kitchen",-2661.2,-1782.9],[114,"cafe","Roos Roast",1171.8,2724.2],[122,"cafe","Starbucks",3519.8,-2564.3],[143,"bar","Old Town Tavern",-111,-10],[152,"bar","Wolverine State Brewing Co.",-2157.9,1154.3],[156,"cafe","Biggby Coffee",-2591.4,1.4],[159,"cafe","Pilar's Coffeehouse",-2409.7,652.6],[169,"cafe","The Jefferson Market",-572.8,419.2],[182,"cafe","Sweetwaters",-104.7,-86.8],[183,"bar","Alley Bar",-75.9,-4.5],[191,"bar","Rick's American Cafe",1147.6,576.9],[192,"bar","The Brown Jug",1161.7,525.6],[193,"bar","Champs Lounge",1221.2,524.7],[194,"cafe","Quickly",1228.8,524.6],[197,"cafe","Turkish Village Cafe",69,21.5],[201,"cafe","Stray Hen Cafe",382.9,-90],[204,"cafe","RoosRoast Coffee",51.9,1],[211,"cafe","Moka and Co",-10.6,114.9],[220,"cafe","Vertex Coffee Roasters",1364.6,501.8],[227,"cafe","Café Zola",-77.2,-105.4],[230,"cafe","Hillel Cafe",1497.5,790.6],[252,"bar","HopCat",534.4,80.1],[258,"cafe","Crazy Wisdom Tearoom",-25.3,-140.2],[261,"cafe","Ding Tea",554.8,191.1],[274,"cafe","TeaHaus",107,-312.4],[275,"cafe","TeaHaus",107.2,-317.2],[294,"bar","The Grotto - Watering Hole",-104.4,17.5],[295,"cafe","Sweetwaters",546.7,40.6],[299,"cafe","Tea Ninja",523.9,20],[314,"cafe","Biggby Coffee",3958,5455.2],[316,"cafe","The Drip House",-172.4,1674.8],[319,"bar","mash",135.3,-96.5],[333,"cafe","Lab Cafe",475.3,17.5],[341,"bar","The Last Word",-251.1,-194.1],[384,"cafe","Jasmine",516.2,179.1],[403,"bar","The Blind Pig / 8 Ball Saloon",-230,-61.7],[409,"cafe","Hyperion Coffee Co",-66.2,15.7],[424,"cafe","Sweetwaters Coffee & Tea",572.6,457.9],[425,"bar","The Garage Bar",1127.7,617.4],[429,"bar","LIVE",-224.8,-169.9],[443,"cafe","Grand Grounds",1741.8,-208.5],[453,"cafe","Cupsnchai",76.3,-21.2],[465,"cafe","Songbird Café",3417.8,-2669.6],[466,"bar","Bløm Mead + Cider",81.3,-155.7],[467,"cafe","Curious Coffee",81,-148.2],[471,"bar","North Star Lounge",191.7,-406.5],[484,"cafe","UMMA Cafe",716.6,489.5],[485,"cafe","Hazel Coffee Co.",1816.3,2617.6],[486,"cafe","Recess Work & Play Cafe",-129.3,-45.6],[490,"cafe","Misfit Society Coffee Club",1052.5,569.8],[503,"bar","Uplift",-230.3,-48.2],[525,"cafe","The Common Cup",1646.2,619.2],[575,"bar","Fraser's Pub",1765.1,2499.4],[626,"cafe","Tim Hortons",850.9,5558],[664,"bar","Homes Brewery",-2469.5,-71],[673,"cafe","Bearclaw Coffee Co.",2998.2,2217.5],[697,"cafe","Rawaq Cafe",-3259.7,-303],[705,"cafe","Jabal Coffee House",351.3,-216.3],[723,"cafe","Argus Farm Stop - Packard Cafe",1078.8,1536.7]]
```

### Expected in-radius groups

Canonical source and members follow grouping before the inclusive radius filter. The table is a source fixture; rendered binding is an acceptance task.

| Category | Display name | Canonical source | Member sign IDs | Canonical x, z |
| --- | --- | --- | --- | --- |
| bar | Casey's Tavern | 0 | 0 | 334.4, -912.1 |
| bar | Good Time Charley's | 7 | 7 | 1119.3, 527.6 |
| bar | Ashley's Ann Arbor | 12 | 12 | 616.8, 174 |
| bar | Gandy Dancer Jazz | 19 | 19 | 528.9, -843.3 |
| cafe | Curious Coffee | 32 | 32 | -16.6, -368 |
| cafe | Starbucks | 34 | 34 | 614.4, 19.4 |
| bar | Old German | 42 | 42 | -106.2, -129.6 |
| bar | Jolly Pumpkin | 45 | 45 | -8.1, 54.4 |
| bar | Conor O'Neill's | 55 | 55 | -34, 82.1 |
| cafe | Amer's Delicatessen | 70 | 70 | 615.8, 91.8 |
| cafe | Chicago Reds | 71 | 71 | 615.9, 98.9 |
| cafe | Sharetea | 73 | 73 | 615.6, 76.5 |
| bar | Scorekeepers | 82 | 82 | 514.7, 81.5 |
| cafe | UniTea | 83 | 83 | 505.1, 211.6 |
| cafe | Afternoon Delight | 89 | 89 | 175.6, 2.1 |
| cafe | Bert's Cafe | 96 | 96 | 930.4, 488.9 |
| cafe | M-36 Coffee Roasters | 99 | 99 | 1052.7, 507.5 |
| bar | Old Town Tavern | 143 | 143 | -111, -10 |
| cafe | The Jefferson Market | 169 | 169 | -572.8, 419.2 |
| cafe | Sweetwaters | 182 | 182 | -104.7, -86.8 |
| bar | Alley Bar | 183 | 183 | -75.9, -4.5 |
| bar | Rick's American Cafe | 191 | 191 | 1147.6, 576.9 |
| bar | The Brown Jug | 192 | 192 | 1161.7, 525.6 |
| bar | Champs Lounge | 193 | 193 | 1221.2, 524.7 |
| cafe | Quickly | 194 | 194 | 1228.8, 524.6 |
| cafe | Turkish Village Cafe | 197 | 197 | 69, 21.5 |
| cafe | Stray Hen Cafe | 201 | 201 | 382.9, -90 |
| cafe | RoosRoast Coffee | 204 | 204 | 51.9, 1 |
| cafe | Moka and Co | 211 | 211 | -10.6, 114.9 |
| cafe | Vertex Coffee Roasters | 220 | 220 | 1364.6, 501.8 |
| cafe | Café Zola | 227 | 227 | -77.2, -105.4 |
| cafe | Hillel Cafe | 230 | 230 | 1497.5, 790.6 |
| bar | HopCat | 252 | 252 | 534.4, 80.1 |
| cafe | Crazy Wisdom Tearoom | 258 | 258 | -25.3, -140.2 |
| cafe | Ding Tea | 261 | 261 | 554.8, 191.1 |
| cafe | TeaHaus | 274 | 274, 275 | 107, -312.4 |
| bar | The Grotto - Watering Hole | 294 | 294 | -104.4, 17.5 |
| cafe | Sweetwaters | 295 | 295 | 546.7, 40.6 |
| cafe | Tea Ninja | 299 | 299 | 523.9, 20 |
| cafe | The Drip House | 316 | 316 | -172.4, 1674.8 |
| bar | mash | 319 | 319 | 135.3, -96.5 |
| cafe | Lab Cafe | 333 | 333 | 475.3, 17.5 |
| bar | The Last Word | 341 | 341 | -251.1, -194.1 |
| cafe | Jasmine | 384 | 384 | 516.2, 179.1 |
| bar | The Blind Pig / 8 Ball Saloon | 403 | 403 | -230, -61.7 |
| cafe | Hyperion Coffee Co | 409 | 409 | -66.2, 15.7 |
| cafe | Sweetwaters Coffee & Tea | 424 | 424 | 572.6, 457.9 |
| bar | The Garage Bar | 425 | 425 | 1127.7, 617.4 |
| bar | LIVE | 429 | 429 | -224.8, -169.9 |
| cafe | Grand Grounds | 443 | 443 | 1741.8, -208.5 |
| cafe | Cupsnchai | 453 | 453 | 76.3, -21.2 |
| bar | Bløm Mead + Cider | 466 | 466 | 81.3, -155.7 |
| cafe | Curious Coffee | 467 | 467 | 81, -148.2 |
| bar | North Star Lounge | 471 | 471 | 191.7, -406.5 |
| cafe | UMMA Cafe | 484 | 484 | 716.6, 489.5 |
| cafe | Recess Work & Play Cafe | 486 | 486 | -129.3, -45.6 |
| cafe | Misfit Society Coffee Club | 490 | 490 | 1052.5, 569.8 |
| bar | Uplift | 503 | 503 | -230.3, -48.2 |
| cafe | The Common Cup | 525 | 525 | 1646.2, 619.2 |
| cafe | Jabal Coffee House | 705 | 705 | 351.3, -216.3 |
| cafe | Argus Farm Stop - Packard Cafe | 723 | 723 | 1078.8, 1536.7 |

## Geometry feasibility established by source inspection

| Existing source | Use in the resolved design |
| --- | --- |
| controllers.js: collisionBody / buildingContact | Current person radius 0.48 m and height 1.9 m; pure polygon/AABB/OBB endpoint collision predicates with vertical bounds. |
| controllers.js: getGroundHeight / personRoof / roofHeightAt | Factor exterior terrain/sidewalk branch and freshly evaluate roof candidates at a point; no winning-support descriptor is assumed exported. |
| building-collision.js: polygonSegmentFraction / polygonContact | Polygon interior/hole checks. New scoped reach helper adds vertical clipping and edge/tangent margin checks; it does not require continuous terrain boundaries. |
| terrain.js: groundHeight / deckTop / riverbedHeight | Existing scalar exterior/bridge selection; add explicit ready state to prevent uninitialized-grid zero from authorizing an action. |
| city-config.js: nearestRoads / road records | Named S State St road records expose polyline points and width; define the deterministic roadside sidewalk search. |
| shop-types.js: shopBays / shopOutlines | Owned-bay/sign/business identity, building ground and footprint records, retained separately from visible meshes. |

These are source-backed implementation choices. They do not claim new helpers exist already or prove every door is correctly rendered. No new navigation/provider-boundary platform or global revision vector is required.

## Implementation acceptance checklist

All entries below are **pending implementation**. They are release criteria rather than unanswered product/architecture decisions.

| Area | Required result before release |
| --- | --- |
| Catalog | Bind every source group to its representative owned frontage; record source/bay/business identity, door base, chosen 0.6–1.4 m exterior point and both-tier behavior. A venue the existing builder gives no valid door is excluded and listed with its reason; that is the only way the pool shrinks. |
| Spawn | Record chosen coordinates, northbound sidewalk heading, readiness, body clearance, and no-valid-point failure; verify intended State Street side within 40 m. |
| Local interaction | Exercise unblocked purchase, intervening wall, boundary/hole/OBB cases, wrong floors, curbs/slopes, raised supports, temporary parked/moving bodies, and replaced collider records. |
| Persistence | Validate raw-read/save agreement, absence/corruption/read/write faults, failure-only pending writes, rejected success replay refusal, profile limits, cold-deletion limitation, and stale-page comparison. Concurrent writes remain unsupported. |
| Clock | Exercise independent wall/performance advancement, stalled performance during suspension, retained bias, small backward correction, over-2-second rollback, reset, forward jump, preparation expiry, and purchase admission boundaries. |
| Schedules/render | Full-window selection under Now/fixed presets, midnight/timezone transitions, current-open payment check, <=250 ms arithmetic visual transition difference, and fixed-preset agreement. |
| Lifecycle/input | Every locked activation substate, stale callbacks, one placement, actual hot edit, page-hide/reload/back-forward failure, modal ownership, keyboard/controller/touch, and guarded travel/activity/time/split paths. |
| Supported hosts | Required browser baseline on both tiers; optional preview only with persistent project context and matching adapter semantics. |

For each check record setup, expected/observed result, source/fixture revision, host/tier/input method, evidence location, and pass/fail. Record correction owner/file for failures. Amend the design scope before changing an excluded owner. Mark release complete only after required checks pass.

## Consumers and gates

The game never reads this Markdown. Catalog/manifest data and geometry rules are implemented in drink-quests.js and the scoped controller/terrain integration; tests assert source fixtures independently. main.js supplies host adapters and preserves session state. shop-hours.js owns the actual pure elapsed/world-time calculations. quest-profile.js owns validation and transactions. tests/quest-module-loader.mjs imports real production modules for the three test suites.

Final fresh design review and the pending human review gate remain separate from implementation acceptance. No new Goldfish verdict, runtime-test pass, or human approval is claimed by this revision.
