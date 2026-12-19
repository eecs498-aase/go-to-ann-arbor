# Café and bar quest implementation verification

Status: **implementation acceptance pending; design contracts resolved**. Updated 2026-12-18. This artifact records checked source inputs and the running-game results to collect while implementing `docs/designs/coffee-shop-quest.md`. It does not require nonexistent implementation results before final design review.

## Settled decisions

- Browser release is required; Lamp preview is optional. Supported preview plays/reloads/instances share a persistent project wallet.
- Required release test baseline: one recorded desktop Chromium/WebGL 2 environment on full and streaming tiers. Record exact versions, OS/device/GPU/backend and inputs during implementation testing; actual tested environments and their limits are recorded in the dated sections below.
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

## Observed implementation attempts — 2026-12-17

Environment: Playwright 1.66.1 / Chromium 161.0.8219.4, headless desktop, Linux 6.18.58.1-microsoft-standard-WSL2 x86_64, WebGL 2 through ANGLE Vulkan 1.3.0 SwiftShader Device (Subzero). Production full tier at 1280×800, then 800×600; localhost server over the isolated implementation worktree, fresh wallet context. The second run blocked external font/weather/river/PFAS requests and observed the game's existing offline fallbacks. No physical controller/touch device was tested.

Observed actual game build, shader compilation (1,697 batches), first rendered frame, loading-overlay dismissal and $1,000.00 wallet. The second run logged a 79,228 ms warm-up. A first screenshot attempt timed out waiting for external fonts; a subsequent Playwright quest-opener click timed out after 15 seconds. These are incomplete interaction checks. No screenshot, safe spawn, successful Start, purchase, travel guard or walking completion was observed. Original temporary logs/harness were lost at the environment reset; these recorded observations are retained from the inspected tool outputs.

Production catalog-query output covered all 38 cafe and 23 bar source groups: 31 cafe/19 bar entries resolved by structural queries, with 7 cafe/4 bar explicit exclusions below. These are observed runtime query results, not visual verification of all rendered doors or shader transitions. Authoritative door/standing coordinates must be recollected; none are inferred here.

| Category | Source IDs | Venue | Observed exclusion reason |
|---|---|---|---|
| cafe | 384 | Jasmine | no_owned_frontage |
| cafe | 424 | Sweetwaters Coffee & Tea | no_owned_frontage |
| cafe | 484 | UMMA Cafe | no_owned_frontage |
| cafe | 96 | Bert's Cafe | no_owned_frontage |
| cafe | 230 | Hillel Cafe | no_owned_frontage |
| cafe | 525 | The Common Cup | no_owned_frontage |
| cafe | 443 | Grand Grounds | no_owned_frontage |
| bar | 341 | The Last Word | no_clear_exterior_point |
| bar | 143 | Old Town Tavern | no_clear_exterior_point |
| bar | 183 | Alley Bar | no_owned_frontage |
| bar | 19 | Gandy Dancer Jazz | no_owned_frontage |

Required full/streaming visual entrance/spawn, local interaction, money/input enforcement, suspension/storage faults, actual hot edits, shader arithmetic and highest-D/barrier walking checks remain outstanding. The implementation is not release-qualified.

## Streaming browser observations — 2026-12-18

Same Chromium/Playwright/WSL2/SwiftShader setup, 640×480 viewport, `?tier=phone` (500 m streamed ground, spread loading, no shadows). A temporary HTTP response hook exposed existing main/controller/manager references for inspection; it did not change gameplay logic. External network requests were blocked so weather/data used existing fallbacks. The successful UI actions below were real Playwright mouse/keyboard input; the Midday change called main's actual requestTimePreset through the test reference.

| Check | Expected | Observed | Result |
|---|---|---|---|
| Cold initialization | Actual rendered game and $1,000 wallet | First frame, loading overlay hidden, wallet $1000.00; mode car | pass |
| Quests opener | Dialog owns input and focus | Actual click opened panel; owner quest; focus quest-close | pass |
| F over panel | No world interaction | Keyboard F preserved car mode and null attempt | pass |
| Midday availability | Coffee enabled; Bar disabled | Coffee enabled, Bar disabled with night-hours reason | pass |
| Start | Immediate preparation/Abandon, no charge | Actual Coffee Start button: preparing_location, State Street status, visible free Abandon | pass |
| Ground readiness | Required layers attached or valid-empty | At start: 11 placed required layers and 1 valid-empty; ready true | pass for this request |
| Bounded spawn | Grounded clear west sidewalk within 40 m, northbound | x=616.5, y=39.473697916666666, z=106; heading=-3.122797874467245 rad; person, grounded true; exterior sidewalk visible | pass on this tier |
| Activation/unlock | Targets after readiness, full captured duration | preparing → activation → playing; D=240 s; elapsed deadline=263007.5 ms (unlock 23007.5 ms after Start); balance 100000 cents | pass |
| Guidance | Coarse cells and timer, no distant exact pins | Inspected screenshot showed grounded sidewalk player, Coffee Run 3:59, 0/3, A/B/C coarse cells, Abandon — $5 | pass for observed view |

The observed spawn is 18.5 m horizontally from (598,106). The screenshot was inspected from /tmp/coffee-streaming.png. Scene query evidence is also in the Start validation path; this is not a claim that every local-obstacle failure case passed. This run selected Sharetea, Sweetwaters (canonical source 295), and Amer's Delicatessen; no drink was purchased before the temporary browser host's 15-minute lifetime ended. Guard/purchase follow-up could not connect after that host exit, so those checks remain outstanding.

Production-query inventory on this tier (not an all-door visual audit):

