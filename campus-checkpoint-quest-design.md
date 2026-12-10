# Campus Checkpoint Quest

EECS 498 AASE Hackathon 3 · Expanded design draft

## Player experience

**Start Campus Tour** opens a six-stop walking tour. The HUD shows the next landmark, distance, progress, and a **Show on Map** button that centers the full map on the current guide. The full map shows all six numbered pins at the guides’ actual positions. The current pin is highlighted, upcoming pins are numbered, and completed pins display a checkmark. Selecting a pin shows the landmark name and a short clue. The minimap shows the current pin, and the maize diamond stays above the active guide in the world.

At each stop, approach the named guide on foot and select **Talk**. The guide shares a clue, then offers a short observation question or discovery to confirm. A wrong answer gives a hint and allows another try. Finishing the activity checks off the stop and highlights the next pin. The last activity shows **“Campus Tour complete! You visited all 6 checkpoints.”** and leaves the completed route visible on the full map. **Restart Tour** clears progress.

| Stop | Guide location | Activity or discovery |
| --- | --- | --- |
| 1. East Quad | East University Avenue sidewalk | Alex introduces the tour. Identify the street on the nearby sign to begin. |
| 2. The Diag | Beside the Block M | Sam shares the campus superstition about stepping on the M before your first blue-book exam. Find the M and identify the letter. |
| 3. Hill Auditorium | Outside the front entrance | Look up at the entry and pick out the row of columns from the guide’s choices. |
| 4. Michigan League | Outside the front entrance | Learn the League’s name and match it to its pin between Hill Auditorium and the Diag on the tour map. |
| 5. University of Michigan Museum of Art | Outside the State Street entrance | Learn what **UMMA** stands for and choose the matching name. |
| 6. Michigan Union | Sidewalk by the State Street entrance | Jordan leads a final recap. Identify which landmark had the Block M to finish the tour. |

## Implementation

Extend the existing quest module with six stops, each storing guide coordinates, dialogue, and an activity with a valid answer and retry hint. Reuse the existing pedestrian models, interaction range, HUD, and world marker. Verify guide locations are walkable and match the pins precisely. Route the quest pins through the existing map renderer and distinguish their states by shape and labels as well as color. Give tour pins their own selection behavior because ordinary map clicks can teleport the player.

Track whether the current activity has been opened and advance only after a valid response from the current guide’s interaction range. An out-of-order guide points the player to the active stop. Teleporting can shorten travel, with the same interaction and activity requirements on arrival. Progress resets on reload.

## Chrome test plan

Serve `Web/` with `python3 -m http.server 8000 --directory Web` and open [localhost:8000](http://localhost:8000/).

1. Start the tour. Confirm six numbered pins appear, **Show on Map** centers on East Quad, and the current minimap pin matches Alex’s position. Select a pin and confirm it opens its clue.
2. Complete all six activities, using the pins to navigate. At each stop, verify the matching pin becomes checked and the HUD and minimap point to the next guide. Try a wrong answer, an out-of-order visit, and arrival by teleport. Verify progress advances only after the right activity.
3. Complete the final recap and confirm the message, checked route, and cleared active marker. Test keyboard activation, restart and reload behavior, and check DevTools for quest errors.

## Campus bike time trial

**Start Bike Trial** puts the player on a bike at the starting line near East Quad. A short countdown ends with **Go**, which starts the timer and reveals the course. The proposed route follows East University Avenue south, turns east onto Hill Street, and finishes northbound on Church Street. Verify the route and gate clearances in Chrome before finalizing placement.

- **Map.** Numbered bike checkpoints appear on the full map and the next gate appears on the minimap only during the timed run. The next gate is highlighted, and cleared gates show checkmarks. Bike markers use a distinct style from the walking tour. **Course Map** centers the map on the route while the timer keeps running.
- **Ride-through gates.** Place visible arches across the riding path with an arrow showing the required direction. A checkpoint counts when the bike crosses the plane of the next numbered gate, between its posts and below its crossbar, in the arrow’s direction. Riding around, over, or backward through a gate gives no credit. The HUD shows elapsed time and gates cleared.
- **Finish and retry.** Crossing the last gate stops the clock, clears the course markers, and shows the finish time and personal best. Save the best valid time locally. **Cancel Trial**, teleporting, or switching out of cycling ends the run without recording a time. **Retry** returns the bike to the start.

**Implementation.** Use shared checkpoint coordinates and headings for the 3D gates and map pins. Compare the bike’s previous and current positions to detect a gate crossing even if it passes through the opening between frames.

**Chrome acceptance checks.** Confirm bike pins are absent before **Go**, then follow the map and ride through every gate. Confirm the next gate updates after each valid crossing. Ride around a post, cross backward, skip a gate, and try teleporting mid-run. Verify each case gives no checkpoint credit. Finish twice, reload, and confirm the faster time persists and bike pins disappear when the run ends.
