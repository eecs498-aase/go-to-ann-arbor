export const COUNTDOWN_MS = 3000;

export const downtownCourse = {
  id: 'main-street-loop',
  revision: 2,
  name: 'Main Street Loop',
  start: { x: -19.5, z: 114, heading: Math.PI, halfWidth: 5, halfLength: 13 },
  gateDepth: 2,
  gateWidth: 7.5,
  legs: [
    { name: 'Main Street', path: [[-19.5, 114], [-18.4, 7], [-15.6, -59]], forward: [0, -1] },
    { name: 'Washington Street', turn: { at: 1, direction: 'Right' }, path: [[-15.6, -59], [-14.2, -94], [89.4, -89.7], [138, -88]], forward: [1, 0] },
    { name: 'Fifth Avenue', turn: { at: 1, direction: 'Right' }, path: [[138, -88], [190.2, -85.6], [188, -37]], forward: [0, 1] },
    { name: 'William Street', turn: { at: 2, direction: 'Right' }, path: [[188, -37], [186.1, 15.9], [179, 198], [127, 196.3]], forward: [-1, 0] },
    { name: 'South Main', turn: { at: 1, direction: 'Right' }, path: [[127, 196.3], [-25.2, 189.2], [-24.5, 170]], forward: [0, -1] },
    { name: 'Finish', path: [[-24.5, 170], [-23, 134]], forward: [0, -1] },
  ],
};

export function trialGate(leg) {
  const [x, z] = leg.path.at(-1);
  return { x, z };
}

export function inStartArea(course, position) {
  const { x, z, halfWidth = 5, halfLength = 7 } = course.start;
  return Math.abs(position.x - x) <= halfWidth && Math.abs(position.z - z) <= halfLength;
}

export function trialStartCue(course, position, heading) {
  if (inStartArea(course, position)) return '⚑ IN START BOX';
  const dx = course.start.x - position.x;
  const dz = course.start.z - position.z;
  const forward = dx * Math.sin(heading) + dz * Math.cos(heading);
  const right = dz * Math.sin(heading) - dx * Math.cos(heading);
  const arrow = forward < -Math.abs(right) ? '↶' : Math.abs(right) > Math.abs(forward) ? (right > 0 ? '→' : '←') : '↑';
  return `${arrow} START · ${Math.round(Math.hypot(dx, dz))} m`;
}

export function trialDirection(leg, position) {
  const { turn, path, name } = leg;
  if (!withinPath(path, 18, position.x, position.z)) {
    return { target: trialGate(leg), text: name === 'Finish' ? 'Head to the finish' : `Head to the checkpoint on ${name}` };
  }
  if (turn) {
    const [x, z] = path[turn.at];
    const [nextX, nextZ] = path[turn.at + 1];
    const dx = nextX - x, dz = nextZ - z;
    if ((position.x - x) * dx + (position.z - z) * dz < 12 * Math.hypot(dx, dz)) {
      return { target: { x, z }, text: `${turn.direction} onto ${name}` };
    }
  }
  return { target: trialGate(leg), text: name === 'Finish' ? 'Continue to the finish' : `Continue on ${name}` };
}

function withinPath(path, width, x, z) {
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const dx = path[i][0] - ax, dz = path[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) <= width) return true;
  }
  return false;
}

// Clip the movement segment against the checkpoint's footprint and height.
function contact(leg, from, to, width, depth, elevation) {
  const { x, z } = trialGate(leg);
  const [fx, fz] = leg.forward;
  const axes = [
    [(from.x - x) * fz - (from.z - z) * fx, (to.x - x) * fz - (to.z - z) * fx, width],
    [(from.x - x) * fx + (from.z - z) * fz, (to.x - x) * fx + (to.z - z) * fz, depth],
  ];
  if (elevation) {
    const height = elevation(x, z);
    if (![height, from.y, to.y].every(Number.isFinite)) return null;
    axes.push([from.y - height, to.y - height, 2.5]);
  }
  let enter = 0, exit = 1;
  for (const [a, b, limit] of axes) {
    if (a === b) {
      if (Math.abs(a) > limit) return null;
      continue;
    }
    const low = (-limit - a) / (b - a), high = (limit - a) / (b - a);
    enter = Math.max(enter, Math.min(low, high));
    exit = Math.min(exit, Math.max(low, high));
    if (enter > exit) return null;
  }
  return enter;
}

export class TimeTrialRun {
  constructor(course, category, position, now, elevation) {
    this.course = course;
    this.category = category;
    this.elevation = elevation;
    this.state = 'countdown';
    this.releaseAt = now + COUNTDOWN_MS;
    this.next = 0;
    this.last = { ...position, time: now };
    this.origin = { ...position };
  }

  end(reason) {
    if (this.state !== 'countdown' && this.state !== 'running') return;
    this.state = 'ended';
    this.reason = reason;
  }

  update(position, now) {
    if (this.state !== 'countdown' && this.state !== 'running') return;
    if (![position.x, position.z, now].every(Number.isFinite) || now < this.last.time) {
      this.end('The run could not be timed.');
      return;
    }
    if (this.state === 'countdown') {
      if (Math.hypot(position.x - this.origin.x, position.z - this.origin.z) > 0.85) {
        this.end('The vehicle moved during the countdown.');
      } else if (now >= this.releaseAt) {
        // Movement stays locked until the frame that announces GO.
        this.state = 'running';
        this.started = now;
      }
      this.last = { ...position, time: now };
      return;
    }

    const previous = this.last;
    const dx = position.x - previous.x, dz = position.z - previous.z;
    const length = Math.hypot(dx, dz);
    const maximum = this.category === 'car' ? 105 : 25;
    if (length > 1.75 + maximum * Math.min(0.1, (now - previous.time) / 1000)) {
      this.end('The vehicle position changed unexpectedly.');
      return;
    }

    const { legs, gateWidth, gateDepth } = this.course;
    const t = contact(legs[this.next], previous, position, gateWidth, gateDepth, this.elevation);
    this.last = { ...position, time: now };
    if (t === null) return;
    this.next++;
    if (this.next === legs.length) {
      this.elapsed = previous.time + (now - previous.time) * t - this.started;
      this.state = 'finished';
    }
  }
}

export function readTrialRecords(value, course) {
  return Object.fromEntries(['car', 'cyclist'].flatMap((mode) => {
    const time = value?.version === 1 && value.course === course.id && value.revision === course.revision && value.times?.[mode];
    return Number.isFinite(time) && time > 0 ? [[mode, time]] : [];
  }));
}

export function trialRecordPayload(course, times) {
  return { version: 1, course: course.id, revision: course.revision, times: { ...times } };
}

export function formatTrialTime(ms) {
  if (!Number.isFinite(ms)) return '—';
  const hundredths = Math.floor(Math.max(0, ms) / 10);
  return `${Math.floor(hundredths / 6000)}:${String(Math.floor(hundredths / 100) % 60).padStart(2, '0')}.${String(hundredths % 100).padStart(2, '0')}`;
}
