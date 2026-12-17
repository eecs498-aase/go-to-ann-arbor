# Quests and conversations in Go To Ann Arbor

## Player experience

Add short, optional errands that introduce players to places already in the game. A player can browse quests and plan a route from any travel mode. To talk, accept a quest, inspect an objective, or turn in a completed quest, they must be on foot and able to interact. If police are actively pursuing them, they can still plan a route and read their quests. Conversations and quest interactions resume when the pursuit ends.

Aim for short quests once the player reaches the neighborhood. The first three target two to five minutes on foot. The expansion adds short driving, cycling, and paddling routes alongside more walks. Give each quest one clear instruction at a time, a hint on request, an obvious turn-in location, and a small reward. Players can leave and resume any accepted quest. Progress survives a normal reload where storage is available.

The default first visit starts in a car downtown. The Diag is the walking arrival point. Make the Diag quest visible on the full map from the start so a new driver can find it, and place its volunteer where the player can see them from the Diag walking arrival. Keep quests optional and leave normal exploration available throughout.

## First release content

| Quest | Start and objectives | Turn-in and reward |
| --- | --- | --- |
| **The Diag Welcome** | A campus volunteer near the walking arrival asks you to find the bronze M. Walk to the M and choose **Inspect**. The tracker then points back to the volunteer. | The volunteer shares a short observation about the Diag and gives you a campus postcard. |
| **A New Look for the Alley** | A street artist by the Liberty entrance to Graffiti Alley asks you to look at two nearby panels. Show one clear stop at a time and label the panels in the prompts. | Pick your favorite panel in dialogue and earn its sticker. Either answer completes the quest. |
| **Duck, Duck, Huron** | A Gallup Park regular near the livery asks you to visit two lookouts. Keep both stops on the walkable path and use **Look around** at each. | Share what you saw and receive a duck postcard. The quest works with or without ducks visible at the time. |

Add two chat-only locals after the Diag quest works. Give them short lines about things players can see nearby. Give each quest giver a greeting, an offer with an easy exit, a progress hint, a turn-in line, and a different greeting after completion. Keep individual dialogue screens to a few lines. Rewards are journal collectibles, so quests need no currency, inventory, or vehicle upgrades.

Use the locations in [city-config.js](../Web/js/city-config.js), the bronze M in [diag-m.js](../Web/js/diag-m.js), the panels in [graffiti-alley.js](../Web/js/graffiti-alley.js), and the livery and paths in [gallup-livery.js](../Web/js/gallup-livery.js) as placement references. Walk each route in the actual build before committing coordinates. Place characters beside paths, clear of vehicle lanes, doorways, and busy activity prompts. Check terrain height, the approach from both directions, nearby colliders, and whether the whole route remains usable as world tiles stream. For Gallup, keep both lookouts on land and within an easy return walk of the giver.

## 1. Define quests and centralize progress

Create a small content module such as `Web/js/quest-content.js` and a quest runtime such as `Web/js/quests.js`. Start with the Diag content and a single inspection objective. Add the artist's choice when that quest is implemented.

- Define stable IDs for quests, characters, steps, and rewards. Keep text, world anchors, hint text, and dialogue choices in content. Use the city's existing x/z coordinates with the appropriate surface height at each anchor.
- Store one record per accepted quest, with its current step ID, completed step IDs, completion status, and any recorded dialogue choice. A missing record means the quest is available. Completing the last objective makes it ready to turn in. Turning it in records completion and the reward together.
- Keep the tracked quest ID separate from progress. Select the first accepted quest automatically when the player has no tracked quest. Let the player switch tracking at any time. When the tracked quest is completed, track another accepted quest if one exists.
- Put all progress changes behind shared actions for acceptance, objective completion, and turn-in. Have each action validate the current state and target again at activation. A double tap, held button, stale dialogue choice, or repeated turn-in must produce at most one transition and one reward.
- Derive HUD rows, map markers, and journal entries from the same state. Update those views after a transition. Keep dialogue position, temporary interaction targets, tooltips, and markers out of the saved data.

A useful first end-to-end trace is **available → inspect the M → return to the volunteer → completed**. At each step, verify that the dialogue, world marker, map, and tracker describe the same next action.

## 2. Place characters and make interaction obvious

