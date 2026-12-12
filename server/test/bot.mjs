// A test player: joins a room and drives in a circle near the first real player it hears from.
//   node test/bot.mjs <roomId> [seconds=60] [mode=car]      (the deployed Worker; SERVER=ws://localhost:8787 for wrangler dev; LOOK={…} for a real player's look)
// Several at once make a quick load test: for i in 1 2 3; do node test/bot.mjs <room> & done

import { PROTOCOL_VERSION, STATE_FRAME_BYTES, MODES } from '../src/protocol.js';

const SERVER = (process.env.SERVER || 'wss://go-to-ann-arbor-rooms.go-to-ann-arbor-rooms.workers.dev').replace(/\/$/, '');
// LOOK='{"color":"#ffb400","car":{"kind":"sports","hex":16763653,"style":0}}' sends what a real player's game sends
// PARK=1 parks it crosswise 15 m ahead of the first player it hears from, standing still (to drive into)
const PARK = process.env.PARK === '1';
const BOT_LOOK = process.env.LOOK ? JSON.parse(process.env.LOOK) : { color: '#ff5a5f' };
const [room, seconds = '60', modeName = 'car'] = process.argv.slice(2);
if (!room) { console.error('usage: node test/bot.mjs <roomId> [seconds] [mode]'); process.exit(1); }

const ws = new WebSocket(`${SERVER}/room/${room}`);
ws.binaryType = 'arraybuffer';
let offset = 0, center = null, seq = 0, me = null;
const roomNow = () => performance.now() + offset;
const mode = Math.max(0, MODES.indexOf(modeName));

ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name: 'Test bot', look: BOT_LOOK, tier: 'desktop', v: PROTOCOL_VERSION }));
ws.onmessage = (e) => {
  if (typeof e.data !== 'string') {
    if (center) return;
    const v = new DataView(e.data);
    const x = v.getFloat32(2 + 6, true), y = v.getFloat32(2 + 10, true), z = v.getFloat32(2 + 14, true), yaw = v.getInt16(2 + 18, true) / (32767 / Math.PI);
    const ahead = PARK ? 15 : 25;
    center = { x: x + Math.sin(yaw) * ahead, y, z: z + Math.cos(yaw) * ahead, yaw: yaw + Math.PI / 2 };
    console.log(PARK ? 'parked 15 m ahead of player' : 'circling 25 m ahead of player', v.getUint16(0, true), 'at', center);
    return;
  }
  const m = JSON.parse(e.data);
  if (m.t === 'welcome') {
    me = m.id; offset = m.roomMs - performance.now();
    console.log('joined as', me, 'with', m.players.map((p) => p.name).join(', ') || 'nobody');
    setTimeout(() => ws.send(JSON.stringify({ t: 'chat', text: 'Hello from the test bot!' })), 1500);
  } else if (m.t === 'chat') console.log('chat:', m.text);
};
ws.onclose = (e) => { console.log('closed', e.code); process.exit(0); };

const start = performance.now();
const R = 12, SPEED = 9; // m, m/s
const buf = new ArrayBuffer(STATE_FRAME_BYTES), v = new DataView(buf);
setInterval(() => {
  if (me === null || !center) return;
  const s = (performance.now() - start) / 1000, a = (s * SPEED) / R;
  const x = PARK ? center.x : center.x + Math.sin(a) * R, z = PARK ? center.z : center.z + Math.cos(a) * R;
  const yaw = PARK ? center.yaw : a + Math.PI / 2; // (tangent to the circle)
  v.setUint16(0, (seq = (seq + 1) & 0xffff), true);
  v.setUint32(2, roomNow() >>> 0, true);
  v.setFloat32(6, x, true); v.setFloat32(10, center.y, true); v.setFloat32(14, z, true);
  v.setInt16(18, Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * (32767 / Math.PI)), true);
  v.setInt8(20, 0); v.setInt8(21, 0);
  v.setUint16(22, PARK ? 0 : SPEED * 100, true); v.setInt16(24, 0, true);
  v.setUint8(26, mode); v.setUint8(27, seq === 1 ? 32 : 0);
  ws.send(buf);
}, 66);
setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'ping', c: performance.now() })), 5000);
setTimeout(() => ws.close(1000), Number(seconds) * 1000);