| Category / normalized venue | Sources | Status / exclusion | Representative sign / biz | Door x,y,z | Standing x,y,z |
|---|---|---|---|---|---|
| cafe / the jefferson market | 169 | ready | 169 / 111 | -570.300, 27.812, 419.500 | -570.300, 27.337, 418.900 |
| cafe / the drip house | 316 | ready | 316 / 63 | -172.500, 44.809, 1670.300 | -171.900, 44.014, 1670.300 |
| cafe / recess work & play cafe | 486 | ready | 486 / 238 | -129.278, 25.902, -48.200 | -128.678, 25.703, -48.180 |
| cafe / sweetwaters | 182 | ready | 182 / 117 | -106.700, 26.792, -86.478 | -106.684, 26.162, -87.078 |
| cafe / café zola | 227 | ready | 227 / 215 | -75.299, 26.834, -105.537 | -75.327, 26.730, -104.938 |
| cafe / hyperion coffee co | 409 | ready | 409 / 48 | -68.702, 27.690, 15.561 | -68.656, 27.454, 14.963 |
| cafe / crazy wisdom tearoom | 258 | ready | 258 / 210 | -25.297, 27.843, -140.549 | -24.697, 27.552, -140.522 |
| cafe / curious coffee | 32 | ready | 32 / 125 | -16.970, 25.550, -365.299 | -16.370, 25.453, -365.277 |
| cafe / moka and co | 211 | ready | 211 / 169 | -10.525, 29.827, 112.800 | -11.125, 28.901, 112.781 |
| cafe / roosroast coffee | 204 | ready | 204 / 243 | 53.535, 29.683, 0.954 | 53.500, 29.496, 1.553 |
| cafe / turkish village cafe | 197 | ready | 197 / 66 | 66.633, 29.993, 21.697 | 66.656, 29.687, 21.098 |
| cafe / cupsnchai | 453 | ready | 453 / 49 | 76.030, 29.704, -19.299 | 76.629, 29.615, -19.277 |
| cafe / curious coffee | 467 | ready | 467 / 152 | 80.830, 28.752, -148.399 | 81.429, 28.610, -148.377 |
| cafe / teahaus | 274, 275 | ready | 274 / 5 | 107.026, 27.468, -306.300 | 106.426, 26.967, -306.319 |
| cafe / afternoon delight | 89 | ready | 89 / 132 | 175.647, 31.812, -0.034 | 176.247, 31.728, -0.019 |
| cafe / jabal coffee house | 705 | ready | 705 / 146 | 351.299, 33.831, -216.534 | 351.899, 33.660, -216.509 |
| cafe / stray hen cafe | 201 | ready | 201 / 203 | 379.799, 37.015, -90.462 | 379.771, 35.787, -89.863 |
| cafe / lab cafe | 333 | ready | 333 / 206 | 478.451, 38.025, 17.584 | 478.420, 37.828, 18.183 |
| cafe / unitea | 83 | ready | 83 / 52 | 507.533, 38.765, 211.683 | 507.521, 38.410, 211.083 |
| cafe / jasmine | 384 | no_owned_frontage | — | — | — |
| cafe / tea ninja | 299 | ready | 299 / 171 | 521.299, 38.709, 19.673 | 521.277, 38.358, 20.273 |
| cafe / sweetwaters | 295 | ready | 295 / 34 | 548.486, 39.474, 41.042 | 548.509, 38.767, 40.442 |
| cafe / ding tea | 261 | ready | 261 / 250 | 558.200, 39.278, 191.000 | 558.200, 39.043, 191.600 |
| cafe / sweetwaters coffee & tea | 424 | no_owned_frontage | — | — | — |
| cafe / starbucks | 34 | ready | 34 / 68 | 614.276, 39.403, 16.175 | 614.876, 39.213, 16.155 |
| cafe / sharetea | 73 | ready | 73 / 86 | 615.500, 39.656, 77.050 | 616.100, 39.566, 77.050 |
| cafe / amer's delicatessen | 70 | ready | 70 / 46 | 615.510, 39.656, 83.800 | 616.110, 39.566, 83.792 |
| cafe / chicago reds | 71 | ready | 71 / 143 | 615.610, 39.656, 91.600 | 616.210, 39.534, 91.592 |
| cafe / umma cafe | 484 | no_owned_frontage | — | — | — |
| cafe / bert's cafe | 96 | no_owned_frontage | — | — | — |
| cafe / misfit society coffee club | 490 | ready | 490 / 124 | 1052.647, 38.477, 570.534 | 1052.047, 37.261, 570.548 |
| cafe / m-36 coffee roasters | 99 | ready | 99 / 98 | 1055.034, 38.956, 507.352 | 1055.047, 38.431, 507.951 |
| cafe / argus farm stop - packard cafe | 723 | ready | 723 / 135 | 1076.512, 27.814, 1534.115 | 1076.973, 27.708, 1533.730 |
| cafe / quickly | 194 | ready | 194 / 26 | 1225.925, 40.450, 524.862 | 1225.915, 40.333, 524.262 |
| cafe / vertex coffee roasters | 220 | ready | 220 / 38 | 1367.700, 40.487, 501.518 | 1367.714, 39.569, 502.118 |
| cafe / hillel cafe | 230 | no_owned_frontage | — | — | — |
| cafe / the common cup | 525 | no_owned_frontage | — | — | — |
| cafe / grand grounds | 443 | no_owned_frontage | — | — | — |
| bar / the last word | 341 | no_clear_exterior_point | — | — | — |
| bar / uplift | 503 | ready | 503 / 130 | -230.353, 19.315, -52.034 | -229.753, 19.006, -52.019 |
| bar / the blind pig / 8 ball saloon | 403 | ready | 403 / 219 | -230.147, 19.315, -60.466 | -229.547, 19.179, -60.452 |
| bar / live | 429 | ready | 429 / 231 | -224.789, 21.197, -176.451 | -224.190, 20.973, -176.421 |
| bar / old town tavern | 143 | no_clear_exterior_point | — | — | — |
| bar / old german | 42 | ready | 42 / 91 | -106.030, 26.834, -132.701 | -106.630, 25.960, -132.723 |
| bar / the grotto - watering hole | 294 | ready | 294 / 188 | -107.701, 26.490, 17.547 | -107.666, 25.939, 16.948 |
| bar / alley bar | 183 | no_owned_frontage | — | — | — |
| bar / conor o'neill's | 55 | ready | 55 / 97 | -34.216, 28.715, 87.451 | -33.617, 28.406, 87.476 |
| bar / jolly pumpkin | 45 | ready | 45 / 131 | -7.730, 29.381, 51.299 | -8.330, 28.745, 51.277 |
| bar / bløm mead + cider | 466 | ready | 466 / 55 | 81.130, 28.752, -156.499 | 81.729, 28.550, -156.477 |
| bar / mash | 319 | ready | 319 / 103 | 129.633, 30.254, -96.801 | 129.608, 29.990, -96.201 |
| bar / north star lounge | 471 | ready | 471 / 38 | 191.500, 26.829, -409.200 | 192.100, 26.636, -409.200 |
| bar / casey's tavern | 0 | ready | 0 / 33 | 332.045, 10.000, -913.134 | 332.319, 8.757, -913.668 |
| bar / scorekeepers | 82 | ready | 82 / 206 | 514.500, 38.805, 81.950 | 515.100, 38.711, 81.950 |
| bar / gandy dancer jazz | 19 | no_owned_frontage | — | — | — |
| bar / hopcat | 252 | ready | 252 / 130 | 534.425, 39.474, 79.633 | 533.825, 38.837, 79.640 |
| bar / ashley's ann arbor | 12 | ready | 12 / 193 | 616.500, 39.849, 170.800 | 617.100, 39.741, 170.800 |
| bar / good time charley's | 7 | ready | 7 / 210 | 1118.566, 39.008, 527.066 | 1118.990, 38.893, 526.641 |
| bar / the garage bar | 425 | ready | 425 / 94 | 1127.690, 38.109, 620.700 | 1128.290, 37.600, 620.693 |
| bar / rick's american cafe | 191 | ready | 191 / 237 | 1148.000, 39.478, 573.800 | 1147.400, 38.689, 573.800 |
| bar / the brown jug | 192 | ready | 192 / 83 | 1166.701, 39.644, 525.544 | 1166.668, 39.550, 524.945 |
| bar / champs lounge | 193 | ready | 193 / 180 | 1224.325, 40.450, 524.888 | 1224.315, 40.327, 524.288 |

