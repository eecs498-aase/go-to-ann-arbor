# Campus Scavenger Hunt and Transportation Switching

## Purpose

Go To Ann Arbor lets players explore a detailed city on foot and in vehicles. This project adds a campus scavenger hunt that gives that exploration a goal and introduces Michigan landmarks and traditions. A small companion feature lets players bring their selected transportation mode to their current location, making travel between quest stops more convenient.

## Player experience

A **Campus Scavenger Hunt** button opens a brief introduction and a Start button. The hunt consists of five ordered stops, with one active clue at a time. A compact quest panel displays the clue, collected stamps, and controls for hints and restarting. Players explore freely using the game's transportation modes, then approach each destination on foot and interact to collect its stamp. Collecting a stamp reveals the next clue. Completing all five stops displays an **Ann Arbor Explorer** badge and a completion message; players can restart the hunt to replay it.

The proposed route is:

| Stop | Initial clue concept |
| --- | --- |
| Block M on the Diag | “They say one step here before your first blue book can put your grade in jeopardy.” |
| Michigan Union | “Find the campus gathering place where a future president challenged students to serve the world.” |
| Burton Memorial Tower | “I mark the hours above campus, but my voice comes from bells.” |
| Duderstadt Center (“the Dude”) | “My nickname sounds like a person, but North Campus knows me as a place to create and study.” |
| Michigan Theater | “Leave campus for a marquee where Ann Arbor's stories light up the screen.” |

Four stops focus on campus, while the theater connects the hunt to the surrounding city. The North Campus stop encourages players to use transportation. Before implementation, verify that all destinations are represented and reachable, choose precise interaction coordinates, and verify the traditions and historical references. If a location is unavailable, replace it with a represented campus landmark. Place the Block M interaction beside the M so players do not have to step on it.

## Optional hints

Each stop has three hints, revealed individually: a stronger thematic clue, an area hint, and an explicit destination with an optional map marker. Revealed hints remain visible for that stop. For the Block M, these could mention a blue book exam, identify the Central Campus Diag, and finally name the bronze Block M. Hints have no penalties, and the hunt has no timer. This keeps the experience welcoming to players unfamiliar with campus. A stamp requires an explicit interaction within a small proximity radius while on foot; passing nearby in a vehicle does not complete a stop.

## Transportation addition

Add a **Switch transportation here** toggle near the mode controls, enabled by default. When enabled, a user-initiated switch to a vehicle places that vehicle at the player's current location, preserves their heading, and resets movement so it starts stationary. Use the vehicle's normal resting height at that location. When disabled, preserve the existing travel behavior: take a nearby vehicle, or use the mode's designated starting viewpoint when it is distant. Apply the preference consistently to mode buttons and keyboard/controller shortcuts. Returning to walking retains existing dismount behavior; automatic mode changes, such as being knocked off a bike, retain their existing behavior. No additional spawn-clearance, road-access, or terrain-suitability checks are required.

## Implementation and scope

Keep quest content and progression in a dedicated module, with integration into the existing UI, player update loop, and map-marker controls. Represent progression as inactive, active with a current stop index, or completed, alongside collected stamps and the current hint level. Quest progress and the transportation preference last for the current session. Restarting the hunt clears its progress and hints. Cross-reload saving, branching quests, multiplayer, new landmark models, and additional rewards are outside the initial scope.

## Delivery and validation

The **draft PR** includes this design, a playable two-stop hunt with the complete hint and interaction flow, and the transportation toggle. The **final PR** expands the hunt to five verified stops and adds completion feedback and UI polish.

Acceptance checks cover starting and restarting, ordered progression, sequential hint reveals, optional marker visibility, proximity and on-foot requirements, and completion after exactly five stamps. Transportation checks confirm both toggle states, stationary placement at the current location, heading preservation, consistent input behavior, and unchanged dismount behavior. Manually play the full route in the browser and verify that quest controls remain usable at desktop and mobile sizes. Add focused automated checks for quest progression where the repository's tooling supports them.
