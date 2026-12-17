# Campus scavenger hunt and optional transportation spawning

Players can now follow a five-stop campus scavenger hunt, reveal optional hints, and earn an Ann Arbor Explorer badge. A companion transportation toggle lets players bring a selected vehicle to their current location while preserving the original travel behavior when disabled.

## Experience

The ordered route visits the Block M, Michigan Union, Burton Memorial Tower, Duderstadt Center (the Dude), and Michigan Theater. Each stop has three incremental hints, an optional destination marker after the final hint, and an explicit stamp interaction within eight metres while on foot. Completing all five awards the badge. Restart clears stamps, hints, and the badge. Progress lasts for the current session.

The Dude's final hint includes its existing map/building name, “UM Dunderstadt Center.” Stamp points use existing models and survey data: beside the Block M, the Union's State Street viewpoint, the east side of Burton Tower, outside the Dude's south wall, and across Liberty Street from the theater marquee. No additional landmark models are needed.

**Switch transportation here** defaults on and applies to mode buttons and keyboard/controller shortcuts. Placement preserves heading and resets movement; it skips extra clearance checks. Turning it off preserves the original nearby-vehicle and distant-start travel behavior. Walking dismounts and automatic mode changes keep their existing behavior.

## Validation

- `node tests/campus-hunt.test.mjs`: progression through all five stops, sequential hints and reset, proximity, and both transportation preference states pass.
- `tests/campus-hunt-browser.cjs`: desktop (1280×800) and mobile (390×844) tests cover the full route, hints, optional marker, stamp eligibility, badge award and reset, and the toggle UI with controlled player/map fixtures.
- JavaScript syntax checks and `git diff --check` pass.
- All five stamp coordinates lie outside the surveyed building footprints. The Dude point has about 6.7 metres of wall clearance.
- The author tested both the draft and completed feature in the rendered game and reported that they worked. Headless software rendering previously remained on the city loading overlay; the author's in-game review supplies the rendered-world validation.

Serve `Web/` on port 8765 and run `node tests/campus-hunt-browser.cjs` with Playwright available through `NODE_PATH` and Chromium installed. Tests do not add a build step or runtime dependencies to the game.

## Final review

The design is in `DESIGN.md`. The draft milestone is preserved in commit `244ea99`; this update completes the five-stop scope. The author completed final in-game testing and reported that the feature looks good; the PR is ready for review. Clue references include the existing Block M tradition and Kennedy's 1960 speech at the Union; campus names and geometry come from the existing game data.