Use fixed, authored characters with the reusable `PersonRig` from [pedestrians.js](../Web/js/pedestrians.js). Give each character a distinct appearance and a small idle animation. Keep quest identity independent of the ambient crowd pool. Ensure the character stays reachable if a car or crowd passes through the area. Check that streaming out and back restores the same character and correct marker.

| World indicator | Meaning |
| --- | --- |
| High-contrast **!** | Quest available |
| **Speech bubble** | Chat or progress hint available |
| **✓** | Ready for turn-in |
| Objective icon with an action label | The current inspection or lookout |

Anchor the overhead indicator above the character or objective. Start with a visibility distance around 20–30 meters and an interaction distance around 2–3 meters, then tune on each route. Cull markers outside the view or behind solid geometry. Use shape and contrast as well as color, and keep the marker readable under different lighting. When the player is close and facing an eligible target, show the action and name, such as **Talk to Maya**. When several targets overlap, consistently choose the closest valid target within the facing threshold. Use the same target for the prompt and actual interaction.

Reuse the game's projection and world collision data where practical. Update marker positions with the active camera and run visibility checks only for nearby candidates. Test lighter rendering settings and devices with small screens so a few characters and icons have a predictable cost.

## 3. Route input and handle police pursuit

Integrate the feature through [main.js](../Web/js/main.js), [gamepad-controls.js](../Web/js/gamepad-controls.js), and [touch-controls.js](../Web/js/touch-controls.js). Give **Talk** and **Inspect** one dedicated context action. Audit keyboard and controller bindings before picking the final button. **F / controller X** already handles entering and exiting vehicles and leaving some activities. Keep that path available even when a quest prompt is visible. Give touch players a dedicated button with the same displayed action and an accessible name.

Use a shared eligibility check at both prompt time and action time.

1. Require the primary player to be in grounded person mode. Standing still counts. Exclude swimming, falling, parachuting, and active activities such as golf and fishing where the game may still use person mode.
2. Require the correct target, a reachable height, interaction range, and a clear approach. Verify that the target still matches the active quest step.
3. Respect UI ownership. Map, dialogue, and other menus consume their own inputs. A fresh press should open dialogue once, and the release should allow the next press to select a choice.
4. Check active police pursuit. If blocked, leave progress intact and explain the reason on the prompt. Use **Get out to talk** near a character while riding and **Lose the police to talk** when a grounded player is in pursuit.

The traffic subsystem already manages pursuit transitions in [traffic.js](../Web/js/traffic.js). Expose a read-only query for the primary player based on that subsystem's pursuit state, including its active stop phase if the police are still handling the player. Check the update ordering around `pursuitTick` so a pursuit that starts during dialogue closes it promptly. Use [wanted.js](../Web/js/wanted.js) for context about wanted stars and heat. A nearby patrol on its own should allow interaction.

Open dialogue as an overlay with real buttons. Route gameplay input away from the primary player while it has focus, clear held movement on entry and exit, and return focus to the invoking control or game on close. Keep world updates and police behavior running. If pursuit begins, the player becomes ineligible, or the target disappears, close dialogue, restore control immediately, and keep already committed progress. Recheck pursuit before processing any **Accept** or **Complete** choice. Reopening starts at the appropriate greeting, hint, or turn-in based on saved progress.

Scope the first release to primary-player quests in split-screen. Anchor the tracker and prompts to that player's view and avoid capturing the second controller or suspending the second player's movement. Verify this explicitly when dialogue and details are open.

## 4. Put quests and routes on the map

Extend [city-map.js](../Web/js/city-map.js) with a quest marker layer. Feed it a list derived from quest progress. Show available offers with **!**, accepted objectives with an objective icon, and turn-ins at their giver with **✓**. Highlight the tracked target and put it above overlapping quest markers. Remove completed quests from the active map. A selected marker should show the quest name, the next action or giver, and **Set waypoint** or **Track**. Include a compact, focusable quest list in the map so keyboard and controller players can select the same locations without precise cursor positioning.

Add a compact **Quest markers** legend to the full map, next to the quest list. Render each sample with the same icon and styling as its map marker.

| Marker | Legend label |
| --- | --- |
| **!** | Quest available |
| **Diamond** | Quest objective |
| **✓** | Ready to turn in |
| **Outline around a quest marker** | Tracked destination |

