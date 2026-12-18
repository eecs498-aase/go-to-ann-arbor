// Sends the local player's state (design.md §5.3): 15 Hz while moving, 2 Hz while still, and at once when the
// player starts moving, changes mode or flips a flag.

import { encodeFrame, MODES, FLAG } from './protocol.js';
import { roomNow } from './room-clock.js';

const MOVING_MS = 66, IDLE_MS = 500, TELEPORT_M = 50;

// extraFlags(): more flags from elsewhere (the paintball marker out: FLAG.armed)
export function createLocalSender({ controllerManager, getDisplayMode, send, extraFlags = () => 0 }) {
  const buf = new ArrayBuffer(28);
  let seq = 0, lastSent = -Infinity, lastMode = -1, lastFlags = -1, wasMoving = false;
  let prev = null, teleportNext = false;

  function flagsOf(cm, ent) {
    let f = 0;
    if (cm.keys?.boost) f |= FLAG.boost;
    if (ent.lightsOn || ent.headlightsOn) f |= FLAG.lights;
    if (ent.horn || ent.honking) f |= FLAG.horn;
    if (ent.siren?.on || ent.sirenOn) f |= FLAG.siren;
    if (cm.activeMode !== 'person') f |= FLAG.riding;
    return f;
  }

  return {
    teleport() { teleportNext = true; },
    tick() {
      const cm = controllerManager;
      const ent = cm.getActiveEntity();
      if (!ent?.position) return;
      const now = performance.now();
      const p = ent.position;
      const modeIndex = Math.max(0, MODES.indexOf(getDisplayMode()));
      let flags = flagsOf(cm, ent) | extraFlags();

      // vertical speed and the moving test from the change since the last frame we looked at
      const dtS = prev ? Math.max(1e-3, (now - prev.at) / 1000) : 0;
      const moved = prev ? Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) : 0;
      const vy = prev ? (p.y - prev.y) / dtS : 0;
      if (prev && moved > TELEPORT_M) teleportNext = true;
      prev = { x: p.x, y: p.y, z: p.z, at: now };

      const speed = Math.abs(ent.speed ?? (dtS ? moved / dtS : 0));
      const moving = speed > 0.2 || Math.abs(vy) > 0.2;
      const changed = modeIndex !== lastMode || (flags & ~FLAG.teleport) !== lastFlags;
      const due = moving ? MOVING_MS : IDLE_MS;
      if (!(changed || teleportNext || (moving && !wasMoving) || now - lastSent >= due)) return;

      if (teleportNext || modeIndex !== lastMode) flags |= FLAG.teleport;
      const tilt = ent.mesh?.rotation;
      encodeFrame({
        seq: (seq = (seq + 1) & 0xffff), t: roomNow(),
        x: p.x, y: p.y, z: p.z,
        yaw: ent.heading ?? ent.mesh?.rotation.y ?? 0,
        pitch: cm.activeMode === 'helicopter' ? tilt?.x || 0 : 0,
        roll: cm.activeMode === 'helicopter' || cm.activeMode === 'cyclist' ? tilt?.z || 0 : 0,
        speed, vy, mode: modeIndex, flags
      }, buf);
      send(buf);
      lastSent = now;
      lastMode = modeIndex;
      lastFlags = flags & ~FLAG.teleport;
      wasMoving = moving;
      teleportNext = false;
    }
  };
}
