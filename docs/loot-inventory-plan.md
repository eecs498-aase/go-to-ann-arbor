# Loot and inventory: plan

Crates of items (bombs, guns) placed around Ann Arbor that the player picks up on foot into an inventory that is
shown on the HUD and kept between visits. Using the items comes in a later stage.

## Scope

**Stage 1 (this plan, about 1–2 hours):** loot crates in the world, pickup, an inventory with a HUD panel, saved
across reloads, cleared by Reset game.

**Stage 2 (later):** using items: bombs that explode, guns that fire, the police reacting.

**Out of scope for now:** the second split-screen player, touch controls, crates that respawn, buying or trading,
items carried into vehicles.

## Where it plugs in

| What | Where | How |
|---|---|---|
| New module | `Web/js/loot.js` (new) | A class shaped like `FishingPlay` in `js/fishing-play.js:261`: `constructor({ scene, cm, notice })`, `update(dt)`, `reset()` |
| Create it | `Web/js/main.js` near line 1241 (`new FishingPlay(...)`) | `const loot = new Loot({ scene, cm: controllerManager, notice: (t, s) => showNotice(t, s) })` |
| Run it each frame | `Web/js/main.js` near line 3510 (`fishing.update(dt)`) | `loot.update(dt)` |
| Spawn spots | `TELEPORT_LOCATIONS` in `js/city-config.js:461` | Each entry has `x`, `z`; offset a few metres so a crate isn't on the teleport point |
| Ground height | `groundHeight(x, z)` from `js/terrain.js` | Sets each crate's `y` |
| Player position | `cm.getActiveEntity().position`, `cm.activeMode` | Pickup only when `activeMode === 'person'` |
| Messages | `showNotice(text, secs)` in `main.js:2012` | "Picked up a bomb" |
| Saving | `save(name, value)` / `load(name)` from `lamp-game.js` | Own key, `'loot'`, the way fishing keeps `'fishingBest'` |
| Keys | keydown switch in `main.js:2987` | Free: **I**, **P**, **Z**, **J**, **K**, **Tab**. Taken: Q, E, X, C, F, digits |
| Reset | `resetGame()` in `main.js:1891` | Call `loot.reset()` |
| HUD | `Web/index.html`, `.hud` blocks (bottom-left holds the minimap at line 264) | A small `.panel` listing items and counts |

Don't put pickup on **F**: `getInOrOut()` (`main.js:2153`) already uses it for cars, golf, fishing, benches and the bus.

## Data

```js
// item kinds
const ITEMS = {
  bomb:   { name: 'Bomb',   color: 0xd94f2a, max: 5 },
  pistol: { name: 'Pistol', color: 0x3a3f47, max: 1 },
};

// crates: fixed for Stage 1, each with a stable id so a pickup is remembered
const CRATES = [
  { id: 'diag-1',    near: 'diag',    dx: 4,  dz: 3,  item: 'bomb',   count: 2 },
  { id: 'mainst-1',  near: 'mainst',  dx: -3, dz: 5,  item: 'pistol', count: 1 },
  // ... about 10 in all
];

// saved under 'loot'
{ version: 1, items: { bomb: 2, pistol: 1 }, taken: ['diag-1', 'mainst-1'], selected: 'bomb' }
```

## Stage 1 tasks (done)

Built as planned, with these changes: a third item, ammo (up to 60 rounds), for the pistol in Stage 2; crates sit 1.2 m
to the right as well as 3.5 m ahead, so the player doesn't hide them on arrival; the **I** and **Z** keys are shown on
the panel itself rather than in the key-hint row; crates also show on the minimap and full map; a crate whose spot is
blocked moves to clear ground (`footClear` in `js/controllers.js`); crates update their own matrices because
`main.js` turns off the scene's automatic matrix updates.

- [x] **Module skeleton** (10 min): `loot.js` with `ITEMS`, `CRATES`, the class, `load('loot')` in the constructor.
      Create it and call `update(dt)` from `main.js`. Check that the page still loads with no console errors.
- [x] **Crates in the world** (15 min): for each untaken crate, a small box (`THREE.BoxGeometry(0.6, 0.6, 0.6)`)
      in the item's color with some emissive glow, at `groundHeight + 0.5`, spinning slowly and bobbing in `update`.
      One `THREE.Group` added to `scene`.
- [x] **Pickup** (10 min): in `update`, if on foot and within 2 m of a crate, add its items (capped at `max`),
      remove the mesh, add its id to `taken`, save, and show a notice. When the stack is full, show "Can't carry
      more bombs" and leave the crate there.
- [x] **HUD panel** (15 min): a `.panel` in `index.html` with one row per item held, the selected one highlighted.
      Hidden when the inventory is empty and when the HUD is hidden (**H**).
- [x] **Keys** (5 min): **I** shows or hides the panel, **Z** (or **Tab**) picks the next item. Add both to
      `controlHints.person` so they appear in the on-screen key hints.
- [x] **Reset** (5 min): `reset()` empties `items` and `taken`, saves, and puts every crate back. Call it from
      `resetGame()`.
- [x] **APP.md** (5 min): one paragraph describing the feature, if you keep working on the game in Lamp.

## Test checklist

- [x] The page loads with no new console errors.
- [x] Teleport to the Diag on foot: a crate is visible and spinning near the teleport point.
- [x] Walk into it: a notice appears, the count goes up, the crate disappears.
- [x] Drive a car into a crate: nothing is picked up.
- [x] Fill a stack to its max: the next crate of that item stays put and says why.
- [x] Reload: the counts and the missing crates are both kept.
- [x] **I** and **Z** work; they do nothing while typing in the map search box.
- [x] Reset game: the inventory empties and every crate comes back.
- [x] **H** (clean view) hides the panel too.

## Stage 2 outline

- **Bomb:** a key drops the selected bomb at the player's feet. After a 3 s fuse, everything within about 8 m is
  pushed away from it:
  - props: `js/knockdowns.js` already fells trees, poles, hydrants and benches from a hit direction and speed;
  - cars: `js/car-tumble.js` and the parked-car shove in `js/controllers.js`;
  - people: pedestrians already have a knocked-down state;
  - effects: `js/wall-debris.js`, `js/water-splash.js`, `audioSystem.cue(...)`, `rumble`.
- **Pistol:** a ray from the camera through the screen centre (`THREE.Raycaster`) against pedestrians, cars and
  props, with a short tracer and a sound. Needs an aim key or mouse button that's free.
- **Police:** new entries in `KINDS` in `js/wanted.js` (it ties each offence to a Michigan law and a star level), so
  the existing wanted stars and cruisers react.

## Risks and open questions

- **Controller buttons:** most gamepad buttons are already used; choose a free one or a hold-and-press combo before
  Stage 2.
- **Split screen:** `js/split-screen.js` adds a second player. Stage 1 keeps one shared inventory for player one only.
- **Tone:** the game is a faithful, calm Ann Arbor. Decide whether weapons are always on or a mode you switch on.
- **Performance:** about 10 small meshes is fine. For hundreds, switch to one `InstancedMesh` per item kind.
