# Police jet pursuit

Extend the wanted system so an airborne helicopter draws one police jet at four stars and two at five. Each jet tries to collide with the helicopter. A hit ends the pursuit and returns the player to the airport apron.

## Functional requirements

| Condition | Required behavior |
| --- | --- |
| Primary player pilots a helicopter more than 0.8 m above its landing surface | Eligible for pursuit, including while hovering or flying the police helicopter. Use the existing airborne exit threshold over terrain, water, and roofs. |
| Eligible at four or five stars | Maintain exactly one or two jets, respectively. The second enters from a different direction. On a drop from five to four, keep the first jet on its current course. |
| Below four stars, landed, bailed out, or switched to another vehicle | Despawn all jets that frame. Planes share helicopter mode, so check the aircraft type as well. Takeoff can start a new pursuit if the stars still qualify. |
| A pursuing jet hits the player's helicopter | Respawn once, clear the wanted record and pursuing units, and resume play in a stationary helicopter at its airport start. |

Jets use the primary player's existing wanted level in both single-player and split-screen. Existing flight controls, cruiser dispatch, police helicopter pursuit, searchlight, and citations continue to operate under their current rules.

## Architecture and frame order

```mermaid
flowchart LR
    C["controllers.js<br/>Flight state"] --> M["main.js<br/>Game frame"]
    M -->|"dt, entity, eligibility"| T["traffic.js<br/>Pursuit update"]
    W["wanted.js<br/>Star count"] --> T
    T -->|"desired count and 3D target"| J["police-jets.js<br/>Move, draw, test contact"]
    P["planes.js<br/>Jet geometry"] --> J
    J -->|"first hit"| T
    T -->|"return hit after update"| M
    M -->|"on hit"| R["Reset police and respawn at airport"]
```

| File | Responsibility |
| --- | --- |
| [controllers.js](Web/js/controllers.js) | Report flight eligibility after movement. Require helicopter mode, a craft other than a plane, and clearance above the threshold. Reuse the floor from the flight step or query `helicopterFloor(h, y, false)`. Supply the frame's starting position after any teleport so collision tests cover only actual flight. |
| [main.js](Web/js/main.js) | Pass eligibility and player motion into the existing traffic update. Consume its hit result after the update returns, before rendering. Own player relocation, camera reset, and saving. |
| [traffic.js](Web/js/traffic.js) | Own the jet system alongside the police helicopter. Reconcile jet count after `pursuitTick(dt)` using the resulting stars, including after a citation. Pass the helicopter entity's full 3D position. The traffic sensor's `player.active` flag excludes helicopters. Extend `resetPolice()` to retire jets. |
| `Web/js/police-jets.js` (new) | Own two reusable mesh slots, movement, and contact tests. Attach meshes to the traffic group, update their world transforms in the game frame, and use the group's existing teardown. |
| [planes.js](Web/js/planes.js) | Export the existing `jetGeometry()` builder. Build one geometry and one police-colored material for both jet meshes. Ambient aircraft keep their own instances and update schedule. |

[Wanted state](Web/js/wanted.js) remains the source of stars and heat. The [police helicopter](Web/js/police-heli.js) continues to own its flight and surrender behavior. Jets need neither a separate animation loop nor another pursuit timer.

## Jet state and lifecycle

Each slot holds an active flag, mesh, world position, previous position, and flight direction. A stable slot index determines spawn side and which jet retires first.

1. **Activate.** Fill only missing slots. Spawn clear of the helicopter and above the local surface. Initialize both position samples at the spawn point, face the target, and show the mesh.
2. **Pursue.** Each frame, steer toward the helicopter's current 3D position with a bounded turn rate and speed. Advance by `dt`. A missed pass curves back naturally. Keep speed, turn rate, spawn distance, and contact radii together for playtesting.
3. **Test contact.** Form the jet-minus-helicopter separation vector at the start and end of the step. A hit occurs if that segment comes within the combined collision radii of the origin. Include altitude and handle zero relative motion as an overlap test. This catches fast crossings between frames. Start fresh motion samples after spawn or teleport.
4. **Retire.** Hide surplus slots and discard their motion history. On the first hit, stop testing, retire both slots, and return one hit for this frame. Police reset also retires all slots. Inactive jets do no movement or collision work.

## Respawn

On a hit, `main.js` calls `trafficSystem.resetPolice()`, then `goToStart('helicopter')`. The first call ends the chase and clears stars, heat, and the offence record. The second uses the existing airport start, restores the standard helicopter at rest, resets the follow camera and touch/gamepad controls, and saves the new position. This keeps unrelated world progress and the second player's position intact. The next frame starts with zero stars and no active jets.

## Incremental implementation and verification

| Increment | Verification criteria |
| --- | --- |
| 1. Wire eligibility and count reconciliation. | Step the stars through 3 → 4 → 5 → 4 → 3 in flight and assert counts of 0 → 1 → 2 → 1 → 0. Holding five for several frames produces no duplicates. Check rooftop landing, hover, bailout, plane mode, and the flyable police helicopter. |
| 2. Render and steer the two slots. | Observe distinct approaches and a second pass after a miss. During 5 → 4 the surviving jet keeps its position. Verify both split-screen views draw the same jets and only the wanted player is targeted. |
| 3. Add swept contact and respawn. | At 20 and 60 fps, test a fast crossing, a stationary overlap, an altitude-separated near miss, and a teleport across a jet's path. Two hits in one frame produce one airport respawn, zero forward and vertical speed, zero stars, and no pursuers. |
| 4. Exercise cleanup and existing gameplay. | Clear a pursuit by citation and by Reset Game. Start a second pursuit after each and after a collision. Verify jet counts, normal flight and parachuting, police helicopter dispatch and surrender, and saved airport placement after reload. |

## Testing coverage

| Area | Test method and cases | Expected result |
| --- | --- | --- |
| Flight eligibility | Unit test clearance at 0.79, 0.80, and 0.81 m above terrain, water, and a roof. Repeat for ordinary and police helicopters, a plane, and an empty helicopter after bailout. | Only a piloted helicopter above 0.80 m qualifies. Hovering qualifies at zero horizontal speed. |
| Dispatch and reuse | Step the traffic update through 3 → 4 → 5 → 5 → 4 → 3 stars. Record active slot IDs each frame. At five stars, land and take off again. | Counts are 0 → 1 → 2 → 2 → 1 → 0. The first jet survives the downgrade. Landing clears both slots and takeoff reuses them. |
| Collision geometry | Replay both aircraft on fixed 3D paths at 20 and 60 fps. Include a crossing between frame endpoints, stationary overlap, vertical separation beyond the hit radius, and a teleport across the path. | Crossing and overlap each register a hit at both rates. The near miss and teleport produce none. |
| Frame order and recovery | In one integration case, clear the stars by citation on a would-be hit frame. In another, make both jets hit on the same frame at five stars. | Citation retires the jets before contact testing. The double hit triggers one respawn and one save. On the next frame the helicopter is at rest on the apron, with zero heat, stars, offences, or active pursuers. |
| Rendering and regression | Play in single-player and split-screen. Fly past the jets, bail out, and repeat pursuit after Reset Game. Check a nighttime police helicopter pursuit and reload after a jet hit. | Jets make distinct passes and turn back after a miss. Both views show the same jets targeting the primary player. Normal flight, parachuting, searchlight, and citations still work. Reload restores the airport placement. |
