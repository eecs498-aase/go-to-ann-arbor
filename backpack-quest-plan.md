# Lost backpack on the Diag

**Player goal.** Help a student on the Diag recover a maize backpack left outside Burton Tower. Both landmarks are near the campus starting view, so the quest can be demonstrated on foot. The student stays in one place for the return trip. Place both targets beside walkable paths and confirm visibility and reachability in the game.

| Where | Context action | What the player sees |
|---|---|---|
| Beside the student on the Diag | Talk to student | “I left my maize backpack outside Burton Tower. Could you bring it back?” Talking again repeats the clue. |
| Beside the backpack at Burton Tower | Pick up backpack | The bag disappears. “Got it. Return to the student on the Diag.” |
| Back beside the student | Return backpack | “That’s my backpack! Thank you.” A completion notice closes the quest. |

**Finding the student.** Put a maize `!` above the student and at the same spot on the map. Show both markers when the quest is available or the player is carrying the bag. Hide both while searching and after completion. Place the student within sight of the campus starting position.

**How it fits the game.** Golf and fishing already use an on-foot proximity check. In `Web/js/main.js`, `getInNow()` supplies the context label and `getInOrOut()` handles the action. Add a small backpack quest module holding one stage and the two scene objects. Both paths ask the module which quest action is available at the player’s position. Use the existing context control and `showNotice` for dialogue. Give existing interactions priority when targets overlap and use the same priority for the label and the action.

**Quest state.**

    Available ──talk to student──▶ Searching ──pick up bag──▶ Carrying ──return bag──▶ Complete

Show the bag only while searching. Carrying is represented by the quest stage. Pickup and return each work once. The proposed first version runs for one play session and starts fresh on reload.

**Build and verify.** First walk the route and select two spots clear of seats, traffic and other context targets. Then wire the student’s prompt and clue, add pickup and return, and test the complete loop in local Chrome. Pass when a player can find the student, follow the clue without coordinates, pick up the bag and receive thanks exactly once. Check both markers at each stage. Also visit the pickup spot before accepting, revisit it after pickup, and try the context control at a nearby existing interaction to confirm its label still matches its action.
