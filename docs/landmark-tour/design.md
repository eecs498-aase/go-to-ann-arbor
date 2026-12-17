# Landmark tour: design doc

Dec 10, 2026 · Ben

## Summary and goals

Landmark tours add Go To Ann Arbor's first objective layer: short, self-paced routes through the city's modelled landmarks. The existing GPS route guides the player from stop to stop. Each arrival shows a card with a fact, and each finished tour records a best time.

The game today is free roam plus golf, fishing and the police chase. Tours give a new player a reason to explore, and they show off the hand-modelled landmarks that are easy to miss.

**Goals**

- Three finishable tours at launch, each 3 to 8 stops, playable in 5 to 20 minutes.
- Reuse what exists: the GPS route, the location label and its "T to view" flyover, notices, sounds and saves. No new 3D assets.
- Keep the change self-contained: two new modules, thin hooks in `main.js`, one toolbar button.
- Work with keyboard, mouse and touch, at no measurable cost on the phone and Xbox tiers.

**Non-goals**

- No fail states, countdowns or penalties. The timer only records a best time.
- No new map data and no changes to the Python data pipeline.
- No gamepad navigation of the Tours menu in this version.
- No voice narration.

## Player experience

A tour is a loop of follow, arrive and read, layered on normal play: the player never leaves the city to take part.

![Tour flow: follow, arrive, repeat](tour-flow.png)

1. **Start.** A Tours button in the toolbar opens a menu styled like Teleport's. Each row shows a tour's stop count, length and suggested travel, plus a check mark and best time once finished. Picking one shows "Central Campus tour started" and routes to stop 1.
2. **Follow.** A panel under the place sign reads "Central Campus · Stop 3 of 8 · Michigan League · 820 ft". The maize GPS line on the minimap and full map leads there. Distances use feet and miles, like the mph speedometer.
3. **Arrive.** Within 30 m of the stop, the bus chime plays and a card shows the stop's name and fact for 8 s. The location label already offers "T to view" for a flyover. The route moves on to the next stop at once.
4. **Finish.** After the last stop a notice reads "Central Campus complete · 8 stops · 14:32" and the record is saved.
5. **Quit.** A Quit row in the menu ends the tour at any time; Reset game ends it too.

## Tours and stops

Three tours ship first, covering campus, downtown and the river. Every stop is a landmark the game already names in `LANDMARKS` and can teleport to in `TELEPORT_LOCATIONS`, so each has a hand-checked viewpoint with a clear view of its model.

| Tour | Suggested travel | Stops, in order | Straight-line length |
| --- | --- | --- | --- |
| Central Campus | On foot | Michigan Union, Museum of Art, The Diag, Michigan League, Burton Memorial Tower, Rackham Building, Hill Auditorium, Nickels Arcade | 1.0 km |
| Downtown & Kerrytown | On foot or by bike | Main Street, Downtown Library, Graffiti Alley, Farmers Market, Kerrytown, The Gandy Dancer, Amtrak Station, Argo Cascades | 2.1 km |
| Huron River | By bike | Argo Cascades, Nichols Arboretum, Gallup Park | 4.0 km |

Lengths are straight lines between viewpoints; the street route is longer. The suggested travel is a hint in the menu, not a rule: any way of getting around counts.

Each stop carries a one- or two-sentence fact. Facts come from the code's own comments where it has them (for example the Argo Cascades' nine drops, rebuilt in 2012) and from well-known history otherwise. All of them need a fact-check before the project is submitted.

## Architecture

Two new modules carry the feature, modelled on how `GolfPlay` plugs into the game; the existing files change by a few lines each.

![Modules: two new, the rest existing](architecture.png)

| File | Change |
| --- | --- |
| `Web/js/tour-data.js` | New: the `TOURS` list, plain data |
| `Web/js/tour-play.js` | New: the `TourPlay` class with `start`, `quit`, `update`, `snapshot`, `restore`, `resume`, `dispose`; it builds the menu rows, the panel and the card |
| `Web/js/main.js` | About 10 lines: create it after `mapSystem`, call `update(dt)` in `frame()`, and add it to `snapshot`, `startFrom`, `init`, `dispose` and `resetGame` |
| `Web/index.html` | A Tours button in the toolbar and an empty `#tour-popover` |
| `Web/css/style.css` | The panel and card, with touch and narrow-window variants |
| `APP.md` | A Tours entry, as upstream documents every feature |

## Integration with existing systems

The tour adds no new rendering, routing or camera code; it drives systems the game already has.

