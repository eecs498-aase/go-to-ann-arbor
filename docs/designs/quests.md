# Quests

## 1. Problem

Go To Ann Arbor lets players explore a detailed 3D city, but offers few prompts to help them choose where to go or what to try. Optional quests can turn existing landmarks into quick goals. The game should verify clear in-game actions and let players self-report when it cannot.

## 2. Technical Plan

The top-right Quest button toggles a panel. Ten quests target `LANDMARKS`: visits `burton`, `gallup`, `stadium`, `diag`, `arb`; photos `burton`, `hill`, `stadium`, `union`, `yost`. IDs are `visit-<landmarkId>` or `photo-<landmarkId>`.

Draw uniformly from eligible quest IDs not in ordered `usedQuestIds` (completed/skipped IDs plus the previous cycle’s last ID when needed to prevent an immediate repeat). The active ID enters the list only on completion or skip. Skip marks it used and immediately draws a replacement. On exhaustion, reset the list to the last completed/skipped ID and draw another; if it is the only eligible quest, clear the list and repeat it. Repeated draws are new quest instances, even when the ID is the same. If no targets are eligible, stay empty, disable Quest, and announce “No quests available.” Build the pool once at page load from entries with a unique ID, nonempty `name`, finite x/z, and finite `groundHeight(x,z)`; an exception makes the target unavailable. Dynamic target changes take effect after reload. If a restored current quest is unavailable, reset the whole saved state to empty and remove unavailable IDs from the usable pool. A visit completes on the first update with finite player x/z and `hypot(dx,dz) <= 30` from target x/z. Vertical position is deliberately ignored; any primary-player mode or teleport counts. In split-screen, the primary player and camera are player one (left viewport).

The panel has a distinct “Take photo” shutter; it does not use the video-record button. On click, refresh the primary camera’s world and projection matrices, then snapshot the active quest instance and camera matrices and call `canvas.toBlob` for a transient PNG. Test anchor `(x, groundHeight(x,z)+10, z)` against the primary camera’s frustum using Three.js `Frustum.setFromProjectionMatrix` with that camera’s coordinate-system and reversed-depth settings. This checks player one’s view only; the captured canvas remains the full split-screen image, with no crop or pixel inspection. Verify only if capture succeeds, framing passes, and the captured generation token still matches the current active instance. Every new draw gets a new token, including a repeated ID. Discard the blob. Occlusion is ignored, so Mark done remains available. Null/throwing/missing `toBlob`, a null result, or no callback within five seconds leaves the quest active and announces “Photo capture failed.” Disable the shutter while pending; skip, close, HUD/map, reset, or destroy invalidates pending work, and later callbacks are ignored. Photo capture does not stop video recording.

States are empty, active, verified, or self-reported. Get quest appears when empty; Take photo, Mark done, and Skip when active; Another quest after completion draws the next active quest. Use `LANDMARKS.name` in `Visit <name>` or `Frame <name> in a photo`. A polite live region announces “Quest verified,” “Marked done by you,” “Move the target into view,” “Photo capture failed,” “Quest state is temporary for this tab,” or “No quests available.” The non-modal panel has `aria-controls`/`aria-expanded` on its toggle and is hidden/inert while closed. Opening focuses its `tabindex=-1` heading; Close/Escape returns focus to Quest, with Escape ignored while another overlay is active. Hiding the HUD or opening the full map by any input route closes the panel and returns focus to the invoking control. Reload restores quest state but opens the panel closed.

Persist `{currentQuestId, status, usedQuestIds}` under `go-to-ann-arbor:quests:v1`. `empty` has no ID; `active` has a valid unused ID; `verified` and `self-reported` have valid used IDs. Deduplicate and filter used IDs against the eligible pool; malformed JSON, unsupported status, inconsistent state, or unavailable restored current target resets the whole state to empty. Catch storage access, parse, and write errors; on the first error, start/use memory-only state for the rest of the tab and announce “Quest state is temporary for this tab” once. State survives gameplay reset; manager destruction/reinitialization preserves storage and restores it. Tabs are not synchronized. If no targets remain, disable Quest and announce unavailability.

## 3. Alternatives

- **Device camera/desktop capture:** Rejected; quests use the modeled game view.
- **Image recognition:** Rejected; projected framing plus self-report fits these goals.
- **Free-form generation:** Rejected; prompts could name unsupported places or actions.

## 4. Detailed Implementation

### `Web/index.html` (changed)

- Add the top-right Quest button and accessible non-modal panel below the toolbar (`width: min(360px, calc(100vw - 24px))`, `max-height: 70vh`, scrollable). Include a distinct “Take photo” button, separate from video recording. Mark actions `get`, `photo`, `done`, `skip`, `next`, `close` with `data-quest-action`; include the focusable heading and polite status region.

### `Web/css/style.css` (changed)

- Style the panel for desktop/touch; hide it with the HUD/map and constrain it to narrow viewports.

### `Web/js/quests.js` (new)

- Define quest text, target validation, cycle/state rules, messages, and storage handling. Export `createQuestManager({button, panel, landmarks, groundHeight, announce})`, returning `update(playerPosition, camera)`, promise-based `takePhoto(canvas, camera)`, `close()`, and `destroy()`. Give every draw a unique generation token; stale callbacks after timeout, state change, close/reset, or destroy cannot complete a quest. Destroy removes listeners but preserves stored state. Missing required UI or photo APIs disables quests while gameplay continues.

### `Web/js/main.js` (changed)

- Create the manager after renderer/controller/camera setup with the Quest button/panel, `LANDMARKS` from `city-config.js`, `groundHeight`, and `showNotice`. After updates, pass `controllerManager.getActiveEntity().position` and `cameraSystem.camera`; route the shutter to `takePhoto(renderer.domElement, cameraSystem.camera)`. Close on HUD/map open and destroy before game reinitialization. If required UI is missing or no targets remain, disable quests and announce; gameplay continues.
