import { ROOM_ID } from './protocol.js';

// A room code as typed (any case, spaces dropped) or a whole room link pasted in: the room's id, or null
export function roomIdFrom(text) {
  if (typeof text !== 'string') return null;
  let s = text.trim();
  if (/[?&]room=/.test(s)) s = s.replace(/^.*[?&]room=([^&#]*).*$/, '$1');
  s = s.replace(/\s+/g, '').toLowerCase();
  return ROOM_ID.test(s) ? s : null;
}
