# Spec: Realtime Multiplayer for Go To Ann Arbor

Status: Draft v2 · 2026-12-10 (revised after a code-level review)

## 1. Goal

Several people explore Ann Arbor together in real time. Each player sees the others walking, driving, cycling, flying or paddling. Motion is smooth, with about 150 ms average latency on a normal connection. Players who are close together see the same city.

### Releases

| Release | What's shared | What stays local |
|---|---|---|
| **v1** | Players (ghost avatars), rooms, chat. Also, through one room clock: **traffic lights, trains, time of day, weather** | Traffic cars, buses, pedestrians, police. Each client keeps its own, as today, and the UI says so ("traffic is your own") |
| **v1.5** | **Traffic cars, buses and pedestrians** near groups of players, run by one leader per cluster (§8) | Cosmetic effects only |

Shipping v1 first matters. It delivers the core experience in about 2 weeks, and v1.5 is the risky part, since it touches the 5.2k-line `traffic.js` throughout.

### Out of scope
- Physics collisions between two players' own vehicles. Players are **ghosts** to each other, although v1.5 NPCs do react to remote players.
- Cosmetic effects: sparks, leaves, birds, deer, boat wakes, ambient audio.
- Accounts, persistence, public matchmaking, anti-cheat beyond §6.
- Split screen inside a room. It is turned off while in a room (`main.js:3514` has two local players, and supporting a second player per client isn't worth it in v1).

## 2. What the code does today

| Piece | Where | What it means for multiplayer |
|---|---|---|
| Static page, no build | `Web/index.html`, `Web/js/*.js` | The server is a separate service. There is no CSP in `index.html`, so WebSockets to another origin are allowed |
| Frame loop | `main.js` ~L3517 `controllerManager.update(…)` | Hook for sending local state and updating remote players |
| Player state | `controllers.js:552` `ThirdPersonControllerManager`: `activeMode`, `entities[mode]` | The state that gets sent |
| Mode variants | `main.js` ~L1769 (plane, motorboat, train, golf, fishing, swing) | Sent as the display mode |
| Traffic-light phase | `traffic.js:674` `phaseOf` uses `clock`; `clock = elapsed` (time since page load, L4247) | **Light phases differ between clients.** It needs a shared clock (v1) |
| Traffic and pedestrians know only `player` / `player2` | `traffic.js:607-614`, `spawnVehicle` ~L2604, `pedestrian-system.js:1585` | NPCs ignore remote players. v1.5 has to make this a list |
| NPC counts depend on the device | `NUM_CARS = 70 × TIER.traffic` (`traffic.js:53`, `device-tier.js`); pedestrian pool `520 × TIER.people` | A phone (~10 cars) can't show a desktop's 70. Density must be set per room |
| Traffic radii | spawn 250 m, fill 350 m (`NEAR_RADIUS`), recycle 380 m (`traffic.js:142-144`) | Cluster sizes in §8 are based on these |
| Buses | Timetable picks **where** a bus appears (`activeTrips(Date.now())` L2716). After that it is a normal traffic agent with a `Math.random` dwell time (L2774) and a live feed each client polls | Buses are **not** synced by the clock alone. They are Tier-2 NPCs (v1.5) |
| Trains | Timetable-driven (`railways.js:931-965`), but a player can take one over (`railways.js:1026-1060`) | Synced by the clock, plus a `train-taken` message |
| Weather | NWS observation fetch, no randomness | Share the observation |
| Time of day | Each user's preset (`game-clock.js` `setClockPreset`) | Becomes a room setting |
| Lamp host sockets | On Xbox, sockets go through the host pipe (`lamp.js:3517-3576`); binary data is base64-encoded and sent one `postMessage` per frame | `connection.js` must open sockets through that wrapper, not `new WebSocket` |
| `Lamp.controllers` | `lamp.js` ~L3800-4100 | Phones used as gamepads. **Not** networking between games; not reused |

## 3. Architecture

```mermaid
flowchart TB
  feeds["Real-world feeds<br/>NWS weather · GTFS timetables · OpenSky planes"]
  subgraph A["Browser A (cluster leader, v1.5)"]
    A1["Local player · 15 Hz"]
    A2["Cluster's NPC sim (v1.5)"]
    A3["Proxies of remote players"]
  end
  subgraph B["Browser B"]
    B1["Local player · 15 Hz"]
    B3["Proxies of players + leader's NPCs"]
  end
  subgraph CF["Cloudflare edge"]
    W["Worker<br/>routes /room/:id"] --> DO["Room Durable Object<br/>relay · room clock · interest filter · NPC cache"]
  end
  feeds --> A
  feeds --> B
  A <-- "WebSocket (wss)" --> CF
  B <-- "WebSocket (wss)" --> CF
```

- **Each client runs its own player** and the server only relays. That keeps the game feeling instant, and it's fine for a sandbox played among friends.
- **WebSockets**, opened through Lamp's socket wrapper so the Xbox and LG hosts work too. WebRTC data channels are left for later, if testing shows head-of-line stalls.
- **Server: a Cloudflare Worker with one Durable Object per room, from day one.** `wrangler dev` runs it locally, so there's no throwaway Node server to rewrite later. It uses the WebSocket Hibernation API, so idle rooms cost close to nothing.

## 4. Protocol

Control messages are JSON. High-rate state is binary and little-endian. Times are **ms since the room started (`roomMs`, u32)**. That covers 49 days, and comparisons allow for wrap-around. Server time in epoch ms would not fit in a u32.

### Control messages
| Type | Dir | Payload |
|---|---|---|
| `join` | C→S | `{ room, name, look, resume?, tier, v:1 }` |
| `welcome` | S→C | `{ id, resume, roomStart, roomMs, settings:{timeOfDay, weatherObs, density}, players:[…] }` |
| `joined` / `left` | S→C | player info / id |
| `look` | C→S→C | car or avatar look changed |
| `away` / `back` | C→S→C | tab hidden or shown (§5) |
| `train-taken` | C→S→C | `{ trainId }`: other clients stop drawing the timetable copy |
| `settings` | C→S→C | room owner changes time of day, weather or density |
| `chat` | both | ≤ 200 chars |
| `ping` / `pong` | both | Clock offset and round-trip time (5 s interval; median of the last 5) |

### `StateFrame` (player), 28 bytes
| Field | Type | Notes |
|---|---|---|
| `seq` | u16 | Wraps; drops stale frames |
| `t` | u32 | `roomMs` |
| `x, y, z` | f32 ×3 | World metres. f32 is fine for a city-sized map |
| `yaw` | i16 | rad × 32767/π (0.006° steps) |
| `pitch`, `roll` | i8 ×2 | Aircraft attitude and bike lean |
| `speed` | u16 | cm/s, up to 655 m/s, enough for planes and boost |
| `vy` | i16 | cm/s, vertical speed for aircraft |
| `mode` | u8 | enum: person, car, cyclist, helicopter, plane, kayak, motorboat, train, golf, fishing, swing |
| `flags` | u8 | boost, lights, horn, siren, riding, **teleport** |

### Limits
- A JSON control message is at most 1 KB. A binary batch is at most 16 KB.
- Rate limits per client: 20 state frames/s, 15 NPC batches/s (v1.5), 1 chat/s.

## 5. Client design (v1)

New files in `Web/js/net/`:
- **`connection.js`**: Opens sockets through Lamp's wrapper. Reconnects with backoff (1 s → 10 s), sending the **resume token** so the client keeps its player id for 15 s. Handles clock sync, encoding and decoding. Has a **debug latency/jitter/loss injector** (`?netsim=200,50,2`), because DevTools throttling doesn't reliably slow WebSockets.
- **`room-clock.js`**: `net.now()`, which gives room time while in a room and falls back to `Date.now()`/`elapsed` when not. It feeds:
  - traffic lights and crosswalk signals: `traffic.js` `clock` for phases (L674, L4247). The vehicle simulation keeps local `elapsed`, and only the phase lookup uses room time;
  - the train timetable (`railways.js`);
  - time of day, which becomes the room setting instead of `setClockPreset`.
- **`local-sender.js`**: Runs after `controllerManager.update()`. Sends at 15 Hz while moving and 2 Hz while idle. **Sends straight away** when the player starts moving, changes mode or sets a flag.
- **`remote-players.js`**: Keeps the remote players.
  - **Adaptive interpolation delay:** about 2 × the send interval plus measured jitter. That is around 130–160 ms at 15 Hz, with 100 ms as the minimum. Extrapolates for up to 250 ms if frames run out. Snaps on the `teleport` flag or a gap over 50 m.
  - **Level of detail:** full mode-specific models (reusing the `create*Entity` factories, without colliders) for the nearest 4 on phones and 8 on desktop. Beyond that, a coloured low-detail stand-in. Nameplates are hidden past about 1.5 km. This respects the recent work to reduce phone memory.
  - Not in `allColliders`. Remote players are ghosts.
- **`ui.js`**: "Play with friends" button and room link, player list, toasts, chat. Names and chat are set with `textContent` only.
- **Visibility:** on `visibilitychange` (already handled at `main.js:1419`), send `away`. Others fade that player's avatar out. In v1.5 this also gives up cluster leadership straight away.

Integration in `main.js`: connect after `controllerManager` (~L1025) when `?room=` is present, tick in the frame loop (~L3517), send `mode` from `setMode` (`controllers.js:739`), and turn off split screen in rooms. With no room there is **no network traffic and no behaviour change**.

## 6. Server (Durable Object)

```
GET /room/:id (Upgrade) → RoomDO
RoomDO
  roomStart, settings, players: Map<id, {socket, name, look, last, lastSeen, away, resumeToken, tier}>
  join      → validate name (≤ 20 chars), resume within 15 s keeps the id, send welcome (+ cached NPC state, v1.5)
  state     → token-bucket rate limit; speed sanity check unless the teleport flag is set; relay AT ONCE to others
              (no fixed server tick; it adds ~25 ms on average)
  npc*      → (v1.5) accept only from the cluster leader; check the id prefix; forward to cluster members
  close / 15 s silence → `left`; (v1.5) elect a new leader for the cluster
  room full (16) → close 4001
```

**Room access:** room ids are 10+ random base32 characters, so they can't be guessed. The share link carries the id. Optionally a room can be locked by its creator. Checking the request's origin is only a courtesy, not security.

## 7. Latency budget (v1, same region)

| Step | Avg |
|---|---|
| Waiting for the next send (15 Hz) | ~33 ms (0 when movement starts) |
| Network, client → edge → client | ~40–60 ms |
| Server relay | ~1 ms (sent on arrival) |
| Interpolation delay | ~130 ms |
| **Total** | **~150–200 ms** |

Rendering other players this far behind is normal for this kind of game, and it doesn't matter here because players are ghosts. If testing shows it feels laggy, cut the delay to 100 ms and extrapolate more.

## 8. v1.5: shared NPCs with one leader per cluster

**Why not per-NPC ownership** (the earlier draft): the radii don't line up (the spawn rule, the 350 m fill and the 380 m recycle), and handoffs fail when the receiver's pool is full. Wrecks also move from `traffic.js` to `parked-cars.js`. And a position-only frame can't restore a car's AI. Fully deterministic traffic would mean replacing about 65 `Math.random` calls and making every player interaction deterministic, which isn't realistic.

**Design**
1. **Clusters:** the server groups players whose positions are within about 300 m of each other (connected components, recomputed every 2 s, with 50 m of slack so groups don't flip back and forth). A player who is alone is a cluster of one and plays exactly as single-player.
2. **Leader:** in each cluster of two or more, the **most capable device** runs the cluster's traffic, buses and pedestrians (by device tier, then frame rate, then join order). Others turn off their local NPC simulation in that area and draw proxies.
3. **Many centres of interest:** the leader's `traffic.js` and `pedestrian-system.js` fill around **every** cluster member. Today `player` and `player2` (`traffic.js:607-614`) become `players[]`. Spawning protects every member's view; the code already does this for a second camera (L786-843).
4. **Remote players become obstacles:** members' latest `StateFrame`s, extrapolated to the present, are fed into `players[]`. NPCs brake for them, avoid them and dodge them. This is **required** for shared NPCs to look right.
5. **Room-wide density:** the room uses the **lowest** member's tier for traffic and crowd counts (or a fixed "multiplayer" tier). Every device can then draw what the leader simulates.
6. **Leader change:** a single bulk snapshot of every NPC is sent to the new leader, which then resumes simulating them. If the leader disconnects or goes `away`, the server picks the next leader, and it continues from the Durable Object's cached last snapshot.

**NPC frames.** Cars use **lane coordinates**: they are smaller, and a new leader can resume a car's AI from them exactly.

| Car frame (10 B) | | Pedestrian frame (12 B) | |
|---|---|---|---|
| `id` u16 | room-wide, only increases | `id` u16 | |
| `edge` u16 | road graph edge | `x, z` u16 ×2 | 10 cm steps from the batch's cell origin (6.5 km range) |
| `lane` u4 + `state` u4 | brake, signal, crashed… | `yaw` i8 | |
| `s` u16 | cm along edge | `anim` u8 | walk, sit, dodge, dive… |
| `speed` u16 | cm/s | `speed` u8 | 5 cm/s steps |
| | | `flags` u8 | |

- Each batch header carries `roomMs` and a **cell origin**.
- Look records (body, colour, outfit, dog, seat) are sent **once** in `npc-spawn`. The Durable Object **caches** spawn records and the latest frames, so late joiners and players entering range get the current state.
- **Send rate:** 10 Hz within 150 m of a member, 3 Hz out to 400 m. Only changed NPCs are sent. Proxies are capped at the nearest N for each device tier.
- **Budget (room-wide density at phone tier):** about 15 cars × 10 B + about 120 pedestrians × 12 B at mixed rates is roughly **5–8 KB/s per member**. A desktop-only room near the Diag peaks at about 25 KB/s.

**Hits:** a non-leader that hits an NPC reacts locally at once, sends `npc-hit {id, impulse, point}` to the leader, and nudges the proxy. The leader applies the hit (for example `car-tumble`), and the result arrives in the next frames. Before testing for hits, proxies near the player are extrapolated to the present, so collisions aren't off by about 1.5 m.

**Police:** the leader simulates the police too, but the chased player's client owns the **wanted level**. The leader treats that player's `wanted` flag as an input.

## 9. Milestones

| # | Milestone | Est. |
|---|---|---|
| M1 | Durable Object + `wrangler dev`, `connection.js` (Lamp wrapper, net injector), binary `StateFrame`, low-detail stand-ins. Two tabs see each other | 2–3 d |
| M2 | Mode-specific avatars, adaptive interpolation, level of detail, nameplates, teleport flag | 2–3 d |
| M3 | Rooms UI, resume tokens, away/back, split-screen lockout, chat, Xbox/LG check | 2 d |
| M4 | Room clock: traffic lights, crosswalks, trains + `train-taken`, time of day and weather as room settings | 1–2 d |
| **v1 ship** | Deploy, test on phones, load test | 1–2 d |
| M5 | Refactor `player/player2` into `players[]` with remote obstacles (still all-local; no visible change) | 3–5 d |
| M6 | Clustering, leader election, room density, car frames by lane coordinates, NPC cache, owner debug overlay | 5–8 d |
| M7 | Pedestrians, buses, hits, police/wanted | 4–6 d |
| **v1.5 ship** | | |

v1 takes about 2 weeks and v1.5 about 3 more.

## 10. Testing

- **Local:** `npx wrangler dev`, serve `Web/`, open several tabs with the same room. Use `?netsim=` for latency, jitter and loss.
- **Unit tests:** frame encode/decode round-trips, `roomMs` and `seq` wrap-around, the interpolation buffer with out-of-order, duplicate and missing frames, and cluster grouping hysteresis.
- **v1 checks:** two tabs at one intersection show the **same light phase**. A train someone takes over disappears from the timetable for others. A hidden tab shows as away.
- **v1.5 checks:** an owner debug overlay colours NPCs by leader. NPCs brake for a remote player. Closing the leader tab keeps traffic moving in the other tab. A late joiner sees the same cars and colours.
- **Devices:** a phone with 15 remote players and NPC proxies holds its frame rate and memory. Xbox goes through the host socket pipe.
- **Load:** 16 bots per room × N rooms. Check Durable Object CPU and per-client bandwidth.
- **Regression:** with no room, there are no requests and frame time is unchanged from `main`.

## 11. Open questions

- Is the Cloudflare account and deploy ownership settled for the class or team?
- 16 players per room, or a large shared "everyone in Ann Arbor" room? The cluster design scales spatially, but the Durable Object's fan-out would need sharding past about 50 players.
- Shared vehicles (passengers in one car or helicopter)?
- Should the room creator be able to moderate (kick, lock), and are free-text names and chat wanted at all?
