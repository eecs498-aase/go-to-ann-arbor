// Wire format shared with the game (spec §4). Keep in step with Web/js/net/ once the client exists.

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