Use text labels and distinct shapes so the legend works without color or hover. On narrow screens, place it in a collapsible **Quest markers** section with an accessible toggle that works by touch, keyboard, and controller.

Implement map selection before the existing teleport behavior. The full map currently uses a click or tap to teleport, and its controller cursor has separate map actions. Hit-test quest icons on click release before calling `teleportAt`, using the same screen coordinates used to draw them. Give controller selection the same priority. Preserve dragging, zoom, overview clicks, ordinary teleport behavior, and manual waypoints. A quest pin tap opens its details, and setting a quest route leaves the player where they are.

Reuse the existing route drawing and coordinate conversion. The current `waypoint` clears automatically when the player gets within about 25 meters. Keep the quest marker derived from progress so it stays visible after the player arrives and remains there until the objective is completed. Keep quest guidance separate from the manual waypoint's arrival rules. An explicit manual route can take over the route line while the quest stays tracked, and selecting **Track** again can restore quest guidance. For park paths or pedestrian areas where the road graph fails to give a sensible route, show the destination pin and distance so the player can follow the visible path on foot. Show the tracked destination on the minimap when it fits.

## 5. Build the side tracker and journal

Add the tracker and detail panel in [index.html](../Web/index.html) and [style.css](../Web/css/style.css), with rendering in a small quest UI module. Start with a compact right-side panel below the top controls. Check placement against the speed gauge, police indicator, mobile touch buttons, and split-screen view before finalizing it.

- Show accepted quests with title and one-line next step. Give the tracked row a visible selected state. Hide the empty tracker and keep a way to open the journal.
- Make rows real buttons. Clicking, tapping, or confirming with the controller opens the description, current and completed steps, and **Track on map**. Opening details keeps the current route until the player explicitly tracks a quest.
- On narrow screens, collapse to the tracked objective plus an accessible button for the full list. Allow the list to scroll so several quests fit. Give the game canvas input outside the panel.
- Put completed quests and earned postcards or stickers in the journal. Display a short completion message, and announce objective changes through a polite live region. Test focus order, comfortable touch targets, and reduced motion.

## 6. Save progress across play sessions

Add an optional `quests` field to the current version 2 snapshot in [main.js](../Web/js/main.js). The existing snapshot is documented for Lamp code changes. Add versioned, game-specific browser storage for regular reloads, and verify the result in both environments. Initialize quest state before the first map or tracker render. Restore valid quest data from an incoming Lamp snapshot when present, otherwise read the browser save. Older snapshots without quest data can use a valid local save, or start with an empty journal on a fresh install.

Persist on accepted, advanced, completed, or tracking changes, keeping completion and reward in the same payload. Validate IDs, statuses, and saved choices on load. Handle malformed data, deleted content, and unavailable storage without breaking the game. Use stable IDs or a migration for edited quest content. Keep browser storage failure recoverable through in-memory play. Restore the tracked objective from the quest step on startup. Closing or reloading during dialogue should reopen normal gameplay with the last committed progress. Wire any intentional quest reset through the existing reset flow only after confirming what the game's reset control promises to clear.

## Implementation milestones and review checkpoints

Implement one milestone at a time. At the end of each milestone, run its checklist and report what passed, what failed, and what could not be tested. Include the changed files, any open decisions, and a short walkthrough the reviewer can follow in the game. **Stop after delivering that milestone for review. Begin the next milestone only after the user approves proceeding.** For JavaScript changes, run `sh Assets/Tools/check-js.sh` with the changed module paths and check its output for `FAILED` lines. Use the repository's normal static server setup to test through the game UI.

### Milestone 1 — Playable Diag quest

Place the volunteer and bronze M objective. Implement the quest state transitions, dialogue, world prompts, and on-foot eligibility. Use keyboard as the first playable input.

**Test checklist**

