// Kerrytown Night Run: the course and the race's rules, with no three.js and no page in them, so they can be checked on
// their own (Assets/Tests/night-run.test.mjs, `node --test Assets/Tests/`). night-run.js draws the gates, holds the car
// on the grid, shows the clock and plays the sounds; this file decides what each step of the car means.
//
// The lap goes clockwise round the Kerrytown block, every turn a right: E Kingsley St east from the grid, right onto
// N Fifth Ave (one-way south) past Kerrytown and the Farmers Market, right onto Catherine St, right up N Fourth Ave's
// brick, right onto Kingsley to the line. About 565 m. World metres (x east, z south, from Main & Liberty); a heading
// is controllers.js's, atan2(dx, dz): 0 south, π/2 east, π north, -π/2 west. Every gate's centre and heading come
// from GEO.roads's centre lines (city-geodata.js); the tests check them against it.

// Raised whenever the gates or the line move: a best kept from another layout is thrown away (keptBest)
export const COURSE_V = 1;

export const COURSE = {
  name: 'Kerrytown Night Run',
  // in the eastbound lane of E Kingsley St, 12 m past the stop line at N Fourth Ave, along the street
  grid: { x: 120, z: -576.1, heading: 1.532 },
  // in the order they're driven; `half` reaches past the curbs so a wide line still counts
  gates: [
    { name: 'Kerrytown', street: 'N Fifth Ave', x: 208.3, z: -550, heading: -0.029, half: 8.5 },
    { name: 'Farmers Market', street: 'N Fifth Ave', x: 202.5, z: -430, heading: -0.041, half: 8.5 },
    { name: 'Catherine St', street: 'Catherine St', x: 170, z: -394.4, heading: -1.615, half: 7 },
    { name: 'N Fourth Ave', street: 'N Fourth Ave', x: 104.6, z: -490, heading: 3.103, half: 7 }
  ],
  // the line on Kingsley 10 m ahead of the grid: the start's first pass over it is the launch, not a finish
  finish: { name: 'Finish', street: 'E Kingsley St', x: 130, z: -578.2, heading: 1.532, half: 7 },
  // the lap's centre line, corner to corner (closed): how far off it the car is
  line: [108, -579, 209, -575, 208, -541, 206, -500, 204, -455, 201, -393, 101, -397, 108, -579]
};

export const COUNTDOWN = 3; // s of 3, 2, 1 before GO
export const MAX_TIME = 180; // s: a lap not done by then is void
export const OFF_COURSE = 30; // m off the lap's line: void at once (the Detroit St cut is ~35 m out at its middle)
export const CLOSE_AFTER = 60; // m off the line once the lap is over: the run closes by itself
export const JUMP = 25; // m in one step: a teleport, whatever made it
export const SAMPLE = 0.1; // s between the poses kept for a ghost (Slice 2 draws them)
const MAX_STEP = 0.25; // s: a step longer than this counts as this long (the game's own are at most 0.05)

// Where a move from a to b crosses the gate's line forwards (its heading's way), between its ends: the share of the move
// done by then (0 to 1), or null. Behind the line is < 0 and on or past it >= 0, so a car that stops on the line is
// counted once, and one going back over it isn't.
export function crossGate(g, ax, az, bx, bz) {
  const fx = Math.sin(g.heading), fz = Math.cos(g.heading);
  const da = (ax - g.x) * fx + (az - g.z) * fz, db = (bx - g.x) * fx + (bz - g.z) * fz;
  if (!(da < 0 && db >= 0)) return null;
  const f = da / (da - db);
  const px = ax + (bx - ax) * f, pz = az + (bz - az) * f;
  const side = (px - g.x) * fz - (pz - g.z) * fx;
  return Math.abs(side) <= g.half ? f : null;
}

