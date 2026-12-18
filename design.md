# Design: Multiplayer v1 for Go To Ann Arbor

Status: Draft · 2026-12-10 · Companion to [spec.md](spec.md)

`spec.md` covers **what** multiplayer does and **why**. This document covers **how v1 is built**: code layout, modules, data structures, message flows, failure handling and deployment. Shared NPCs (v1.5, spec §8) are only designed here as far as v1 has to leave room for them.

---

## 1. Components and code layout

```
go-to-ann-arbor/
├── spec.md, design.md
├── server/                      ← Cloudflare (this repo, deployed with wrangler)
│   ├── wrangler.jsonc           Worker + Durable Object binding + SQLite migration
│   ├── package.json             wrangler (dev dependency); scripts dev / deploy / test:smoke
│   ├── src/
│   │   ├── index.js             Worker: HTTP routing, room-id check, origin check → Room DO
│   │   ├── room.js              Room Durable Object: sockets, players, relay, clock, settings
│   │   └── protocol.js          Constants, frame layout, limits (mirrored by the client)
│   └── test/
│       └── smoke.mjs            Two fake players over real WebSockets against `wrangler dev`
└── Web/js/net/                  ← the game (static, no build)
    ├── protocol.js              Same constants and frame encode/decode as server/src/protocol.js
    ├── connection.js            Socket through Lamp's wrapper, reconnect, resume, clock sync, netsim
    ├── room-clock.js            net.now(): room time, with a fallback when there's no room
    ├── local-sender.js          Reads the local player each frame, sends StateFrames
    ├── remote-players.js        Interpolation buffers, avatars, level of detail, nameplates
    ├── ui.js                    Play-with-friends button, room link, player list, toasts, chat
    └── index.js                 initMultiplayer(ctx): wires everything into main.js
```

There is plain JavaScript on both sides and no TypeScript build. Wrangler bundles the server, and the client stays a set of build-free ES modules like the rest of `Web/js/`. `protocol.js` is copied by hand into both places. A test checks that the constants match (§9).

```mermaid
flowchart LR
  subgraph Game["Browser: Web/js/net"]
    UI[ui.js] --> IDX[index.js]
    IDX --> CONN[connection.js]
    IDX --> LS[local-sender.js]
    IDX --> RP[remote-players.js]
    CONN --> CLK[room-clock.js]
    LS --> CONN
    CONN --> RP
  end
  subgraph Edge["Cloudflare"]
    WK["Worker (index.js)"] --> DO["Room DO (room.js)"]
    DO --- ST[("DO storage (SQLite KV)")]
  end
  CONN <-- "wss /room/:id" --> WK
```

---

## 2. Worker (`server/src/index.js`)

Stateless. Routes:

| Route | Behaviour |
|---|---|
| `GET /` | `200 ok`, a health check |
| `GET /new` | `200 {"room":"<16 random base32 chars>"}` (convenience; the client may also generate ids itself) |
| `GET /room/:id` with `Upgrade: websocket` | Checks `id` against `^[a-z2-7]{10,32}$` (otherwise 400) and the `Origin` header against `ALLOWED_ORIGINS` (if set; otherwise 403), then `env.ROOMS.getByName(id).fetch(request)` |
| `GET /room/:id` without upgrade | `426 Upgrade Required` |
| anything else | `404` |

CORS headers are only needed on `/new`. WebSockets don't use CORS.

---

## 3. Room Durable Object (`server/src/room.js`)

One instance per room id. It uses the **WebSocket Hibernation API** (`ctx.acceptWebSocket`, `webSocketMessage`, `webSocketClose`, `webSocketError`), so an empty or quiet room costs nothing. While anyone is playing, the 5 s pings keep it awake.

### 3.1 State

Durable state lives in DO storage (SQLite-backed KV) and survives eviction and hibernation:

| Key | Value |
|---|---|
| `room` | `{ start: epochMs, nextId: u16, owner: id\|null, settings: { timeOfDay, weatherObs, density } }` |
| `resume:<token>` | `{ id, name, look, until: epochMs }`. Written when a socket closes and deleted when used or expired |

Per-socket state lives in the **socket attachment** (`ws.serializeAttachment`) and survives hibernation:

```js
{ id, name, look, resume, away, joinedAt }   // id === null until `join`
```

In-memory state is rebuilt lazily after a wake by walking `ctx.getWebSockets()`. Losing it costs nothing serious:

```js
lastFrame: Map<id, ArrayBuffer>   // latest StateFrame, sent in welcome so newcomers see players at once
lastSeen:  Map<id, epochMs>       // silence detection
buckets:   Map<id, {state, control, chat}>  // token buckets (spec §4 limits)
```

The rule is: anything that must survive goes in storage or the attachment before it is used, and in-memory maps are only caches.

