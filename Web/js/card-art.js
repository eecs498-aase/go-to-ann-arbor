// js/card-art.js — the Witch of the Diag's cards, drawn on a canvas (witch.js). The tarot's faces are Pamela Colman
// Smith's own, from the deck's first printing (1909, public domain in the US: the "Roses & Lilies" scans on Wikimedia
// Commons, in assets/tarot/, each named by its card's id), framed in gold on deep purple; until a scan has come, and
// for XXII The Wolverine, which is in no deck, the card is drawn in code instead. Drawn in code too: gold line work on
// deep purple for the Tree Town Oracle, and for her grandmother's Lotería cards the bright inks of a market-stall
// Lotería, cream paper, a coloured frame, the number in the corner and the name along the foot.

const W = 120, H = 200;
const GOLD = '#e7c36f', GOLD_DIM = 'rgba(231,195,111,0.45)';
const PAPER = '#f3e6c8', INK = '#1b1410';
const FRAMES = ['#d6246e', '#1aa6b7', '#f28c28', '#2a9d4b', '#7b3fb5'];

// a small seeded random, so a card's speckle of stars is the same each time it's drawn
function seeded(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
}

function canvas(w = W, h = H) {
  const c = document.createElement('canvas');
  const k = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1));
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext('2d');
  ctx.scale(k, k);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  return { c, ctx };
}

// ---------------------------------------------------------------------------------------------------------------------
// paths
// ---------------------------------------------------------------------------------------------------------------------
function starPath(ctx, cx, cy, r, points = 5, inner = 0.45, turn = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i * Math.PI) / points, rr = i % 2 ? r * inner : r;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}
function heartPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.55);
  ctx.bezierCurveTo(cx - s * 0.9, cy - s * 0.05, cx - s * 0.5, cy - s * 0.75, cx, cy - s * 0.3);
  ctx.bezierCurveTo(cx + s * 0.5, cy - s * 0.75, cx + s * 0.9, cy - s * 0.05, cx, cy + s * 0.55);
  ctx.closePath();
}
function bellPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.6, cy + s * 0.45);
  ctx.quadraticCurveTo(cx - s * 0.45, cy + s * 0.3, cx - s * 0.4, cy - s * 0.1);
  ctx.quadraticCurveTo(cx - s * 0.38, cy - s * 0.6, cx, cy - s * 0.6);
  ctx.quadraticCurveTo(cx + s * 0.38, cy - s * 0.6, cx + s * 0.4, cy - s * 0.1);
  ctx.quadraticCurveTo(cx + s * 0.45, cy + s * 0.3, cx + s * 0.6, cy + s * 0.45);
  ctx.closePath();
}
function crescentPath(ctx, cx, cy, r, bite = 0.62) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.35, Math.PI * 1.65, false);
  ctx.arc(cx + r * 0.42, cy - r * 0.05, r * bite * 1.25, Math.PI * 1.45, Math.PI * 0.55, true);
  ctx.closePath();
}
function skullPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.32, cy + s * 0.28);
  ctx.bezierCurveTo(cx - s * 0.62, cy + s * 0.1, cx - s * 0.62, cy - s * 0.62, cx, cy - s * 0.62);
  ctx.bezierCurveTo(cx + s * 0.62, cy - s * 0.62, cx + s * 0.62, cy + s * 0.1, cx + s * 0.32, cy + s * 0.28);
  ctx.lineTo(cx + s * 0.28, cy + s * 0.52);
  ctx.lineTo(cx - s * 0.28, cy + s * 0.52);
  ctx.closePath();
}
function skullFace(ctx, cx, cy, s, ink) {
  ctx.save();
  ctx.fillStyle = ink;
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * s * 0.22, cy - s * 0.12, s * 0.14, s * 0.16, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.04); ctx.lineTo(cx - s * 0.07, cy + s * 0.18); ctx.lineTo(cx + s * 0.07, cy + s * 0.18); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(0.8, s * 0.03);
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(cx + i * s * 0.1, cy + s * 0.3); ctx.lineTo(cx + i * s * 0.1, cy + s * 0.5); ctx.stroke(); }
  ctx.restore();
}
function crownPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.6, cy + s * 0.35);
  ctx.lineTo(cx - s * 0.65, cy - s * 0.35);
  ctx.lineTo(cx - s * 0.3, cy);
  ctx.lineTo(cx, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.3, cy);
  ctx.lineTo(cx + s * 0.65, cy - s * 0.35);
  ctx.lineTo(cx + s * 0.6, cy + s * 0.35);
  ctx.closePath();
}
function sunFace(ctx, cx, cy, r, rays, ink) {
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2, r0 = r * 1.15, r1 = r * (i % 2 ? 1.5 : 1.75);
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.save(); ctx.fillStyle = ink;
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + side * r * 0.35, cy - r * 0.15, r * 0.09, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy + r * 0.05, r * 0.45, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
}
const BLOCK_M = [
  [0, 0], [0.38, 0], [0.38, 0.16], [0.31, 0.16], [0.31, 0.52], [0.5, 0.25], [0.69, 0.52], [0.69, 0.16], [0.62, 0.16],
  [0.62, 0], [1, 0], [1, 0.16], [0.92, 0.16], [0.92, 0.84], [1, 0.84], [1, 1], [0.72, 1], [0.5, 0.68], [0.28, 1],
  [0, 1], [0, 0.84], [0.08, 0.84], [0.08, 0.16], [0, 0.16]
];
function blockMPath(ctx, cx, cy, w) {
  const h = w * 0.75;
  ctx.beginPath();
  BLOCK_M.forEach(([u, v], i) => ctx[i ? 'lineTo' : 'moveTo'](cx + (u - 0.5) * w, cy + (0.5 - v) * h));
  ctx.closePath();
}

// ---------------------------------------------------------------------------------------------------------------------
// the suits' signs, in gold line
// ---------------------------------------------------------------------------------------------------------------------
function suitSign(ctx, motif, cx, cy, s) {
  switch (motif) {
    case 'cup':
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.5, cy - s * 0.5);
      ctx.quadraticCurveTo(cx - s * 0.5, cy + s * 0.1, cx, cy + s * 0.15);
      ctx.quadraticCurveTo(cx + s * 0.5, cy + s * 0.1, cx + s * 0.5, cy - s * 0.5);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.15); ctx.lineTo(cx, cy + s * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.55, s * 0.3, s * 0.08, 0, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'wand':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.2, cy + s * 0.7); ctx.lineTo(cx + s * 0.2, cy - s * 0.7); ctx.stroke();
      for (const t of [-0.35, 0.05, 0.4]) {
        const x = cx + (t / 0.7) * 0.2 * s, y = cy - t * s;
        ctx.beginPath(); ctx.ellipse(x - s * 0.14, y, s * 0.1, s * 0.04, -0.6, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(x + s * 0.14, y - s * 0.08, s * 0.1, s * 0.04, 0.6, 0, Math.PI * 2); ctx.stroke();
      }
      break;
    case 'sword':
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.8); ctx.lineTo(cx + s * 0.07, cy - s * 0.65); ctx.lineTo(cx + s * 0.07, cy + s * 0.3);
      ctx.lineTo(cx - s * 0.07, cy + s * 0.3); ctx.lineTo(cx - s * 0.07, cy - s * 0.65); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy + s * 0.32); ctx.lineTo(cx + s * 0.3, cy + s * 0.32); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.32); ctx.lineTo(cx, cy + s * 0.58); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.64, s * 0.06, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'pentacle': {
      const r = s * 0.5;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 5; i++) {
        const a = -Math.PI / 2 + ((i * 2) % 5) * (Math.PI * 2 / 5);
        ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88);
      }
      ctx.stroke();
      break;
    }
  }
}

