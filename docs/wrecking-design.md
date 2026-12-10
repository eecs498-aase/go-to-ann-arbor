# Design: Wreck a building, build a new one

**Goal:** drive into a downtown building until it collapses, then build a new one in the empty lot.
**Time box:** 90 minutes. Draft PR by 4:30.

## Smallest version (must ship)
1. **Damage.** `controllers.js` `smashWall` already fires when a car hits a building wall at about 25 mph or more,
   and it gets that building's collider `c`. Add damage to it on each hit, scaled by the hit's `strength`
   (`c.damage += 1 + 2 * strength`). Show a notice like "Building 40%".
2. **Collapse.** When damage reaches 100%:
   - remove `c` from the collider list, so you can drive through
   - fire a large `wallDebris.smash` burst and the crash sound
   - hide the building (step 3)
3. **Hide the building.** Downtown buildings are merged per cell in `building-footprints.js`. Each vertex has a
   `box` attribute, and `box.w` is that building's `seed`. Add a small uniform array (16 slots) of demolished
   seeds. In the facade material's vertex shader, move a vertex whose `box.w` matches a demolished seed below the
   ground. No mesh rebuilds.
4. **Houses.** A house is taken out of its streamed 250 m square (`houses.js` `stream.remove`) and the square is
   rebuilt without it, so its walls, roof, trim, porch and mailbox all go together.
5. **Build.** On foot inside a cleared footprint, get-in reads "Build here". Pressing it places one generated
   building on the old outline, drawn with `drafted/spec-render.js` `renderSpec` (a box mass, brick, a flat roof,
   windows), and gives it a collider. Empty lots within 6 m of each other are built over as one building on their
   combined outline (convex hull), unless that outline would reach into a building still standing.

## Vehicle
For v1, any car the player drives can wreck. That's enough to test the loop. A dedicated **bulldozer** comes next if
time allows: reuse the snowplow (`special-vehicles.js` `plowStep`) with a dozer blade, heavier, and a lower damage
speed threshold.

## Out of scope today
- The far-city blocks (`far-city.js`): a wrecked building can still show as a plain block from far off.
- Landmarks, churches, the stadium (no `c.wall`, so `smashWall` already skips them).
- Shop interiors, signs and rooftop props on a collapsed building (they may float; note it in the PR).
- Saving demolitions across a reload; phone and Xbox tuning; a build menu with choices.

## Files
- `Web/js/controllers.js`: damage and collapse in `smashWall`; collider removal
- `Web/js/building-footprints.js` and its facade material: the demolished-seed uniform and the vertex test
- New `Web/js/wrecking.js`: damage state, collapse, the build step (keeps `main.js` changes small)
- `Web/js/main.js`: create it, the "Build here" get-in words and action, `update(dt)`

## Steps and checks (test each before going on)
| By | Step | How we check it |
|---|---|---|
| 3:35 | Damage counter in `smashWall` | Ram a downtown building; the notice and the `[crash]` log show damage rising |
| 3:55 | Collider removed at 100% | You can drive into the footprint |
| 4:10 | Building hidden by seed | The building disappears, its neighbours stay |
| 4:25 | "Build here" places a building | A new building stands on the old outline and blocks the car |
| 4:30 | Draft PR | Screenshot or clip of wreck, then build |

## Risks
- **The seed isn't unique per building**, or the hit collider doesn't carry it. Check first. Fallback: match the
  collider's footprint polygon to the cell record and take its seed there.
- **Hidden vertices still cast shadows.** The shadow pass may need the same vertex test.
- **No time left for build.** Then the PR ships wreck-only, and "Build here" goes to the next PR.
