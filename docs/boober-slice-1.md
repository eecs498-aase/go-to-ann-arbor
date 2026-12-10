# Boober Slice 1: Ambient Downtown Boober

**Status:** Steps 1 through 3 are complete. The routed cyclist now pulls an open, lit passenger cart; music and curbside stops remain.

## Goal

Add one empty boober that circulates on a short, repeatable downtown route. It is a bicycle ridden by an NPC, pulling a visibly lit passenger cart. Its music is spatial audio that becomes louder as the player approaches, giving the player the first part of the designed boober experience: finding one by sound.

The boober should obey the game's normal traffic rules and spend roughly half its unoccupied time stopped at safe curbside points. This slice demonstrates the vehicle, movement, stopping behavior, lights, and audio before adding the ride service.

## Scope

Included:

- One boober, with one appearance and one music identity.
- A cyclist, bicycle, and simple passenger cart with visible seating and lights.
- A closed route within the Downtown area shown on the map, excluding Old West Side, South Campus, and Kerrytown.
- Traffic-aware movement, including signals and road closures.
- Periodic curbside stops, targeting about half of its unoccupied time.
- A looping music cue spatialized at the moving boober and attenuated with distance.

Deferred to later slices:

- The full fleet of three and distinct appearances/music for each.
- Hailing, boarding, destination selection, passenger camera, and rides to a destination.
- NPC passenger trips, fares, and split-screen support.

The cart can show its intended passenger seating, but it carries no riders in this slice.

## Step 1 Result: Route and Stops

The working Downtown boundary is the labeled `downtown` area in `city-config.js`: world coordinates `x = -260..420 m`, `z = -420..420 m`, with the origin at Main St & Liberty St. This boundary ends before the adjacent Kerrytown and Old West Side areas and north of South Campus. The proposed loop stays within a smaller part of this area.

**Loop, clockwise from Main St & Liberty St:**

1. Head west on W Liberty St to S First St.
2. Head south on S First St to W William St.
3. Head east on W William St to S Main St.
4. Head north on S Main St back to Liberty St.

The generated road graph measures this closed loop at about **756 m**. Its links connect at every turn, are two-way in the source graph, and use local or arterial road classes (2 and 3); none are a freeway or ramp. The loop remains inside `x = -226..-18 m`, `z = 7..189 m`.

**Candidate reserved curbside stops:**

- W Liberty St, on the north curb between Main and Ashley, near `x = -69 m`, `z = -2 m`.
- S Main St, on the east curb between Liberty and William, near `x = -15 m`, `z = 98 m`.

Both positions are existing 6.5 m marked curb-parking stalls in the game's road graph. Reserve those stalls from parked-car placement so the boober can pull fully clear of the travel lane. Align the final stop transforms to the curb-stall geometry rather than hard-coding a heading. Recheck that the cart and bicycle fit within one stall; reserve an adjacent stall if the assembled rig is longer than the marked space.

For the eventual implementation, identify route links by their street names and junction coordinates, then resolve them to traffic-network edges at startup. Do not rely on generated road-graph node indices, which may change when city data is rebuilt.

## Step 2 Result: Persistent Routed Bicycle

The traffic system now resolves the loop against its built road network at startup. It locates the four junctions by their world coordinates and incident street names, then follows traffic links with the expected street names and legal lane connections. The route returns to its first edge and repeats. If the expected links cannot be resolved, startup logs that state rather than assigning a partial route.

One existing bicycle traffic slot is reserved for the boober. It uses the current bicycle, rider, collision, signal, closure, and lane-following systems. It starts on a clear part of the loop and is excluded from the normal traffic-share ranking and spawn/recycle pass, so it remains on the downtown circuit even when ordinary traffic is thinned or the camera moves away. At a closure or an unavailable turn it follows normal traffic's fallback behavior.

At the end of step 2, the agent had no cart, lights, music, passenger, stop/dwell behavior, or player interaction; step 3 adds the cart and decorative lights.

## Step 3 Result: Rider and Cart

