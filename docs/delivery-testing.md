# Delivery testing and remaining work

## Fast regression tests

```sh
node --test tests/delivery-system.test.mjs
```

The 12 tests cover arrival boundaries, repeated actions, invalid movement data, temporary interaction blocks, foreground timing, hidden-tab rejection, cancellation results, reset, and rotation across five configured destinations. The five-destination case uses fixtures; only Downtown Library is currently implemented in the game.

## Chrome integration suite

The optional `tests/delivery-browser.cjs` suite uses Playwright as a development tool. It adds no production dependency or test hook to the shipped game. Use Node 20+ and an installed Chrome. Install Playwright into a temporary tools directory if it is not already available:

```sh
npm install --prefix /tmp/aa-browser-tools playwright
```

Start the repository's measurement server in a separate terminal. It serves the same `Web/` application and provides the optional Lamp build metadata:

```sh
node native/measure/serve.mjs 47831
```

Then run:

```sh
PLAYWRIGHT_MODULE=/tmp/aa-browser-tools/node_modules/playwright \
DELIVERY_TEST_URL='http://127.0.0.1:47831/?tier=slow' \
node tests/delivery-browser.cjs
```

`PLAYWRIGHT_MODULE` can point to an existing Playwright installation. `CHROME_EXECUTABLE` overrides the default macOS Chrome path. The suite prints a temporary artifact directory with screenshots and a JSON report; errors produce a nonzero exit code. External radio/network failures are recorded separately from uncaught application errors.

The suite checks:

- Pickup by car, bicycle, and on foot; keyboard pickup and explicit completion.
- Reversing, sliding, airborne, and wrong-floor rejection.
- Activity, typing, modifier shortcut, and popover input guards.
- Map navigation, foreground map timing, and mission independence from GPS waypoints.
- Local vehicle exit, teleporting, distant travel shortcuts, and unsupported transport.
- Manual cancellation, result dismissal, reset, and reload.
- Three desktop viewport sizes and repeated mission/marker lifecycle transitions.

Most cases use test-only controller access to place the player at an endpoint. They do not substitute for a continuous trip. To additionally attempt an automated ground trip, set `DELIVERY_TEST_TRAVERSE=1`. Only the starting position is placed; the test starts on a bicycle, holds forward with repeat events, and steers the heading along the game's road route, leaving translation, speed, and collisions to the game. If traffic knocks the rider off, it can continue on foot. It has a four-minute limit and saves an arrival/failure screenshot. This simple driver cannot reliably navigate traffic jams; a timeout does not by itself identify a mission defect. This is an automated simulation check, not a human playtest.

For broader graphics coverage, repeat the suite with `?tier=light`. Phone, Xbox, and split-screen acceptance are outside this desktop prototype's scope.

## Results from December 10, 2026

- All 12 logic tests pass. The added tests reproduced and now prevent hidden-tab pickup and default selection that would visit only two of five configured destinations.
- All 12 standard browser scenario groups pass in the normal desktop `light` tier, including three viewport sizes, reload, repeated mission transitions, and disposal. No uncaught page errors or logged frame failures were observed in that run. The same core cases also passed in `slow` runs before the optional trip check.
- The continuous automated trip did **not** complete. It traveled from South University to the library area, including a traffic collision and a bicycle-to-foot transition that preserved the order, but the existing GPS path through Library Lane led the simple driver into a building near `(343, 129)`. The route needs a verified street approach or clearer marker-only guidance before calling end-to-end navigation validated.
- Pickup screenshots show the nearby M-36 Coffee Roasters frontage. Joe's Pizza's source sign is about 8 m behind that frontage; the current pickup marker must be checked against the rendered restaurant sign and moved or clarified as needed. Proximity eligibility passing does not establish that the pickup looks like Joe's Pizza to a player.
- The Python static server intermittently reset module connections during repeated reload tests. The repository's measurement server avoided those startup failures. Aborted external radio requests were recorded separately from application exceptions.

These are regression and simulation results, not proof that the feature is finished. The two location/navigation issues and a human playthrough remain open.

## Remaining implementation

| Work | Status / next action |
|---|---|
| Joe's Pizza → Downtown Library | Mission loop implemented. Resolve pickup frontage clarity and the obstructed Library Lane GPS approach before declaring the route fully validated. |
| Michigan Union, Rackham, Michigan Stadium, Gallup Park | Not implemented. Author accessible ground-level delivery points, then check each by car, bike, and on foot. |
| Destination rotation | Logic now cycles through every configured destination; connect the four real locations after validation. |
| Order context | The planned campus/study-group/game-day/picnic descriptions are not yet shown in the order card. |
| Human playtest | Still needed: find pickup without prior coordinates, follow the route, stop, deliver, and return for a second order. Check marker visibility and whether prompts are understandable. |
| Final polish | Tune arrival radii and route lengths, verify that the pickup reads as Joe's Pizza, and remove prototype wording once all routes work. |
| Submission | Keep the PR in draft until planned routes and acceptance checks are complete. Mark it ready for review and submit session logs to Canvas by the assignment deadline. |

Dedicated gamepad support, persistent orders, money/tips, restaurant interiors, and new routing algorithms are not required by the current design. They can be considered after the agreed feature is complete.
