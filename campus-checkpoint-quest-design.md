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
