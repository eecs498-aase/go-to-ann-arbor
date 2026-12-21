// The bucket list on the full map (city-map.js): a pin in its part's colour for each thing that has a place, a tick in the
// ones done, and those within a pin's width of each other gathered into one with how many are left there. Pointing at a
// pin says what's there; a click opens it (main.js), rather than landing the player on it.
import { KINDS } from './bucket-list.js';

const R = 9, NEAR = 24; // px: a pin's size, and how close two are before they're one

// the pins for a view, from things [{ id, x, z, kind, done, name }]: [{ x, y (px), things }]
export function gatherPins(things, toX, toY, near = NEAR) {
  const pins = [];
  // (what's left first, so a pin stands where there's something to do)
  for (const t of [...things].sort((a, b) => a.done - b.done)) {
    const x = toX(t.x), y = toY(t.z);
    const pin = pins.find((p) => Math.hypot(p.x - x, p.y - y) < near);
    if (pin) pin.things.push(t); else pins.push({ x, y, things: [t] });
  }
  return pins;
}

function drawPin(ctx, pin, hot) {
  const left = pin.things.filter((t) => !t.done), r = hot ? R + 2.5 : left.length ? R : R - 3;
  const { x, y } = pin;
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = hot ? '#ffffff' : 'rgba(10, 12, 16, 0.88)';
  ctx.fill();
  // (a pin of several is shared out between their colours)
  const shown = left.length ? left : pin.things, kinds = [...new Set(shown.map((t) => t.kind))];
  kinds.forEach((k, i) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r, -Math.PI / 2 + (i / kinds.length) * Math.PI * 2, -Math.PI / 2 + ((i + 1) / kinds.length) * Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = left.length ? KINDS[k].color : '#5b6270';
    ctx.fill();
  });
  ctx.fillStyle = left.length ? '#10131a' : '#e7e9ee';
  ctx.font = `800 ${left.length ? 11 : 9}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = !left.length ? '✓' : left.length > 1 ? String(left.length) : '';
  if (words) ctx.fillText(words, x, y + 0.5);
}

export function drawThings(ctx, pins, hot = null) {
  ctx.save();
  for (const p of pins) if (p !== hot) drawPin(ctx, p, false);
  if (hot) drawPin(ctx, hot, true);
  ctx.restore();
}

// the pin under (x, y), or null
export function pinAt(pins, x, y) {
  let best = null, d = R + 5;
  for (const p of pins || []) { const e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; best = p; } }
  return best;
}

// what a pin has, in a line: what's left there, or that it's all done
export function pinWords(pin) {
  const left = pin.things.filter((t) => !t.done).map((t) => t.name);
  if (!left.length) return `${pin.things.map((t) => t.name).join(', ')}: done`;
  return left.length > 3 ? `${left.slice(0, 3).join(', ')} and ${left.length - 3} more` : left.join(', ');
}