// The nearest distance from (x, z) to a polyline [x0, z0, x1, z1, ...]
export function distToLine(line, x, z) {
  let best = Infinity;
  for (let i = 2; i < line.length; i += 2) {
    const ax = line[i - 2], az = line[i - 1], dx = line[i] - ax, dz = line[i + 1] - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// The lap's length along its line, m
export function lineLength(line) {
  let s = 0;
  for (let i = 2; i < line.length; i += 2) s += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
  return s;
}

// A new run, on the grid at the start of its countdown. Its phase goes countdown → running → finished or void, or to
// quit from any of them; `t` is the race clock (s from GO), which only ever goes forward by the steps given it.
export function createRun() {
  return { phase: 'countdown', cd: COUNTDOWN, count: 0, t: 0, next: 0, splits: [], time: null, reason: null,
    last: null, launched: false, track: [], sampleAt: 0 };
}

const quit = (run, reason) => { run.phase = 'quit'; run.reason = reason; return [{ type: 'quit', reason }]; };
const voidRun = (run, reason, ev) => { run.phase = 'void'; run.reason = reason; ev.push({ type: 'void', reason }); return ev; };
const r2 = (v) => Math.round(v * 100) / 100;

// One step of the game: `s` is { dt, x, z, y, heading, inCar, wrecked }, the player's car where it is after the step
// (`inCar`: still driving the run's car; `wrecked`: thrown into a tumble). Gives what happened, in order, as events:
// count (n), go, gate (i, t), early (gate), finish (t), void (reason), quit (reason), close.
export function stepRun(run, s, course = COURSE) {
  if (run.phase === 'quit') return [];
  const dt = Math.max(0, Math.min(MAX_STEP, Number(s.dt) || 0));
  if (!s.inCar) return quit(run, 'left the car');
  if (run.last && Math.hypot(s.x - run.last.x, s.z - run.last.z) > JUMP) return quit(run, 'teleported');
  const ev = [];
  if (run.phase === 'countdown') {
    run.cd -= dt;
    const n = Math.ceil(run.cd - 1e-9);
    if (n > 0 && n !== run.count) { run.count = n; ev.push({ type: 'count', n }); }
    if (run.cd <= 1e-9) {
      run.phase = 'running';
      run.t = 0;
      run.cd = 0;
      ev.push({ type: 'go' });
      record(run, s);
    }
    run.last = { x: s.x, z: s.z };
    return ev;
  }
  if (run.phase !== 'running') {
    // the lap over (finished or void): the result stays up until they drive well away
    run.last = { x: s.x, z: s.z };
    if (distToLine(course.line, s.x, s.z) > CLOSE_AFTER) { run.phase = 'quit'; run.reason = 'drove off'; ev.push({ type: 'close' }); }
    return ev;
  }
  const t0 = run.t;
  run.t += dt;
  // the gates the step went through: only the one expected next counts, then the one after it from where it was
  // crossed, so a fast car passes any number between two frames, each once and in order
  const gates = course.gates;
  let ax = run.last.x, az = run.last.z, from = 0;
  for (;;) {
    const g = run.next < gates.length ? gates[run.next] : course.finish;
    const f = crossGate(g, ax, az, s.x, s.z);
    if (f === null) break;
    const at = from + (1 - from) * f, t = t0 + at * dt;
    ax = run.last.x + (s.x - run.last.x) * at; az = run.last.z + (s.z - run.last.z) * at;
    from = at;
    if (run.next < gates.length) {
      run.splits.push(t);
      ev.push({ type: 'gate', i: run.next, t });
      run.next++;
      continue;
    }
    run.phase = 'finished';
    run.time = t;
    run.t = t;
    ev.push({ type: 'finish', t });
    record(run, s);
    run.last = { x: s.x, z: s.z };
    return ev;
  }
  // over the finish line with gates still to go: the launch the first time (straight off the grid), early after
  if (run.next < gates.length && crossGate(course.finish, run.last.x, run.last.z, s.x, s.z) !== null) {
    if (!run.launched && run.next === 0) run.launched = true;
    else ev.push({ type: 'early', gate: run.next });
  }
  run.last = { x: s.x, z: s.z };
  record(run, s);
  if (s.wrecked) return voidRun(run, 'wrecked', ev);
  if (distToLine(course.line, s.x, s.z) > OFF_COURSE) return voidRun(run, 'off the course', ev);
  if (run.t >= MAX_TIME) return voidRun(run, 'out of time', ev);
  return ev;
}

// The car's pose every SAMPLE seconds of the race clock, [x, y, z, heading] flat, to the centimetre
function record(run, s) {
  while (run.sampleAt <= run.t + 1e-9) {
    run.track.push(r2(s.x), r2(s.y ?? 0), r2(s.z), Math.round((s.heading ?? 0) * 1000) / 1000);
    run.sampleAt = r2(run.sampleAt + SAMPLE);
  }
}

// The best kept (save 'nightRunBest'), if it's this layout's
export function keptBest(stored) {
  return stored && stored.v === COURSE_V && Number.isFinite(stored.t) && stored.t > 0 ? stored : null;
}

// What to keep after a run: a finished lap faster than the best (or the first), else null. Only a finished lap gets
// here clean: anything void or quit never does.
export function bestAfter(stored, run, car = null) {
  if (run.phase !== 'finished' || !Number.isFinite(run.time)) return null;
  const was = keptBest(stored);
  if (was && was.t <= run.time) return null;
  return { v: COURSE_V, t: run.time, splits: run.splits.slice(), car, track: run.track.slice(), at: Date.now() };
}

// 43.217 s → '43.21', 63.5 → '1:03.50' (hundredths cut, not rounded, as a race clock shows them)
export function formatTime(t) {
  const cs = Math.max(0, Math.floor(t * 100 + 1e-6));
  const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60, c = cs % 100;
  const sc = `${m ? String(s).padStart(2, '0') : s}.${String(c).padStart(2, '0')}`;
  return m ? `${m}:${sc}` : sc;
}