The boober continues to use the game's existing bicycle and cyclist rider/helmet models. It now pulls a separate cart model behind it. The open cart has a low floor, an A-frame drawbar connected near the bicycle's rear axle, two wheels, an upper safety rail, and eight visible seat cushions arranged along two inward-facing benches. A multicolour string of emissive bulbs outlines the upper rail. The cart follows the bicycle's position, heading, and road tilt, and is only shown when the boober is in view.

The cart has no passenger occupants or collision body yet. The music, stopped phases, booking, and player interaction are still deferred.

The pure route resolver and route-index behavior are covered by `Assets/Tools/test-boober-route.mjs`. Run with `node --test Assets/Tools/test-boober-route.mjs`.

## Implementation Steps

1. **Define a legal downtown loop.** Done. The route follows W Liberty, S First, W William, and S Main; it uses connected two-way local/arterial links, stays inside the Downtown bounds, and has two marked curbside stop candidates. Reserve those stalls from parked-car placement when adding the stop behavior.
2. **Add one routed boober traffic agent.** Done. One existing bicycle-class traffic slot follows the resolved downtown loop and stays outside ordinary traffic recycling. It reuses lane following, signals, closures, and vehicle separation.
3. **Build the rider and cart.** Done. Reuse the traffic bicycle and cyclist rider representations; attach an open cart with wheels, eight visible seats, and a multicolour emissive light string. The cart follows the bicycle transform without adding dynamic lights.
4. **Add stopped and moving phases.** Have the boober pull into the chosen curbside stops, wait, then rejoin its loop. Tune its idle schedule so it is stopped about half of the time while unoccupied. The agent remains empty and has no player interaction yet.
5. **Add the music cue.** Create one looping music source whose world position follows the boober. Route it through the existing spatial audio path so its level fades in with proximity and it pans with direction. Respect the game's sound mute setting and audio distance limits.
6. **Wire lifecycle and performance.** Create, update, and dispose the boober with the city's other traffic/audio systems. Keep it as one bounded agent and one looping audio voice so the prototype has a predictable cost on lower device tiers.

## Completion Criteria

- The player can encounter one boober on its downtown loop without it appearing to teleport between route segments.
- It follows lanes, stops for signals and closures, and waits at its curbside stops without obstructing traffic.
- Its bicycle, rider, cart, seats, and lights remain aligned as it turns and stops.
- The music follows its position, is directional, grows louder as the player approaches, and fades at a distance.
- The feature adds no passenger, destination, map, or fare UI in this slice.

## Existing Systems to Reuse

- [`Web/js/traffic.js`](../Web/js/traffic.js): lane-following traffic, route-following buses, signal handling, closures, and traffic separation.
- [`Web/js/boober-route.js`](../Web/js/boober-route.js): street-loop resolution and circulating-route index handling.
- [`Assets/Tools/test-boober-route.mjs`](../Assets/Tools/test-boober-route.mjs): route selection, invalid-path, closure, and loop-wrap coverage.
- [`Web/js/city-config.js`](../Web/js/city-config.js) and [`Web/js/city-geodata.js`](../Web/js/city-geodata.js): the Downtown label bounds and generated road graph used for the loop.
- [`Web/js/curb-parking.js`](../Web/js/curb-parking.js): marked curb-stall geometry for the proposed pull-over positions.
- [`Web/js/motorcycles.js`](../Web/js/motorcycles.js): bicycle geometry, lamps, and cyclist rider posing used by traffic.
- [`Web/js/pedestrians.js`](../Web/js/pedestrians.js): pedestrian rig used to pose traffic riders.
- [`Web/js/audio-sources.js`](../Web/js/audio-sources.js) and [`Web/js/audio-system.js`](../Web/js/audio-system.js): nearby source collection, spatial emitters, distance attenuation, obstruction, mixing, and mute behavior.
- [`Web/js/main.js`](../Web/js/main.js): construction and per-frame updates for the game's world systems.

## Risks to Resolve During Implementation

- Traffic's normal route choices are lane-constrained. The selected loop must have valid turns for a bicycle at every junction, or the agent may leave its assigned route.
- A long stop in a travel or bike lane would block other traffic. Stop locations need curb or other safe pull-off space.
- The current audio source pool prioritizes nearby engine and pedestrian sounds. The looping music cue should have a dedicated bounded path so it is not dropped when nearby traffic is loud or dense.