## Transaction/input browser batch — 2026-12-18

Setup: same desktop Chromium 161.0.8219.4 / WebGL 2 / SwiftShader / WSL2, 640×480, phone streaming tier. Browser context allowed touch but this batch used mouse/keyboard; no touch/controller pass is inferred. Served source was 7fbffde with the same temporary inspection-reference hook. Wallet context was fresh. Purchases used the dedicated controller placement operation to establish **controlled endpoint fixtures**, then real keyboard F. Ground/house readiness, local body/floor/reach checks, current opening and final storage/deadline admission ran through production code. This validates interaction and money wiring; it is not a traversal or walking-time test.

| Check | Expected | Observed | Result |
|---|---|---|---|
| Coffee UI Start | Grounded bounded spawn; full D after prep | Same (616.5,39.473697916666666,106) spawn; D=240; unlock elapsed 19747.3 ms | pass |
| Actual controller guards | Refuse before claims/restores/strip/location/mode changes | setMode(car), ordinary teleport, enterOrExit, getOnBus, boardTrain, resumeTrain and manual midnight request all false; 0 strip/restore/take calls; mode person, position/preset/profile unchanged | pass |
| One modal owner over map | Quest panel owns input/modal | owner quest; map open; map aria-modal absent; quest aria-modal true | pass |
| Ordered Escape | Panel then map, focus restored | First Escape left map open, panel hidden, focus quest-map-open, owner map; second closed map, owner world | pass |
| Coffee purchases | 500 cents per purchase; third atomically +5000 reward | 100000 → 99500 → 99000 → 103500; succeeded, exactly 3 purchased | pass with endpoint fixtures |
| Duplicate objectives | No repeated charge/reward | Each repeated objective request refused; balance unchanged; raw storage exactly JSON.stringify(acknowledged record) | pass |
| Night cards | Bar enabled, Coffee disabled, business-hour reason | Bar enabled; Coffee disabled: business hour 00:15, choose Midday | pass |
| Bar purchases | Same shared wallet/economy | 103500 → 103000 → 102500 → 107000; succeeded | pass with endpoint fixtures |
| Abandon after unlock | One $5 penalty; panel remains owner | 107000 → 106500, failed abandoned, penaltyCents 500, owner quest; F did not change profile while panel stayed open | pass |
| Failed terminal save | Cleanup despite failed write, exact pending replacement | Injected Storage.setItem throw only for quest key, with no mutation: saved balance stayed 106500; pending failed replacement 106000; travel policy allowed, modal owner quest, storage_write fault | pass |
| Retry saving UI | Persist failure once and clear block | Real Retry saving button produced failed abandoned record at 106000, penaltyCents 500; no refill/replayed reward | pass |
| Terminal presentation | Guidance removed, wallet/result remains in clean view | Inspected final screenshot: $1060.00 wallet, Run abandoned, $5 notice; no active search cells/markers | pass for observed view |

Controlled fixture doors actually purchased:

| Quest | Venue | Exterior standing x,y,z | Local readiness/geometry |
|---|---|---|---|
| Coffee | Sweetwaters | 548.508687, 38.767220, 40.441962 | ready True, geometry {'ok': True} |
| Coffee | RoosRoast Coffee | 53.500103, 29.495626, 1.552927 | ready True, geometry {'ok': True} |
| Coffee | Starbucks | 614.875893, 39.212966, 16.154909 | ready True, geometry {'ok': True} |
| Bar | LIVE | -224.190021, 20.972817, -176.421493 | ready True, geometry {'ok': True} |
| Bar | The Grotto - Watering Hole | -107.666147, 25.938932, 16.948013 | ready True, geometry {'ok': True} |
| Bar | Ashley's Ann Arbor | 617.100000, 39.741219, 170.800000 | ready True, geometry {'ok': True} |

All six local checks passed in the real scene. Other doors still require visual/local inspection. No background/suspension, cold page recovery, physical controller/touch, actual Lamp hot edit, GPU arithmetic bound, high-D or barrier-route walking pass is claimed by this batch. The final screenshot was inspected from /tmp/coffee-after-scenarios.png; temporary raw results are /tmp/coffee-acceptance-results.json. These paths may disappear on environment reset; the observations above are the durable record.

## Controller, touch, clock and reload batch — 2026-12-18

Setup remained the 640×480 Chromium/SwiftShader phone-tier browser, now serving the boot-Now and interval-cache changes. Two standard virtual controllers were supplied through navigator.getGamepads and processed by the actual Lamp/frame/GamepadControls wiring. The touch purchase was an actual Playwright semantic tap in a touch-capable browser context at a controlled endpoint; it was not physical touch hardware.

| Check | Expected | Observed | Result |
|---|---|---|---|
| Boot time | Now selected on cold boot | preset now, 100000 cents, owner world, no storage fault | pass |
| Two-controller primary View before Start | Toolbar access, no split | focus quest-open; split false; viewIsSplit false | pass with virtual controllers |
| Controller A/Back | Panel owns input and Back closes it first | A: panel visible, owner quest, focus Close; Back: panel hidden, owner world | pass with virtual controllers |
| Secondary View during play | Split refused | split false, viewIsSplit false, run playing | pass with virtual controllers |
| Primary View while already in toolbar | Normal toggle behavior | View left the already-focused toolbar (focus body); this is not a fresh world-to-toolbar access test | inconclusive for fresh active access |
| One semantic touch purchase | Exactly one $5 purchase | 100000→99500, one purchased target, still playing | pass at controlled endpoint |
| Dual-clock forward jump | Consume elapsed time | Injected Date.now +10000 ms advanced production elapsed by 9999.9 ms | pass |
| Rollback after jump | Fail clock_changed, no penalty | terminal clock_changed, penalty 0, spent drink retained | pass |
| Fresh Start after clock fault | New origins, same wallet | explicit Coffee Start succeeded, playing, 99500 cents | pass |
| Reload with active saved deadline | Left failure and $5, ordinary boot Now | failed left, penalty 500, balance 99000; preset now, no storage fault | pass for combined leave/reload result |
| Reload with preparing/no deadline | Free failure, no target adoption | failed left, targets/purchased empty, deadline null, penalty 0, balance 99000 | pass for combined leave/reload result |

The harness tried to suppress pagehide, but the resulting fresh manager had no retained run phase and the available observations do not establish whether failure was written by pagehide or startup recovery. Therefore these last two results do **not** prove termination-without-pagehide startup wiring. A separate new-page/crash isolation check remains outstanding.