| Existing system | Where it lives | How the tour uses it |
| --- | --- | --- |
| GPS route | `city-map.js`, `mapSystem.waypoint` | Set to `{x, z, name}` of the current stop's viewpoint; the minimap and full map draw the maize route along the streets |
| Location label and flyover | `main.js`, `renderLocation` and `startChampionFlyover` | At a stop the label already names the landmark and offers "T to view"; the tour adds no camera code |
| Notices | `main.js`, `showNotice` | "Tour started", "Tour complete · 14:32"; passed in as `notice`, as golf does |
| Sound | `audio-system.js`, `cue('buschime')` | The bus-stop chime plays on each arrival |
| Saves | `lamp-game.js`, `save` and `load` | Keep the tour in progress and the records (see Data model) |
| Live code reload | `main.js`, `snapshot`, `startFrom`, `dispose` | Tour state rides in the snapshot beside golf's and fishing's |
| Popovers | `main.js` popover placement | `#tour-popover` uses the Teleport menu's `.popover` markup, so placement, light-dismiss and the narrow layout come for free |
| Frame loop | `main.js`, `frame()` | `tour.update(dt)` runs next to `updateChampion` |

## Data model and persistence

A tour is plain data: an id, a name, a travel hint and an ordered list of landmark ids, each with a fact. Adding a tour means adding one entry.

```js
// Web/js/tour-data.js
export const TOURS = [
  {
    id: 'campus',
    name: 'Central Campus',
    travel: 'On foot',
    stops: [
      { id: 'union', fact: 'John F. Kennedy proposed what became the Peace Corps from its steps in 1960.' },
      // …one entry per stop
    ]
  }
];
```

At load, `tour-play.js` resolves each stop id against `city-config.js`. The name comes from `LANDMARKS`, the route target from `TELEPORT_LOCATIONS` and a second arrival point from the landmark's own position. A stop missing from either list is dropped with a log line, so a bad id never breaks a tour.

While a tour runs, `TourPlay` keeps `{ id, stop, t, jumped, hold }`: the tour, the index of the next stop, seconds elapsed, whether the player jumped, and seconds left before the next arrival can count.

| Saved key | Holds | Written |
| --- | --- | --- |
| `tour` | `{ id, stop, t, jumped }` for the tour in progress, or `null` | On start, on each arrival, every 10 s, and on quit or finish |
| `tourRecords` | `{ [tourId]: { done, best } }`: times finished and best time in seconds | On finish |

Time is the sum of frame `dt`, as the runtime asks, so it stops while the app is hidden.

## Edge cases

The riskiest interactions are with the map's own route handling and with ways the player can jump across town.

| Case | Behaviour |
| --- | --- |
| The map drops its route 25 m from the end | The tour checks arrival every frame at 30 m, so it advances before the map clears the route, or one frame after |
| Teleport menu, a full-map click, or keys 1–5 jumping to a scenic start | Seen as a move of over 120 m in one frame. The route to the current stop is set again, and the run is marked as jumped: it can finish, but sets no best time |
| Player clears the route or sets one of their own | The tour leaves it alone; clicking the tour panel brings its route back |
| Two stops close together (Michigan League and Burton Tower are 34 m apart) | After an arrival the next stop can't count for 4 s, so each card gets read |
| Golfing, fishing, sitting or riding a bus | Arrival still counts, from the active player's position |
| Helicopter | Arrival uses horizontal distance only, so flying over a stop counts |
| Split screen | The tour belongs to player one; player two's radar shows the same route |
| Reset game | Ends the tour without recording it |
| Clean view (HUD hidden) | The panel hides with the HUD; arrival cards and notices still show |
| Phone and Xbox tiers | DOM only and one distance check a frame, with no meshes, so no measurable cost |

## Testing plan

The feature is checked with the syntax checker, with unit tests, and by playing it in a browser served from `Web/`. The unit tests are in `tests/tour/` and run with `node --test` (see `tests/README.md`).

- [ ] `Assets/Tools/check-js.sh` passes for every module
- [ ] Each tour starts from the Tours menu and its route appears on the minimap and full map
- [ ] Reaching stop 1 plays the chime, shows the card and moves the route to stop 2
- [ ] "T to view" works at a stop
- [ ] A tour finished by teleporting between stops completes but records no best time
- [ ] A tour finished without jumps records a best time and shows a check mark in the menu
- [ ] Reloading mid-tour resumes at the same stop with the timer intact
- [ ] Quit from the menu clears the panel and the route; Reset game ends the tour
- [ ] Clearing the route, then clicking the panel, brings it back
- [ ] Narrow window and touch emulation: the button, menu and panel fit without overlapping
- [ ] No new errors in the console or the game's log

## Future work and risks

The first version stops at three tours driven from the toolbar; the rest can follow once it plays well.

**Future work**

- Numbered stop pins on the full map for the tour in progress.
- A 3D beacon over the current stop, sized per device tier.
- Opening the Tours menu and quitting a tour from a gamepad.
- More tours: the athletic campus, the outer parks, the Border to Border Trail.

**Risks**

- `main.js` is 250 KB and was written by Lamp; an upstream merge could conflict with the hooks. Each hook stays to a line or two, marked with a comment.
- Facts shown to players could be wrong. Every fact is checked against a source before submission.
- The tours depend on landmark ids in `city-config.js`. If upstream renames one, that stop drops out with a log line instead of breaking the tour.

**Open question**

- Should a run with a teleport count as finished? This design says yes, without a best time; changing it is one line.
