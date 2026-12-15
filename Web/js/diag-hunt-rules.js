export const HUNT_MS = 210000;
export const HUNT_REVISION = 1;
export const huntStart = { x: 846, z: 292, heading: Math.PI / 2 };
export const huntBoundary = [[776, 247], [820, 213], [876, 213], [913, 256], [913, 316], [885, 359], [817, 359], [776, 316]];

const item = (id, name, icon, color, candidates) => ({
  id, name, icon, color, candidates: candidates.map(([x, z, hint]) => ({ x, z, hint })),
});

export const huntItems = [
  item('bookmark', 'Blue library bookmark', '▤', '#346bae', [
    [824, 329, 'South of the bronze M, check the west edge of the walk toward Hatcher.'],
    [844, 334, 'Walk toward Hatcher and look just right of the middle of the approach.'],
    [863, 329, 'Look on the east side of the path south of the bronze M.'],
  ]),
  item('pin', 'Maize enamel pin', '★', '#f4bb27', [
    [828, 296, 'Search the paving just west of the bronze M.'],
    [850, 300, 'Look just east of the bronze M.'],
    [845, 315, 'Check just south of the inlaid bronze M, on the east side.'],
  ]),
  item('postcard', 'Tiny clock postcard', '✉', '#b05a45', [
    [833, 222, 'Head north toward the tower and check the west side of the walk.'],
    [859, 222, 'Search the east edge of the walk toward the tower.'],
    [839, 235, 'Look north of the bronze M, on the west side of the walk toward the tower.'],
  ]),
  item('sketch', 'Folded campus sketch', '✎', '#378472', [
    [889, 271, 'Follow the east walk from the plaza and look on its north side.'],
    [886, 299, 'From the bronze M, search straight east before the far edge of the hunt.'],
    [887, 320, 'Check the southeast side of the search area, east of the library approach.'],
  ]),
  item('pennant', 'Block-M pennant', '⚑', '#734a92', [
    [797, 265, 'From the booth, head northwest to the west-side walk.'],
    [795, 291, 'Search the west path roughly in line with the bronze M.'],
    [805, 312, 'Look southwest of the bronze M along the west side of the plaza.'],
  ]),
];

export function huntLayout(random = Math.random, previous = null, pools = huntItems) {
  if (pools.some((entry) => !entry.candidates.length)) return null;
  const offsets = pools.map(({ candidates }) => Math.floor(random() * candidates.length));
  const chosen = [];
  let fallback = null;
  function search(index) {
    if (index === pools.length) {
      const layout = [...chosen];
      if (!previous?.every((old, i) => old.x === layout[i].x && old.z === layout[i].z)) return layout;
      fallback = layout;
      return null;
    }
    const entry = pools[index];
    for (let i = 0; i < entry.candidates.length; i++) {
      const spot = entry.candidates[(i + offsets[index]) % entry.candidates.length];
      if (chosen.some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < 14)) continue;
      chosen.push({ ...entry, ...spot });
      const layout = search(index + 1);
      if (layout) return layout;
      chosen.pop();
    }
    return null;
  }
  return search(0) || fallback;
}

export class HuntRun {
  constructor(layout, now) {
    this.layout = layout;
    this.started = now;
    this.state = 'running';
    this.found = new Set();
    this.hintIndex = 0;
  }

  remaining(now) { return Math.max(0, HUNT_MS - (now - this.started)); }

  update(now) {
    if (this.state === 'running' && this.remaining(now) === 0) this.state = 'timeout';
  }

  collect(id, now) {
    this.update(now);
    if (this.state !== 'running' || this.found.has(id) || !this.layout.some((entry) => entry.id === id)) return false;
    this.found.add(id);
    if (this.found.size === this.layout.length) {
      this.state = 'complete';
      this.elapsed = now - this.started;
    }
    return true;
  }

  hint() {
    if (this.state !== 'running') return null;
    for (let i = 0; i < this.layout.length; i++) {
      const entry = this.layout[this.hintIndex++ % this.layout.length];
      if (!this.found.has(entry.id)) return entry;
    }
    return null;
  }
}

export function readHuntBest(value) {
  return value?.revision === HUNT_REVISION && Number.isFinite(value.best)
    && value.best > 0 && value.best < HUNT_MS ? value.best : null;
}

export function huntBoothCue(position, heading) {
  const dx = huntStart.x - position.x, dz = huntStart.z - position.z;
  const range = Math.hypot(dx, dz);
  if (range > 110) return '';
  const forward = dx * Math.sin(heading) + dz * Math.cos(heading);
  const right = dz * Math.sin(heading) - dx * Math.cos(heading);
  const arrow = forward < -Math.abs(right) ? '↶' : Math.abs(right) > Math.abs(forward) ? (right > 0 ? '→' : '←') : '↑';
  return `${arrow} Scavenger Hunt · ${Math.round(range)} m`;
}
