# Racing Quests

## Purpose

Racing quests run a timed car race against NPC drivers over a fixed route between two real places. They get the
player across town fast, through streets they might not otherwise drive.

## Pilot: North Campus race

From Pierpont Commons on North Campus to Central Campus. It's one attempt: win or lose, with no retries.

### Setup

- **Start:** the street in front of Pierpont Commons (Murfin Ave). Marker and beacon there.
- **Finish:** State St by the Michigan Union (exact point to be set when the route is drawn).
- **Cars:** the player and 2 NPC racers each get a matched sports coupe (`BODY_SPECS.sports` in cars.js, same
  `CAR_HANDLING`), in three paint colours. The player's own vehicle is left parked at the start.
- **Route:** an ordered list of checkpoints along real streets (roughly Murfin, Bonisteel, Fuller, Glen, then into
  Central Campus; final route to be drawn on the map). Each checkpoint is a gate drawn across the road and shown on
  the minimap, with the next 2 visible.

### Flow

1. **Go there.** HUD objective: *Go to Pierpont Commons*.
2. **Arrive.** Within about 15 m, the hint reads *Start race*. A notice warns that the race can only be run once.
3. **Grid.** The player is moved into their car on the grid, with the NPCs beside them. A 3-2-1-GO countdown runs
   and the cars can't move until GO.
4. **Race.** The HUD shows position (*1st / 3*), the checkpoint count (*4 / 9*) and elapsed time.
5. **Finish.** The race ends when the player crosses the last gate, or immediately when any NPC finishes first.
   - The player crosses first: *You won*, status *Won*.
   - An NPC finishes first: *You lost*, status *Lost*.
6. After the result, the race cars are removed, police return to normal, and the player is left standing at the
   finish.

### Losing by leaving the route

The race ends immediately as a loss if the player:

- gets more than about 40 m from the route line between the last gate and the next one, for more than 2 s;
- skips a gate (crosses a later gate first);
- gets out of the car.

A warning flashes when they're off the line (*Back on the route*), before the 2 s run out.

### Police

From the countdown until the result, police are suspended:

- No stars are added, and offences during the race don't go on the record (`wanted.js`).
- Existing pursuit stops, and cruisers ignore the player (traffic.js and police-heli.js).
- Any stars from before the race come back afterwards, unchanged.

This needs a single `suspended` flag that wanted.js and the cruiser logic check, set and cleared only by
`RacePlay`.

### NPC racers

Each racer follows the checkpoint line at race pace using the same car physics as the player. They slow for corners
based on the angle of the next turn, and they drive through traffic rather than obeying signals. They get light
rubber-banding (about ±10% top speed by distance to the player) to keep the race close. Their skill is set so a
clean run by the player wins narrowly.

### Data

```js
{ id: 'north-campus-race', type: 'race', name: 'North Campus race',
  start: { x, z, heading }, finish: { x, z },
  checkpoints: [ /* ordered {x, z} gates */ ],
  racers: 2, car: 'sports', offRouteMeters: 40, offRouteSecs: 2, retry: false }
```

## Rules

- One attempt. Once *Won* or *Lost*, it's greyed out in the panel.
- Traffic stays on; pedestrians on the route are still hit as usual.
- Switching quests mid-race counts as a loss, and the panel warns before it does.

## Open questions

- The exact route and finish point need to be drawn on the map.
- NPC racing AI is new driving code, the main build cost here. A simpler fallback is racers that follow the line on
  rails with set speeds per segment.
- Should "no retries" be permanent across saves, or reset when the game is reset?
