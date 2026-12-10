# Branch Line: a story layer for Go To Ann Arbor

Status: design in progress (system, build split and phases approved 2026-12-10; the cellist's
rides drafted).
Schedule: design complete by 2026-12-10 16:30; build over the following week (by 2026-12-17).

## What it is

Go To Ann Arbor is free roam: no quests, missions or objectives today. Branch Line adds a
story layer built from passengers. Each passenger has a short story of a few rides, told in
the way of getting around that suits them: driving, biking, paddling, flying, walking, and
later driving a bus. There is no clock or calendar in the story and no forced plot over the
top. The Branch Line map, a transit-style map with one branch per passenger, fills in as you
finish stories; finishing every branch completes the map. Passengers may make small cameos in
each other's stories.

"Passenger" stretches by mode: someone in your car, bus or helicopter, sharing a kayak, or
biking or walking along with you.

## What the game already gives us

- Real bus routes and stops (TheRide and U-M's Blue Buses, navy and maize, `theride.js`,
  `bus.js`), with Blake Transit Center, CCTC and Bursley-Baits; a stop shows live departures.
- The Amtrak station (a teleport), the hospital's helipads (`helipads.js`: the UMMC heliport,
  Survival Flight's two pads), Gallup Park, the golf courses and golf play.
- Car jumps report airtime, distance and height (`jc.stats`, main.js `onJumpStats`); parked
  rollback tow trucks are ramps (`trailers.js`).
- Player tools: horn and bike bell, siren in a police car or the ambulance, NOS, handbrake
  drifts, parachute, towing, the recorder, wanted stars (`wanted.js`).
- On-screen notices (`showNotice`, used by golf and fishing) and saving (`save`/`load` in
  `lamp-game.js`).

Not there: the player cannot drive a bus. Bus driving (Blue Bus included) and hijacking a bus
are new, and the riskiest part, because they touch `controllers.js` (about 5,600 lines).

## The system

Game events go into a story engine, which checks them against the story data and drives what
the player sees. The engine has no three.js or DOM in it, so it is tested on its own.

| Game events (from main.js hooks) | Story engine | Outputs |
|---|---|---|
| position each frame | active ride and step | dialogue panel |
| mode and vehicle | step checks | objective line |
| jump landed (stats) | pass, fail, retry | minimap markers |
| crash or hit | unlock next ride | beacon in the world |
| horn, siren, NOS | progress to save | timer when needed |
| wanted stars | | notices |
| teleport | | Branch Line map |
| talk button | | saved progress |

### How a story is built

- Passenger: who they are, where they wait, their line colour on the map.
- Branch: the passenger's whole story, a list of rides.
- Ride: one mission, a list of steps. Finishing a ride saves and unlocks the next.
- Step: one objective, a step type plus optional conditions.

### Step types

| Step | The player | Built on |
|---|---|---|
| `talk` | reads dialogue; an optional choice changes the next step | new dialogue panel |
| `meet` | goes to someone and presses talk | position, talk button |
| `board` | has the passenger get in (car, bus, helicopter, kayak) or join (walk, bike) | vehicle and mode |
| `goto` | reaches a place, optionally in a set mode or vehicle | position, mode |
| `carry` | arrives without crashing | crash events |
| `stunt` | lands a jump of at least X s or Y ft, or drifts | jump stats, handbrake |
| `use` | honks, uses the siren, NOS, parachute or tow | player tools |
| `stop` | pulls into a real bus stop and waits for boarding | bus stops (needs bus driving) |
| `escape` | loses their wanted stars | `wanted.js` |
| `find` | searches an area until they spot something | position, search area |

Conditions any step can add: a time limit, a required mode or vehicle (e.g. the Blue Bus), no
damage, staying under the speed limit.

### Story data (draft)

A story is plain data in `lines.js`. Places are written as addresses (or a landmark name) and
resolved by the engine through the game's data, never as hand-typed coordinates.

```js
{ id: 'cellist', name: 'The cellist', color: '#...', mode: 'drive',
  rides: [
    { id: 'pickup', title: 'Pickup', steps: [
      { type: 'meet', at: '1100 Baits Dr', lines: ['...'] },
      { type: 'board' },
      { type: 'talk', lines: ['...'] },
    ] },
    { id: 'strings', title: 'Strings', steps: [
      { type: 'pickups', count: 2 },
      { type: 'goto', at: '2465 S Industrial Hwy', carry: true },
    ] },
    { id: 'show', title: 'Show', steps: [
      { type: 'goto', at: '825 N University Ave', carry: true, within: 300 },
      { type: 'talk', lines: ['...'], finale: true },
    ] },
  ] }
```

### Engine contract (draft)

What `main.js` sends in:
- `update(dt, { x, z, mode, vehicle, speed, limit })` every frame
- `event(name, data)` for: `talk`, `enter`, `exit`, `crash`, `jump` (airtime, distance,
  height), `tool` (horn, siren, nos, chute, tow), `wanted` (stars), `teleport`

What the engine calls out (the UI and `main.js` implement these):
- `say(lines, choices)`, `objective(text)`, `marker(place or null)`, `timer(seconds or null)`,
  `notice(text)`, `save(progress)`

### Rules

- One ride is active at a time; waiting passengers show on the minimap.
- Failing restarts the ride; a quit key abandons it.
- Teleporting during a ride ends it, so travel can't be skipped.
- Progress saves after each ride.

### Places (hubs on the Branch Line map)

Blake Transit Center (the main depot, downtown), CCTC (central campus), North Campus
(Bursley-Baits), the Amtrak station, the hospital helipad (helicopter pickups and drop-offs),
Gallup Park, a golf course.

### Street pickups and the happiness score

