# Design

## Firetruck mode

Firetruck mode lets the player control a firetruck. Pressing `Z` activates its nozzle and fires a stream of water.

The water stream should exert a strong force on all physics objects in `simulation`, including pedestrians and other cars. It should also apply a backwards force to the firetruck itself, producing recoil that is modelled as acceleration.

## Assets

Required textures and 3D visuals:

1. **Firetruck** — a large red firetruck model/texture. Its nozzle must point forward from the truck so firing water ahead of the player matches the mechanic.
2. **Nozzle water** — a 3D water-stream visual/texture emitted from the nozzle.

Stretch goal: add a wet-surface texture modifier, comparable to the tire tracks left behind cars, so affected world objects appear wet. This is optional and is not required for the firetruck mechanic to work.

## Mechanics

The firetruck is the core mechanic. The player selects it by pressing `6` from the vehicle menu, following the existing vehicle-selection pattern.

It uses the car's underlying physics engine, with handling tuned to feel appropriately heavy. It should take longer to accelerate in every direction.

Pressing `Z` activates the forward-facing water nozzle. On level ground, the water stream should reach the floor roughly 40 metres in front of the firetruck.

The nozzle's physics effect is deliberately exaggerated for fun: it should visibly move cars, send pedestrians and smaller objects flying, and uproot and displace trees.

## Changes

### Existing files to change

- `Web/js/special-vehicles.js` — define the firetruck as a special vehicle, including its model, handling, and nozzle mount.
- `Web/js/controllers.js` — drive the nozzle from the `Z`/left-trigger input and apply the resulting recoil acceleration to the player vehicle.
- `Web/js/traffic.js` — let active traffic vehicles receive the water stream's force.
- `Web/js/pedestrian-system.js` — let active pedestrians receive the water stream's force.
- `Web/js/main.js` — create, update, and connect the water-cannon system to the game simulation.
- `Web/js/water-splash.js` — render water impacts and spray emitted by the nozzle.

### New files to add

- `Web/js/firetruck-water.js` — own water-stream intersection tests, force application to simulation objects, and recoil-force calculation.
