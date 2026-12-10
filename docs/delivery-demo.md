# First delivery route: Joe's Pizza → Downtown Library

## Run and play

From the repository root:

```sh
python3 -m http.server 8000 -d Web
```

Open `http://localhost:8000` in Chrome. For a lighter rendering workload, use `http://localhost:8000/?tier=slow`.

1. In the food delivery panel, select **Find pickup on map**. This opens the map and sets an ordinary GPS route; it does not move the player. Close the map and travel to Joe's Pizza near South University Avenue.
2. Stop near the gold ground ring and press **P**, or click **Start delivery**. The objective becomes Downtown Library and the elapsed timer starts.
3. Select **Find destination on map** to see the destination and GPS route. Close the map and drive, cycle, or walk to the library's Fifth Avenue/William Street approach.
4. Stop within the delivery zone at ground level. Press **P** or click **Deliver order**. A completion result shows the elapsed time.
5. Dismiss the result, return to Joe's, and repeat. This first milestone always uses the library destination.

The gold **P** marker identifies pickup and **D** identifies drop-off. The minimap keeps an offscreen objective at its edge. The panel distance is straight-line distance, not driving distance. Normal map waypoints are independent of the mission objective.

## Rules in this milestone

- Pickup and delivery require a ground-level position within 12 m and horizontal speed below 1 m/s, including reversing/sliding.
- Local car/bike/on-foot changes keep the order. Unsupported transport or a shortcut that relocates the player cancels it.
- Teleporting cancels the order. Cancellation results stay until dismissed.
- Typing, the full map, popovers, or conflicting activities block pickup/delivery through both buttons and keyboard.
- Map browsing counts toward elapsed time; hiding the browser tab pauses it. Reset/reload ends the order. Orders and results are not saved.

## Validation

```sh
node --test tests/delivery-system.test.mjs
```

Twelve automated tests cover transitions, arrival guards, timing, cancellation, reset, hidden-tab rejection, and destination rotation. The reproducible Chrome suite checks input guards, movement restrictions, map behavior, vehicle handoffs, cancellation, reload, and desktop layouts. See [delivery testing and remaining work](delivery-testing.md) for setup, the optional continuous ground traversal check, its current navigation failure, and the distinction between automated checks and human playtesting. No test hooks are shipped in the game.

The other four destinations (Michigan Union, Rackham, Michigan Stadium, and Gallup Park), gamepad bindings, and broader playtesting remain for subsequent milestones. The feature and technical designs describe that intended full scope.
