# Feral animals at night, with a paintball gun

Hackathon 3 design, EECS 498, Dec 10 2026. This replaces the zombie design of the first commit
(5f6387c): same mechanics, but the night mobs are animals that really live around Ann Arbor.

## What the player sees and does

- When the game shows night (the Night time button, or "Now" after dark) and the player is on
  foot, feral animals come out 30 to 45 m away, behind the camera when possible, and come at the
  player: raccoons first, then coyotes mixed in once the gun is upgraded. Their eyes shine.
- On foot at night the player carries a paintball gun (put away by day). A click on the city (a
  click, not a drag, so the orbit camera still works) or the **Y** key fires a paintball along the
  view in a visible arc. The ball goes to what the view's ray points at: the animal nearest the
  ray (the Y key helps aim by about 11 degrees, since the camera's pitch is fixed; a click by about
  3), or else the ground, and its arc is set to come down on that point. A raccoon is chased off by
  3 hits: it turns tail, runs and is gone.
- The top line reads "Animals chased off 4 · Gun level 1 · Hearts 3". Each animal about is a dot on
  the minimap: yellow-green for a raccoon, a bigger orange one for a coyote, the biggest, red, for the bear.
- An animal that reaches the player bites ("A raccoon bit you") and runs off; at 0 of 3 hearts a
  panel shows the count, the best and Restart. No bites while golfing or fishing, and no firing
  while the panel or the full map is up.
- Each animal has a health bar floating just over its head, facing the camera: a dark backing and
  a fill that shrinks from the right as it is hit, green over half, yellow over a quarter, red
  below. Its width goes with the animal (raccoon small, coyote wider, bear widest); it keeps about
  the same size on screen within 40 m, hides past 60 m and when the animal runs off.
- By day none come out, and any still about run off and vanish.

## Where it hooks in

| Place | What |
| --- | --- |
| `Web/js/night-animals.js` (new) | `export class NightAnimals`, the same shape as `GolfPlay` in `golf-play.js`: `constructor({ scene, cm, cameraSystem, canvas, notice, isNight, setTime, busy, onChange })`, `update(dt)`, `dispose()` |
| `Web/js/main.js` | import next to `GolfPlay` and `FishingPlay`; built after them; `nightAnimals.update(dt)` next to `golf.update(dt)` in the frame loop; a Y "Paintball" entry in `controlHints.person`, shown only at night by `renderControlHints`; disposed with golf; `mapSystem.animals` set for the minimap |
| night test | `lightingSystem.lookId === 'midnight'`, as main.js already uses for the night sounds |
| `Web/js/city-map.js` | a dot per animal on the minimap, drawn where the police cruiser's dot is (`drawAnimal`) |
| `Web/css/style.css` | `.animals-line`, copying the `.golf-line` look |
| helpers reused | the walking ground `cm.getGroundHeight(x, z, 'person')` (controllers.js, roads and decks), `groundHeight` (terrain.js) as a fallback, `showNotice` (main.js), `save`/`load` (lamp-game.js) |

Bodies are built in code from low-poly three.js shapes (body, head, snout, ears, four legs on hip
and shoulder pivots for a run cycle, tail). No textures, no downloaded models. Every body is built
up front into a pool (12 raccoons, 12 coyotes, 1 bear) and reused, and all colours share two
materials (lit fur with a slight lift of its own colour so it reads at night, and unlit eyes), so
their shaders are compiled with the game's own `compileLater` (main.js) a few seconds into play,
before the first night: nothing is built or compiled mid-chase.

## State

All inside the `NightAnimals` instance: `list` of animals `{ row, x, z, yaw, hp, body, fleeing }`,
`balls` in the air, a pool of prebuilt bodies each with its health bar (one shared shape and four
shared unlit materials, placed each frame with no allocation), splats (capped, oldest removed first), `score`, gun `tier`, `hearts`, best score
in localStorage via `save`. Debug handle `window.__animals` (also `window.__zombies` for the
checkers): `night`, `alive`, `score`, `hearts`, `tier`, `level1Alive`, `level2Alive`, `bossAlive`,
`minimapDots`, each animal's `hp`, `maxHp` and bar fill in `list()`, and `spawnNear`, `spawnAt`, `spawnAhead`, `fireAt`, `setNight`.

## Tiers

Gun tier and animal level are separate tables; one more row adds a tier.

| Gun tier | Chased off to reach it | Damage per ball | Shots per second | Paint |
| --- | --- | --- | --- | --- |
| 1 | 0 | 1 | 4 | pink |
| 2 | 5 | 3 | 7 | cyan |

| Level | Animal | Hit points | Length, shoulder | Speed m/s | Bite | Look |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | raccoon | 3 | 0.55 m, 0.28 m | 2.0 | 1 heart | grey-brown, dark eye mask, ringed tail |
| 2 | coyote | 9 | 0.95 m, 0.58 m | 2.8 | 1 heart | tan-grey, tall legs, bushy dark-tipped tail |
| 3 | black bear (final boss), 3 times life size | 30 | 4.8 m, 2.7 m | 1.3, a 4.2 charge inside 8 m | 2 hearts | dark brown-black, paler chest, tan muzzle, light rim |

- At 5 chased off the gun goes to tier 2 with the notice "Paintball gun upgraded". After that new
  animals are about half raccoons and half coyotes; raccoons already out stay. One tier 2 ball
  chases off a raccoon; a coyote takes 3 tier 2 balls (9 at tier 1).
