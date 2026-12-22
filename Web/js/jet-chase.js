// Outrunning the police jets (police-jets.js, by NikhilRN18): they come at four stars, for a player in the helicopter, and
// from four stars the police never lose anybody (traffic.js), so getting away is staying clear of them in the air for
// `secs`. Landing, being hit or the stars going starts it over; done, it doesn't count again till the jets have gone.
export const JET_STARS = 4;

export function createJetChase({ secs = 60, onStart, onAway }) {
  let t = 0, on = false, done = false;
  return {
    get left() { return on && !done ? Math.max(0, secs - t) : null; },
    // each frame: whether they're flying the helicopter, and the stars they have
    update(dt, flying, stars) {
      if (!flying || !(stars >= JET_STARS)) { t = 0; on = done = false; return; }
      if (!on) { on = true; onStart?.(secs); }
      if (done || (t += dt) < secs) return;
      done = true;
      onAway?.();
    }
  };
}