### 3.2 Room time

`roomMs = Date.now() - room.start`. `room.start` is set the first time anyone joins and is never changed. Times sent over the wire are `roomMs` (u32). Clients convert using the clock offset (§5.2).

### 3.3 Message handling

```mermaid
stateDiagram-v2
  [*] --> Connected: accept (attachment id=null)
  Connected --> Joined: join ok → welcome + broadcast joined
  Connected --> [*]: anything else / bad join → close 4003
  Joined --> Joined: frame / ping / chat / look / away / back / settings / train-taken
  Joined --> [*]: close / error / 15 s silence → write resume record, broadcast left
```

| Incoming | Checks | Action |
|---|---|---|
| `join {room?, name, look, resume?, tier, v}` | `v === 1` (else 4002); not already joined; name is a string of 1–20 characters after removing control characters; `look` ≤ 256 B as JSON | **Resume:** if `resume:<token>` exists and hasn't expired, reuse its id; if another live socket holds that id, close it with 4006. **New player:** if 16 are connected, close 4001; otherwise `id = nextId++` (skipping ids in use; wraps at 65535). The first player to join becomes `owner`. Make a new resume token (random, 128-bit). Write the attachment. Reply `welcome`, broadcast `joined` |
| binary, 28 B | joined; `state` bucket; speed check (below) | Store in `lastFrame`; send `[id u16][frame]` to every other joined socket **straight away** |
| binary, other size | – | Drop (count it as abuse) |
| `ping {c}` | `control` bucket | Reply `pong {c, r: roomMs}`; update `lastSeen` |
| `chat {text}` | `chat` bucket; 1–200 chars | Broadcast `chat {id, text}` to everyone, including the sender (as an echo) |
| `look {look}` | ≤ 256 B | Update attachment, broadcast |
| `away` / `back` | – | Update attachment, broadcast `away {id}` / `back {id}` |
| `train-taken {trainId}` / `train-freed {trainId}` | string ≤ 32 | Broadcast to the others |
| `settings {…}` | sender is `owner`; only known keys | Merge into `room.settings`, persist it, broadcast `settings` |
| anything else | – | Ignore |

Every message also updates `lastSeen`. Any socket that goes over a bucket by 3× in a second is closed with **4004**.

**Speed check:** compare against the previous frame from the same player. If neither frame has the `teleport` flag and `distance / max(Δt, 1 ms) > 400 m/s`, the frame is dropped and not relayed. A dropped frame does no harm, because the next valid one moves the avatar.

**Silence:** while players are connected, the DO keeps an alarm 5 s ahead (`setAlarm`). The alarm closes sockets with `lastSeen` older than 15 s, using **4005**. It isn't rescheduled once the room is empty.

**Close:** `webSocketClose` and `webSocketError` write `resume:<token> = {id, name, look, until: now+15 s}`, remove the player from the maps, and broadcast `left {id}`. Expired resume records are swept on each alarm and each join.

### 3.4 Messages sent

| Message | Payload |
|---|---|
| `welcome` | `{ t, id, resume, owner, roomStart, roomMs, settings, players:[{id,name,look,away}] }`, then one binary message per player in `lastFrame` |
| `joined` / `left` | `{ t, player:{id,name,look,away} }` / `{ t, id }` |
| binary | `[id u16][StateFrame 28 B]` |
| `pong` | `{ t, c, r }` |
| `chat`, `look`, `away`, `back`, `train-taken`, `train-freed`, `settings` | as received, plus the sender's `id` |
| `error` | `{ t, code, message }`, sent just before a close for codes that need explaining |

### 3.5 Close codes

| Code | Meaning | Client behaviour |
|---|---|---|
| 1000 | Normal | – |
| 4001 | Room full | Show "room full", don't reconnect |
| 4002 | Protocol version mismatch | Show "update the game", don't reconnect |
| 4003 | Bad or missing join | Don't reconnect (it's a bug) |
| 4004 | Rate limit abuse | Reconnect after 10 s |
| 4005 | Silent for 15 s | Reconnect with resume |
| 4006 | Replaced by a newer connection with the same resume token | Don't reconnect (another tab took over) |

---

## 4. Wire format

Defined once in `protocol.js` (spec §4). StateFrame, 28 bytes, little-endian:

| Offset | Field | Type | Unit |
|---|---|---|---|
| 0 | seq | u16 | wraps |
| 2 | t | u32 | roomMs |
| 6 / 10 / 14 | x / y / z | f32 | metres, world space |
| 18 | yaw | i16 | rad × 32767/π |
| 20 / 21 | pitch / roll | i8 | rad × 127/π |
| 22 | speed | u16 | cm/s |
| 24 | vy | i16 | cm/s |
| 26 | mode | u8 | index into `MODES` |
| 27 | flags | u8 | `FLAG` bits: boost 1, lights 2, horn 4, siren 8, riding 16, teleport 32 |

