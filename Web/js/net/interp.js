// Snapshot interpolation for one remote player (design.md §5.4). No three.js here, so it is unit-tested in Node.
//
// Frames carry the sender's room time `t`. They are drawn `delay` ms in the past, between the two frames either
// side of that moment. The delay adapts to how often frames come and how unevenly: about 2× the send interval
// plus 2× the jitter, between 100 and 250 ms.

import { seqNewer, FLAG } from './protocol.js';

const SIZE = 32, MIN_DELAY = 100, MAX_DELAY = 250, EXTRAPOLATE_MS = 250, SNAP_M = 50;

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createInterpBuffer() {
  const frames = []; // sorted by t
  let lastSeq = null, lastArrival = null, interval = 66, jitter = 10;

  return {
    get frames() { return frames; },
    get delay() { return Math.max(MIN_DELAY, Math.min(MAX_DELAY, 2 * Math.min(interval, 120) + 2 * jitter)); },

    push(f, arrival = performance.now()) {
      if (lastSeq !== null && !seqNewer(f.seq, lastSeq)) return false; // stale or duplicate
      lastSeq = f.seq;
      if (lastArrival !== null) {
        const gap = arrival - lastArrival;
        if (gap < 1000) {
          interval += (gap - interval) * 0.1;
          jitter += (Math.abs(gap - interval) - jitter) * 0.1;
        }
      }
      lastArrival = arrival;
      // a teleport or a long jump: the frames before it are not to be blended with
      const last = frames[frames.length - 1];
      if ((f.flags & FLAG.teleport) || (last && Math.hypot(f.x - last.x, f.z - last.z) > SNAP_M)) frames.length = 0;
      let i = frames.length;
      while (i > 0 && frames[i - 1].t > f.t) i--;
      frames.splice(i, 0, f);
      if (frames.length > SIZE) frames.shift();
      return true;
    },

    // The state at room time `renderT`, or null with no frames yet.
    sample(renderT, out = {}) {
      if (!frames.length) return null;
      let b = frames.findIndex((f) => f.t >= renderT);
      let a, k;
      if (b === -1) {
        // past the newest frame: carry on along its heading for a little while, then hold
        a = frames[frames.length - 1];
        const ahead = Math.min(renderT - a.t, EXTRAPOLATE_MS) / 1000;
        out.x = a.x + Math.sin(a.yaw) * a.speed * ahead;
        out.z = a.z + Math.cos(a.yaw) * a.speed * ahead;
        out.y = a.y + a.vy * ahead;
        out.yaw = a.yaw;
        out.pitch = a.pitch; out.roll = a.roll;
        out.mode = a.mode; out.flags = a.flags; out.speed = a.speed;
        return out;
      }
      if (b === 0) { a = frames[0]; k = 0; b = 0; }
      else { a = frames[b - 1]; k = (renderT - a.t) / Math.max(1, frames[b].t - a.t); }
      const c = frames[b];
      out.x = a.x + (c.x - a.x) * k;
      out.y = a.y + (c.y - a.y) * k;
      out.z = a.z + (c.z - a.z) * k;
      out.yaw = a.yaw + wrapAngle(c.yaw - a.yaw) * k;
      out.pitch = a.pitch + (c.pitch - a.pitch) * k;
      out.roll = a.roll + (c.roll - a.roll) * k;
      out.speed = a.speed + (c.speed - a.speed) * k;
      const recent = k < 0.5 ? a : c;
      out.mode = recent.mode; out.flags = recent.flags;
      // drop frames well behind the render time (keep one before it to blend from)
      while (frames.length > 2 && frames[1].t < renderT - 1000) frames.shift();
      return out;
    }
  };
}
