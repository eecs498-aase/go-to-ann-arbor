import { clamp, frameTime } from './motion.js';

export const HEISTS = Object.freeze([
  { title: 'Grand Theft Pizza', food: 'pizza', x: 849, z: 225, shout: 'THAT WAS FOURTEEN DOLLARS.', win: 'One small bite for squirrel. One entire lunch for squirrel.' },
  { title: 'Fries Before Guys', food: 'fries', x: 829, z: 240, shout: 'YOU CAN HAVE ONE. NOT THE WHOLE THING.', win: 'You said you only wanted one fry.' },
  { title: 'The Everything Bagel', food: 'bagel', x: 869, z: 227, shout: 'I HAVE AN EXAM. I NEED THOSE CARBS.', win: 'Everything bagel. Nothing left for the student.' },
]);
export const completedCount = n => Number.isInteger(n) ? clamp(n, 0, HEISTS.length) : 0;
export const carrying = state => state.phase === 'chase' || state.phase === 'escaped';
export function startRound(index = 0) {
  index = completedCount(index);
  return { index, phase: index === HEISTS.length ? 'complete' : 'seek', timer: 0, chaseTime: 0, escapeTime: 0 };
}
// Advance one frame from world observations. Returned events are applied once by the adapter.
export function stepHeist(state, observation, dt) {
  const next = { ...state }, events = [];
  dt = frameTime(dt);
  if (!dt) return { state: next, events };
  const emit = type => events.push({ type, index: next.index });
  if (carrying(next) && observation.teleported) {
    next.phase = 'retry'; next.timer = 1.5; emit('caught');
    return { state: next, events };
  }
  switch (next.phase) {
    case 'seek':
      if (observation.atFood) {
        next.phase = 'chase'; next.chaseTime = next.escapeTime = 0; emit('stolen');
      }
      break;
    case 'chase':
    case 'escaped': {
      next.chaseTime += dt;
      next.escapeTime = observation.safeInTree ? next.escapeTime + dt : 0;
      if (next.phase === 'chase' && next.escapeTime >= 2.5 - 1e-9) {
        next.phase = 'escaped'; emit('escaped');
      }
      if (observation.atStash) {
        emit('banked'); next.index++; next.phase = 'celebrate'; next.timer = 3.5;
      } else if (next.phase === 'chase' && next.chaseTime > 1.6 && observation.nearStudent) {
        next.phase = 'retry'; next.timer = 1.5; emit('caught');
      }
      break;
    }
    case 'retry':
      next.timer = Math.max(0, next.timer - dt);
      if (next.timer === 0 && observation.studentHome) {
        Object.assign(next, startRound(next.index)); emit('round');
      }
      break;
    case 'celebrate':
      next.timer = Math.max(0, next.timer - dt);
      if (next.timer === 0) {
        Object.assign(next, startRound(next.index)); emit('round');
      }
      break;
  }
  return { state: next, events };
}