An isolated transform-feedback GPU arithmetic fixture evaluated the exact named-business predicate `step(fract(biz*0.6180339),share-0.001)` using production CPU shares: 38,152 samples across business numbers 2–252 and all 19 schedules, at the four fixed preset hours and ±250 ms of world time around each opening/closing transition. Zero mismatches occurred on Chromium WebGL 2 / ANGLE SwiftShader. This fixture used highp vertex arithmetic; the actual storefront fragment-stage bound is still outstanding until a fragment-stage check is run. No all-door rendered-transition claim is made.

Host GPU investigation found an RTX 3060 Laptop GPU (driver 617.14, 6144 MiB) outside the sandbox. Headless Chromium probes with angle-gl/default still selected SwiftShader; angle-vulkan selected Mesa llvmpipe. No accelerated-rendering performance claim follows from merely finding the GPU.

## Accelerated browser qualification — 2026-12-18

Host: headed Chromium 161.0.8219.4, Playwright 1.66.1, Linux 6.18.58.1-microsoft-standard-WSL2, WSLg X11, WebGL 2 / ANGLE (Microsoft Corporation, D3D12 (NVIDIA GeForce RTX 3060 Laptop GPU), OpenGL 4.6). NVIDIA 617.14, 6144 MiB. Viewport 960×720, touch enabled. Temporary localhost HTTP-response instrumentation exposes existing objects and shaderSource inspection; no repository debug API. Source a9440d8. Scenarios below ran on streaming phone tier unless stated.

| Setup/input | Expected | Observed | Result |
|---|---|---|---|
| Independent highp fragment shader uses exact production fract/step predicate, production CPU schedule shares; readPixels comparison | CPU/GPU agree outside ±250 ms transition bound | 38,152 samples, 251 business numbers, 19 categories, fixed presets and ±250 ms transition sides; zero mismatches. Fragment highp precision 23, exponent range ±127. Actual compiled storefront fragments inspected: highp and same fract(biz*.6180339), share-.001 formula | pass for this backend |
| Actual Coffee Start, second virtual standard Gamepad API controller connects mid-play; clear toolbar then primary View | Access Quests without split | Focus quest-open, split=false, viewIsSplit=false; A opens panel owner quest, B closes | pass |
| Stub only presentation remainingSeconds to 59,29,9 then restore; update real UI | Announce crossed thresholds despite missed exact frame | Actual announcement DOM: 59 seconds remaining.; 29 seconds remaining.; 9 seconds remaining. | pass; presentation fixture |
| Freeze old active page using CDP; new page shares wallet; capture raw value at document start before main | Startup fails active run left exactly once, $5 charge, ordinary Now | Raw active 100000 with deadline; new failed left/500 at 99500, owner world, preset now. Closing old page afterward keeps 99500 | pass; isolated startup fixture, no supported multi-tab claim |
| Start from car with never-settling readiness; open panel, Abandon before placement | Free cancellation preserves transport | Car at (-23,28.54333333333334,228), balance 99500 unchanged; terminal abandoned, no targets/deadline, penalty0, owner quest | pass; readiness fixture |
| Separate preparing/no-deadline Start; freeze old page, create replacement | Startup failure free, ordinary Now | Document-start raw preparing 99500 with targets[]/deadline null; new failed left/0, car, owner world, preset now, balance99500 | pass; isolated startup fixture |
| Actual production terrain API, temporary required scene/layer fixtures | Distinguish readiness and failure; cancellation cannot await hung factory | Built unattached queued/not-ready; flush yields placed; built-null and null factory valid-empty/ready; deleted exhausted source failed then missing_source; throwing factory build_error; cancellation returned cancelled in16 ms during pending shared work; replaced generation cancelled_or_replaced | pass; production methods with injected layer inputs |

Full/phone all-entrance sweep is in progress. Screenshots and controlled endpoint checks do not establish walking-trio pace; required walking and actual Lamp edit checks remain outstanding.

## Full and streaming entrance sweep — 2026-12-18

Same accelerated desktop host as above, source a9440d8, full then phone tier, Midday for cafes and Midnight for bars. Each of all 50 resolved entrances per tier used the real dedicated person placement, production ground/house readiness, fresh controller player/floor state and production validatePurchase. Expected: grounded exterior standing point, attached required presentation, clear endpoint bodies and reach, correct floor/range/opening. Observed: 100/100 placement+readiness+geometry checks passed; balance stayed 99500 throughout. The 11 exclusions remained excluded on both tiers; catalogs ready, 31 cafes and 19 bars. No purchases or walking routes were simulated by this sweep.

Full-tier canvas captures were inspected for all 50 entrance fixtures in six contact sheets. Door sides match the catalog and the player stands outside the rendered frontage; dark bar interiors/neon and closed cafe shaders remain consistent with the selected time and opening identity. Trees, lamp posts and a passing vehicle partially obscure some inspection camera views (especially mash); this is not a promise of unobstructed sightlines from every viewpoint. Stepped/sloped facades are visible at Misfit, Moka, Stray Hen and Vertex: the validated base-to-standing differences remain within the specified 1.5 m contract; no continuous walking-corridor claim is made. Some first close-up shots crop the sign label. Streaming placement/readiness/geometry was checked for every entrance; separate streaming per-door screenshots were not captured in this batch.

Coordinates below are production-query outputs at 6 decimals, not source sign centres. X/Z are identical across full/phone; Y varies with terrain tier sampling. Archival IDs remain those in the source-group inventory; sign/biz is the selected interaction identity, not necessarily every grouped sign.