- [ ] Arrive at the Diag on foot and spot the volunteer from the normal arrival view. Confirm the **!** and **Talk** prompt are readable and the marker is hidden behind solid geometry.
- [ ] Open dialogue, decline the offer, and reopen it. Accept the quest, request a hint, inspect the M, and return for the postcard.
- [ ] Try interacting out of range, from behind an obstacle, in a vehicle, while swimming or falling, and while another activity owns the controls. Verify that grounded players can talk while standing still and that vehicle entry and exit still work.
- [ ] Leave mid-quest and return within the same play session. Confirm the volunteer offers the correct hint or turn-in. Repeat the final input and verify that it awards one postcard.
- [ ] Walk the route with a fresh player and record whether they can finish without coaching in roughly two to five minutes from the Diag.

**Review checkpoint.** Present the playable Diag loop, the character placement and dialogue, and the test results. Stop for review before adding map and tracker features.

### Milestone 2 — Quest map and side tracker

Add the available quest pins, active objective and turn-in pins, waypoint guidance, and clickable side tracker. Use temporary quest data during development to exercise multiple rows if the Diag is the only playable quest.

**Test checklist**

- [ ] From the default driving spawn, open the map and find the Diag offer. Select it, read the details, and set a waypoint without moving the player's position.
- [ ] Accept the quest on foot and verify its tracker row shows the next step. Open the description and confirm the pin moves from the M to the volunteer after inspecting the M.
- [ ] Check that all four legend entries match the icons and outlines drawn on the full map. On a narrow screen, open and close the legend with touch, keyboard, and controller and confirm it leaves the map controls usable.
- [ ] Approach the objective without inspecting it. Verify the objective marker remains visible if the navigation route clears upon arrival.
- [ ] Check map dragging, zooming, ordinary teleport clicks, manual waypoints, and the tracked minimap marker. Verify a quest marker click opens details and an ordinary map click still teleports.
- [ ] With multiple accepted quests, switch tracking, open a different quest's description without changing the tracked route, and complete the tracked quest. Check the resulting tracker, journal, and map.
- [ ] Check the HUD at wide and narrow widths. Confirm the tracker and description remain usable alongside the game's existing controls.

**Review checkpoint.** Demonstrate the trip from a map offer to the quest giver, then show the objective pin moving and the tracker opening the description. Stop for review before integrating pursuit, saves, and the remaining input paths.

### Milestone 3 — Input, police pursuit, and saves

Finish keyboard, controller, and touch integration, including access to the map and tracker. Add pursuit interruption, browser saves, and Lamp snapshot support. Verify primary-player quests in split-screen.

**Test checklist**

- [ ] Complete the Diag route with keyboard, controller, and touch. Check map marker selection, dialogue focus, cancellation, held inputs, and the return to gameplay. Confirm **F / controller X** still enters and exits vehicles.
- [ ] Approach the volunteer with a nearby patrol, approach during active pursuit, and trigger pursuit while dialogue is open. Verify that the nearby patrol allows conversation, pursuit blocks interaction, and dialogue closes promptly with movement restored.
- [ ] Try confirming acceptance or turn-in as pursuit starts. Verify the result matches the last committed action and that no reward is duplicated. Resume and finish once the pursuit ends.
- [ ] Reload the standalone game with an accepted quest, a ready turn-in, and a freshly completed quest. Verify that the exact step and tracking return and the postcard is awarded once.
- [ ] Test Lamp restore separately with quest progress and with an older snapshot. Try malformed and unavailable browser storage and verify that the game remains playable.
- [ ] In split-screen, confirm player two can continue moving while player one uses dialogue or opens quest details. Check tracker placement and prompts on the primary player's side.

**Review checkpoint.** Provide the input and save test results and walk through one interrupted conversation from pursuit to recovery. Stop for review before building the remaining quests.

### Milestone 4 — Alley, Gallup, and final playtest

Build the Graffiti Alley and Gallup Park quests and add the two chat-only characters. Tune the routes, prompts, and dialogue based on playtesting.

**Test checklist**

- [ ] Walk all three routes from their normal arrivals. Check that each character is easy to find, each objective is reachable on foot, and each turn-in is clear without coaching.
- [ ] Complete the Alley quest twice on separate saves, choosing a different favorite panel each time. Verify the sticker matches the choice and persists after reload.
- [ ] Complete Gallup from both path approaches. Verify the lookouts work from land even with no ducks visible and the navigation helps when the road route ends before the objective.
- [ ] Chat with both chat-only characters before and after doing nearby quests. Check their marker, dialogue exit, and ability to resume walking.
- [ ] Repeat the map, tracker, pursuit, input, and save checks with several real quests active. Verify that changing one quest never advances another.
- [ ] Compare a representative route before and after enabling quest content on a lighter rendering tier. Check for frame stalls, marker flicker, and character pop-in after leaving and re-entering a streamed area.
- [ ] Record how long fresh players take on each quest and where they ask for help. Adjust the placement, hints, or route if they repeatedly miss a step.