- The bear is rare: one a night, after 15 chased off that night (the count starts again at each
  nightfall), with the notice "A black bear has wandered into town". It comes even when the cap is
  full. Chasing it off wins the night.

## Spawn and despawn rules

- `update()` starts with a cheap check: not night, nothing about, nothing in the air, return.
- New animals only at night and on foot (`cm.activeMode === 'person'`), never while golfing or
  fishing. Waves grow slowly: 2 about at first, one more for each 3 chased off, a new one every
  2.5 to 5 s while there is room. Cap 12 about, the same on every device.
- Not night: none new; those about run off and vanish within about 2 s.
- In a car, on a bike, flying or paddling: animals keep coming at the player's position, none new
  come out, and the gun is foot only.

## Build order

- [x] 1. Night plus Walk brings out an animal that comes at the player
- [x] 2. Paintball gun: click or Y fires an arcing ball; key hint added
- [x] 3. 3 hits chases a raccoon off; HUD count
- [x] 3b. Required: every animal about is a dot on the minimap, bigger and a different colour for a coyote
- [x] 4. Paint splats on the ground and paint on hit animals, capped
- [x] 5. Several animals with a cap, growing waves, running off at sunrise, none by day
- [x] 5b. Gun upgrade at 5 chased off, and coyotes mixed in; tier in the HUD
- [x] 6. Bites: an animal that reaches the player takes a heart; at zero a panel with score, best and Restart
- [x] 7. A crosshair while the gun is out (the HUD's own `i-locate` icon)
- [x] 8. Sound: a soft thud where a ball bursts, from the game's own `audioSystem.cue('thud', ...)`
- [x] 9. Last, only if time allows: the black bear. Otherwise it stays the next step.
- [x] 10. Added late: a health bar over each animal.
- [x] 11. Polish: animals rebuilt to read as themselves (a long low hunched raccoon with a black mask and
  ringed tail, a long-legged tan coyote with a narrow muzzle and big ears, a heavy bear on thick legs
  with a faint rim so it parts from the road); no log lines unless `__animals.verbose = true`; no splat
  from a ball that came down more than 32 m off; minimap dots drawn over the player's arrow; the shader
  compile waits for the game's own and can never throw into the page.
- [x] 12. The bear at 3 times life size (body, legs, head, health bar, hit body, bite reach and stride all
  scaled with it; it comes out 36 m off), lifted to a readable dark brown with a pale chest and a light
  rim so its whole outline shows at night: one rounded body with a shoulder hump, four thick legs in its own
  brown at the shoulders and hips ending in broad paws, and a short heavy stride.
- [x] 13. Coyote legs a little thicker and bent at the knee, under its shoulders and hips; raccoon's coat
  lifted so its mask and body read from 10 m.
- [x] 14. Last review: the HUD line written only when it changes; the paintballs' and splats' shapes and
  materials freed on dispose; the aim leads a moving animal and the hit body is at least 0.2 m round, so
  the small raccoon still takes 3 shots. Already in place: Y does nothing while the full map is open
  (`busy()`), and each animal's ground height is looked up once a frame.

Steps 1 to 3b were first built with zombies, then moved to the animal bodies. No groan or
growl was added: the game has no animal sound to reuse.

## Out of scope

Desktop only for now: Chrome with keyboard and mouse. No touch input, phone layout or low-memory
tiers (what already works there is left as it is).
Other animals beyond the table, multiplayer, pointer lock, downloaded assets, changes to map data
or the three.js copies, refactors of existing code. Wall splats were left out: the game has no
ray test against walls, so splats land on the ground and on the animals only.

## How it is tested

- Headless Chrome against the local server after each step: Walk, `setNight(true)`, read
  `window.__animals.alive`; `fireAt` an animal until it is chased off and check `score`; set day
  and check `alive` falls to 0; chase off 5 and check tier 2 and coyotes; count console errors
  beyond the known baseline; look at a night screenshot for the animals and the minimap dots.
- Three independent checkers, each on committed snapshots of the branch in its own worktree: a
  code review of the diff, a gameplay test of the feature, and a regression test of the rest of
  the game.

## Prompts and pivots

> lets add mobs at night like in minecraft
> start with zombies only, which incldues a game where you shoot zombies with paintball guns

Set the feature: night mobs, zombies only, and a paintball gun to shoot them.

> if you defeat 5 zombies, your paintball gun uprgrades to be more powerful but then the mobs also get stronger (bigger new texture)

Added the gun tier table and a stronger, bigger level 2 mob after 5 defeats.

> so then it's a mix of level 1 zombies and the newer stronger zombies but level 1 zombies are ez to defeat with upgraded paintball

After the upgrade, spawns are a mix of both levels, and one upgraded ball drops a level 1.

> make sure to show zombies on minimap

Made minimap dots required and moved them up to right after the smallest version.

> alr sg, parralize with more workers to test and check code in pieces

Added three independent checkers (code review, gameplay test, regression test) on committed snapshots.

> ok small pivot, they will no longer be zombies but rather feral animals native to ann arbor as the situation isn't supposed to be super fantasy, something that could actually happen in aa

The first design (commit 5f6387c, 2:57 PM) was written for zombies; this file replaces it, with raccoons as level 1 and coyotes as level 2, built in code.

> and final boss, black bear is that possible in AA?

Added the black bear as a rare level 3 final boss; a black bear was confirmed near Dexter in Webster Township in 2011, and the DNR confirmed one in the Carleton and Flat Rock area in 2026.