Street pickups are part of the story, not a separate mode: a story step can send the player to
pick up people who hail them on the street. They use the same engine: a generated ride
(`meet`, `board`, `goto`) inside a written one.

Later, each pickup is scored for happiness:
- On time: the trip time against an estimated time for the route.
- Enjoyment: no crashes, no hard braking, keeping to the speed limit.

The score is shown when the ride ends and may unlock new passengers.

## Who builds what

Claude agents drive the story layer; aider takes specific, well-scoped jobs.

- Lead (this Claude Code session): design, splitting the work, review.
- Builder agents, in parallel, one piece each: the engine, the screen UI, the game wiring
  (`main.js`), the tests.
- A reviewer agent, never the builder, checks each piece.
- aider: the cellist's story data and dialogue (with the user), styling the dialogue panel
  and Branch Line map, small clearly described fixes found in testing.

Agent transcripts are saved with the Claude session, so they go in the hand-in zip too.

## Files

| File | What | Built by |
|---|---|---|
| `Web/js/story/engine.js` | engine: states, step checks, conditions, rules | builder agent; Node tests |
| `Web/js/story/lines.js` | passengers and rides, as data | aider, with the user |
| `Web/js/story/pickups.js` | generated street pickups, later the happiness score | builder agent |
| `Web/js/story/ui.js`, `Web/css/story.css` | dialogue panel, objective line, Branch Line map | builder agent; styling by aider |
| `Web/js/main.js` | wiring game events to the engine, in one reviewed pass | builder agent, reviewed |
| `test/story-engine.test.mjs` | engine tests with made-up events | test agent; `node --test` (Node 26 installed) |

## Phases (2026-12-10 to 2026-12-17)

The engine supports every step type from the start (each check is small); stories use the ones
they need. `main.js` is wired once, not per phase.

| Days | Phase | Done when |
|---|---|---|
| 1-3 | Foundations and the cellist: engine, UI, saving, `main.js` wiring, tests, and one passenger with a set story (street pickups included) driving between central and north campus | the cellist story plays start to finish; tests pass |
| 3-4 | Street pickups outside the story too | people hail you anywhere, you drive them, the ride ends |
| 4 | Happiness score | each pickup scored on time and enjoyment, shown at the end |
| 4-5 | More passengers, more modes | bike, paddle, the helicopter at the hospital helipad |
| 5-6 | Bus driving and the bus stories (retired bus driver, hijack) | may start earlier as a parallel agent: separate files |
| 7 | Test, review, zip | every story played through, reviewed, handed in |

## Passengers

### First: the cellist (draft, kept light)

A cellist has a performance at Hill Auditorium and needs things on the way. You drive him and
his cello to three real stops; street pickups happen between them.

Stops are real places, found online and matched exactly in the game's own address data
(`Web/data/address-search.json.gz`, entries `[x, z, number, street]`); the in-game map search
finds each one by address.

| Stop | Real place | Address | Game x, z |
|---|---|---|---|
| 1. Pickup | Earl V. Moore Building (U-M music school, North Campus) | 1100 Baits Dr | 2253, -1191 |
| 2. Strings | SHAR Music (string instrument shop) | 2465 S Industrial Hwy | 1498, 3325 |
| 3. Show | Hill Auditorium (central campus) | 825 N University Ave | 770, 74 |
| spare | Blake Transit Center | 328 S Fifth Ave | 154, 139 |

1. Pickup: meet him at the Moore Building; he boards with the cello (`carry`: no crashes).
   He finds a broken string. About 4.6 km to SHAR.
2. Strings: drive to SHAR Music; street pickups along the way are part of the ride.
3. Show: back up to Hill Auditorium (about 3.3 km) before the show starts (time limit, no
   damage). The performance plays as the finale; earlier street passengers may be in the crowd.

Step types used: `talk`, `meet`, `board`, `goto`, `carry`, street pickups, a time limit.
Stories name places by address, and the engine resolves them through the address data, so no
coordinates are typed by hand. Names and lines are filled in while building.

Sources: [Earl V. Moore Building, U-M tour](https://tour.umich.edu/text-based/locations/moore-building);
[SHAR Music contact](https://sharmusic.com/contact-us);
[Blake Transit Center, Wikipedia](https://en.wikipedia.org/wiki/Blake_Transit_Center).

Liked for later, not yet refined: the retired bus driver (and a bus hijack), a cake delivery
downtown, the birdwatcher. Places to use: both bus stations, the train station, the hospital
helipad, central and north campus, Gallup Park, the golf course, car stunts, the player's tools.

## UI design

Design canvas (private until shared): https://claude.ai/artifact/J1uevsmPA3maZMMKJtwSpc

- In game: while driving, Branch Line adds only an objective line under the street sign, a
  Branch Line button beside the toolbar and a stop marker on the minimap. A dialogue panel sits
  above the mode bar only while someone talks.
- Dialogue panel and in-world prompts (talk, a fare hailing, a bump warning).
- Ride complete card: time, bumps, fares; a slot for the happiness score later.
- Branch Line map: the cellist's line through the three stops, Blake Transit as the depot, and
  dashed lines for passengers still to come.

## Later, not first priority

The user wants a lot of the game's existing UI and mechanics refined. That is separate from
Branch Line and comes after it; Branch Line's own UI should not lock in the current look.

## How the work is recorded (for the hand-in)

Claude Code (design, the builder and reviewer agents, debugging) and aider (its scoped jobs,
with `.aider.llm.history` holding the full context sent) are both logged. At the end, from the
repo: `python3 collect-sessions.py`, then `python3 add-to-zip.py --claude <session id>` for
each Claude session that started outside the repo (the design session did), which also adds
aider's logs, the git log and a `REDACTIONS.md` saying what personal material was blanked out.
The zip goes on Canvas, never into git.