Sequence numbers and times are compared allowing for wrap-around: `newer(a, b) = ((a - b) & 0xFFFF) < 0x8000` for `seq`, and the same with 32 bits for `t`.

---

## 5. Client network layer (`Web/js/net/`)

### 5.1 `connection.js`

```js
const conn = createConnection({ url, room, name, look, tier });
conn.on('welcome' | 'joined' | 'left' | 'frame' | 'chat' | 'look' | 'away' | 'back'
        | 'settings' | 'train-taken' | 'train-freed' | 'status', fn);
conn.sendFrame(arrayBuffer);   // dropped if not open
conn.send(obj);                // JSON control message
conn.close();
conn.status                     // 'connecting' | 'open' | 'reconnecting' | 'closed:<reason>'
```

- **Opening sockets:** through `Lamp`'s link wrapper when the page runs under a Lamp host (Xbox and LG route sockets through the host pipe, `lamp.js:3517-3576`), otherwise `new WebSocket`. `binaryType = 'arraybuffer'`.
- **Reconnect:** backoff of 1, 2, 4, 8, then 10 s, with ±20% jitter. The stored `resume` token is sent with every rejoin. Close codes 4001/4002/4003/4006 stop reconnecting (§3.5).
- **Clock sync:** a ping every 5 s (and 3 quickly after `welcome`). `offset = r + rtt/2 - performance.now()`. Uses the median of the last 5 samples, ignoring samples whose RTT is more than 2× the median.
- **Netsim:** `?netsim=latencyMs,jitterMs,lossPct` delays or drops messages in both directions, for testing only.

### 5.2 `room-clock.js`

```js
net.now()      // ms: room time when in a room, otherwise performance.now() (same units, no jump on join)
net.inRoom     // boolean
net.onSettings(fn)
```

Used by (v1, spec §5):
- `traffic.js` signal phase: `phaseOf` reads `signalClock()` instead of `clock`. When in a room, `signalClock()` returns `net.now()/1000`; otherwise it returns `clock`, so single-player behaviour is unchanged.
- `railways.js` timetable `Date.now()` becomes `net.epochNow()` (`roomStart + net.now()`).
- `game-clock.js`: when in a room, the time-of-day preset comes from `settings.timeOfDay`, and the picker is greyed out for everyone except the owner.
- `weather.js`: the owner's client puts its latest NWS observation in `settings.weatherObs`. Other clients use it instead of fetching their own.

### 5.3 `local-sender.js`

Called once per frame after `controllerManager.update()`:

```
ent  = controllerManager.getActiveEntity(); mode = displayMode()   // main.js ~L1769 rules
moving = speed > 0.2 m/s || mode/flags changed
due    = moving ? 66 ms : 500 ms
if (justStartedMoving || modeOrFlagsChanged || now - lastSent >= due) send(encode(ent, mode, flags))
```

The teleport flag is set on map jumps, respawns and "teleport to friend", and for one frame after a mode switch that moves the player.

### 5.4 `remote-players.js`

For each remote player:

```js
{ id, name, look, away,
  buffer: Frame[] (ring of 32, sorted by t),
  avatar: { mode, lod: 'full' | 'stand-in', mesh },
  label }
```

- **Render time:** `renderT = net.now() - delay`, where `delay = clamp(2 × sendInterval + 2 × jitter, 100, 250)`. `jitter` is the running average deviation of the gaps between frame arrivals.
- **Sampling:** find frames `a ≤ renderT ≤ b`. Position is interpolated linearly, and yaw along the shortest arc. If `renderT` is past the newest frame, extrapolate with speed × heading for up to 250 ms, then hold. On `teleport` or a gap over 50 m, snap.
- **Level of detail:** each second, sort by distance. The nearest 4 (phone tier) or 8 (desktop) get full models built with the `controllers.js` `create*Entity` factories, without colliders or input. The rest get a coloured capsule or box stand-in. A full model is rebuilt on a mode change and released when the player leaves.
- **Away players** fade to 30% opacity. **Nameplates** use a sprite or CSS2D label and are hidden past 1.5 km.
- Remote players are never added to `allColliders`.

### 5.5 `index.js`: integration with `main.js`

```js
// main.js, after controllerManager is created (~L1025)
const mp = await initMultiplayer({ scene, camera, controllerManager, getDisplayMode, deviceTier });
// frame loop, after controllerManager.update (~L3517)
mp?.tick(dt);
```

`initMultiplayer` returns `null` (and loads nothing more) unless `?room=` is present or the user presses "Play with friends". That keeps the single-player path untouched. In a room it also turns off split screen and wires `setMode` (`controllers.js:739`) to send straight away.

---

## 6. Key flows

