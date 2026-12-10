// Go To Ann Arbor multiplayer: the Worker in front of the rooms (design.md §2).
// Stateless: it checks the room id and origin and hands the WebSocket to that room's Durable Object.

import { ROOM_ID } from './protocol.js';
export { Room } from './room.js';

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

function newRoomId(length = 16) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let id = '';
  for (const b of bytes) id += BASE32[b & 31];
  return id;
}

function originAllowed(request, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!allowed.length) return true;
  const origin = request.headers.get('Origin');
  // Native hosts (Xbox/LG pipes) may send no Origin at all.
  return !origin || allowed.includes(origin);
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (path === '/') return new Response('ok', { headers: CORS });
    if (path === '/new') return Response.json({ room: newRoomId() }, { headers: CORS });

    const match = path.match(/^\/room\/([^/]+)$/);
    if (!match) return new Response('not found', { status: 404 });

    const id = match[1];
    if (!ROOM_ID.test(id)) return new Response('bad room id', { status: 400 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a WebSocket upgrade', { status: 426 });
    if (!originAllowed(request, env)) return new Response('origin not allowed', { status: 403 });

    return env.ROOMS.getByName(id).fetch(request);
  }
};