**Review checkpoint.** Present all three playable quests, the final regression results, and any remaining issues. Stop for final review.

## Quest expansion

The game now has 13 quests. The Diag, Graffiti Alley, and Gallup lookout quests retain their original IDs, objectives, and rewards. All ten new offers appear in the full map's **Quests** list. Players can accept several at once, choose one to track, and revisit finished quests and souvenirs in the journal.

| Quest | Start | Travel and objectives | Reward |
| --- | --- | --- | --- |
| **Ice Cream Relay** | Margo on Main Street | Test an imaginary ice cream delivery route by car. Pass the William Street block, then the theater block on East Liberty. | Ice Cream Route sticker |
| **Game Day Dry Run** | Imani west of Michigan Stadium | Test the game-day directions by car. Take South Main past the stadium approach, then continue north to the second pin. | Game Day postcard |
| **Depot Post Run** | Elias by the Amtrak station | Drive past the old depot, then head back along Depot Street to the west checkpoint. | Depot postcard |
| **Bell and Back** | Fern on the Gallup trail | Cycle east through two bends on the paved Border to Border Trail to test a beginner ride. | River Rider sticker |
| **Argo Tailwind** | Niko beside Argo Pond | Cycle toward the cascades, passing the pond curve and lookout. | Argo Pond postcard |
| **Cascades Bike Post** | Bea beside the Argo Cascades trail | Cycle east along the rapids to the cascades viewpoint and the lower trail bend. | Cascades Cycle sticker |
| **Paddle Postcard** | Sol by the Gallup livery | Take a kayak or pedal boat past a pin off the canoe docks and a second pin in the open pond. Return to the livery shore. | Paddle postcard |
| **Campus Clock Club** | Leena on Ingalls Mall | Walk to views of Burton Tower and Hill Auditorium and inspect both. | Campus Clock sticker |
| **Market Color Card** | Tilly near Kerrytown Market | Walk between the covered market and brick storefront viewpoints to compare their colors. | Kerrytown Color postcard |
| **West Park Warmup** | Cal by the West Park ball field | Follow the outside of the field on foot and inspect the backstop and field-side views. | West Park pennant sticker |

### Implementation

- Start and turn in each quest on foot with the same giver. The three walking errands use the existing **Inspect** action. Vehicle checkpoints advance automatically when the player passes the active pin while moving in the required vehicle. Players can stop, turn around, or change vehicles between objectives. The routes are untimed.
- Store the ten routes and their dialogue in [quest-errands.js](../Web/js/quest-errands.js) and register them alongside the original quests in [quest-content.js](../Web/js/quest-content.js). Each vehicle step declares a mode, position, and radius. The runtime checks the active step, movement, proximity, and surface height before advancing. An active pursuit or busy game overlay pauses checkpoint progress. [quests.js](../Web/js/quests.js)
- Keep the existing save format and per-quest progress records. Checkpoints move the map pin and update the tracker through the same progress action used for walking quests. Trail routes use local pins and path hints near their objectives. Paddle checkpoints use water pins. [city-map.js](../Web/js/city-map.js) · [quest-ui.js](../Web/js/quest-ui.js)

### Verification and remaining playtests

Run `node --test tests/*.test.mjs` from the repository root. See the [quest test plan](quest-tests.md) for automated coverage and in-game checks.

- [x] Run automated checks for all 13 quest chains, including movement and mode requirements, pursuit and map interruption, and saving and restoring rewards.
- [x] Verify representative car, bicycle, and paddle checkpoints in the running browser.
- [x] Check the new locations against in-game terrain and collision data. Move Bea to clear, dry ground beside the Cascades trail.
- [ ] Play each of the ten routes end to end from its normal arrival, including finding or mounting the required vehicle, clearing the checkpoints, and returning on foot. Record any confusing turns or awkward parking, docking, and dismount spots.