| Category | Venue | Sign / biz | Full door (x,y,z) | Full standing (x,y,z) | Phone door Y / standing Y | Full / phone local check |
|---|---|---|---|---|---|---|
| cafe | Afternoon Delight | 89 / 132 | (175.647160,31.918750,-0.033571) | (176.246982,31.805144,-0.018941) | 31.811563 / 31.727924 | pass / pass |
| cafe | Amer's Delicatessen | 70 / 46 | (615.510256,39.685000,83.799934) | (616.110206,39.484977,83.792243) | 39.656198 / 39.566310 | pass / pass |
| cafe | Argus Farm Stop - Packard Cafe | 723 / 135 | (1076.512148,27.939583,1534.114577) | (1076.973080,27.853752,1533.730466) | 27.814479 / 27.708262 | pass / pass |
| cafe | Café Zola | 227 / 215 | (-75.299149,26.856042,-105.536884) | (-75.326812,26.754344,-104.937522) | 26.834063 / 26.729629 | pass / pass |
| cafe | Chicago Reds | 71 / 143 | (615.610256,39.685000,91.599934) | (616.210206,39.494185,91.592243) | 39.656198 / 39.533571 | pass / pass |
| cafe | Crazy Wisdom Tearoom | 258 / 210 | (-25.296591,27.847188,-140.549156) | (-24.697224,27.551551,-140.521599) | 27.843438 / 27.551551 | pass / pass |
| cafe | Cupsnchai | 453 / 49 | (76.029609,29.704479,-19.299452) | (76.629198,29.614880,-19.277245) | 29.704479 / 29.614880 | pass / pass |
| cafe | Curious Coffee | 32 / 125 | (-16.969833,25.528750,-365.299431) | (-16.370260,25.429320,-365.276806) | 25.550000 / 25.452861 | pass / pass |
| cafe | Curious Coffee | 467 / 152 | (80.829609,28.747917,-148.399452) | (81.429198,28.564135,-148.377245) | 28.752500 / 28.610064 | pass / pass |
| cafe | Ding Tea | 261 / 250 | (558.200000,39.252917,191.000000) | (558.200000,39.051000,191.600000) | 39.278125 / 39.043375 | pass / pass |
| cafe | Hyperion Coffee Co | 409 / 48 | (-68.702356,27.715833,15.561357) | (-68.656339,27.469420,14.963125) | 27.690000 / 27.454408 | pass / pass |
| cafe | Jabal Coffee House | 705 / 146 | (351.299322,34.095000,-216.534057) | (351.898779,33.946916,-216.508548) | 33.830937 / 33.660473 | pass / pass |
| cafe | Lab Cafe | 333 / 206 | (478.451068,38.213750,17.583676) | (478.420075,37.868428,18.182875) | 38.024687 / 37.828105 | pass / pass |
| cafe | M-36 Coffee Roasters | 99 / 98 | (1055.033540,38.945208,507.351510) | (1055.047173,38.385966,507.951356) | 38.956146 / 38.430705 | pass / pass |
| cafe | Misfit Society Coffee Club | 490 / 124 | (1052.647160,38.577500,570.533571) | (1052.047339,37.250483,570.548201) | 38.477500 / 37.260689 | pass / pass |
| cafe | Moka and Co | 211 / 169 | (-10.525251,29.851458,112.799601) | (-11.124952,28.726484,112.780663) | 29.827396 / 28.900916 | pass / pass |
| cafe | Quickly | 194 / 26 | (1225.924893,40.436042,524.861887) | (1225.915058,40.121720,524.261968) | 40.450208 / 40.333052 | pass / pass |
| cafe | Recess Work & Play Cafe | 486 / 238 | (-129.277890,25.901875,-48.200486) | (-128.678255,25.715262,-48.179569) | 25.901875 / 25.703386 | pass / pass |
| cafe | RoosRoast Coffee | 204 / 243 | (53.534661,29.683438,0.953923) | (53.500103,29.488356,1.552927) | 29.683438 / 29.495626 | pass / pass |
| cafe | Sharetea | 73 / 86 | (615.500000,39.636875,77.050000) | (616.100000,39.459771,77.050000) | 39.656198 / 39.565589 | pass / pass |
| cafe | Starbucks | 34 / 68 | (614.276215,39.348802,16.174570) | (614.875893,39.205477,16.154909) | 39.402812 / 39.212966 | pass / pass |
| cafe | Stray Hen Cafe | 201 / 203 | (379.799095,37.039167,-90.461948) | (379.770555,35.655941,-89.862627) | 37.014792 / 35.786924 | pass / pass |
| cafe | Sweetwaters | 182 / 117 | (-106.700292,26.674792,-86.478386) | (-106.684082,26.179925,-87.078167) | 26.791823 / 26.162340 | pass / pass |
| cafe | Sweetwaters | 295 / 34 | (548.486273,39.625000,41.041543) | (548.508687,38.674647,40.441962) | 39.473750 / 38.767220 | pass / pass |
| cafe | Tea Ninja | 299 / 171 | (521.299420,38.792500,19.673311) | (521.276580,38.404130,20.272876) | 38.708646 / 38.358362 | pass / pass |
| cafe | TeaHaus | 274 / 5 | (107.026073,27.415000,-306.299575) | (106.426392,26.948491,-306.319130) | 27.468229 / 26.966630 | pass / pass |
| cafe | The Drip House | 316 / 63 | (-172.500000,45.086042,1670.300000) | (-171.900000,44.318333,1670.300000) | 44.809167 / 44.013500 | pass / pass |
| cafe | The Jefferson Market | 169 / 111 | (-570.300000,27.668750,419.500000) | (-570.300000,27.224750,418.900000) | 27.811563 / 27.337417 | pass / pass |
| cafe | Turkish Village Cafe | 197 / 66 | (66.632742,30.030000,21.697413) | (66.655802,29.676306,21.097856) | 29.992500 / 29.686843 | pass / pass |
| cafe | UniTea | 83 / 52 | (507.533500,38.703229,211.682990) | (507.521258,38.397133,211.083115) | 38.764792 / 38.409713 | pass / pass |
| cafe | Vertex Coffee Roasters | 220 / 38 | (1367.700197,40.589167,501.517773) | (1367.713528,39.567762,502.117625) | 40.486667 / 39.569195 | pass / pass |
| bar | Ashley's Ann Arbor | 12 / 193 | (616.500000,39.735313,170.800000) | (617.100000,39.631333,170.800000) | 39.849375 / 39.741219 | pass / pass |
| bar | Bløm Mead + Cider | 466 / 55 | (81.129609,28.747917,-156.499452) | (81.729198,28.473885,-156.477245) | 28.752500 / 28.550064 | pass / pass |
| bar | Casey's Tavern | 0 / 33 | (332.044764,9.312917,-913.134122) | (332.319172,8.524393,-913.667694) | 9.999792 / 8.756675 | pass / pass |
| bar | Champs Lounge | 193 / 180 | (1224.325107,40.436042,524.888113) | (1224.315273,40.144602,524.288194) | 40.450208 / 40.326725 | pass / pass |
| bar | Conor O'Neill's | 55 / 97 | (-34.216416,28.752292,87.450705) | (-33.616945,28.514565,87.475893) | 28.714792 / 28.405790 | pass / pass |
| bar | Good Time Charley's | 7 / 210 | (1118.565685,39.005417,527.065685) | (1118.989949,38.883588,526.641421) | 39.007500 / 38.892974 | pass / pass |
| bar | HopCat | 252 / 130 | (534.425362,39.625000,79.633286) | (533.825397,38.735955,79.639807) | 39.473750 / 38.837231 | pass / pass |
| bar | Jolly Pumpkin | 45 / 131 | (-7.729979,29.352812,51.299438) | (-8.329557,28.810402,51.276954) | 29.380833 / 28.745388 | pass / pass |
| bar | LIVE | 429 / 231 | (-224.789297,21.196875,-176.450966) | (-224.190021,20.972817,-176.421493) | 21.196875 / 20.972817 | pass / pass |
| bar | mash | 319 / 103 | (129.632668,30.261458,-96.800707) | (129.608198,29.993944,-96.201207) | 30.254375 / 29.989940 | pass / pass |
| bar | North Star Lounge | 471 / 38 | (191.500000,26.895417,-409.200000) | (192.100000,26.711500,-409.200000) | 26.829167 / 26.636125 | pass / pass |
| bar | Old German | 42 / 91 | (-106.030167,26.856042,-132.700569) | (-106.629740,25.909179,-132.723194) | 26.834063 / 25.959603 | pass / pass |
| bar | Rick's American Cafe | 191 / 237 | (1148.000000,39.373333,573.800000) | (1147.400000,38.487250,573.800000) | 39.477917 / 38.689167 | pass / pass |
| bar | Scorekeepers | 82 / 206 | (514.500000,38.707708,81.950000) | (515.100000,38.602240,81.950000) | 38.804583 / 38.710927 | pass / pass |
| bar | The Blind Pig / 8 Ball Saloon | 403 / 219 | (-230.147160,19.576667,-60.466429) | (-229.547339,19.365946,-60.451799) | 19.314896 / 19.179094 | pass / pass |
| bar | The Brown Jug | 192 / 83 | (1166.701232,39.521458,525.544376) | (1166.667950,39.422098,524.945300) | 39.644479 / 39.550203 | pass / pass |
| bar | The Garage Bar | 425 / 94 | (1127.690001,38.108333,620.700062) | (1128.289954,37.713135,620.692563) | 38.108750 / 37.599773 | pass / pass |
| bar | The Grotto - Watering Hole | 294 / 188 | (-107.701381,26.403750,17.546978) | (-107.666147,25.967575,16.948013) | 26.490000 / 25.938932 | pass / pass |
| bar | Uplift | 503 / 130 | (-230.352840,19.576667,-52.033571) | (-229.753018,19.145781,-52.018941) | 19.314896 / 19.006066 | pass / pass |

