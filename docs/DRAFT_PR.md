# Campus scavenger hunt and optional transportation spawning

Go To Ann Arbor gains an ordered campus scavenger hunt and an option to bring a selected vehicle to the player's current location. This draft implements the Block M and Michigan Union stops with three incremental hints per stop, optional destination markers, on-foot stamp collection, and restart/completion feedback. The transportation preference defaults to spawning here; disabling it preserves the original nearby-vehicle and distant-start travel behavior across buttons and shortcuts.

The design is in `DESIGN.md`. Quest state is isolated from rendering and integrated with the existing player update loop and map waypoint system. Exact transportation placement reuses the controller's reset logic while skipping arrival-clearance checks and kayak relocation to nearby water.

## Validation

- `node tests/campus-hunt.test.mjs`: four checks pass for progression, collection distance, hint reset, and both transportation preference states.
- JavaScript syntax checks and `git diff --check` pass.
- `tests/campus-hunt-browser.cjs`: desktop (1280×800) and mobile (390×844) interaction checks pass using the real page and quest module with controlled player/map fixtures.
- Full-city initialization was attempted in headless Chromium with software rendering. The loading overlay remained active, so a complete rendered-world playthrough and physical placement checks still require a browser with suitable graphics support.

To run the browser checks, serve `Web/` on port 8765, install Playwright outside the repository, and run `node tests/campus-hunt-browser.cjs` with Playwright available through `NODE_PATH`. Chromium must be installed with its runtime libraries.

## Final PR follow-up

- Add Burton Tower, the Dude, and Michigan Theater stops, with the final Explorer badge.
- Burton Tower and Michigan Theater have existing named models/viewpoints. North Campus is present, but a named Duderstadt model was not found; verify its representation and accessible interaction point before finalizing that stop.
- The draft uses the explicit Block M coordinates from `diag-m.js`, with the stamp point beside the M, and the Union's State Street viewpoint from `city-config.js`.
- Verify all interaction points in the rendered world and confirm clue references against university sources. The M superstition is already documented in the model source; the Union clue references Kennedy's 1960 Peace Corps speech.
- Check vehicle placement and dismounts in the rendered world, and polish the full route.
