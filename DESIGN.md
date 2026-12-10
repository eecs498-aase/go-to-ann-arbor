# Design

## Firetruck mode

Firetruck mode lets the player control a firetruck. Pressing `Z` activates its nozzle and fires a stream of water.

The water stream should exert a strong force on all physics objects in `simulation`, including pedestrians and other cars. It should also apply a backwards force to the firetruck itself, producing recoil that is modelled as acceleration.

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
