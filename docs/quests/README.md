# Quests: High-Level Design

## Goal

Give players a reason to go somewhere specific in Ann Arbor. Today the city is a free-roam sandbox: you can go
anywhere, but nothing asks you to. Quests point the player at a real place, give them something to do when they get
there, and end with a clear result.

A pilot succeeds if a new player can pick a quest, follow it to its start, finish it (win or lose), and pick the
next one, all without reading instructions.

## Scope

Three quest types, one pilot quest each:

| Type | Pilot quest | Where | New mechanics needed | Doc |
| --- | --- | --- | --- | --- |
| Exploration | Grab coffee at Comet Coffee | Nickels Arcade, off State St | Order-and-wait interaction, fact card | [exploration.md](exploration.md) |
| Combat | Break up a fight on the Diag | The Diag | Fist combat: attack, timed parry, health | [combat.md](combat.md) |
| Racing | North Campus race | Pierpont Commons to Central Campus | Time trial with medal times, glowing gates, police held off once started | [racing.md](racing.md) |

**Quest type labels.** Wherever a quest's name appears (the HUD card and the Quests panel), its type is shown
under it as a small uppercase label with a dot, in the type's colour. Map markers and the world beacon use the same
colour, so the type reads at a glance:

| Type | Label | Colour |
| --- | --- | --- |
| Exploration | EXPLORATION | Green `#4cd18a` |
| Combat | COMBAT | Red `#ff5d5d` |
| Racing | RACING | Orange `#ff9d3a` |

None of these is maize (`#ffcb05`), which the map already uses for the GPS route.

**Interactables glow.** Anything in the world the player can use for a quest (a shop door to order at, a person to
talk to, a race's start) glows in one colour of its own: cyan `#35e0ff`. That colour is used for nothing else, and
it's the same for every quest type. The glow sits on the object itself and is kept subtle: a thin, softly pulsing
outline and a faint wash over the object, with a faint strip on the ground where the player stands to use it. A shop
door is part of the storefront shader rather than a mesh, so its glow is fitted over the painted door using the
shop's bay record. Nothing floats in the air. It shows from about 40 m away.

**Interact prompt.** When the interact key will work, the action appears front and centre on screen, below the
middle: the interact key (F, or the controller's button) and what it does, such as *F  Order coffee*. It appears at
full size the moment it's available, with a quick fade and no growing or popping, and disappears as soon as it isn't.
On a touch screen, tapping the prompt does the action. The usual hint at the bottom of the screen stays too.

**Quest log.** A quest's messages (*Ordered a latte*, *Their friends jumped in*, *Fight broken up*) don't use the
game's big centre-screen notice. They go into a small log under the quest card at the top left: each new line types
itself in at the bottom, at most four lines show, and each fades out after about six seconds. The log stays up after
a quest ends, so its last line (won or lost) can still be read.

**Celebration.** When a quest is won, a celebration plays in the centre of the screen for about 3 seconds:
*QUEST COMPLETE* in large letters over the quest's name and its colour-coded type label, a burst of confetti in
maize, blue and the type's colour, and a short rising chime (silent when the game's sound is off). It doesn't take
input and fades on its own. Anything the quest shows afterwards, like the exploration fact card, waits until it's
done. A lost quest gets no celebration, only its line in the quest log. Under reduced motion, the confetti is left
out and the banner just fades in and out.

**Non-goals for the pilot:** rewards, currency, or unlocks; quest chains; more than one active quest at a time;
saving progress partway through a quest; a quest editor. Split screen only needs to not break: the quest belongs to
player one.

## Player experience

1. **Pick.** A new **Quests** button in the top-right toolbar (beside Teleport and Map) opens a panel. It lists every
   quest with its name, its colour-coded type label under it, its place and status (*Not started*, *Active*, *Won*, *Lost*). Choosing one makes it the active
   quest. Choosing a different one switches to it and drops the old one's progress. The world keeps running while the
   panel is open: there is no pause.
2. **Track.** The active quest shows on the HUD as a small card under the place name (top left): the quest name, its type label and
   its current objective, such as *Walk to Comet Coffee · 240 m*. A marker appears on the minimap and the full map,
   plus a world-space beacon at the start point.
3. **Start.** Reaching the start point brings up the get-in style hint (*Start quest*). Pressing it begins the quest's
   own play mode.
4. **Finish.** A result notice reads *Quest complete* or *Quest failed*, and the quest's status updates in the panel.
   Won quests can be replayed. A race, won or lost, can't be run again, as the racing spec requires; lost combat and exploration
   quests can.

## System design

The game already runs self-contained activities the same way: `GolfPlay` (golf-play.js) and `FishingPlay`
(fishing-play.js) are built in `main.js` with the scene, controller manager, camera system and `showNotice`, and
they take over input and hints while active. Quests follow that pattern.

```
main.js
 └─ QuestSystem (quests.js)            owns the list, active quest, HUD card, map marker, save state
     ├─ QUESTS (quest-data.js)         plain data: id, type, name, start point, objective text, params
     └─ one play module per type, started when the player reaches the start point:
         ├─ ExplorePlay (quest-explore.js)
         ├─ FightPlay   (quest-fight.js + melee.js for the shared fist mechanics)
         └─ RacePlay    (quest-race.js)
```

**Quest states:** `available → active → in progress → won | lost`. Switching quests in the panel moves the current
one back to `available` (or keeps `won`). Each play module exposes `start(quest)`, `update(dt)`, `cancel()` and
calls back `onWin()` / `onLose(reason)`.

**Hooks into the existing code:**

- **HUD:** a new `#hud-quest` card in index.html beneath `#hud-location`, styled like the existing translucent HUD.
- **Toolbar:** a `#btn-quests` button in `#hud-toolbar`; the panel reuses the Teleport menu's popover styling.
- **Map:** a quest marker layer in city-map.js (minimap and full map).
- **Notices:** `showNotice` for objectives and results, as golf does.
- **Police:** a race holds off `wanted.js` stars and cruiser pursuit only from GO to the result, and can't be
  started while the player is wanted (see racing.md), so following the race quest is no way out of a chase.
- **Persistence:** quest statuses go in the same local save the game already uses to return the player to where
  they left off.

## Risks and open questions

- **Combat is the biggest build.** There are no melee mechanics today, only ragdoll knockdowns from vehicles. Most
  of the effort will go into `melee.js`.
- **Race times.** The medal times are set from a simulated run of the route, not from play, and need a playtest.
- **Gamepad and touch.** Attack and parry need bindings on keyboard, controller and touch. Proposed bindings are in
  combat.md.
- **Ondo Cafe and Bakery** isn't in the game's shop data. The pilot uses Comet Coffee, which is. Adding Ondo later
  means adding it to the shop data.
