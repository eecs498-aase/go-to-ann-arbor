# Campus Checkpoint Quest

EECS 498 AASE Hackathon 3 · Design draft

## Player experience

The game already has campus landmarks, teleport destinations, and pedestrians. The web game code has no campus quest that tracks a sequence of visits or announces completion. This feature gives players a short walking tour with three NPC check-ins.

A **Start Campus Tour** button begins the quest. The HUD shows the next landmark, the straight-line distance to it, and progress, beginning with “Next: East Quad · 0/3.” Only the current stop has a visible quest marker. At each stop, approach the guide on foot and select **Talk**. The guide delivers a short line and checks off that stop.

| Stop | Guide location | Sample dialogue |
| --- | --- | --- |
| 1. East Quad | On the sidewalk near the East University Avenue entrance | “Head northwest to the Diag and look for the Block M.” |
| 2. The Diag | Beside the Block M, clear of the crossing paths | “Next stop is the Michigan Union. Look for me by the State Street entrance.” |
| 3. Michigan Union | On the sidewalk by the State Street entrance | “That’s all three stops. Thanks for taking the tour!” |

The final conversation clears the destination indicator and shows **“Campus Tour complete! You visited all 3 checkpoints.”** The result stays visible until dismissed. **Restart Tour** begins a new run.

## Implementation

Use existing landmark data for the Diag and Union. Locate East Quad on the map, then verify that each guide stands on accessible ground. Reuse the pedestrian model for three stationary guides identified by a name tag. Within roughly 4 meters and at ground level, an on-foot player can use a **Talk** button or its standard keyboard activation. Stationary guides and scripted lines keep interactions predictable in Chrome.

Keep quest state in one web module with an ordered stop list, the current stop index, and idle, active, and complete states. The HUD reads the active player position for distance and prompt visibility. An interaction advances the index only if the player is in range of the current guide. Other guides can give a short reminder about the current destination. Teleporting can shorten the trip, but credit still requires an on-foot conversation. Progress lasts for the current page session and resets on reload.

## Chrome test plan

From the repository root, run `python3 -m http.server 8000 --directory Web` and open [localhost:8000](http://localhost:8000/) in Chrome.

1. Start the tour and walk all three stops in order. Verify that distance updates as you move, each guide speaks, and the name and progress advance once per check-in.
2. Visit the Union first, try talking from outside the prompt range, and approach a guide in a vehicle. Confirm progress stays at 0/3. Teleport near the first stop and confirm that arrival alone gives no credit. Return to a cleared stop and confirm it cannot count twice.
3. Confirm the final check-in shows the completion message once and clears the destination marker. Restart, then reload, and verify the intended reset behavior. Activate **Talk** with the keyboard and check DevTools for new quest-related errors.
