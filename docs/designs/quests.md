# Quests

## 1. Problem

Go To Ann Arbor lets players explore a detailed 3D model of the city, but it gives them no lightweight reason to choose a destination or try something new. Players need quick, optional prompts that turn existing landmarks and activities into small goals. Because the game runs in the browser, it should recognize completion only when it has a clear in-game signal and let players self-report when it cannot verify a task.

## 2. Technical Plan

A Quest button in the existing HUD opens one active quest. A small authored pool draws from places and activities already represented in the game—for example, visit Burton Tower, reach the Huron River, or frame the Big House and take an in-game photo. Pressing the in-game shutter checks whether the target’s known location falls within the camera view, then discards the transient capture; no image is saved or downloaded. This is a game-state check, not image recognition, so it cannot guarantee that the target is unobstructed or recognizable. Reach quests check the active player’s position. Every quest offers “Mark done” without verification. Players can skip an active quest for another draw. After completion, the panel asks whether to draw again. Keep the active quest in browser storage so a reload does not discard it; no account or server is needed.

```text
Quest button → active quest panel → authored quest pool
                    ↑                    ↓
        complete / skip ← game state checks
                    ↓
          keep current quest in browser storage
```

## 3. Alternatives

- **Use the device camera or capture the desktop.** Rejected because quests are part of the 3D game view; a browser game cannot capture other tabs or the desktop, and a device-camera flow adds permissions without helping verify modeled landmarks.
- **Analyze screenshot pixels with image recognition.** Rejected because the game has no image-recognition service, and checking known camera framing is sufficient for a lightweight quest; uncertain cases can be self-marked.
- **Generate unrestricted quest text.** Rejected because generated prompts could refer to places or actions the game cannot detect. An authored pool can target its existing landmarks and interactions directly.

## 4. Detailed Implementation

### `Web/index.html` (changed)

- **What changes:** Add a Quest toolbar button and a compact quest panel with draw, take-photo, mark-done, skip, and continue controls.
- **Why:** Gives players the requested entry point and quest lifecycle in the existing HUD.

### `Web/css/style.css` (changed)

- **What changes:** Style the quest panel and its active/completed states for desktop and touch layouts.
- **Why:** Keeps the new controls usable alongside the game’s existing responsive HUD.

### `Web/js/quests.js` (new)

- **What changes:** Define authored visit and photo quests against landmark IDs; select replacements; track active, completed, and skipped states; persist the active quest in local storage; drive quest-panel controls; check visit radius and target framing; discard the transient photo capture after the check. Fall back to in-memory state if storage is unavailable.
- **Why:** Keeps quest rules and UI behavior together without adding a server or image-recognition dependency.

### `Web/js/main.js` (changed)

- **What changes:** Create the quest manager using existing `LANDMARKS` and `TELEPORT_LOCATIONS`; supply active player position and camera state during the game loop; provide the renderer canvas for the photo action and update quests on completion or skip.
- **Why:** Connects the quest feature to the live world state and existing rendered view.
