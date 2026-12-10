# Quests

## 1. Problem

Go To Ann Arbor lets players explore a detailed 3D city, but offers few prompts to help them choose where to go or what to try. Optional quests can turn existing landmarks into quick goals. The game should verify clear in-game actions and let players self-report when it cannot.

## 2. Technical Plan

The top-right Quest button toggles a panel. Ten quests target `LANDMARKS`: visits `burton`, `gallup`, `stadium`, `diag`, `arb`; photos `burton`, `hill`, `stadium`, `union`, `yost`. IDs are `visit-<landmarkId>` or `photo-<landmarkId>`.

Draw uniformly from eligible quest IDs not in ordered `usedQuestIds` (completed/skipped IDs plus the previous cycle’s last ID when needed to prevent an immediate repeat). The active ID enters the list only on completion or skip. Skip marks it used and immediately draws a replacement. On exhaustion, reset the list to the last completed/skipped ID and draw another; if it is the only eligible quest, clear the list and repeat it. A visit completes on the first update with finite coordinates and `hypot(dx,dz) <= 30` from target x/z. Any primary-player mode or teleport counts; split-screen uses player one’s left viewport.

At shutter click, snapshot the active quest instance and primary camera matrices, then call `canvas.toBlob` for a transient PNG. Project `(x, groundHeight(x,z)+10, z)` with `Vector3.project(camera)`; require a finite point in front with x/y/depth in `[-1,1]`. Verify only if capture succeeds, framing passes, and the same quest instance remains active; discard the blob without pixel inspection. Occlusion is ignored, so Mark done remains available. Null/throwing capture or missed framing leaves the quest active with a status message. Disable the shutter while pending; photo capture does not stop video recording.

States are empty, active, verified, or self-reported. Get quest appears when empty; photo, Mark done, and Skip when active; Another quest after completion draws the next active quest. Display `Visit <name>` or `Frame <name> in a photo`. A polite live region announces “Quest verified,” “Marked done by you,” “Move the target into view,” “Photo capture failed,” “Quest state is temporary for this tab,” or “No quests available.” The non-modal panel focuses its `tabindex=-1` heading on open; Close/Escape (only while it owns focus) returns focus to Quest. Hiding the HUD or opening the full map closes the panel and returns focus to that control. Reload restores quest state but opens the panel closed.

Persist `{currentQuestId, status, usedQuestIds}` under `go-to-ann-arbor:quests:v1`. `empty` has no ID; `active` has a valid unused ID; `verified` and `self-reported` have valid used IDs. Deduplicate/filter used IDs; malformed or inconsistent data resets to empty. A read error starts empty; any storage error switches to memory-only state for the tab. State survives game reset; tabs are not synchronized. At page load, include targets with exactly one `LANDMARKS` entry and finite x/z and ground height; clear restored quests whose targets are unavailable and filter their IDs. If none remain, disable Quest and announce unavailability.

## 3. Alternatives

- **Device camera/desktop capture:** Rejected; quests use the modeled game view.
- **Image recognition:** Rejected; projected framing plus self-report fits these goals.
- **Free-form generation:** Rejected; prompts could name unsupported places or actions.

## 4. Detailed Implementation

### `Web/index.html` (changed)

- Add the top-right Quest button and accessible non-modal panel below the toolbar (`width: min(360px, calc(100vw - 24px))`, `max-height: 70vh`, scrollable). Mark actions `get`, `photo`, `done`, `skip`, `next`, `close` with `data-quest-action`; include the focusable heading and polite status region.

### `Web/css/style.css` (changed)

- Style the panel for desktop/touch; hide it with the HUD/map and constrain it to narrow viewports.

### `Web/js/quests.js` (new)

- Define quest text, target validation, cycle/state rules, messages, and storage handling. Export `createQuestManager({button, panel, landmarks, groundHeight, announce})`, returning `update(playerPosition, camera)`, promise-based `takePhoto(canvas, camera)`, `close()`, and `destroy()`. Bind the listed actions, snapshot a generation token/camera, reject stale callbacks, and catch `toBlob` failures.

### `Web/js/main.js` (changed)

- Create the manager after renderer/controller/camera setup with the Quest button/panel, `LANDMARKS` from `city-config.js`, `groundHeight`, and `showNotice`. After updates, pass `controllerManager.getActiveEntity().position` and `cameraSystem.camera`; route the shutter to `takePhoto(renderer.domElement, cameraSystem.camera)`. Close on HUD/map open and destroy before game reinitialization. If required UI is missing or no targets remain, disable quests and announce; gameplay continues.
