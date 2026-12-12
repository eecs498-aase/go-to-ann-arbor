// Wire format shared with the server (spec §4, design.md §4). The part down to readFrame is a copy of server/src/protocol.js.

export const PROTOCOL_VERSION = 1;
export const MAX_PLAYERS = 16;
export const MAX_JSON_BYTES = 1024;
export const MAX_BINARY_BYTES = 16 * 1024;
export const RESUME_MS = 15_000; // a dropped player keeps their id this long
export const SILENCE_MS = 15_000; // nothing heard for this long: the player is let go
export const ROOM_ID = /^[a-z2-7]{10,32}$/; // 10+ random base32 characters: not guessable

// StateFrame, 28 bytes little-endian:
//   seq u16 @0 · t u32 @2 (roomMs) · x,y,z f32 @6,10,14 · yaw i16 @18 · pitch i8 @20 · roll i8 @21
//   speed u16 @22 (cm/s) · vy i16 @24 (cm/s) · mode u8 @26 · flags u8 @27
// Relayed to others as [playerId u16][StateFrame] = 30 bytes.
export const STATE_FRAME_BYTES = 28;
export const RELAYED_FRAME_BYTES = 2 + STATE_FRAME_BYTES;

export const FLAG = { boost: 1, lights: 2, horn: 4, siren: 8, riding: 16, teleport: 32, armed: 64 };

export const MODES = ['person', 'car', 'cyclist', 'helicopter', 'plane', 'kayak', 'motorboat', 'train', 'golf', 'fishing', 'swing'];

// Faster than this between two frames is rejected unless the teleport flag is set (planes top out well below it).
export const MAX_SPEED_MS = 400;

// Token buckets: [refill per second, burst]
export const RATE = {
  state: [20, 30],
  control: [10, 20],
  chat: [1, 3],
  paint: [14, 28] // paintball shots (at most 8 a second), hits and health
};

// Paintball (spec.md): each game owns its player's health; a shooter's game says whom it hit
export const PAINT = { maxHp: 100, damage: 25, ballSpeed: 85, maxRange: 160, fireMs: 125 };

export function readFrame(buf) {
  const v = new DataView(buf);
  return {
    seq: v.getUint16(0, true),
    t: v.getUint32(2, true),
    x: v.getFloat32(6, true),
    y: v.getFloat32(10, true),
    z: v.getFloat32(14, true),
    mode: v.getUint8(26),
    flags: v.getUint8(27)
  };
}

// ---- client side only below (the server copy stops above; test/protocol-parity checks the shared part) ----

const YAW = 32767 / Math.PI, TILT = 127 / Math.PI;
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v) || 0));

// f: { seq, t, x, y, z, yaw, pitch, roll, speed (m/s), vy (m/s), mode (index), flags }
export function encodeFrame(f, buf = new ArrayBuffer(STATE_FRAME_BYTES)) {
  const v = new DataView(buf);
  v.setUint16(0, f.seq & 0xffff, true);
  v.setUint32(2, f.t >>> 0, true);
  v.setFloat32(6, f.x, true);
  v.setFloat32(10, f.y, true);
  v.setFloat32(14, f.z, true);
  const yaw = Math.atan2(Math.sin(f.yaw || 0), Math.cos(f.yaw || 0));
  v.setInt16(18, clampInt(yaw * YAW, -32767, 32767), true);
  v.setInt8(20, clampInt((f.pitch || 0) * TILT, -127, 127));
  v.setInt8(21, clampInt((f.roll || 0) * TILT, -127, 127));
  v.setUint16(22, clampInt(Math.abs(f.speed || 0) * 100, 0, 65535), true);
  v.setInt16(24, clampInt((f.vy || 0) * 100, -32767, 32767), true);
  v.setUint8(26, f.mode & 0xff);
  v.setUint8(27, f.flags & 0xff);
  return buf;
}

// Relayed form: [playerId u16][StateFrame]
export function decodeRelayed(buf) {
  const v = new DataView(buf);
  const o = 2;
  return {
    id: v.getUint16(0, true),
    seq: v.getUint16(o, true),
    t: v.getUint32(o + 2, true),
    x: v.getFloat32(o + 6, true),
    y: v.getFloat32(o + 10, true),
    z: v.getFloat32(o + 14, true),
    yaw: v.getInt16(o + 18, true) / YAW,
    pitch: v.getInt8(o + 20) / TILT,
    roll: v.getInt8(o + 21) / TILT,
    speed: v.getUint16(o + 22, true) / 100,
    vy: v.getInt16(o + 24, true) / 100,
    mode: v.getUint8(o + 26),
    flags: v.getUint8(o + 27)
  };
}

// Wrap-safe ordering of u16 sequence numbers
export const seqNewer = (a, b) => ((a - b) & 0xffff) !== 0 && ((a - b) & 0xffff) < 0x8000;