// where a Minor's pips go: up to three in a column, more in two columns with the odd one in the middle
function pipPlaces(n) {
  if (n <= 3) return Array.from({ length: n }, (_, i) => [0, (i - (n - 1) / 2) * 34]);
  const rows = Math.floor(n / 2), out = [];
  for (let i = 0; i < rows; i++) {
    const y = (i - (rows - 1) / 2) * (rows > 3 ? 24 : 30);
    out.push([-20, y], [20, y]);
  }
  if (n % 2) out.push([0, 0]);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// the Majors' and the oracle's pictures, in gold line
// ---------------------------------------------------------------------------------------------------------------------
function motif(ctx, name, cx, cy, s) {
  switch (name) {
    case 'rose':
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * s * 0.28, cy - s * 0.2 + Math.sin(a) * s * 0.28, s * 0.24, 0, Math.PI * 2); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.2, s * 0.12, 0, Math.PI * 1.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.15); ctx.quadraticCurveTo(cx - s * 0.1, cy + s * 0.5, cx, cy + s * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx + s * 0.15, cy + s * 0.5, s * 0.14, s * 0.06, -0.5, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'infinity': {
      ctx.beginPath();
      for (let t = 0; t <= Math.PI * 2 + 0.01; t += 0.05) {
        const d = 1 + Math.sin(t) ** 2, x = cx + (s * 0.75 * Math.cos(t)) / d, y = cy - s * 0.35 + (s * 0.75 * Math.sin(t) * Math.cos(t)) / d;
        ctx[t ? 'lineTo' : 'moveTo'](x, y);
      }
      ctx.stroke();
      suitSign(ctx, 'wand', cx, cy + s * 0.45, s * 0.6);
      break;
    }
    case 'pillars':
      for (const side of [-1, 1]) {
        const x = cx + side * s * 0.55;
        ctx.strokeRect(x - s * 0.13, cy - s * 0.75, s * 0.26, s * 1.45);
        ctx.font = `${s * 0.25}px Georgia, serif`; ctx.textAlign = 'center'; ctx.fillStyle = GOLD;
        ctx.fillText(side < 0 ? 'B' : 'J', x, cy - s * 0.4);
      }
      crescentPath(ctx, cx, cy + s * 0.15, s * 0.28); ctx.stroke();
      break;
    case 'venus':
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.3, s * 0.4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.1); ctx.lineTo(cx, cy + s * 0.8); ctx.moveTo(cx - s * 0.25, cy + s * 0.45); ctx.lineTo(cx + s * 0.25, cy + s * 0.45); ctx.stroke();
      break;
    case 'ankh':
      ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.45, s * 0.22, s * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.5, cy - s * 0.08); ctx.lineTo(cx + s * 0.5, cy - s * 0.08); ctx.moveTo(cx, cy - s * 0.13); ctx.lineTo(cx, cy + s * 0.85); ctx.stroke();
      break;
    case 'keys':
      for (const side of [-1, 1]) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(side * 0.6);
        ctx.beginPath(); ctx.arc(0, -s * 0.6, s * 0.16, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -s * 0.44); ctx.lineTo(0, s * 0.7); ctx.moveTo(0, s * 0.5); ctx.lineTo(s * 0.18, s * 0.5); ctx.moveTo(0, s * 0.65); ctx.lineTo(s * 0.14, s * 0.65); ctx.stroke();
        ctx.restore();
      }
      break;
    case 'heart':
      heartPath(ctx, cx, cy, s * 0.9); ctx.stroke();
      heartPath(ctx, cx, cy - s * 0.02, s * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.8, cy + s * 0.4); ctx.lineTo(cx + s * 0.8, cy - s * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + s * 0.8, cy - s * 0.4); ctx.lineTo(cx + s * 0.6, cy - s * 0.38); ctx.moveTo(cx + s * 0.8, cy - s * 0.4); ctx.lineTo(cx + s * 0.74, cy - s * 0.22); ctx.stroke();
      break;
    case 'wings':
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.22, 0, Math.PI * 2); ctx.stroke();
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(cx + side * s * 0.25, cy - s * 0.05 + i * s * 0.07);
        ctx.quadraticCurveTo(cx + side * s * (0.5 + i * 0.05), cy - s * (0.35 - i * 0.12), cx + side * s * (0.95 - i * 0.12), cy - s * (0.3 - i * 0.18));
        ctx.stroke();
      }
      starPath(ctx, cx, cy - s * 0.7, s * 0.14, 8, 0.4); ctx.stroke();
      break;
    case 'paw':
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.2, s * 0.38, s * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
      [[-0.45, -0.25], [-0.17, -0.5], [0.17, -0.5], [0.45, -0.25]].forEach(([u, v]) => { ctx.beginPath(); ctx.ellipse(cx + u * s, cy + v * s, s * 0.13, s * 0.17, u * 0.6, 0, Math.PI * 2); ctx.stroke(); });
      break;
    case 'lantern':
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.6, s * 0.15, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy - s * 0.45); ctx.lineTo(cx + s * 0.3, cy - s * 0.45); ctx.lineTo(cx + s * 0.4, cy + s * 0.45);
      ctx.lineTo(cx - s * 0.4, cy + s * 0.45); ctx.closePath(); ctx.stroke();
      starPath(ctx, cx, cy, s * 0.22, 6, 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.45, cy + s * 0.55); ctx.lineTo(cx + s * 0.45, cy + s * 0.55); ctx.stroke();
      break;
    case 'wheel':
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.7, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.12, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * s * 0.12, cy + Math.sin(a) * s * 0.12); ctx.lineTo(cx + Math.cos(a) * s * 0.5, cy + Math.sin(a) * s * 0.5); ctx.stroke(); }
      ctx.font = `${s * 0.16}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = GOLD;
      ['T', 'A', 'R', 'O'].forEach((l, i) => { const a = -Math.PI / 2 + i * Math.PI / 2; ctx.fillText(l, cx + Math.cos(a) * s * 0.6, cy + Math.sin(a) * s * 0.6); });
      ctx.textBaseline = 'alphabetic';
      break;
    case 'scales':
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.75); ctx.lineTo(cx, cy + s * 0.7); ctx.moveTo(cx - s * 0.35, cy + s * 0.7); ctx.lineTo(cx + s * 0.35, cy + s * 0.7);
      ctx.moveTo(cx - s * 0.7, cy - s * 0.5); ctx.lineTo(cx + s * 0.7, cy - s * 0.5); ctx.stroke();
      for (const side of [-1, 1]) {
        const x = cx + side * s * 0.6;
        ctx.beginPath(); ctx.moveTo(x, cy - s * 0.5); ctx.lineTo(x - s * 0.22, cy); ctx.moveTo(x, cy - s * 0.5); ctx.lineTo(x + s * 0.22, cy); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, cy, s * 0.22, 0, Math.PI); ctx.stroke();
      }
      break;
    case 'halo':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.5, cy - s * 0.75); ctx.lineTo(cx + s * 0.5, cy - s * 0.75); ctx.moveTo(cx, cy - s * 0.75); ctx.lineTo(cx, cy + s * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.4); ctx.lineTo(cx + s * 0.22, cy - s * 0.15); ctx.lineTo(cx, cy + 0.0); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.38, s * 0.16, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * s * 0.24, cy + s * 0.38 + Math.sin(a) * s * 0.24); ctx.lineTo(cx + Math.cos(a) * s * 0.36, cy + s * 0.38 + Math.sin(a) * s * 0.36); ctx.stroke(); }
      break;
    case 'skull':
      skullPath(ctx, cx, cy, s * 1.2); ctx.stroke();
      skullFace(ctx, cx, cy, s * 1.2, GOLD);
      break;
    case 'pour':
      for (const side of [-1, 1]) { ctx.save(); ctx.translate(cx + side * s * 0.5, cy + (side < 0 ? -s * 0.35 : s * 0.35)); ctx.rotate(side * -0.5); suitSign(ctx, 'cup', 0, 0, s * 0.55); ctx.restore(); }
      ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy - s * 0.55); ctx.quadraticCurveTo(cx + s * 0.1, cy - s * 0.4, cx + s * 0.35, cy + s * 0.05); ctx.stroke(); ctx.setLineDash([]);
      break;
    case 'devil':
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 5; i++) { const a = Math.PI / 2 + ((i * 2) % 5) * (Math.PI * 2 / 5); ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * s * 0.55, cy + Math.sin(a) * s * 0.55); }
      ctx.stroke();
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + side * s * 0.3, cy - s * 0.55); ctx.quadraticCurveTo(cx + side * s * 0.55, cy - s * 0.8, cx + side * s * 0.4, cy - s * 0.98); ctx.stroke(); }
      break;
    case 'tower':
      ctx.strokeRect(cx - s * 0.25, cy - s * 0.45, s * 0.5, s * 1.25);
      ctx.beginPath(); ctx.moveTo(cx - s * 0.32, cy - s * 0.45); ctx.lineTo(cx - s * 0.32, cy - s * 0.62); ctx.lineTo(cx - s * 0.18, cy - s * 0.62); ctx.lineTo(cx - s * 0.18, cy - s * 0.52);
      ctx.lineTo(cx - s * 0.05, cy - s * 0.52); ctx.lineTo(cx - s * 0.05, cy - s * 0.66); ctx.moveTo(cx + s * 0.12, cy - s * 0.7); ctx.lineTo(cx + s * 0.32, cy - s * 0.6); ctx.lineTo(cx + s * 0.32, cy - s * 0.45); ctx.stroke();
      ctx.strokeRect(cx - s * 0.08, cy - s * 0.2, s * 0.16, s * 0.22);
      ctx.beginPath(); ctx.moveTo(cx + s * 0.85, cy - s * 0.95); ctx.lineTo(cx + s * 0.45, cy - s * 0.65); ctx.lineTo(cx + s * 0.62, cy - s * 0.6); ctx.lineTo(cx + s * 0.2, cy - s * 0.4); ctx.stroke();
      for (const [u, v] of [[-0.6, -0.1], [0.55, 0.1], [-0.5, 0.4]]) { ctx.beginPath(); ctx.moveTo(cx + u * s, cy + v * s); ctx.lineTo(cx + u * s * 1.2, cy + v * s + s * 0.18); ctx.stroke(); }
      break;
    case 'star': {
      starPath(ctx, cx, cy - s * 0.1, s * 0.55, 8, 0.38); ctx.stroke();
      const r = seeded(name);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; starPath(ctx, cx + Math.cos(a) * s * 0.85, cy - s * 0.1 + Math.sin(a) * s * 0.85, s * (0.08 + r() * 0.05), 8, 0.4); ctx.stroke(); }
      break;
    }
    case 'moon':
      crescentPath(ctx, cx - s * 0.1, cy - s * 0.3, s * 0.5); ctx.stroke();
      for (let i = 0; i < 5; i++) { const x = cx + (i - 2) * s * 0.18, y = cy + s * 0.4 + (i % 2) * s * 0.12; ctx.beginPath(); ctx.moveTo(x, y - s * 0.08); ctx.quadraticCurveTo(x + s * 0.05, y, x, y + s * 0.04); ctx.quadraticCurveTo(x - s * 0.05, y, x, y - s * 0.08); ctx.stroke(); }
      break;
    case 'sun':
      sunFace(ctx, cx, cy, s * 0.4, 16, GOLD);
      break;
    case 'trumpet':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.75, cy + s * 0.5); ctx.lineTo(cx + s * 0.35, cy - s * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + s * 0.3, cy - s * 0.35); ctx.lineTo(cx + s * 0.75, cy - s * 0.55); ctx.lineTo(cx + s * 0.5, cy - s * 0.85); ctx.closePath(); ctx.stroke();
      ctx.strokeRect(cx - s * 0.35, cy + s * 0.05, s * 0.35, s * 0.3);
      ctx.beginPath(); ctx.moveTo(cx - s * 0.175, cy + s * 0.08); ctx.lineTo(cx - s * 0.175, cy + s * 0.32); ctx.moveTo(cx - s * 0.32, cy + s * 0.2); ctx.lineTo(cx - s * 0.03, cy + s * 0.2); ctx.stroke();
      break;
    case 'wreath':
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, x = cx + Math.cos(a) * s * 0.5, y = cy + Math.sin(a) * s * 0.78;
        ctx.beginPath(); ctx.ellipse(x, y, s * 0.1, s * 0.04, a + Math.PI / 2 + 0.5, 0, Math.PI * 2); ctx.stroke();
      }
      for (const v of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx - s * 0.12, cy + v * s * 0.7); ctx.lineTo(cx + s * 0.12, cy + v * s * 0.86); ctx.moveTo(cx + s * 0.12, cy + v * s * 0.7); ctx.lineTo(cx - s * 0.12, cy + v * s * 0.86); ctx.stroke(); }
      starPath(ctx, cx, cy, s * 0.18, 5, 0.45); ctx.stroke();
      break;
    case 'claw':
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx + i * s * 0.25 - s * 0.25, cy - s * 0.85); ctx.quadraticCurveTo(cx + i * s * 0.25, cy - s * 0.4, cx + i * s * 0.25 + s * 0.2, cy - s * 0.1); ctx.stroke(); }
      ctx.save(); ctx.fillStyle = '#ffcb05'; blockMPath(ctx, cx, cy + s * 0.45, s * 0.9); ctx.fill(); ctx.restore();
      break;
    // the Tree Town Oracle
    case 'rock': {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.75, cy + s * 0.45);
      ctx.bezierCurveTo(cx - s * 0.9, cy - s * 0.1, cx - s * 0.5, cy - s * 0.6, cx - s * 0.05, cy - s * 0.55);
      ctx.bezierCurveTo(cx + s * 0.5, cy - s * 0.7, cx + s * 0.95, cy - s * 0.1, cx + s * 0.78, cy + s * 0.45);
      ctx.closePath();
      ctx.clip();
      ['#e0457b', '#3aa6dd', '#ffcb05', '#5ec46a', '#9b5de5', '#ff8c42'].forEach((c, i) => { ctx.fillStyle = c; ctx.globalAlpha = 0.75; ctx.fillRect(cx - s, cy - s * 0.7 + i * s * 0.22, s * 2, s * 0.24); });
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.75, cy + s * 0.45);
      ctx.bezierCurveTo(cx - s * 0.9, cy - s * 0.1, cx - s * 0.5, cy - s * 0.6, cx - s * 0.05, cy - s * 0.55);
      ctx.bezierCurveTo(cx + s * 0.5, cy - s * 0.7, cx + s * 0.95, cy - s * 0.1, cx + s * 0.78, cy + s * 0.45);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.95, cy + s * 0.45); ctx.lineTo(cx + s * 0.95, cy + s * 0.45); ctx.stroke();
      break;
    }
    case 'door':
    case 'fae':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy + s * 0.55); ctx.lineTo(cx - s * 0.3, cy - s * 0.1); ctx.arc(cx, cy - s * 0.1, s * 0.3, Math.PI, 0); ctx.lineTo(cx + s * 0.3, cy + s * 0.55); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + s * 0.17, cy + s * 0.18, s * 0.04, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.5, cy + s * 0.55); ctx.lineTo(cx + s * 0.5, cy + s * 0.55); ctx.moveTo(cx - s * 0.42, cy + s * 0.65); ctx.lineTo(cx + s * 0.42, cy + s * 0.65); ctx.stroke();
      for (const [u, v, k] of [[-0.65, -0.55, 0.1], [0.6, -0.7, 0.08], [0.7, 0.05, 0.06], [-0.7, 0.15, 0.07]]) { starPath(ctx, cx + u * s, cy + v * s, s * k, 4, 0.35); ctx.stroke(); }
      if (name === 'fae') for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * s * 0.55, cy - s * 0.25, s * 0.2, s * 0.38, side * 0.5, 0, Math.PI * 2); ctx.stroke(); }
      break;
    case 'acorn':
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.75); ctx.bezierCurveTo(cx - s * 0.45, cy + s * 0.5, cx - s * 0.4, cy, cx - s * 0.38, cy - s * 0.05); ctx.lineTo(cx + s * 0.38, cy - s * 0.05);
      ctx.bezierCurveTo(cx + s * 0.4, cy, cx + s * 0.45, cy + s * 0.5, cx, cy + s * 0.75); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.12, s * 0.46, s * 0.22, 0, Math.PI, 0); ctx.closePath(); ctx.stroke();
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(cx + i * s * 0.12, cy - s * 0.05); ctx.lineTo(cx + i * s * 0.12 + s * 0.08, cy - s * 0.3); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.34); ctx.quadraticCurveTo(cx + s * 0.05, cy - s * 0.5, cx + s * 0.15, cy - s * 0.55); ctx.stroke();
      ctx.beginPath(); for (let t = 0; t < 12; t += 0.2) { const r = s * (0.02 + t * 0.022), x = cx - s * 0.55 + Math.cos(t) * r, y = cy - s * 0.55 + Math.sin(t) * r; ctx[t ? 'lineTo' : 'moveTo'](x, y); } ctx.stroke();
      break;
    case 'bell':
      bellPath(ctx, cx, cy, s * 1.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.62, s * 0.1, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.72, s * 0.08, 0, Math.PI * 2); ctx.stroke();
      for (const side of [-1, 1]) for (const k of [0.85, 1.05]) { ctx.beginPath(); ctx.arc(cx, cy, s * k, side < 0 ? Math.PI * 0.9 : -Math.PI * 0.1, side < 0 ? Math.PI * 1.1 : Math.PI * 0.1); ctx.stroke(); }
      break;
    case 'river':
      for (let row = 0; row < 4; row++) {
        ctx.beginPath();
        for (let x = -0.85; x <= 0.85; x += 0.05) { const y = cy - s * 0.45 + row * s * 0.3 + Math.sin(x * 7 + row) * s * 0.07; ctx[x === -0.85 ? 'moveTo' : 'lineTo'](cx + x * s, y); }
        ctx.stroke();
      }
      break;
    case 'stadium':
      ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.85, s * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.62, s * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeRect(cx - s * 0.38, cy - s * 0.2, s * 0.76, s * 0.4);
      ctx.save(); ctx.fillStyle = '#ffcb05'; blockMPath(ctx, cx, cy, s * 0.3); ctx.fill(); ctx.restore();
      break;
    case 'blockm':
      blockMPath(ctx, cx, cy, s * 1.5); ctx.stroke();
      blockMPath(ctx, cx, cy, s * 1.3); ctx.stroke();
      break;
    case 'peony':
      for (let ring = 3; ring >= 1; ring--) for (let i = 0; i < ring * 4 + 2; i++) {
        const a = (i / (ring * 4 + 2)) * Math.PI * 2 + ring, r = ring * s * 0.18;
        ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * r, cy - s * 0.1 + Math.sin(a) * r, s * 0.13, s * 0.08, a, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.45); ctx.lineTo(cx, cy + s * 0.9); ctx.stroke();
      break;
    case 'spray': {
      ctx.strokeRect(cx - s * 0.2, cy - s * 0.2, s * 0.4, s * 0.9);
      ctx.strokeRect(cx - s * 0.08, cy - s * 0.35, s * 0.16, s * 0.15);
      const r = seeded('spray');
      ctx.save(); ctx.fillStyle = GOLD;
      for (let i = 0; i < 40; i++) { const a = -2.6 + r() * 1.2, d = s * (0.15 + r() * 0.6); ctx.globalAlpha = 0.4 + r() * 0.6; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy - s * 0.32 + Math.sin(a) * d, 0.8 + r() * 1.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      for (const x of [-0.7, -0.5]) { ctx.beginPath(); ctx.moveTo(cx + x * s, cy - s * 0.3); ctx.lineTo(cx + x * s, cy + s * 0.2); ctx.stroke(); }
      break;
    }
    case 'cascade':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.85, cy - s * 0.6);
      for (let i = 0; i < 4; i++) { ctx.lineTo(cx - s * 0.85 + (i + 1) * s * 0.42, cy - s * 0.6 + i * s * 0.35); ctx.lineTo(cx - s * 0.85 + (i + 1) * s * 0.42, cy - s * 0.6 + (i + 1) * s * 0.35); }
      ctx.stroke();
      for (let i = 0; i < 4; i++) { ctx.beginPath(); const x = cx - s * 0.65 + i * s * 0.42, y = cy - s * 0.7 + i * s * 0.35; ctx.moveTo(x - s * 0.15, y); ctx.quadraticCurveTo(x, y - s * 0.1, x + s * 0.15, y); ctx.stroke(); }
      break;
    case 'midnight':
      crescentPath(ctx, cx + s * 0.35, cy - s * 0.55, s * 0.25); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy + s * 0.75); ctx.lineTo(cx - s * 0.3, cy - s * 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.45, cy - s * 0.4); ctx.lineTo(cx - s * 0.15, cy - s * 0.4); ctx.lineTo(cx - s * 0.2, cy - s * 0.7); ctx.lineTo(cx - s * 0.4, cy - s * 0.7); ctx.closePath(); ctx.stroke();
      ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(cx - s * 0.3, cy - s * 0.55, s * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      blockMPath(ctx, cx + s * 0.35, cy + s * 0.55, s * 0.5); ctx.stroke();
      break;
    case 'basket':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.65, cy); ctx.lineTo(cx + s * 0.65, cy); ctx.lineTo(cx + s * 0.45, cy + s * 0.6); ctx.lineTo(cx - s * 0.45, cy + s * 0.6); ctx.closePath(); ctx.stroke();
      for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx - s * (0.65 - i * 0.07), cy + i * s * 0.2); ctx.lineTo(cx + s * (0.65 - i * 0.07), cy + i * s * 0.2); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.55, Math.PI, 0); ctx.stroke();
      for (const [u, k] of [[-0.3, 0.17], [0.05, 0.2], [0.35, 0.15]]) { ctx.beginPath(); ctx.arc(cx + u * s, cy - k * s, k * s, 0, Math.PI * 2); ctx.stroke(); }
      break;
    case 'tree':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.1, cy + s * 0.5); ctx.lineTo(cx - s * 0.08, cy - s * 0.1); ctx.moveTo(cx + s * 0.1, cy + s * 0.5); ctx.lineTo(cx + s * 0.08, cy - s * 0.1); ctx.stroke();
      for (const [u, v, k] of [[0, -0.55, 0.35], [-0.38, -0.3, 0.28], [0.38, -0.3, 0.28], [-0.2, -0.05, 0.22], [0.2, -0.05, 0.22]]) { ctx.beginPath(); ctx.arc(cx + u * s, cy + v * s, k * s, 0, Math.PI * 2); ctx.stroke(); }
      for (const u of [-0.6, -0.3, 0, 0.3, 0.6]) { ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.5); ctx.quadraticCurveTo(cx + u * s * 0.5, cy + s * 0.6, cx + u * s, cy + s * 0.85); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(cx - s * 0.9, cy + s * 0.5); ctx.lineTo(cx + s * 0.9, cy + s * 0.5); ctx.stroke();
      break;
    // the guidance decks (tarot-deck.js GUIDANCE_DECKS)
    case 'sprig':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.1, cy + s * 0.85); ctx.quadraticCurveTo(cx + s * 0.1, cy, cx, cy - s * 0.8); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const y = cy + s * 0.55 - i * s * 0.26, side = i % 2 ? 1 : -1;
        ctx.beginPath(); ctx.ellipse(cx + side * s * 0.2, y, s * 0.2, s * 0.08, side * -0.6, 0, Math.PI * 2); ctx.stroke();
      }
      break;
    case 'flower':
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * s * 0.3, cy - s * 0.25 + Math.sin(a) * s * 0.3, s * 0.2, s * 0.1, a, 0, Math.PI * 2); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.25, s * 0.12, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.15); ctx.quadraticCurveTo(cx - s * 0.1, cy + s * 0.5, cx, cy + s * 0.85); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx + s * 0.18, cy + s * 0.5, s * 0.16, s * 0.06, -0.5, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'jar':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy - s * 0.45); ctx.lineTo(cx - s * 0.42, cy - s * 0.3); ctx.lineTo(cx - s * 0.42, cy + s * 0.6);
      ctx.quadraticCurveTo(cx, cy + s * 0.75, cx + s * 0.42, cy + s * 0.6); ctx.lineTo(cx + s * 0.42, cy - s * 0.3); ctx.lineTo(cx + s * 0.3, cy - s * 0.45); ctx.stroke();
      ctx.strokeRect(cx - s * 0.34, cy - s * 0.6, s * 0.68, s * 0.15);
      ctx.strokeRect(cx - s * 0.25, cy, s * 0.5, s * 0.3);
      starPath(ctx, cx, cy + s * 0.15, s * 0.08, 4, 0.4); ctx.stroke();
      break;
    case 'cat':
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.15, s * 0.45, s * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.4, cy - s * 0.02); ctx.lineTo(cx - s * 0.36, cy - s * 0.5); ctx.lineTo(cx - s * 0.12, cy - s * 0.22);
      ctx.moveTo(cx + s * 0.4, cy - s * 0.02); ctx.lineTo(cx + s * 0.36, cy - s * 0.5); ctx.lineTo(cx + s * 0.12, cy - s * 0.22); ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(cx + side * s * 0.17, cy + s * 0.08, s * 0.08, s * 0.05, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + side * s * 0.17, cy + s * 0.04); ctx.lineTo(cx + side * s * 0.17, cy + s * 0.12); ctx.stroke();
        for (const dy of [-0.03, 0.04]) { ctx.beginPath(); ctx.moveTo(cx + side * s * 0.12, cy + s * (0.3 + dy)); ctx.lineTo(cx + side * s * 0.6, cy + s * (0.26 + dy * 2)); ctx.stroke(); }
      }
      ctx.beginPath(); ctx.moveTo(cx - s * 0.05, cy + s * 0.22); ctx.lineTo(cx + s * 0.05, cy + s * 0.22); ctx.lineTo(cx, cy + s * 0.28); ctx.closePath(); ctx.stroke();
      break;
    case 'root':
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.2); ctx.bezierCurveTo(cx - s * 0.55, cy - s * 0.1, cx - s * 0.45, cy + s * 0.55, cx, cy + s * 0.6);
      ctx.bezierCurveTo(cx + s * 0.45, cy + s * 0.55, cx + s * 0.55, cy - s * 0.1, cx, cy - s * 0.2); ctx.stroke();
      for (const u of [-0.15, 0, 0.15]) { ctx.beginPath(); ctx.moveTo(cx + u * s, cy - s * 0.15); ctx.quadraticCurveTo(cx + u * s * 2, cy - s * 0.55, cx + u * s * 1.5, cy - s * 0.85); ctx.stroke(); }
      for (const u of [-0.2, 0, 0.2]) { ctx.beginPath(); ctx.moveTo(cx + u * s, cy + s * 0.58); ctx.lineTo(cx + u * s * 1.4, cy + s * 0.85); ctx.stroke(); }
      break;
    case 'citrus':
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * s * 0.5, cy + Math.sin(a) * s * 0.5); ctx.stroke(); }
      break;
    case 'pod':
      ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.22, s * 0.75, 0.35, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.2, cy - s * 0.6); ctx.quadraticCurveTo(cx, cy, cx + s * 0.2, cy + s * 0.6); ctx.stroke();
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx + i * s * 0.05 + s * 0.02, cy + i * s * 0.16, s * 0.035, 0, Math.PI * 2); ctx.stroke(); }
      break;
    case 'fruit':
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.35);
      ctx.bezierCurveTo(cx - s * 0.35, cy - s * 0.6, cx - s * 0.8, cy - s * 0.2, cx - s * 0.55, cy + s * 0.35);
      ctx.bezierCurveTo(cx - s * 0.4, cy + s * 0.7, cx - s * 0.1, cy + s * 0.7, cx, cy + s * 0.6);
      ctx.bezierCurveTo(cx + s * 0.1, cy + s * 0.7, cx + s * 0.4, cy + s * 0.7, cx + s * 0.55, cy + s * 0.35);
      ctx.bezierCurveTo(cx + s * 0.8, cy - s * 0.2, cx + s * 0.35, cy - s * 0.6, cx, cy - s * 0.35); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.35); ctx.lineTo(cx + s * 0.05, cy - s * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx + s * 0.22, cy - s * 0.58, s * 0.16, s * 0.07, -0.4, 0, Math.PI * 2); ctx.stroke();
      starPath(ctx, cx, cy + s * 0.12, s * 0.16, 5, 0.45); ctx.stroke();
      break;
    case 'smoke':
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.45, s * 0.4, 0, Math.PI); ctx.closePath(); ctx.stroke();
      for (const u of [-0.15, 0.1]) {
        ctx.beginPath(); ctx.moveTo(cx + u * s, cy + s * 0.4);
        for (let k = 1; k <= 6; k++) ctx.quadraticCurveTo(cx + u * s + (k % 2 ? 0.25 : -0.25) * s, cy + s * (0.4 - k * 0.2 + 0.1), cx + u * s, cy + s * (0.4 - k * 0.2));
        ctx.stroke();
      }
      break;
    default: {
      const numeral = /^num:(.+)$/.exec(name);
      if (numeral) {
        // a numerology card: its number, large, inside a ring of small stars
        const text = Number(numeral[1]) >= 10000 ? Number(numeral[1]).toLocaleString('en-US') : numeral[1];
        ctx.save();
        ctx.fillStyle = GOLD; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        let px = s * 1.1;
        ctx.font = `${px}px Palatino, "Palatino Linotype", Georgia, serif`;
        while (ctx.measureText(text).width > s * 1.8 && px > 8) { px -= 1; ctx.font = `${px}px Palatino, "Palatino Linotype", Georgia, serif`; }
        ctx.fillText(text, cx, cy + s * 0.04);
        ctx.restore();
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; starPath(ctx, cx + Math.cos(a) * s * 0.95, cy + Math.sin(a) * s * 0.95, s * 0.06, 4, 0.4); ctx.stroke(); }
        break;
      }
      const phase = /^phase(\d)$/.exec(name);
      if (phase) {
        // a moon in its phase: lit on the right while it waxes, the dark part drawn faintly
        const k = Number(phase[1]) / 8, r = s * 0.55, lit = Math.cos(k * Math.PI * 2);
        ctx.save();
        ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = GOLD;
        if (Number(phase[1]) !== 0) {
          const right = k < 0.5;
          ctx.beginPath();
          ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, !right);
          ctx.ellipse(cx, cy, Math.abs(lit) * r, r, 0, Math.PI / 2, -Math.PI / 2, (lit > 0) === right);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        break;
      }
      starPath(ctx, cx, cy, s * 0.5, 7, 0.4); ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// the cards
// ---------------------------------------------------------------------------------------------------------------------
function fitText(ctx, text, x, y, maxW, size, font = 'Palatino, "Palatino Linotype", "Book Antiqua", Georgia, serif') {
  let px = size;
  ctx.font = `${px}px ${font}`;
  while (ctx.measureText(text).width > maxW && px > 6) { px -= 0.5; ctx.font = `${px}px ${font}`; }
  ctx.fillText(text, x, y);
}

function purpleGround(ctx, id) {
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 8, W / 2, H * 0.45, H * 0.7);
  g.addColorStop(0, '#45196a'); g.addColorStop(0.6, '#250c3a'); g.addColorStop(1, '#10051a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = seeded(id);
  ctx.fillStyle = GOLD;
  for (let i = 0; i < 36; i++) { ctx.globalAlpha = 0.15 + r() * 0.45; ctx.beginPath(); ctx.arc(r() * W, r() * H, 0.4 + r() * 0.8, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4; ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.lineWidth = 0.6; ctx.strokeRect(9, 9, W - 18, H - 18);
  for (const [x, y] of [[9, 9], [W - 9, 9], [9, H - 9], [W - 9, H - 9]]) { starPath(ctx, x, y, 3.2, 4, 0.35); ctx.fillStyle = GOLD; ctx.fill(); }
}

// the 1909 scans, one image each, fetched the first time their card is shown
const scans = new Map();
function scanOf(id) {
  let im = scans.get(id);
  if (!im) {
    im = new Image();
    im.decoding = 'async';
    im.src = `assets/tarot/${id}.jpg`;
    scans.set(id, im);
  }
  return im;
}
// a scan laid on the card: as large as fits inside its border, a gold rule round it
function paintScan(ctx, card, im) {
  purpleGround(ctx, card.id);
  const maxW = W - 12, maxH = H - 12, k = Math.min(maxW / im.naturalWidth, maxH / im.naturalHeight);
  const w = im.naturalWidth * k, h = im.naturalHeight * k, x = (W - w) / 2, y = (H - h) / 2;
  ctx.drawImage(im, x, y, w, h);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.2; ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
}

// a tarot card's face: { id, major, numeral, name, motif, suit?, rank? }
function drawTarot(card) {
  const { c, ctx } = canvas();
  if (card.id !== 'M22') {
    const im = scanOf(card.id);
    const lay = () => { if (im.naturalWidth) paintScan(ctx, card, im); };
    if (im.complete && im.naturalWidth) { lay(); return c; }
    im.addEventListener('load', lay, { once: true });
  }
  purpleGround(ctx, card.id);
  ctx.fillStyle = GOLD; ctx.textAlign = 'center';
  if (card.major) fitText(ctx, card.numeral, W / 2, 26, 60, 13);
  else fitText(ctx, card.rank <= 10 ? (card.rank === 1 ? 'ACE' : String(card.rank)) : card.name.split(' ')[0].toUpperCase(), W / 2, 26, 80, 11);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5;
  if (card.major) motif(ctx, card.motif, W / 2, 98, 40);
  else if (card.rank === 1) { ctx.lineWidth = 1.8; suitSign(ctx, card.motif, W / 2, 98, 56); starPath(ctx, W / 2, 48, 5, 8, 0.4); ctx.stroke(); }
  else if (card.rank <= 10) for (const [x, y] of pipPlaces(card.rank)) suitSign(ctx, card.motif, W / 2 + x, 98 + y, card.rank <= 3 ? 26 : 20);
  else {
    // the court: the suit's sign under a crown, a coronet, a helm's plume or a page's star
    suitSign(ctx, card.motif, W / 2, 108, 40);
    if (card.rank === 14) { crownPath(ctx, W / 2, 58, 22); ctx.stroke(); }
    else if (card.rank === 13) { crownPath(ctx, W / 2, 60, 15); ctx.stroke(); ctx.beginPath(); ctx.arc(W / 2, 48, 2.5, 0, Math.PI * 2); ctx.stroke(); }
    else if (card.rank === 12) { ctx.beginPath(); ctx.moveTo(W / 2 - 14, 64); ctx.lineTo(W / 2, 48); ctx.lineTo(W / 2 + 14, 64); ctx.stroke(); ctx.beginPath(); ctx.moveTo(W / 2 - 14, 72); ctx.lineTo(W / 2, 56); ctx.lineTo(W / 2 + 14, 72); ctx.stroke(); }
    else { starPath(ctx, W / 2, 58, 9, 5, 0.45); ctx.stroke(); }
  }
  ctx.fillStyle = GOLD;
  fitText(ctx, card.name.toUpperCase(), W / 2, H - 20, W - 26, 9.5);
  return c;
}

// an oracle card's face: { id, name, motif }
function drawOracle(card) {
  const { c, ctx } = canvas();
  purpleGround(ctx, card.id);
  // the oracle's own mark: a crescent over a little tree, Tree Town's
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1;
  crescentPath(ctx, W / 2 - 2, 24, 6); ctx.stroke();
  ctx.lineWidth = 1.5;
  motif(ctx, card.motif, W / 2, 98, 40);
  ctx.fillStyle = GOLD; ctx.textAlign = 'center';
  fitText(ctx, card.name.toUpperCase(), W / 2, H - 28, W - 26, 9.5);
  ctx.globalAlpha = 0.7;
  fitText(ctx, card.secret ? '· secret ·' : card.deckName || 'Tree Town Oracle', W / 2, H - 16, W - 30, 7, 'Georgia, serif');
  ctx.globalAlpha = 1;
  return c;
}

// one of the abuela's Lotería cards: { id, n, name, motif }
function drawLoteria(card) {
  const { c, ctx } = canvas();
  const frame = FRAMES[card.n % FRAMES.length];
  ctx.fillStyle = frame; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PAPER; ctx.fillRect(6, 6, W - 12, H - 12);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.strokeRect(9, 9, W - 18, H - 18);
  // the picture's box, and the name's under it
  ctx.strokeRect(14, 26, W - 28, H - 62);
  ctx.fillStyle = INK; ctx.textAlign = 'left';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText(String(card.n), 14, 22);
  ctx.textAlign = 'center';
  fitText(ctx, card.name.toUpperCase(), W / 2, H - 18, W - 24, 12, '"Rockwell", "American Typewriter", Georgia, serif');
  ctx.save();
  ctx.beginPath(); ctx.rect(15, 27, W - 30, H - 64); ctx.clip();
  loteriaPicture(ctx, card.motif, W / 2, 93);
  ctx.restore();
  return c;
}

function loteriaPicture(ctx, name, cx, cy) {
  const s = 36;
  ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
  const fillStroke = (fill) => { ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
  switch (name) {
    case 'diablito':
      ctx.fillStyle = '#c0182b'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + side * s * 0.35, cy - s * 0.45); ctx.quadraticCurveTo(cx + side * s * 0.6, cy - s * 0.8, cx + side * s * 0.45, cy - s * 1.05); ctx.quadraticCurveTo(cx + side * s * 0.4, cy - s * 0.7, cx + side * s * 0.15, cy - s * 0.5); fillStroke('#f3e6c8'); }
      ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.1, s * 0.48, s * 0.55, 0, 0, Math.PI * 2); fillStroke('#e8323f');
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + side * s * 0.08, cy - s * 0.25); ctx.lineTo(cx + side * s * 0.32, cy - s * 0.3); ctx.lineTo(cx + side * s * 0.22, cy - s * 0.15); ctx.closePath(); fillStroke('#ffcb05'); }
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.05, s * 0.28, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.45); ctx.lineTo(cx, cy + s * 0.65); ctx.lineTo(cx + s * 0.08, cy + s * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + s * 0.7, cy + s * 1.3); ctx.lineTo(cx + s * 0.7, cy - s * 0.4); ctx.moveTo(cx + s * 0.55, cy - s * 0.55); ctx.lineTo(cx + s * 0.55, cy - s * 0.35); ctx.lineTo(cx + s * 0.85, cy - s * 0.35); ctx.lineTo(cx + s * 0.85, cy - s * 0.55); ctx.moveTo(cx + s * 0.7, cy - s * 0.35); ctx.lineTo(cx + s * 0.7, cy - s * 0.6); ctx.stroke();
      break;
    case 'escalera':
      ctx.fillStyle = '#9ad0e8'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      ctx.lineWidth = 3; ctx.strokeStyle = '#7a4a1f';
      ctx.beginPath(); ctx.moveTo(cx - s * 0.45, cy + s * 1.3); ctx.lineTo(cx - s * 0.25, cy - s * 1.3); ctx.moveTo(cx + s * 0.45, cy + s * 1.3); ctx.lineTo(cx + s * 0.25, cy - s * 1.3); ctx.stroke();
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 7; i++) { const y = cy + s * 1.1 - i * s * 0.36, k = 0.43 - i * 0.025; ctx.beginPath(); ctx.moveTo(cx - s * k, y); ctx.lineTo(cx + s * k, y); ctx.stroke(); }
      break;
    case 'botella':
      ctx.beginPath(); ctx.moveTo(cx - s * 0.12, cy - s * 1.2); ctx.lineTo(cx + s * 0.12, cy - s * 1.2); ctx.lineTo(cx + s * 0.12, cy - s * 0.5);
      ctx.quadraticCurveTo(cx + s * 0.42, cy - s * 0.4, cx + s * 0.42, cy - s * 0.1); ctx.lineTo(cx + s * 0.42, cy + s * 1.1); ctx.lineTo(cx - s * 0.42, cy + s * 1.1); ctx.lineTo(cx - s * 0.42, cy - s * 0.1);
      ctx.quadraticCurveTo(cx - s * 0.42, cy - s * 0.4, cx - s * 0.12, cy - s * 0.5); ctx.closePath(); fillStroke('#2f8a4e');
      ctx.fillStyle = '#f3e6c8'; ctx.fillRect(cx - s * 0.34, cy + s * 0.1, s * 0.68, s * 0.5); ctx.strokeRect(cx - s * 0.34, cy + s * 0.1, s * 0.68, s * 0.5);
      ctx.fillStyle = INK; ctx.font = 'bold 8px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('XXX', cx, cy + s * 0.42);
      ctx.fillStyle = '#c0182b'; ctx.fillRect(cx - s * 0.14, cy - s * 1.3, s * 0.28, s * 0.14);
      break;
    case 'muerte':
      ctx.fillStyle = '#2a2140'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      ctx.strokeStyle = '#c9b48a'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx + s * 0.6, cy + s * 1.3); ctx.lineTo(cx + s * 0.5, cy - s * 1.1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + s * 0.5, cy - s * 1.1); ctx.quadraticCurveTo(cx - s * 0.2, cy - s * 1.25, cx - s * 0.8, cy - s * 0.7); ctx.quadraticCurveTo(cx - s * 0.1, cy - s * 1.0, cx + s * 0.5, cy - s * 0.95); ctx.fillStyle = '#d8d8d8'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      skullPath(ctx, cx - s * 0.1, cy + s * 0.1, s * 1.0); fillStroke('#f8f4ea');
      skullFace(ctx, cx - s * 0.1, cy + s * 0.1, s * 1.0, INK);
      break;
    case 'luna':
      ctx.fillStyle = '#1d2f6f'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      ctx.fillStyle = '#ffffff';
      for (const [u, v] of [[-0.7, -1.1], [0.6, -0.9], [0.75, 0.8], [-0.6, 1.0], [0.1, 1.2]]) { starPath(ctx, cx + u * s, cy + v * s, 3, 5, 0.45); ctx.fill(); }
      crescentPath(ctx, cx - s * 0.1, cy, s * 0.8, 0.65); fillStroke('#ffd84a');
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx - s * 0.4, cy - s * 0.15, 2, 0, Math.PI * 2); ctx.fill();
      break;
    case 'corazon':
      heartPath(ctx, cx, cy, s * 1.5); fillStroke('#d0142c');
      ctx.strokeStyle = '#7c0a1a'; ctx.beginPath(); ctx.moveTo(cx - s * 0.25, cy - s * 0.4); ctx.quadraticCurveTo(cx - s * 0.1, cy, cx + s * 0.2, cy + s * 0.15); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(cx - s * 0.45, cy - s * 0.35, s * 0.12, s * 0.2, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK;
      break;
    case 'sandia':
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.2, s * 0.95, 0, Math.PI); ctx.closePath(); fillStroke('#2a8a3c');
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.2, s * 0.8, 0, Math.PI); ctx.closePath(); fillStroke('#f3f0d0');
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.2, s * 0.72, 0, Math.PI); ctx.closePath(); fillStroke('#ee3b4f');
      ctx.fillStyle = INK;
      for (const [u, v] of [[-0.4, 0.05], [-0.15, 0.25], [0.15, 0.25], [0.4, 0.05], [0, 0.0], [-0.25, -0.1], [0.25, -0.1]]) { ctx.beginPath(); ctx.ellipse(cx + u * s, cy + v * s, 2, 3.2, u, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'arana':
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.8;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.6); ctx.lineTo(cx + Math.cos(a) * s * 1.4, cy - s * 0.6 + Math.sin(a) * s * 1.4); ctx.stroke(); }
      for (const k of [0.4, 0.8, 1.2]) { ctx.beginPath(); ctx.arc(cx, cy - s * 0.6, s * k, 0, Math.PI * 2); ctx.stroke(); }
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 1.3); ctx.lineTo(cx, cy - s * 0.2); ctx.stroke();
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.1); ctx.quadraticCurveTo(cx + side * s * 0.5, cy - s * 0.3 + i * s * 0.25, cx + side * s * 0.85, cy + s * (0.1 + i * 0.3 - 0.2)); ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.25, s * 0.3, s * 0.38, 0, 0, Math.PI * 2); fillStroke('#151015');
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.15, s * 0.18, 0, Math.PI * 2); fillStroke('#151015');
      ctx.fillStyle = '#d0142c'; ctx.beginPath(); ctx.arc(cx, cy + s * 0.3, 3, 0, Math.PI * 2); ctx.fill();
      break;
    case 'estrella':
      ctx.fillStyle = '#4fb3d9'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      starPath(ctx, cx, cy, s * 0.95, 5, 0.45); fillStroke('#ffd21f');
      starPath(ctx, cx, cy, s * 0.5, 5, 0.45); ctx.fillStyle = '#f28c28'; ctx.fill();
      break;
    case 'nopal':
      ctx.fillStyle = '#f6d9a0'; ctx.fillRect(cx - s, cy + s * 0.9, s * 2, s);
      for (const [u, v, rx, ry, a] of [[0, 0.5, 0.38, 0.55, 0], [-0.45, -0.25, 0.3, 0.45, -0.5], [0.45, -0.3, 0.3, 0.45, 0.5], [0.05, -0.7, 0.26, 0.38, 0.1]]) {
        ctx.beginPath(); ctx.ellipse(cx + u * s, cy + v * s, rx * s, ry * s, a, 0, Math.PI * 2); fillStroke('#3c9a3f');
        ctx.fillStyle = '#f3e6c8';
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(cx + u * s + Math.cos(i * 2.1) * rx * s * 0.5, cy + v * s + Math.sin(i * 2.1) * ry * s * 0.5, 1, 0, Math.PI * 2); ctx.fill(); }
      }
      for (const [u, v] of [[-0.55, -0.72], [0.6, -0.78], [0.08, -1.12]]) { ctx.beginPath(); ctx.ellipse(cx + u * s, cy + v * s, s * 0.1, s * 0.13, 0, 0, Math.PI * 2); fillStroke('#d81b60'); }
      break;
    case 'rosa':
      ctx.strokeStyle = '#2a7a35'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.2); ctx.quadraticCurveTo(cx - s * 0.15, cy + s * 0.6, cx, cy + s * 1.3); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * s * 0.28, cy + s * 0.55, s * 0.26, s * 0.12, side * -0.5, 0, Math.PI * 2); fillStroke('#3c9a3f'); }
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.45, s * 0.6, 0, Math.PI * 2); fillStroke('#d0142c');
      ctx.strokeStyle = '#7c0a1a';
      ctx.beginPath(); for (let t = 0; t < 14; t += 0.2) { const r = s * (0.03 + t * 0.035), x = cx + Math.cos(t) * r, y = cy - s * 0.45 + Math.sin(t) * r; ctx[t ? 'lineTo' : 'moveTo'](x, y); } ctx.stroke();
      ctx.strokeStyle = INK;
      break;
    case 'calavera': {
      ctx.fillStyle = '#7b3fb5'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      skullPath(ctx, cx, cy, s * 1.6); fillStroke('#fbf6ee');
      // a sugar skull's flowers and rings
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * s * 0.35, cy - s * 0.19, s * 0.3, s * 0.32, 0, 0, Math.PI * 2); fillStroke(side < 0 ? '#1aa6b7' : '#f28c28'); }
      skullFace(ctx, cx, cy, s * 1.6, INK);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * s * 0.13, cy - s * 0.72 + Math.sin(a) * s * 0.13, s * 0.09, 0, Math.PI * 2); fillStroke('#d6246e'); }
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.72, s * 0.07, 0, Math.PI * 2); fillStroke('#ffd21f');
      break;
    }
    case 'campana':
      ctx.fillStyle = '#e9d6b0'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      ctx.beginPath(); ctx.moveTo(cx - s * 0.9, cy - s * 1.1); ctx.lineTo(cx + s * 0.9, cy - s * 1.1); ctx.lineWidth = 4; ctx.strokeStyle = '#7a4a1f'; ctx.stroke();
      ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
      bellPath(ctx, cx, cy - s * 0.1, s * 1.5); fillStroke('#e0a526');
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.85, s * 0.14, 0, Math.PI * 2); fillStroke('#8a5a10');
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 1.1); ctx.lineTo(cx, cy - s * 1.0); ctx.stroke();
      break;
    case 'sol':
      ctx.fillStyle = '#f9e27a'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      ctx.fillStyle = '#f28c28';
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a - 0.12) * s * 0.6, cy + Math.sin(a - 0.12) * s * 0.6); ctx.lineTo(cx + Math.cos(a) * s * (i % 2 ? 0.95 : 1.15), cy + Math.sin(a) * s * (i % 2 ? 0.95 : 1.15)); ctx.lineTo(cx + Math.cos(a + 0.12) * s * 0.6, cy + Math.sin(a + 0.12) * s * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.62, 0, Math.PI * 2); fillStroke('#ffc21a');
      ctx.fillStyle = INK; for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + side * s * 0.22, cy - s * 0.1, 2.4, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); ctx.arc(cx, cy + s * 0.05, s * 0.28, 0.3, Math.PI - 0.3); ctx.stroke();
      ctx.fillStyle = 'rgba(214,36,110,0.5)'; for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + side * s * 0.38, cy + s * 0.12, 4, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'corona':
      ctx.fillStyle = '#c0182b'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      crownPath(ctx, cx, cy, s * 1.4); fillStroke('#f2c230');
      ctx.fillStyle = '#f2c230'; ctx.fillRect(cx - s * 0.84, cy + s * 0.35, s * 1.68, s * 0.22); ctx.strokeRect(cx - s * 0.84, cy + s * 0.35, s * 1.68, s * 0.22);
      for (const [u, col] of [[-0.45, '#1aa6b7'], [0, '#2a9d4b'], [0.45, '#1aa6b7']]) { ctx.beginPath(); ctx.arc(cx + u * s, cy + s * 0.46, 3, 0, Math.PI * 2); fillStroke(col); }
      for (const u of [-0.91, 0, 0.91]) { ctx.beginPath(); ctx.arc(cx + u * s, cy + (u ? -0.55 : -0.75) * s, 3.2, 0, Math.PI * 2); fillStroke('#fbf6ee'); }
      break;
    case 'pescado':
      ctx.fillStyle = '#8fd3e8'; ctx.fillRect(cx - s, cy - s * 1.4, s * 2, s * 2.8);
      ctx.beginPath(); ctx.moveTo(cx - s * 0.85, cy); ctx.quadraticCurveTo(cx - s * 0.2, cy - s * 0.65, cx + s * 0.5, cy); ctx.lineTo(cx + s * 0.9, cy - s * 0.35); ctx.lineTo(cx + s * 0.9, cy + s * 0.35); ctx.lineTo(cx + s * 0.5, cy);
      ctx.quadraticCurveTo(cx - s * 0.2, cy + s * 0.65, cx - s * 0.85, cy); ctx.closePath(); fillStroke('#2c6fbf');
      ctx.fillStyle = '#fbf6ee'; ctx.beginPath(); ctx.arc(cx - s * 0.55, cy - s * 0.06, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx - s * 0.55, cy - s * 0.06, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx - s * 0.25, cy, s * 0.25, -1, 1); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; for (const [u, v, k] of [[-0.9, -0.6, 3], [-0.8, -0.95, 2.2], [-0.95, -1.2, 1.6]]) { ctx.beginPath(); ctx.arc(cx + u * s, cy + v * s, k, 0, Math.PI * 2); ctx.fill(); }
      break;

    // --- the SHPE edition's new and redrawn cards -------------------------------------------------------------------
    case 'sirena': {
      ground(ctx, cx, cy, s, '#4fa8c9');
      ctx.fillStyle = '#2f7fa3'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(cx - s * 1.2 + i * s * 0.8, cy + s * 1.5, s * 0.42, Math.PI, 0); ctx.fill(); }
      // her tail in the trans flag's stripes, curling to a fin
      ctx.save();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.28, cy - s * 0.05); ctx.lineTo(cx + s * 0.28, cy - s * 0.05);
      ctx.quadraticCurveTo(cx + s * 0.4, cy + s * 0.7, cx + s * 0.05, cy + s * 1.05); ctx.lineTo(cx + s * 0.55, cy + s * 1.35); ctx.lineTo(cx - s * 0.15, cy + s * 1.3);
      ctx.quadraticCurveTo(cx - s * 0.45, cy + s * 0.6, cx - s * 0.28, cy - s * 0.05); ctx.closePath();
      ctx.save(); ctx.clip();
      ['#5bcefa', '#f5a9b8', '#ffffff', '#f5a9b8', '#5bcefa'].forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(cx - s, cy - s * 0.05 + i * s * 0.3, s * 2, s * 0.3); });
      ctx.restore(); ctx.stroke(); ctx.restore();
      person(ctx, cx, cy - s * 0.15, s * 0.85, { top: '#f28c28', long: true, hair: '#5a2a14', noLegs: true, arms: [[-0.55, -0.9], [0.5, -0.1]] });
      break;
    }
    case 'valiente':
      ground(ctx, cx, cy, s, '#f9e27a');
      ctx.fillStyle = '#f28c28';
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.4); ctx.lineTo(cx + Math.cos(a - 0.13) * s * 2, cy - s * 0.4 + Math.sin(a - 0.13) * s * 2); ctx.lineTo(cx + Math.cos(a + 0.13) * s * 2, cy - s * 0.4 + Math.sin(a + 0.13) * s * 2); ctx.closePath(); ctx.fill(); }
      // a cape, and a fist up: no knife on this one
      ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy - s * 0.4); ctx.lineTo(cx + s * 0.3, cy - s * 0.4); ctx.lineTo(cx + s * 0.75, cy + s * 1.15); ctx.lineTo(cx - s * 0.75, cy + s * 1.15); ctx.closePath(); fillStroke('#7b3fb5');
      person(ctx, cx, cy + s * 0.05, s, { top: '#1aa6b7', bottom: '#1d2f6f', skin: '#8d5a3b', arms: [[-0.6, -1.25], [0.45, 0.1]] });
      break;
    case 'bandera': {
      ground(ctx, cx, cy, s, '#cfe8f2');
      ctx.lineWidth = 3; ctx.strokeStyle = '#7a4a1f'; ctx.beginPath(); ctx.moveTo(cx - s * 0.85, cy + s * 1.6); ctx.lineTo(cx - s * 0.85, cy - s * 1.2); ctx.stroke();
      ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
      const band = (i, col) => { ctx.beginPath(); const x0 = cx - s * 0.85 + i * s * 0.6; ctx.moveTo(x0, cy - s * 1.1 + Math.sin(i) * 3); ctx.quadraticCurveTo(x0 + s * 0.3, cy - s * 1.25, x0 + s * 0.6, cy - s * 1.1 + Math.sin(i + 1) * 3); ctx.lineTo(x0 + s * 0.6, cy - s * 0.05 + Math.sin(i + 1) * 3); ctx.quadraticCurveTo(x0 + s * 0.3, cy - s * 0.2, x0, cy - s * 0.05 + Math.sin(i) * 3); ctx.closePath(); fillStroke(col); };
      band(0, '#1f7a3a'); band(1, '#fbf6ee'); band(2, '#c8102e');
      ctx.beginPath(); ctx.ellipse(cx + s * 0.05, cy - s * 0.6, s * 0.16, s * 0.18, 0, 0, Math.PI * 2); fillStroke('#8a5a2a'); // the eagle on the nopal, as a seal
      ctx.fillStyle = '#3c9a3f'; ctx.fillRect(cx - s * 0.05, cy - s * 0.45, s * 0.2, s * 0.07);
      break;
    }
    case 'borracho':
      ground(ctx, cx, cy, s, '#e9c98f');
      person(ctx, cx, cy + s * 0.05, s, { top: '#fbf6ee', bottom: '#5a3a22', skin: '#b9794a', lean: 0.18, hat: '#d9b45a', blush: true,
        arms: [[-0.55, 0.05], [0.6, -0.55]], prop: (c, hand) => { bottle(c, hand[0], hand[1] - s * 0.25, s * 0.5, '#2f8a4e'); } });
      ctx.fillStyle = INK; ctx.font = 'italic bold 10px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('¡hic!', cx - s * 0.7, cy - s * 1.25);
      break;
    case 'borracha':
      ground(ctx, cx, cy, s, '#f6c6d6');
      person(ctx, cx, cy + s * 0.05, s, { top: '#c0182b', bottom: '#c0182b', skirt: true, long: true, hair: '#1b1410', skin: '#c68a5a', lean: -0.16, blush: true, flower: '#ffcb05',
        arms: [[-0.65, -0.65], [0.5, 0.05]], prop: (c, hand) => { glass(c, hand[0], hand[1] - s * 0.18, s * 0.32); } });
      ctx.fillStyle = INK; ctx.font = 'italic bold 10px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('¡salud!', cx + s * 0.68, cy - s * 1.25);
      break;
    case 'shpetina':
      // a blueprint behind her
      ground(ctx, cx, cy, s, '#1f4e8c');
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 0.6;
      for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(cx + i * s * 0.22, cy - s * 2); ctx.lineTo(cx + i * s * 0.22, cy + s * 2); ctx.moveTo(cx - s * 1.4, cy + i * s * 0.3); ctx.lineTo(cx + s * 1.4, cy + i * s * 0.3); ctx.stroke(); }
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      person(ctx, cx, cy + s * 0.08, s, { top: '#f28c28', bottom: '#1d2f6f', braid: true, hair: '#2a1a12', skin: '#a8693f', hardhat: '#ffcb05', vest: true,
        arms: [[-0.55, 0.1], [0.62, -0.5]], prop: (c, hand) => { wrench(c, hand[0], hand[1], s * 0.55); } });
      break;
    case 'codigo':
      ground(ctx, cx, cy, s, '#2a2140');
      ctx.beginPath(); ctx.rect(cx - s * 0.95, cy - s * 0.95, s * 1.9, s * 1.25); fillStroke('#3a3a44');
      ctx.fillStyle = '#10131a'; ctx.fillRect(cx - s * 0.85, cy - s * 0.86, s * 1.7, s * 1.07);
      ctx.beginPath(); ctx.moveTo(cx - s * 1.2, cy + s * 0.55); ctx.lineTo(cx + s * 1.2, cy + s * 0.55); ctx.lineTo(cx + s * 0.95, cy + s * 0.3); ctx.lineTo(cx - s * 0.95, cy + s * 0.3); ctx.closePath(); fillStroke('#8a8a94');
      [['#d6246e', 0.15, 0.7], ['#1aa6b7', 0.3, 0.9], ['#ffcb05', 0.3, 0.5], ['#2a9d4b', 0.15, 1.1], ['#f28c28', 0.45, 0.6], ['#1aa6b7', 0.15, 0.8]].forEach(([col, x, w], i) => {
        ctx.fillStyle = col; ctx.fillRect(cx - s * 0.75 + x * s, cy - s * 0.78 + i * s * 0.16, w * s, s * 0.07);
      });
      ctx.fillStyle = '#ffcb05'; ctx.font = 'bold 15px Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillText('</>', cx, cy + s * 1.2);
      break;
    case 'familia': {
      ground(ctx, cx, cy, s, '#f6d9a0');
      ctx.fillStyle = '#d6246e'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(cx - s * 1.3 + i * s * 0.65, cy - s * 1.6); ctx.lineTo(cx - s * 1.0 + i * s * 0.65, cy - s * 1.25); ctx.lineTo(cx - s * 0.7 + i * s * 0.65, cy - s * 1.6); ctx.fill(); }
      const folks = [[-0.78, 0.55, '#8d5a3b', '#1aa6b7', { long: true, skirt: true }], [-0.26, 0.62, '#c68a5a', '#2a9d4b', {}], [0.26, 0.45, '#e0b48a', '#f28c28', { braid: true }], [0.78, 0.58, '#6b4128', '#7b3fb5', { hair: '#d8d8d8' }]];
      ctx.lineWidth = 2.2; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(cx - s * 0.78, cy + s * 0.15); ctx.lineTo(cx + s * 0.78, cy + s * 0.15); ctx.stroke(); ctx.lineWidth = 1.6; // holding hands
      for (const [u, k, skin, top, o] of folks) person(ctx, cx + u * s, cy + s * (0.65 - k * 0.6), s * k, { skin, top, bottom: '#1d2f6f', ...o, arms: [[-0.6, 0.15 / k * 0.6], [0.6, 0.15 / k * 0.6]] });
      break;
    }
    case 'puente':
      ground(ctx, cx, cy, s, '#f9b46a');
      ctx.fillStyle = '#2c6fbf'; ctx.fillRect(cx - s * 1.4, cy + s * 0.6, s * 2.8, s * 1.4);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 6; i++) ctx.fillRect(cx - s * 1.2 + i * s * 0.45, cy + s * (0.85 + (i % 2) * 0.25), s * 0.25, 1.5);
      ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
      for (const u of [-0.6, 0.6]) { ctx.beginPath(); ctx.rect(cx + u * s - s * 0.08, cy - s * 1.1, s * 0.16, s * 1.75); fillStroke('#c0182b'); }
      ctx.strokeStyle = '#c0182b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - s * 1.4, cy - s * 0.1); ctx.quadraticCurveTo(cx - s * 1.0, cy - s * 0.3, cx - s * 0.6, cy - s * 1.05); ctx.quadraticCurveTo(cx, cy + s * 0.2, cx + s * 0.6, cy - s * 1.05); ctx.quadraticCurveTo(cx + s * 1.0, cy - s * 0.3, cx + s * 1.4, cy - s * 0.1); ctx.stroke();
      // the hangers, from the main cable down to the deck
      ctx.lineWidth = 0.8; for (let i = -4; i <= 4; i++) { const u = i * 0.13; ctx.beginPath(); ctx.moveTo(cx + u * s, cy + s * (-1.05 + (1 - (u / 0.6) ** 2) * 0.625)); ctx.lineTo(cx + u * s, cy + s * 0.32); ctx.stroke(); }
      ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
      ctx.beginPath(); ctx.rect(cx - s * 1.4, cy + s * 0.32, s * 2.8, s * 0.14); fillStroke('#7a4a1f');
      break;
    case 'cafe':
      ground(ctx, cx, cy, s, '#1d2f6f');
      ctx.fillStyle = '#ffffff'; for (const [u, v] of [[-0.9, -1.4], [0.8, -1.2], [-0.6, -0.9], [1.0, 0.9]]) { starPath(ctx, cx + u * s, cy + v * s, 2.5, 5, 0.45); ctx.fill(); }
      crescentPath(ctx, cx + s * 0.75, cy - s * 1.45, s * 0.22); ctx.fillStyle = '#ffd84a'; ctx.fill();
      // a talavera mug, steaming
      ctx.beginPath(); ctx.arc(cx + s * 0.62, cy + s * 0.35, s * 0.3, -Math.PI / 2, Math.PI / 2); ctx.lineWidth = 5; ctx.strokeStyle = '#fbf6ee'; ctx.stroke(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
      ctx.beginPath(); ctx.moveTo(cx - s * 0.65, cy - s * 0.2); ctx.lineTo(cx + s * 0.6, cy - s * 0.2); ctx.lineTo(cx + s * 0.5, cy + s * 1.0); ctx.quadraticCurveTo(cx, cy + s * 1.15, cx - s * 0.55, cy + s * 1.0); ctx.closePath(); fillStroke('#fbf6ee');
      ctx.fillStyle = '#2c4fa8'; for (const [u, v] of [[-0.3, 0.2], [0.2, 0.2], [-0.05, 0.6], [-0.4, 0.75], [0.35, 0.7]]) { starPath(ctx, cx + u * s, cy + v * s, s * 0.11, 4, 0.4); ctx.fill(); }
      ctx.fillStyle = '#5a3418'; ctx.beginPath(); ctx.ellipse(cx - s * 0.02, cy - s * 0.2, s * 0.6, s * 0.08, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
      for (const u of [-0.3, 0, 0.3]) { ctx.beginPath(); ctx.moveTo(cx + u * s, cy - s * 0.35); ctx.bezierCurveTo(cx + u * s - 8, cy - s * 0.6, cx + u * s + 8, cy - s * 0.8, cx + u * s, cy - s * 1.05); ctx.stroke(); }
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      ctx.fillStyle = '#ffcb05'; ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('3 a.m.', cx - s * 0.6, cy - s * 1.35);
      break;
    case 'circuito': {
      ground(ctx, cx, cy, s, '#2a9d4b');
      ctx.strokeStyle = '#ffcb05'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - s * 0.8, cy + s * 0.9); ctx.lineTo(cx - s * 0.8, cy - s * 0.7); ctx.lineTo(cx - s * 0.25, cy - s * 0.7); ctx.moveTo(cx + s * 0.25, cy - s * 0.7); ctx.lineTo(cx + s * 0.8, cy - s * 0.7); ctx.lineTo(cx + s * 0.8, cy + s * 0.9); ctx.lineTo(cx + s * 0.3, cy + s * 0.9); ctx.moveTo(cx - s * 0.3, cy + s * 0.9); ctx.lineTo(cx - s * 0.8, cy + s * 0.9); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      // the battery, and the bulb lit
      ctx.beginPath(); ctx.rect(cx - s * 0.32, cy + s * 0.75, s * 0.64, s * 0.3); fillStroke('#1b1410'); ctx.fillStyle = '#f28c28'; ctx.fillRect(cx + s * 0.05, cy + s * 0.76, s * 0.26, s * 0.28);
      ctx.fillStyle = '#fbf6ee'; ctx.font = 'bold 9px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('+', cx + s * 0.18, cy + s * 0.97);
      ctx.fillStyle = 'rgba(255,236,120,0.55)'; ctx.beginPath(); ctx.arc(cx, cy - s * 0.85, s * 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.9, s * 0.36, 0, Math.PI * 2); fillStroke('#fff3a0');
      ctx.beginPath(); ctx.rect(cx - s * 0.18, cy - s * 0.62, s * 0.36, s * 0.22); fillStroke('#9a9aa4');
      ctx.beginPath(); ctx.moveTo(cx - s * 0.12, cy - s * 0.7); ctx.lineTo(cx - s * 0.06, cy - s * 1.0); ctx.lineTo(cx, cy - s * 0.85); ctx.lineTo(cx + s * 0.06, cy - s * 1.0); ctx.lineTo(cx + s * 0.12, cy - s * 0.7); ctx.stroke();
      break;
    }
    case 'cohete':
      ground(ctx, cx, cy, s, '#14204a');
      ctx.fillStyle = '#ffffff'; for (const [u, v] of [[-0.9, -1.4], [0.9, -0.6], [-1.0, 0.3], [0.7, 1.2], [-0.5, -0.4], [1.05, -1.5]]) { starPath(ctx, cx + u * s, cy + v * s, 2.6, 5, 0.45); ctx.fill(); }
      crescentPath(ctx, cx - s * 0.8, cy - s * 1.05, s * 0.3); fillStroke('#ffd84a');
      ctx.save(); ctx.translate(cx + s * 0.1, cy + s * 0.1); ctx.rotate(0.35);
      ctx.beginPath(); ctx.moveTo(-s * 0.22, s * 0.85); ctx.lineTo(0, s * 1.5); ctx.lineTo(s * 0.22, s * 0.85); ctx.closePath(); fillStroke('#f28c28');
      ctx.beginPath(); ctx.moveTo(-s * 0.1, s * 0.85); ctx.lineTo(0, s * 1.2); ctx.lineTo(s * 0.1, s * 0.85); ctx.closePath(); ctx.fillStyle = '#ffcb05'; ctx.fill();
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(side * s * 0.28, s * 0.2); ctx.lineTo(side * s * 0.55, s * 0.9); ctx.lineTo(side * s * 0.28, s * 0.75); ctx.closePath(); fillStroke('#c0182b'); }
      ctx.beginPath(); ctx.moveTo(0, -s * 1.15); ctx.quadraticCurveTo(s * 0.4, -s * 0.6, s * 0.3, s * 0.85); ctx.lineTo(-s * 0.3, s * 0.85); ctx.quadraticCurveTo(-s * 0.4, -s * 0.6, 0, -s * 1.15); ctx.closePath(); fillStroke('#fbf6ee');
      ctx.beginPath(); ctx.arc(0, -s * 0.25, s * 0.14, 0, Math.PI * 2); fillStroke('#4fb3d9');
      ctx.restore();
      break;
    case 'calculadora':
      ground(ctx, cx, cy, s, '#f28c28');
      ctx.beginPath(); ctx.rect(cx - s * 0.65, cy - s * 1.2, s * 1.3, s * 2.4); fillStroke('#2a2a33');
      ctx.beginPath(); ctx.rect(cx - s * 0.5, cy - s * 1.05, s * 1.0, s * 0.45); fillStroke('#b7c99a');
      ctx.fillStyle = INK; ctx.font = 'bold 11px Menlo, monospace'; ctx.textAlign = 'right'; ctx.fillText('3.14', cx + s * 0.44, cy - s * 0.72);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.rect(cx - s * 0.5 + k * s * 0.26, cy - s * 0.42 + r * s * 0.38, s * 0.2, s * 0.28); fillStroke(k === 3 ? '#f28c28' : r === 0 ? '#9a9aa4' : '#e8e2d4'); }
      break;
    case 'mentora':
      ground(ctx, cx, cy, s, '#7b3fb5');
      // the door she opened, and the light through it
      ctx.beginPath(); ctx.rect(cx + s * 0.3, cy - s * 1.2, s * 0.85, s * 2.45); fillStroke('#fff3a0');
      ctx.beginPath(); ctx.moveTo(cx + s * 1.15, cy - s * 1.2); ctx.lineTo(cx + s * 1.45, cy - s * 1.35); ctx.lineTo(cx + s * 1.45, cy + s * 1.4); ctx.lineTo(cx + s * 1.15, cy + s * 1.25); ctx.closePath(); fillStroke('#7a4a1f');
      person(ctx, cx - s * 0.45, cy + s * 0.05, s * 0.95, { top: '#1aa6b7', bottom: '#14204a', skirt: true, hair: '#d8d8d8', skin: '#a8693f', bun: true, glasses: true, arms: [[-0.4, 0.15], [0.95, -0.45]] });
      break;
    case 'birrete':
      ground(ctx, cx, cy, s, '#00274c');
      // a diploma, tied with maize
      ctx.save(); ctx.translate(cx, cy + s * 0.75); ctx.rotate(-0.2);
      ctx.beginPath(); ctx.rect(-s * 0.9, -s * 0.18, s * 1.8, s * 0.36); fillStroke('#fbf6ee');
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * s * 0.9, 0, s * 0.08, s * 0.18, 0, 0, Math.PI * 2); fillStroke('#efe3c6'); }
      ctx.fillStyle = '#ffcb05'; ctx.fillRect(-s * 0.08, -s * 0.2, s * 0.16, s * 0.4); ctx.restore();
      // the cap
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 1.05); ctx.lineTo(cx + s * 1.05, cy - s * 0.65); ctx.lineTo(cx, cy - s * 0.25); ctx.lineTo(cx - s * 1.05, cy - s * 0.65); ctx.closePath(); fillStroke('#1b1410');
      ctx.beginPath(); ctx.moveTo(cx - s * 0.55, cy - s * 0.45); ctx.lineTo(cx - s * 0.55, cy - s * 0.05); ctx.quadraticCurveTo(cx, cy + s * 0.25, cx + s * 0.55, cy - s * 0.05); ctx.lineTo(cx + s * 0.55, cy - s * 0.45); ctx.lineTo(cx, cy - s * 0.25); ctx.closePath(); fillStroke('#1b1410');
      ctx.strokeStyle = '#ffcb05'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.65); ctx.lineTo(cx + s * 0.8, cy - s * 0.5); ctx.lineTo(cx + s * 0.8, cy + s * 0.05); ctx.stroke();
      ctx.fillStyle = '#ffcb05'; ctx.fillRect(cx + s * 0.72, cy + s * 0.02, s * 0.16, s * 0.25);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      break;
    case 'beca':
      ground(ctx, cx, cy, s, '#2a9d4b');
      ctx.beginPath(); ctx.rect(cx - s * 0.7, cy - s * 1.2, s * 1.4, s * 1.5); fillStroke('#fbf6ee');
      ctx.fillStyle = INK; ctx.font = 'bold 8.5px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('¡Felicidades!', cx, cy - s * 0.92);
      ctx.fillStyle = 'rgba(27,20,16,0.35)'; for (let i = 0; i < 4; i++) ctx.fillRect(cx - s * 0.5, cy - s * 0.75 + i * s * 0.18, s * (i === 3 ? 0.6 : 1.0), 1.5);
      ctx.beginPath(); ctx.moveTo(cx - s * 0.95, cy - s * 0.1); ctx.lineTo(cx, cy + s * 0.55); ctx.lineTo(cx + s * 0.95, cy - s * 0.1); ctx.lineTo(cx + s * 0.95, cy + s * 1.2); ctx.lineTo(cx - s * 0.95, cy + s * 1.2); ctx.closePath(); fillStroke('#e9d6b0');
      ctx.beginPath(); ctx.moveTo(cx - s * 0.95, cy + s * 1.2); ctx.lineTo(cx, cy + s * 0.5); ctx.lineTo(cx + s * 0.95, cy + s * 1.2); ctx.stroke();
      starPath(ctx, cx, cy + s * 0.55, s * 0.28, 12, 0.75); fillStroke('#c0182b');
      starPath(ctx, cx, cy + s * 0.55, s * 0.12, 5, 0.45); ctx.fillStyle = '#ffcb05'; ctx.fill();
      break;
    case 'robot':
      ground(ctx, cx, cy, s, '#1aa6b7');
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 1.05); ctx.lineTo(cx, cy - s * 1.35); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy - s * 1.4, s * 0.08, 0, Math.PI * 2); fillStroke('#c0182b');
      ctx.beginPath(); ctx.rect(cx - s * 0.45, cy - s * 1.05, s * 0.9, s * 0.65); fillStroke('#b8bcc6');
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + side * s * 0.2, cy - s * 0.8, s * 0.1, 0, Math.PI * 2); fillStroke('#ffcb05'); }
      ctx.beginPath(); ctx.rect(cx - s * 0.22, cy - s * 0.6, s * 0.44, s * 0.08); fillStroke('#1b1410');
      ctx.beginPath(); ctx.rect(cx - s * 0.6, cy - s * 0.3, s * 1.2, s * 1.0); fillStroke('#9aa0ac');
      ctx.beginPath(); ctx.rect(cx - s * 0.3, cy - s * 0.1, s * 0.6, s * 0.4); fillStroke('#14204a');
      ctx.fillStyle = '#2a9d4b'; ctx.fillRect(cx - s * 0.22, cy + s * 0.02, s * 0.12, s * 0.12); ctx.fillStyle = '#c0182b'; ctx.fillRect(cx + s * 0.08, cy + s * 0.02, s * 0.12, s * 0.12);
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.rect(cx + side * s * 0.6 - (side < 0 ? s * 0.4 : 0), cy - s * 0.2, s * 0.4, s * 0.16); fillStroke('#b8bcc6');
        ctx.beginPath(); ctx.arc(cx + side * s * 1.05, cy - s * 0.12, s * 0.1, 0, Math.PI * 2); fillStroke('#9aa0ac');
        ctx.beginPath(); ctx.rect(cx + side * s * 0.3 - s * 0.12, cy + s * 0.7, s * 0.24, s * 0.55); fillStroke('#b8bcc6');
      }
      break;
    case 'curriculum':
      ground(ctx, cx, cy, s, '#d6246e');
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(0.06);
      ctx.beginPath(); ctx.rect(-s * 0.85, -s * 1.3, s * 1.7, s * 2.55); fillStroke('#fbf6ee');
      ctx.beginPath(); ctx.rect(-s * 0.7, -s * 1.15, s * 0.45, s * 0.55); fillStroke('#c68a5a');
      ctx.fillStyle = INK; ctx.fillRect(-s * 0.15, -s * 1.1, s * 0.85, s * 0.12); ctx.fillStyle = '#1aa6b7'; ctx.fillRect(-s * 0.15, -s * 0.88, s * 0.6, s * 0.08);
      ctx.fillStyle = 'rgba(27,20,16,0.4)';
      for (let i = 0; i < 9; i++) { const y = -s * 0.45 + i * s * 0.18; if (i % 3 === 0) { ctx.fillStyle = '#f28c28'; ctx.fillRect(-s * 0.7, y, s * 0.5, s * 0.07); ctx.fillStyle = 'rgba(27,20,16,0.4)'; } else ctx.fillRect(-s * 0.7, y, s * (i % 2 ? 1.3 : 1.0), 1.5); }
      ctx.restore();
      ctx.strokeStyle = '#9a9aa4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + s * 0.45, cy - s * 1.45); ctx.lineTo(cx + s * 0.45, cy - s * 0.95); ctx.arc(cx + s * 0.55, cy - s * 0.95, s * 0.1, Math.PI, 0, true); ctx.lineTo(cx + s * 0.65, cy - s * 1.4); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      break;
    case 'arcoiris':
      ground(ctx, cx, cy, s, '#9ad0e8');
      ctx.lineWidth = s * 0.14;
      ['#e40303', '#ff8c00', '#ffed00', '#008026', '#004dff', '#750787'].forEach((col, i) => { ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, cy + s * 0.75, s * (1.15 - i * 0.14), Math.PI, 0); ctx.stroke(); });
      ctx.lineWidth = 1.6; ctx.strokeStyle = INK;
      for (const side of [-1, 1]) { ctx.fillStyle = '#ffffff'; for (const [u, r] of [[-0.22, 0.2], [0, 0.27], [0.22, 0.2]]) { ctx.beginPath(); ctx.arc(cx + side * s * 0.95 + u * s, cy + s * 0.75, s * r, 0, Math.PI * 2); ctx.fill(); } }
      ctx.beginPath(); ctx.arc(cx + s * 0.85, cy - s * 1.2, s * 0.26, 0, Math.PI * 2); fillStroke('#ffc21a');
      break;
    case 'enamorades':
      ground(ctx, cx, cy, s, '#f6d9a0');
      // a heart over them in the Pride flag's colors
      ctx.save(); heartPath(ctx, cx, cy - s * 1.15, s * 0.9); ctx.clip();
      ['#e40303', '#ff8c00', '#ffed00', '#008026', '#004dff', '#750787'].forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(cx - s, cy - s * 1.5 + i * s * 0.15, s * 2, s * 0.15); });
      ctx.restore(); heartPath(ctx, cx, cy - s * 1.15, s * 0.9); ctx.stroke();
      person(ctx, cx - s * 0.42, cy + s * 0.2, s * 0.8, { top: '#1aa6b7', bottom: '#7b3fb5', skirt: true, hair: '#2a1a12', skin: '#c68a5a', arms: [[-0.5, 0.1], [0.55, 0.05]] });
      person(ctx, cx + s * 0.42, cy + s * 0.2, s * 0.8, { top: '#d6246e', bottom: '#1d2f6f', long: true, hair: '#5a2a14', skin: '#8d5a3b', arms: [[-0.55, 0.05], [0.5, 0.1]] });
      break;
  }
}

// the picture's ground, to the box's edges (it's clipped there)
function ground(ctx, cx, cy, s, color) { ctx.fillStyle = color; ctx.fillRect(cx - s * 1.4, cy - s * 2, s * 2.8, s * 4); }

// a person, standing, as the old Lotería drew them, feet at `cy + 1.3s`. `o`: skin, hair, top, bottom (trousers, or a
// skirt), long hair, a braid, a bun, glasses, a hat or a hard hat, a safety vest, blush, a flower in the hair, a lean
// (radians), and `arms`: where each hand is ([x, y] in s, from the middle of the waist); `prop(ctx, hand)` draws what
// the right hand holds
function person(ctx, cx, cy, s, o = {}) {
  const { skin = '#b9794a', hair = '#2a1a12', top = '#c0182b', bottom = '#1d2f6f', arms = [[-0.5, 0.15], [0.5, 0.15]] } = o;
  const fillStroke = (fill) => { ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
  ctx.save();
  ctx.translate(cx, cy + s * 1.3); ctx.rotate(o.lean || 0); ctx.translate(0, -s * 1.3);
  ctx.lineWidth = 1.4; ctx.strokeStyle = INK;
  if (!o.noLegs) {
    if (o.skirt) {
      for (const x of [-0.14, 0.14]) { ctx.beginPath(); ctx.rect(x * s - s * 0.05, s * 0.8, s * 0.1, s * 0.45); fillStroke(skin); }
      ctx.beginPath(); ctx.moveTo(-s * 0.27, s * 0.12); ctx.lineTo(s * 0.27, s * 0.12); ctx.lineTo(s * 0.45, s * 0.9); ctx.lineTo(-s * 0.45, s * 0.9); ctx.closePath(); fillStroke(bottom);
    } else for (const x of [-0.13, 0.13]) { ctx.beginPath(); ctx.rect(x * s - s * 0.1, s * 0.12, s * 0.2, s * 1.1); fillStroke(bottom); }
    for (const x of [-0.16, 0.16]) { ctx.beginPath(); ctx.ellipse(x * s, s * 1.24, s * 0.13, s * 0.06, 0, 0, Math.PI * 2); fillStroke(INK); }
  }
  if (o.long) { ctx.beginPath(); ctx.ellipse(0, -s * 0.6, s * 0.28, s * 0.42, 0, 0, Math.PI * 2); fillStroke(hair); }
  // arms first, under the body's edge, then the body
  const sh = [[-0.26, -0.48], [0.26, -0.48]];
  ctx.lineCap = 'round';
  arms.forEach(([hx, hy], i) => {
    ctx.strokeStyle = INK; ctx.lineWidth = s * 0.15; ctx.beginPath(); ctx.moveTo(sh[i][0] * s, sh[i][1] * s); ctx.lineTo(hx * s, hy * s); ctx.stroke();
    ctx.strokeStyle = top; ctx.lineWidth = s * 0.11; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(hx * s, hy * s, s * 0.07, 0, Math.PI * 2); fillStroke(skin);
  });
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.55); ctx.lineTo(s * 0.3, -s * 0.55); ctx.lineTo(s * 0.25, s * 0.18); ctx.lineTo(-s * 0.25, s * 0.18); ctx.closePath(); fillStroke(top);
  if (o.vest) {
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(side * s * 0.3, -s * 0.55); ctx.lineTo(side * s * 0.08, -s * 0.55); ctx.lineTo(side * s * 0.08, s * 0.18); ctx.lineTo(side * s * 0.25, s * 0.18); ctx.closePath(); fillStroke('#f9e04a'); }
    ctx.fillStyle = '#d8d8d8'; ctx.fillRect(-s * 0.28, -s * 0.15, s * 0.56, s * 0.07);
  }
  ctx.beginPath(); ctx.arc(0, -s * 0.78, s * 0.22, 0, Math.PI * 2); fillStroke(skin);
  ctx.beginPath(); ctx.arc(0, -s * 0.8, s * 0.235, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); fillStroke(hair);
  if (o.bun) { ctx.beginPath(); ctx.arc(0, -s * 1.07, s * 0.1, 0, Math.PI * 2); fillStroke(hair); }
  if (o.braid) for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(s * (0.2 + i * 0.03), -s * (0.68 - i * 0.13), s * 0.06, s * 0.08, 0.3, 0, Math.PI * 2); fillStroke(hair); }
  if (o.blush) { ctx.fillStyle = 'rgba(214,36,60,0.55)'; for (const x of [-0.12, 0.12]) { ctx.beginPath(); ctx.arc(x * s, -s * 0.72, s * 0.05, 0, Math.PI * 2); ctx.fill(); } }
  ctx.fillStyle = INK; for (const x of [-0.08, 0.08]) { ctx.beginPath(); ctx.arc(x * s, -s * 0.79, Math.max(1, s * 0.03), 0, Math.PI * 2); ctx.fill(); }
  if (o.glasses) { ctx.lineWidth = 1; for (const x of [-0.08, 0.08]) { ctx.beginPath(); ctx.arc(x * s, -s * 0.79, s * 0.06, 0, Math.PI * 2); ctx.stroke(); } ctx.lineWidth = 1.4; }
  ctx.beginPath(); ctx.arc(0, -s * 0.72, s * 0.07, 0.2, Math.PI - 0.2); ctx.stroke();
  if (o.flower) { for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(-s * 0.18 + Math.cos(a) * s * 0.06, -s * 0.97 + Math.sin(a) * s * 0.06, s * 0.05, 0, Math.PI * 2); fillStroke(o.flower); } }
  if (o.hat) {
    ctx.beginPath(); ctx.ellipse(0, -s * 0.95, s * 0.5, s * 0.09, 0, 0, Math.PI * 2); fillStroke(o.hat);
    ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.97); ctx.quadraticCurveTo(-s * 0.18, -s * 1.3, 0, -s * 1.28); ctx.quadraticCurveTo(s * 0.18, -s * 1.3, s * 0.2, -s * 0.97); ctx.closePath(); fillStroke(o.hat);
  }
  if (o.hardhat) {
    ctx.beginPath(); ctx.arc(0, -s * 0.88, s * 0.26, Math.PI, 0); ctx.closePath(); fillStroke(o.hardhat);
    ctx.beginPath(); ctx.rect(-s * 0.33, -s * 0.9, s * 0.66, s * 0.06); fillStroke(o.hardhat);
    ctx.fillStyle = '#1d2f6f'; ctx.font = `bold ${Math.round(s * 0.14)}px Georgia, serif`; ctx.textAlign = 'center'; ctx.fillText('SHPE', 0, -s * 0.95);
  }
  if (o.prop) o.prop(ctx, [arms[1][0] * s, arms[1][1] * s]);
  ctx.restore();
}
function bottle(ctx, x, y, h, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.4);
  ctx.beginPath(); ctx.moveTo(-h * 0.06, -h * 0.5); ctx.lineTo(h * 0.06, -h * 0.5); ctx.lineTo(h * 0.06, -h * 0.25); ctx.lineTo(h * 0.16, -h * 0.12); ctx.lineTo(h * 0.16, h * 0.5); ctx.lineTo(-h * 0.16, h * 0.5); ctx.lineTo(-h * 0.16, -h * 0.12); ctx.lineTo(-h * 0.06, -h * 0.25); ctx.closePath();
  ctx.fillStyle = color; ctx.fill(); ctx.stroke(); ctx.restore();
}
function glass(ctx, x, y, h) {
  ctx.beginPath(); ctx.moveTo(x - h * 0.3, y - h * 0.5); ctx.lineTo(x + h * 0.3, y - h * 0.5); ctx.lineTo(x, y + h * 0.05); ctx.closePath(); ctx.fillStyle = '#f9d76a'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + h * 0.05); ctx.lineTo(x, y + h * 0.4); ctx.moveTo(x - h * 0.18, y + h * 0.4); ctx.lineTo(x + h * 0.18, y + h * 0.4); ctx.stroke();
  ctx.fillStyle = '#2a9d4b'; ctx.beginPath(); ctx.arc(x + h * 0.28, y - h * 0.5, h * 0.09, 0, Math.PI * 2); ctx.fill();
}
function wrench(ctx, x, y, h) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6);
  ctx.beginPath(); ctx.rect(-h * 0.06, -h * 0.5, h * 0.12, h * 0.7); ctx.fillStyle = '#9aa0ac'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -h * 0.55, h * 0.16, Math.PI * 0.75, Math.PI * 2.25); ctx.lineTo(h * 0.05, -h * 0.65); ctx.lineTo(-h * 0.05, -h * 0.65); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// a guidance deck's card (tarot-deck.js GUIDANCE_BY_ID): the Lotería's as a Lotería card, the rest in gold on purple
function drawGuidance(card) {
  return card.deck === 'loteria' ? drawLoteria(card) : drawOracle(card);
}

// the back every tarot and oracle card shares: a moon in its phases over an eye, as an image URL for CSS
let back = null, backURL = null;
function cardBackURL() { return (backURL ??= cardBack().toDataURL()); }
function cardBack() {
  if (back) return back;
  const { c, ctx } = canvas();
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#2c0d44'); g.addColorStop(1, '#14061f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = GOLD_DIM; ctx.lineWidth = 0.5;
  for (let i = -H; i < W + H; i += 10) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.moveTo(i + H, 0); ctx.lineTo(i, H); ctx.stroke(); }
  ctx.fillStyle = '#1d0830'; ctx.fillRect(14, 30, W - 28, H - 60);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4; ctx.strokeRect(5, 5, W - 10, H - 10); ctx.lineWidth = 0.8; ctx.strokeRect(14, 30, W - 28, H - 60);
  // the moon's phases across the top: waxing, full, waning
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(W / 2, 18, 5, 0, Math.PI * 2); ctx.fill();
  crescentPath(ctx, W / 2 - 18, 18, 5); ctx.fill();
  ctx.save(); ctx.translate(W / 2 + 18, 18); ctx.scale(-1, 1); crescentPath(ctx, 0, 0, 5); ctx.fill(); ctx.restore();
  // an eye in a triangle, rays all round
  const cx = W / 2, cy = H / 2;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26); ctx.lineTo(cx + Math.cos(a) * (i % 2 ? 34 : 40), cy + Math.sin(a) * (i % 2 ? 34 : 40)); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(cx, cy - 22); ctx.lineTo(cx + 20, cy + 13); ctx.lineTo(cx - 20, cy + 13); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 11, cy + 2); ctx.quadraticCurveTo(cx, cy - 8, cx + 11, cy + 2); ctx.quadraticCurveTo(cx, cy + 10, cx - 11, cy + 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy + 2, 3, 0, Math.PI * 2); ctx.fill();
  starPath(ctx, W / 2, H - 18, 5, 8, 0.4); ctx.fill();
  back = c;
  return back;
}

export { drawTarot, drawOracle, drawLoteria, drawGuidance, cardBack, cardBackURL };
