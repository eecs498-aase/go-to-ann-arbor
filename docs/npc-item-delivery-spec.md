# NPC Item Delivery Missions

**Player-facing name:** Neighborly Favors

## Summary

Add exactly three recognizable NPCs around Ann Arbor who ask the player for one of the existing inventory items. Each NPC stays in one fixed location. The player finds an NPC using their labeled map marker, hears what they need, gives them a matching item from their inventory, and receives a thank-you. The delivered item leaves the player's inventory, and that NPC's request is marked complete for that player.

After delivery, the same player-specific item copy returns to its original pickup spot in the world. This adds a simple purpose to the flyer, apple, and trail brochure without adding an economy, combat, or a large quest system.

## Goals

- Give the existing inventory items a clear, optional use.
- Let players find and understand each NPC's request before giving up an item.
- Make giving an item feel deliberate and acknowledge the handoff with a thank-you.
- Keep request completion independent for player 1 and player 2 in split-screen.
- Save completed requests and delivered items across reloads.
- Place NPCs where players can reach them on foot in the outdoor world.

## Player flow

1. The player sees the three named request givers and their requested items labeled on the map.
2. While on foot, the player approaches the NPC. A prompt names the person and offers the existing interact action.
3. Interacting opens a short dialogue panel, for example: “I’m looking for a trail brochure.”
4. The panel shows a **Give trail brochure** action if the player has one in their inventory. The item can be held or stowed.
5. The player chooses the give action. The matching item leaves their inventory and returns to the world at the original pickup spot where that item copy was first placed. It does not stay with the NPC. The NPC responds, “Thank you! This is just what I needed.”
6. The request is marked complete for that player. Visiting the NPC again shows a brief thank-you or completed message instead of asking for another item.

If the player has no matching item, the dialogue says so and leaves the request available. Closing the panel never consumes an item.

## Mission and item rules

- There are exactly three request givers, each in a different fixed location, with one one-time request each: one for the Campus event flyer, one for the Red apple, and one for the Trail brochure.
- Each NPC has a stable ID, display name, requested item type, outdoor position, request text, and thank-you text.
- Requests are optional. Players may ignore them and continue exploring or collecting items.
- An NPC accepts only their requested item type. The player chooses an explicit **Give** action before the item is removed.
- Any matching item in the player's inventory can be given, whether held or stowed. The NPC takes one item instance.
- After a successful handoff, that player's same item copy reappears as a world pickup at its original pickup location, regardless of where the handoff happened. It does not remain with the NPC. The request stays complete for that player, so the item can be collected, held, or dropped again but cannot be given to that NPC again.
- A request can be completed once per player seat. The other player can complete their own request at the same NPC using their own item copy.
- Completing one player's request does not consume the other player's copy, complete their request, or hide the NPC's outstanding request in their view.
- There are no currency, item rewards, unlocks, or penalties in the first version. The NPC's dialogue and completed marker provide the reward and feedback.
- This is a small mission feature, not a general quest framework. No branching dialogue, timers, fail states, multi-step chains, or player-created requests are included.

## NPCs and placement

- Add exactly three named request NPCs at distinct, easy-to-find public outdoor locations, for example near the Diag, the Farmers Market area, and a reachable river-trail entrance. Each NPC stays in place and does not wander.
- Final coordinates must be checked against building footprints, roads, water, and walkable-ground data. Do not place an NPC inside a building or where the player cannot approach on foot.
- These requesters have stable positions and identities. They are separate from the large procedural pedestrian crowd, whose members are temporary and do not currently support persistent conversations or missions.
- Use simple stationary character models, reusing the game's existing human character art where practical. Do not add NPC wandering or attach mission state to the general pedestrian crowd.
- Show a map marker for each of the three NPCs at all times. Label each marker with the NPC's name and requested item so players can find them without first visiting. Keep the marker after completion and show that player's completion status in its label or appearance.
- Dialogue appears in the requesting player's part of the screen. It does not pause the world or the other split-screen player's controls. It blocks movement and other actions only for the player who opened the dialogue, and closing it restores that player's control cleanly.

## Interaction and controls

