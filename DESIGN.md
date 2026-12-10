# Design

## Firetruck mode

Firetruck mode lets the player control a firetruck. Pressing `Z` activates its nozzle and fires a stream of water.

The water stream should exert a strong force on all physics objects in `simulation`, including pedestrians and other cars. It should also apply a backwards force to the firetruck itself, producing recoil that is modelled as acceleration.

## Assets

Required textures and 3D visuals:

1. **Firetruck** — a large red firetruck model/texture with its required sound effects. Its nozzle must point forward from the truck so firing water ahead of the player matches the mechanic.
2. **Nozzle water** — a 3D water-stream visual/texture emitted from the nozzle.

Stretch goal: add a wet-surface texture modifier, comparable to the tire tracks left behind cars, so affected world objects appear wet. This is optional and is not required for the firetruck mechanic to work.

## Mechanics

The firetruck is the core mechanic. Pressing `6` from the vehicle menu spawns a new firetruck for the player to use. Leaving it and interacting with it afterwards should follow the same behavior as the base car.

It uses the car's underlying physics engine, with handling tuned to feel appropriately heavy. It should take longer to accelerate in every direction.

Pressing `Z` activates the forward-facing water nozzle. On level ground, the water stream should reach the floor roughly 40 metres in front of the firetruck.

The nozzle's physics effect is deliberately exaggerated for fun: it should visibly move cars, send pedestrians and smaller objects flying, and uproot and displace trees.

## Changes

### Existing files to change

- `Web/index.html` — add a sixth HUD vehicle-mode option for the firetruck, labelled with the `6` shortcut.
- `Web/js/main.js` — hook `Digit6` to spawn a firetruck, move the current camera shortcut as needed, preserve the base car's exit and re-entry behavior for spawned firetrucks, and create, update, and connect the water-cannon system to the game simulation.
- `Web/js/special-vehicles.js` — add the firetruck's procedural model asset, large red appearance, forward-facing nozzle mount, heavyweight handling, sound effects, and special-vehicle logic.
- `Web/js/controllers.js` — use the car physics engine for the firetruck, tune its slower acceleration, drive the nozzle from the `Z`/left-trigger input, and apply recoil acceleration.
- `Web/js/trees.js` — make water-hit trees uproot and be displaced while keeping the instanced tree field and its colliders consistent.
- `Web/js/traffic.js` — integrate water forces with active traffic vehicles if their existing physics-object interface is insufficient.
- `Web/js/pedestrian-system.js` — integrate water forces with active pedestrians if their existing physics-object interface is insufficient.
- `Web/js/water-splash.js` — reuse or extend the existing water-impact and spray rendering where appropriate.

### New files to add

- `Web/js/firetruck-water.js` — own the nozzle's 40-metre water-stream geometry and visuals, intersection tests, force application to simulation objects, and recoil-force calculation.