### 6.1 Join and first frames

```mermaid
sequenceDiagram
  participant A as Browser A
  participant W as Worker
  participant R as Room DO
  participant B as Browser B (already in room)
  A->>W: GET /room/abcd… (Upgrade)
  W->>R: getByName(id).fetch()
  R-->>A: 101 Switching Protocols
  A->>R: join {name, look, tier, v:1}
  R->>R: assign id, resume token, write attachment
  R-->>A: welcome {id, resume, roomMs, settings, players}
  R-->>A: B's last frame (binary)
  R-->>B: joined {A}
  loop 15 Hz while moving
    A->>R: StateFrame
    R-->>B: [A.id][StateFrame]
  end
```

### 6.2 Drop and resume

```mermaid
sequenceDiagram
  participant A as Browser A
  participant R as Room DO
  participant B as Browser B
  A--xR: socket drops
  R->>R: write resume:<token> (until now+15 s)
  R-->>B: left {A.id}
  Note over A: backoff 1 s
  A->>R: join {…, resume:<token>}
  R->>R: token valid, so reuse A.id
  R-->>A: welcome {id: A.id, …}
  R-->>B: joined {A, same id}
```

B keeps A's avatar faded for up to 2 s after `left`. If A rejoins with the same id within that time, the avatar comes back without popping.

### 6.3 Tab hidden

`visibilitychange → hidden` sends `away`. Others fade the avatar. The browser may stop the page's timers, so pings stop too. After 15 s the server closes the socket with 4005, and on `visible` the client reconnects using its resume token. `back` is sent on `visible` if the socket is still open.

---

## 7. Leaving room for v1.5

- Player ids are u16 and only increase for the life of the room, so NPC ids can later use the same scheme.
- The `lastFrame` cache becomes the NPC cache (spec §8).
- `connection.js` routes unknown binary message types by their first byte. v1 player frames are told apart by length (30 B); v1.5 adds a 1-byte type prefix for NPC batches, behind `v:2`.
- The traffic refactor from `player/player2` to `players[]` (spec M5) doesn't depend on any of this and can start straight after v1.

---

## 8. Deployment and configuration

| Item | Value |
|---|---|
| Worker name | `go-to-ann-arbor-rooms` |
| URL | `https://go-to-ann-arbor-rooms.<account>.workers.dev` (a custom domain can come later) |
| Durable Object | binding `ROOMS`, class `Room`, SQLite-backed (migration tag `v1`) |
| Vars | `ALLOWED_ORIGINS`: comma-separated; empty allows any |
| Client config | `Web/js/net/index.js` always uses the deployed Cloudflare server (`DEPLOYED_SERVER`), wherever the page is served from. `wrangler dev` is only for server tests (`npm run test:smoke`, `test/bot.mjs`) |
| Commands | `npm run dev` (local, port 8787), `npm run deploy`, `npm run test:smoke` |
| Logs | Workers observability enabled; `npx wrangler tail` for live logs |

Expected cost: hibernating sockets and one Durable Object per active room. Class-project usage should fit in Cloudflare's free tier.

---

## 9. Testing

| Level | What | How |
|---|---|---|
| Unit | Frame encode/decode, wrap-around comparisons, the interpolation buffer (out-of-order, duplicate, gap, teleport), clock offset median | `node --test` on `Web/js/net/*.test.mjs`. The modules are plain ESM, so they run in Node |
| Protocol parity | `server/src/protocol.js` and `Web/js/net/protocol.js` export the same constants | A test that imports both and compares them |
| Server smoke | Two fake players: join → welcome, frame relay byte-for-byte, chat echo, resume keeps the id, room-full (17th gets 4001), bad version gets 4002, speed check drops a jump, teleport passes | `server/test/smoke.mjs` against `wrangler dev` |
| Browser | Two tabs: smooth motion with `?netsim=150,40,2`; same traffic-light phase; hidden tab shows as away | Manual, plus a short checklist in the PR |
| Devices | A phone with 15 remote players (bots) keeps its frame rate and memory; an Xbox connects through the host pipe | Bot script + device run |
| Regression | No room → no network requests and the same frame time as `main` | DevTools network panel and performance trace |

---

## 10. Build order (maps to spec §9)

1. **Server:** `wrangler.jsonc`, `protocol.js`, `index.js`, `room.js`, `smoke.mjs`. Run locally, then deploy. *(in progress)*
2. **M1 client:** `connection.js`, `local-sender.js`, stand-in avatars in `remote-players.js`, `index.js` hook.
3. **M2:** full avatars, adaptive interpolation, level of detail, nameplates.
4. **M3:** `ui.js`, resume/away handling, split-screen lockout, Lamp host sockets.
5. **M4:** `room-clock.js` wired into traffic lights, trains, time of day and weather.
