# Game regression tests

## Local verification

All 54 tests passed locally with the default five-second performance sample. The run included 40 Node tests and 14 browser tests.

| Suite | Tests | Main checks |
| --- | ---: | --- |
| [Quests and conversations](quests.test.mjs) | 19 | All 13 quests, both Alley endings, dialogue, tracking and rewards |
| [Diag scavenger hunt](diag-hunt.test.mjs) | 7 | Item placement, pickups, hints, deadlines and best times |
| [Downtown time trial](time-trial.test.mjs) | 14 | Countdown, gate crossings, course completion and records |
| [Browser activities](browser/activities.spec.mjs) | 13 | Keyboard, touch and simulated pads, retries, activity conflicts, pursuit, save recovery, map gestures and marker visibility |
| [City startup](browser/startup.spec.mjs) | 1 | Render the first frame, open the map, check all 13 quest buttons close the map and sample frame intervals and JS heap use |
| **Total** | **54** | |

## Setup and commands

Use Node 24 and Python 3 from the repository root. Install the locked development dependencies with `npm ci`, then install Chromium with `npx playwright install --only-shell chromium`. On Linux CI add `--with-deps` to the browser install command.

| Command | Coverage |
| --- | --- |
| `npm test` | Fast Node rules and [quest tests](../docs/quest-tests.md) |
| `npm run test:browser -- activities` | Input, marker visibility, map gestures, activity conflicts, timed results and browser storage |
| `npm run test:browser -- startup` | Real city startup, local resource errors, first-frame timing and full map |
| `npm run test:all` | Node followed by all browser tests |
| `npx playwright show-report` | Open the last local browser report |

Playwright starts a temporary loopback server for Web on port 4183 by default. Set `GAME_TEST_PORT` to use another port. Each test gets an isolated browser context. Inspect the report for screenshots and activity failure traces. The startup test disables tracing to reduce rendering overhead.

## Continuous integration

[GitHub Actions](../.github/workflows/tests.yml) runs the Node and activity tests on pushes and pull requests. Nightly runs at 08:17 UTC and manual runs include the city startup test with ten minutes of sampling. Browser reports are retained for seven days.

## Performance diagnostics

Run `GAME_SAMPLE_SECONDS=600 npm run test:browser -- startup` for a ten-minute sample. Local runs default to five seconds after the map closes. The Playwright report includes startup time and a JSON attachment with median, 95th percentile and longest animation frame intervals, plus Chromium JavaScript heap samples about every five seconds. A missing heap reading appears as `null`.

The camera stays in place. Browser frame callbacks measure responsiveness and heap readings exclude GPU memory. Compare runs on the same hardware and graphics tier. No performance budget has been set.

## What the tests exercise

- Node covers the authored routes and quest endings, invalid checkpoints, dialogue state, tracking and corrupt progress. The hunt and trial suites check exact clock boundaries and course geometry.
- The activity browser fixture loads the game's HTML, styles, activity modules, local storage helpers and the activity initialization block from main.js. The block is inserted into a test-only module intercepted by Playwright. If the initialization moves, update the activity and controller callback boundaries in activities.spec.mjs. The fixture supplies flat ground, controlled entity positions, a fixed random source, a clock and simulated map, police and audio services. It runs the real keyboard handlers and touch quest button. A separate test calls the real CityMapSystem hit tests with controlled view coordinates to check pin selection and teleport locks. A separate map instance receives real pointer and wheel events with tile rendering disabled. Reload assertions read the game's persisted data in a new page.
- Simulated Lamp pads exercise the primary dialogue callbacks and independent movement on a second controller. A controlled obstruction checks marker visibility. Fishing and golf flags test the rules for starting timed activities while another activity is active.
- The startup check loads the unmodified city using the phone graphics tier. It requires WebGL and more memory than the isolated tests. Startup timing is diagnostic and depends on the hardware.

## Remaining release checks

Play the routes from normal arrivals with real collision, traffic and vehicle changes. Check physical controllers, both rendered split-screen views, map gestures on touch hardware, occlusion by city geometry, accessibility and audio. Exercise existing free roam, fishing and golf. Measure frame time and memory during a ten-minute session on each supported device before assigning performance budgets. The touch screenshot in the Playwright report is for review. Automated layout assertions check the dialogue viewport and action usability.