Excluded groups, both tiers (nine no_owned_frontage and two no_clear_exterior_point):

- cafe: `["drink-destination",1,"cafe","jasmine",516,179]` — no_owned_frontage.
- cafe: `["drink-destination",1,"cafe","sweetwaters coffee & tea",573,458]` — no_owned_frontage.
- cafe: `["drink-destination",1,"cafe","umma cafe",717,490]` — no_owned_frontage.
- cafe: `["drink-destination",1,"cafe","bert's cafe",930,489]` — no_owned_frontage.
- cafe: `["drink-destination",1,"cafe","hillel cafe",1498,791]` — no_owned_frontage.
- cafe: `["drink-destination",1,"cafe","the common cup",1646,619]` — no_owned_frontage.
- cafe: `["drink-destination",1,"cafe","grand grounds",1742,-208]` — no_owned_frontage.
- bar: `["drink-destination",1,"bar","the last word",-251,-194]` — no_clear_exterior_point.
- bar: `["drink-destination",1,"bar","old town tavern",-111,-10]` — no_clear_exterior_point.
- bar: `["drink-destination",1,"bar","alley bar",-76,-4]` — no_owned_frontage.
- bar: `["drink-destination",1,"bar","gandy dancer jazz",529,-843]` — no_owned_frontage.

## Actual Lamp runtime replacements — 2026-12-18

Host: same headed Chromium/RTX WebGL 2 desktop, phone tier, source 3811b87. A minimal temporary webkit.messageHandlers.lampLive.postMessage collector enabled the checked-in runtime's real hot/keep path; changes delivered through real __lampLive. HTTP responses appended a changing module execution revision (main, quest-system, quest-profile, drink-quests), without changing the questSessionV1 keep factory or inputs. A deterministic random adapter fixture selected a long trio. This tests the actual Lamp module-fetch/reexecution/keep/disposal machinery in Chromium, not the native preview application's storage or delivery integration.

| Setup | Expected | Observed | Result |
|---|---|---|---|
| Coffee Start in car with old adapter readiness Promise deliberately never settling; edit main through __lampLive | Keep same preparing run and original transport until new adapter places safely | New main/manager, same questSessionV1 object and runId, car at (-23,28.54333333333334,228), Midday, balance100000. Runtime reported rerun/restored/shown. New real readiness then placed grounded person at (616.5,39.473697916666666,106) and unlocked | pass |
| Active edits to quest-system, quest-profile, drink-quests, then main | Replace implementations without reroll, deadline reset, recovery fee or time change | New manager each time, exact same retained session object. Curious Coffee (-17,-368), Drip House and Vertex remained targets; D1010; elapsed deadline1021046.5 and epoch deadline1797630806417 unchanged across all four edits. Midday/person/location and balance100000 unchanged. Execution revisions advanced for the edited modules; runtime reports restored/shown | pass; zero-purchase progress fixture |
| Abandon after four edits | Cleanup current implementation and charge once | Terminal/restricted=false, balance99500, may(transport)=true, person, Midday | pass |

The initial harness waited on container.phase instead of manager.session.phase; it was stopped and rerun with the corrected inspection path. That harness error is not a production failure. Console emitted transient WebGL program-invalid warnings during the hot rerun; subsequent runtime frame reports continued at roughly 50 FPS. No screenshot after the swaps was inspected in this batch, so no post-swap visual claim. Retention after a nonempty purchased list and a Now preset edit still need dedicated observation.

## Distant Start and production fault batch — 2026-12-18

Same accelerated browser environment; full then phone; source a9519fb (implementation code 3811b87). Controlled adapter fixtures are stated explicitly.

