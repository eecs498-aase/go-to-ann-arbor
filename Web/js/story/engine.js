// Branch Line's story engine (design/branch-line.md): passengers' rides as steps, checked against what the game
// reports each frame. No three.js and no DOM here, so it runs in node for its tests (test/story-engine.test.mjs).
//
// createStory({ passenger, resolve, out, saved })
//   passenger  one story from lines.js: { id, name, rides: [{ id, title, steps: [...] }] }
//   resolve    (place) => Promise<{ x, z } | null>: a place written as an address, found in the game's data
//   out        what the engine shows: objective(text | null), notice(text, secs), save(progress)
//   saved      the progress save() last wrote, or nothing for a fresh start
// returns { start(), update(dt, { x, z, mode, speed }), event(name), state() }
//
// Steps in this slice:
//   goto  { at, radius, mode, objective, wrongMode }  reach a place, stopped (under STOPPED m/s), in a mode if given
//   talk  { lines }                                   lines shown one after another as notices

const STOPPED = 3; // m/s: under this counts as pulled up
const DRIVE_AFTER_TELEPORT = 150; // m: a place reached by teleport doesn't count until driven this far since
const LINE_MIN_SECS = 2.5;

export function lineSecs(text) {
  return Math.max(LINE_MIN_SECS, text.split(/\s+/).length * 0.35);
}

export function createStory({ passenger, resolve, out, saved = null }) {
  let ride = saved?.ride ?? 0;
  let step = 0;
  let done = !!saved?.done || ride >= passenger.rides.length;
  let target = null; // the current goto's place, once resolved
  let resolving = false;
  let talkAt = 0, talkLeft = 0;
  let travelled = Infinity; // metres since the last teleport
  let last = null;
  let warned = false;

  const current = () => (done ? null : passenger.rides[ride].steps[step]);

  function enter() {
    const s = current();
    target = null;
    warned = false;
    if (!s) return;
    if (s.type === 'goto') {
      out.objective(`${passenger.name} · ${passenger.rides[ride].title}: ${s.objective}`);
      resolving = true;
      Promise.resolve(resolve(s.at)).then((p) => {
        resolving = false;
        if (current() !== s) return;
        if (!p) { out.notice(`Branch Line can't find ${s.at}`, 3); return; }
        target = p;
      });
    } else if (s.type === 'talk') {
      talkAt = 0;
      talkLeft = 0;
    }
  }

  function next() {
    step++;
    if (step >= passenger.rides[ride].steps.length) {
      const title = passenger.rides[ride].title;
      ride++;
      step = 0;
      done = ride >= passenger.rides.length;
      out.save({ ride, done });
      out.notice(`Ride complete: ${title}`, 3);
      if (done) { out.objective(null); return; }
    }
    enter();
  }

  return {
    start() {
      if (done) { out.objective(null); return; }
      enter();
    },
    update(dt, s) {
      if (last && Number.isFinite(travelled)) travelled += Math.hypot(s.x - last.x, s.z - last.z);
      last = { x: s.x, z: s.z };
      const st = current();
      if (!st) return;
      if (st.type === 'goto') {
        if (!target) return;
        const near = Math.hypot(s.x - target.x, s.z - target.z) <= (st.radius ?? 30);
        if (!near) { warned = false; return; }
        if (st.mode && s.mode !== st.mode) {
          if (!warned && st.wrongMode) { out.notice(st.wrongMode, 2.5); warned = true; }
          return;
        }
        if (Math.abs(s.speed) >= STOPPED || travelled < DRIVE_AFTER_TELEPORT) return;
        next();
      } else if (st.type === 'talk') {
        talkLeft -= dt;
        if (talkLeft > 0) return;
        if (talkAt >= st.lines.length) { next(); return; }
        const line = st.lines[talkAt++];
        talkLeft = lineSecs(line);
        out.notice(line, talkLeft);
      }
    },
    event(name) {
      // the jump itself isn't driving: start counting again from where the teleport lands
      if (name === 'teleport') { travelled = 0; last = null; }
    },
    state() {
      return { ride, step, done, type: current()?.type ?? null, target, resolving };
    },
  };
}