- Use the existing context-sensitive interact control rather than adding a new key. On foot, the existing keyboard action is **F**; controller and touch prompts should use the game's current input mapping.
- Integrate NPCs and pickups with one proximity-target choice so one press cannot both talk to an NPC and pick up an item. Show only the prompt for the chosen target.
- Prefer the nearest eligible target within its interaction range. If two targets are effectively tied, use a consistent priority and keep the displayed prompt in sync with the action that will occur.
- Only allow giving while the player is on foot and not in a locked activity such as riding the bus, golfing, or fishing.
- The dialogue panel has clear **Give item** and **Close** actions, keyboard focus, gamepad navigation, touch targets, and screen-reader labels.
- While the panel is open, prevent repeat input from reopening it or triggering an NPC handoff twice.

## State and saving

- Track each player's request status separately: `available` or `completed` for each stable NPC ID.
- After a handoff, restore the item instance to a world pickup at the original location for that copy, and mark that player's request complete in the same save change. The completed request cannot consume that respawned item again.
- Save the item respawn and that player's request completion together so reloads cannot duplicate the item or leave the request active after delivery.
- Save both player seats, including player 2 when their controller disconnects or the game closes.
- On load, validate request IDs and item instance IDs. Ignore invalid saved records safely and preserve the existing inventory's recovery behavior for older or incomplete saves.
- The existing **Reset game** action restores all request statuses and delivered items to their initial state along with the inventory pickups. Its confirmation should mention that mission progress resets.

## Implementation plan

1. **Define the request content.** Add stable IDs, NPC names, requested item types, dialogue, and distinct candidate coordinates for exactly three missions. Verify each location is safe and reachable on foot.
2. **Build the three stationary requesters.** Create one simple character at each fixed location using reusable character art where practical. Keep these NPCs distinct from the generic pedestrian pool.
3. **Add contextual targeting.** Resolve the nearest eligible NPC or pickup, show the correct prompt, and route the interact action to exactly one target. Respect the current travel mode and activity restrictions.
4. **Build the dialogue panel.** Show the NPC's request, whether the player carries the item, the explicit Give action, and a thank-you/completed response. Support keyboard, controller, touch, accessibility, and split-screen layout.
5. **Implement the handoff.** Add an inventory operation that verifies ownership and item type, returns one exact instance to the original pickup spot for that copy (not to the NPC), and completes that player's request in the same saved change.
6. **Persist and reset progress.** Save per-seat request status with inventory state, restore it on reload, and update Reset game to clear deliveries and requests safely.
7. **Add map guidance.** Show all three NPC markers on the map at all times, labeled with the NPC name and requested item. Reflect completion for the active camera seat without removing the marker.
8. **Verify the full flow.** Check each mission with and without the requested item; holding versus stowing; closing without giving; repeated interaction after completion; reload and reset; player 1 and player 2 completing independently; and NPC versus pickup interaction priority.

## Acceptance criteria

- Exactly three stationary, reachable NPCs each ask for one of the existing item types from distinct locations.
- All three NPCs have persistent, clearly labeled map markers that identify both the person and requested item. Markers remain findable after completion.
- Talking to an NPC clearly identifies the requested item and whether the player has one.
- The player must explicitly choose **Give** before an item is consumed.
- Giving the correct item removes exactly one matching instance and displays the NPC's thank-you.
- The donated item reappears as a world pickup at its original pickup location, not at the NPC, while the completed request stays complete.
- A player without the requested item can close the dialogue without losing anything, then complete the request later.
- A completed request stays completed for that player after leaving, reloading, or restarting.
- One player's delivery does not change the other player's inventory, request status, or view-specific markers.
- Repeated or rapid interaction cannot consume multiple items for one request.
- Reset game restores all three requests and their initial item availability.
- NPCs are outdoors and reachable on foot, and interacting with them does not also pick up a nearby world item.
- Opening dialogue leaves the world running and leaves the other split-screen player in control.

## Out of scope

- Rewards beyond the NPC's response and completed-request feedback.
- Wrong-item gifts, trading, crafting, shops, or item stacking.
- Moving NPCs, branching stories, mission chains, deadlines, or a general-purpose quest editor.