| Setup/input | Expected | Observed | Result |
|---|---|---|---|
| Full tier, helicopter at (3000,150,3000), verticalSpeed20; actual Coffee Start under Midday | Prepare bounded safe foot start; fail free if unsafe | Selected (616.5,39.558437500000004,106), heading -3.122797874467245; grounded person/fresh floor matched. Attempt ended unsafe_spawn before unlock, balance100000. Screenshot inspected: exterior State Street sidewalk, failure notice. | safe refusal observed; distant successful Start acceptance failed |
| Phone controlled wall/floor endpoint fixtures, ground prepared while player still at old distant point | Establish clear baseline before testing injected obstacles | All purchase checks returned local_loading, including baseline; read-only floor tracked injected/removed roof, standing set unchanged | wall/floor admission fixtures inconclusive; baseline not ready |
| Production Now adapter with injected dated Date.now at Detroit 05:59:59,06:00,17:59:59,18:00,03:00 | Day/night boundaries and late-night shortage | Coffee wrong_period before06/at18/03; available06 (9 eligible),17:59:59 (31). Bar wrong_period06/17:59:59, available18 (19), too_few_venues05:59:59/03. | pass |
| Actual Now frames, then Midday over real frame time | Shared subminute storefront hour advances under Now; fixed remains fixed | Now quest/shop16.7344075/16.73441111111111 then16.735165/16.73515777777778; fixed both12.5 before/after | pass |
| Actual keyboard F at Jabal, Storage.setItem throws only for player position key | Purchase commits independently, report position error | balance100000→99500, one objective, exact raw wallet agreement; positionSaveError=Player position could not be saved. | pass; controlled endpoint |
| Actual virtual standard controller X at RoosRoast, restored storage | Fresh interaction buys once | balance99500→99000, two objectives, raw agreement, position error cleared | pass; controlled endpoint |
| Third Drip House endpoint remained local_loading; inject remaining300 ms and slow successful-write fixture, press F | Third purchase crosses deadline only if locally eligible | No request admitted, writeCount0, balance99000/purchased2 unchanged | no unwanted spend passed; write-crossing test inconclusive |
| Delete acknowledged quest key, dispatch real storage event, semantic Retry | Block money/refill | unexpected_absence, balance99000, key remained null, Start unavailable | pass |
| Restore exact acknowledged raw; focus Retry button, actual Enter | Reconcile then save | Terminal clock_changed after deliberately undoing prior forward-clock fixture, penalty0, committed99000/purchased2 preserved, fault cleared, owner quest | pass for explicit keyboard save retry |
| Malformed raw and semantic Retry | Preserve committed wallet, block writes | malformed_json, balance99000, raw {broken preserved | pass |
| Restore expected raw; inject raw getItem throw, Start; restore reads and actual Retry touch tap | Block Start until successful explicit read/write reconciliation | Start storage_read, balance99000; touch Retry cleared fault without replay, terminal/world and balance99000 | pass |

Source diagnosis of the distant-readiness failure: questGroundAndHouses prepared remote ground, then yielded for house work while ordinary streaming still followed the old distant transport. That wait could discard the just-prepared tiles before placement/certification. The same ordering invalidated the endpoint fixture baseline. Scoped main fix adds a final prepareGroundAt after all house waits, immediately before returning to placement. Retest is running; no successful corrected distant Start claimed here yet. Walking harness also initially referenced cm.traffic before interaction had assigned it; corrected to the explicitly exposed production trafficSystem.network. This harness error is not a game failure.

## Corrected distant full-tier Start — 2026-12-18

Same accelerated full-tier host; code fd1767f. Retested the exact distant moving-airborne setup: helicopter at (3000,150,3000), verticalSpeed20, Midday, wallet100000. Expected: readiness survives house waits, safe on-foot unlock with full D and no spending/time change. Observed: phase playing, spawn (616.5,39.558437500000004,106), heading -3.122797874467245; person grounded, fresh floor equals feet, no jump/fall/ragdoll/bus/sitting/swing/riding state, validatePlacement=true, remaining570 and duration570. Balance100000. Inspected screenshot: exterior sidewalk, timer9:30,0/3, paid Abandon, $1000 wallet. **Pass**; this supersedes the earlier distant-Start failure for the corrected code. Subsequent phone/fault/foot batch remains in progress.

## Corrected input/fault batch and production local geometry — 2026-12-18

Same accelerated phone-tier browser; code fd1767f. Fixture endpoints now place before local presentation preparation, matching the previous all-door sweep. Distant full-tier success above was followed by deliberate Abandon (100000→99500), then a new Coffee run.

| Setup/input | Expected | Observed | Result |
|---|---|---|---|
| Actual F at controlled Jefferson Market endpoint, player-save key throws | Commit500 once despite position failure | 99500→99000, one purchase, raw agreement, separate position error | pass |
| Actual virtual standard controller X at controlled Sweetwaters (-105,-87), player save restored | Commit500 once, clear separate error | 99000→98500, two purchases, raw agreement, error null | pass |
| Controlled Recess endpoint validated; production dual clock forward offset leaves300.8 ms; F; succeeded quest-key setItem busy-waits900 ms | Admission before deadline counts exactly once after write returns, no compensation write | Terminal success103000, three objectives, raw agreement; one quest write, returned835.8 ms beyond elapsed deadline | pass; production input/storage with latency/clock fixtures |
| Delete acknowledged key + storage event + Retry, then restore exact raw and actual Enter Retry | Refuse refill, preserve successful history, clear fault only after reconciliation/write | unexpected_absence,103000,raw null; restored raw+Enter gives fault null, terminal success103000, owner quest | pass |
| Malformed raw + semantic Retry; restore exact raw; getItem throw on Start; restore read and touch Retry | Block invalid/unreadable wallet without replay | malformed_json preserves103000/raw {broken; Start storage_read; touch Retry clears fault, success/world/103000 | pass |
| Initial Sharetea2.2 m exterior fixture occupied | Refuse occupied endpoint | Entrance temporarily blocked baseline; no admission-pass claim from this fixture | expected refusal; wall fixture baseline unsuitable |
| Search existing catalog for a currently clear2.2 m exterior endpoint; actual Afternoon Delight sign89 chosen at (177.8465061921176,31.749592286227138,0.020071402581464913); prepare real ground/houses | Establish current unobstructed baseline | validatePurchase ok | pass |
| Replace actual controller collider array with added thin OBB halfway to standing point | Clear endpoints but obstructed reach refuses | playerSpaceClear=true and standingSpaceClear=true; validatePurchase Entrance temporarily blocked | pass; injected physical collider record |
| Replace array with endpoint body, then restore original array | Fresh records govern immediately | Added endpoint blocks; restored array immediately passes; no cache invalidation used | pass |
| Raise actual player's feet0.4 m, grounded flag unchanged | Refuse wrong exterior level | wrong_floor | pass |
| Add actual roof collider and place feet+8 m; remove candidate while querying same coordinates | Current support query follows live collider set; roof cannot buy | readPersonFloor39.74959228622714 with roof,31.749592286227138 after removal; both elevated purchases out_of_range | pass |
| Above queries inspect _personStanding reference/membership before/after | Read-only support queries | Same Set and exact same members | pass |
| Direct profile-store fixture2000 then1499, explicit temporary test seed/restore of private test wallet | Below30 warning, below15 insolvency, no confirmation or automatic grant | At2000 available, warning, Start accepted preserving2000 then free immediate Abandon. At1499 UI explains no bailout/earning action, Start insufficient_money and balance1499 unchanged | pass; explicit store fixture, not a player earning/refill path |

Walking preparation enumerated the five highest-D trios of each catalog at Midday/Midnight. The first temporary navigator used the NPC sidewalk graph, which cannot connect the selected endpoints (NPC crossing restrictions differ from player movement). No foot travel occurred in that attempt, so this is not a pacing failure or completed trio. An expanded street/sidewalk navigation harness is now attempting ordinary on-foot controls with no teleport, speed or deadline changes. Required trio qualification remains pending.

## On-foot qualification attempt — 2026-12-18

Host: same accelerated desktop phone tier, unchanged live gameplay code fd1767f, Midday, deterministic highest-D Coffee draw. Temporary navigator used the production street/sidewalk graphs and real __lampDrive controller input. No position placement/teleport, speed change, timer adjustment or purchases bypassing input after Start. Route planning, collinear-point simplification and obstacle avoidance were temporary harness work; their debugging time remained on the original deadline.

Expected qualification: walk Curious Coffee (-17,-368), Drip House and Vertex in any order within D1010. Planner selected Vertex→Curious→Drip,5416 m street/sidewalk route versus4355.117 m shortest straight tour. Observed actual foot travel2533.481 m. Reached Vertex and bought via fresh controller X at elapsed366.7082 s, player (1367.4127252872909,39.35039883872,503.9814153757975), balance102500→102000. Screenshot during travel inspected: grounded on the road beside parked vehicles; a parked truck initially blocked progress and required ordinary turn/walk detour. A later obstacle stalled navigation at (336.8586765796697,34.92526095156162,-71.46725771402463), before Curious. Navigator debugging/idle time makes this unsuitable for pacing conclusions.

The real quick-Abandon control ended the attempt with296 s remaining: abandoned, penalty500, committed Vertex spending retained, balance101500, restricted=false. **Qualification outstanding**: no complete walking trio; no pace/detour/door-allowance change justified by this automation limitation. All five highest-D plus three barrier-crossing trios per quest still need completed on-foot observations.

Highest-D trios enumerated from the actual Midday cafe/Midnight bar phone catalogs (ties sorted by descending shortest tour; values at observed spawn X/Z):

| Quest | Venues | Shortest straight tour m | D seconds | Walking result |
|---|---|---|---|---|
| cafe | Curious Coffee; The Drip House; Vertex Coffee Roasters | 4355.117253 | 1010 | outstanding |
| cafe | Sweetwaters; The Drip House; Vertex Coffee Roasters | 4195.606713 | 970 | outstanding |
| cafe | Café Zola; The Drip House; Vertex Coffee Roasters | 4192.644647 | 970 | outstanding |
| cafe | Recess Work & Play Cafe; The Drip House; Vertex Coffee Roasters | 4162.646082 | 970 | outstanding |
| cafe | Crazy Wisdom Tearoom; The Drip House; Vertex Coffee Roasters | 4153.140644 | 960 | outstanding |
| bar | Casey's Tavern; Champs Lounge; Uplift | 3330.717136 | 790 | outstanding |
| bar | Casey's Tavern; Champs Lounge; The Blind Pig / 8 Ball Saloon | 3326.487339 | 790 | outstanding |
| bar | Casey's Tavern; Champs Lounge; LIVE | 3270.631778 | 770 | outstanding |
| bar | Casey's Tavern; The Garage Bar; Uplift | 3270.130510 | 770 | outstanding |
| bar | Casey's Tavern; The Blind Pig / 8 Ball Saloon; The Garage Bar | 3266.542909 | 770 | outstanding |

## Held-key, advancing Now and nonempty hot progress — 2026-12-18

Same headed Chromium/RTX phone tier; code07aba40. Minimal Lamp message-handler host, actual __lampLive replacements and HTTP module execution revisions as above. Date.now supplied a stable offset starting at Detroit12:30 while advancing with the real clock; performance APIs unchanged except the explicit reset fixture. Endpoint placement is a controlled fixture, not walking evidence.

| Setup/input | Expected | Observed | Result |
|---|---|---|---|
| Now Start, Curious purchase via F, then actual edits main/manager/profile/definitions | Retain purchased objective, identity, wallet and both deadlines; Now advances | All four edits: same lasting container, new manager, run1, unchanged three IDs, purchased Curious, balance99500, elapsed deadline1016234 and epoch1797616069335. Hour12.516758333333334→12.522734722222223, preset now throughout; execution revisions advanced | pass |
| Trusted W held before main edit; trusted repeat after edit; release then fresh press | Repeats cannot reassert movement; fresh press works | Before forward=true; repeat=true/isTrusted=true after edit with forward=false; keyup then repeat=false/isTrusted=true fresh press gives forward=true | pass |
| Override real catalog adapter status to catalog_fault while keeping actual current entries | Active unfinished valid entrances remain usable | Playing, catalogLoading=false; real contextual target/purchase button remains available at Drip; actual F commits99500→99000, purchased2, same deadlines | pass; adapter status fault fixture |
| Remove remaining unfinished Vertex from current fault catalog | End only affected run, block new draws while fault remains | destination_unavailable terminal free,99000; availability catalog_fault | pass |
| Real Start with renderLocked Promise held; advance production wall source60100 ms, tick, then release old render Promise | Preparation timeout free, no targets/unlock, stale callback inert | failed preparation_timeout, targets[], deadline null,99000; late callback leaves terminal unchanged | pass; delayed-render/clock fixture |
| Fresh Start, replace performance.timeOrigin with +1, tick, restore property | Source reset fails free | clock_changed terminal, no targets/deadline,99000, owner world | pass; actual host adapter reset fixture |
| Delete key after acknowledged history, then actual cold reload | Genuine cold absence initializes documented new history | New page balance100000, preset now, hour12.5129825, owner world, fault null | pass; documented cold-absence limitation |

A concurrent screenshot after the four edits was captured while the harness had already moved to its next endpoint. It does not qualify stable hot rendering. A separate stable-spawn before/after test below avoids that ambiguity.

## Stable hot-rendering defect investigation — 2026-12-18

Same host/code07aba40; actual Now Start at the verified phone spawn, no endpoint placement after Start. Before and after a real main edit, current person state/position remained grounded (616.5,39.473697916666666,106), no incapacity, same run/targets/balance100000, same elapsed deadline575134.8 and epoch1797615624432, same camera position(616.5898445261201,42.24040239739455,110.77972878959103), same lasting container and new manager. Now advanced12.515476111111111→12.517315. Actual before/after images inspected after1.2/1.5 seconds settling. Before: person visible on sidewalk. After: person absent, scene darker; quest UI/countdown still present. Console reports INVALID_OPERATION: useProgram: program not valid. **State retention pass; stable visual hot acceptance fails on this host fixture.**

Quick Abandon afterward charged500 once to99500, released restriction and retained physical state. Read-only baseline comparison against f483273 is running to identify whether the visual defect belongs to quest integration or the existing renderer/runtime lifecycle. No Three.js bundle or Lamp runtime edit made. Do not claim complete hot visual acceptance from preserved data alone.

## Original baseline hot comparison — 2026-12-18

Read-only HTTP response fixture served all changed existing Web implementation files from design branch f483273 (`git show f483273:<path>`); quest additions were never imported. Same headed Chromium161/RTX WebGL2, phone tier, minimal real Lamp hot host; real main source revision via __lampLive. Original controller put person at the same (616.5,39.473697916666666,106) sidewalk/camera before edit. Before image: person visible. After image: person absent, scene darker, program-not-valid GL errors9 times in captured log. The original generic restoration additionally moved person to its kayak at (291.4754873894869,6.210000000000008,-1231.9094179884812). Mesh.visible remained true. Quest stable run preserves actual person/camera/run state, but exhibits the same baseline GL visual failure.

Result: **baseline defect confirmed; hot visual qualification remains open**. Not a quest-only rendering regression. No Lamp runtime, Three fork, generated geography or other out-of-scope implementation changed. Scope amendment R1 is recorded in IMPLEMENT.md for authorized runtime/renderer diagnosis; no design amendment made. Native preview is not qualified by this browser-host fixture.
