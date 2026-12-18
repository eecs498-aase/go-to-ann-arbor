// The room clock (design.md §5.2): one time base shared by everyone in a room.
// Outside a room it is the page's own clock, so single-player behaviour is unchanged.
//
// roomNow() is milliseconds since the room started, from the server's pongs (connection.js).
// signalShift() is what to add to the page's own `elapsed` (seconds) so traffic lights, walk signals and their
// lamps run on room time: every client in a room then shows the same phase at every intersection.

let offset = null;      // roomMs − performance.now(), null outside a room
let shift = 0;          // seconds added to `elapsed` for signals; 0 outside a room
let roomStart = null;   // the room's start, epoch ms (from welcome)

export function setRoomOffset(ms, start) {
  offset = ms;
  if (start !== undefined) roomStart = start;
}

export function leaveRoomClock() {
  offset = null;
  roomStart = null;
  shift = 0;
}

export const inRoom = () => offset !== null;

export function roomNow() {
  return offset === null ? performance.now() : performance.now() + offset;
}

// Epoch ms by the room's clock: Date.now() corrected for this device's clock being off
export function epochNow() {
  return offset === null || roomStart === null ? Date.now() : roomStart + roomNow();
}

// Called once per frame with the page's `elapsed` (seconds). The shift is eased so a clock correction never
// makes a light flicker between phases.
export function updateSignalShift(elapsed) {
  if (offset === null) { shift = 0; return; }
  const target = roomNow() / 1000 - elapsed;
  shift = Math.abs(target - shift) > 2 ? target : shift + (target - shift) * 0.05;
}

export const signalShift = () => shift;
