// The moment something big is done: its title in the middle of the screen with confetti for about three seconds, no input
// taken, gone on its own. Made for the missions (quest-missions.js, by aroraarnav) and shared by the bucket list's new
// years (game-panel.js), so the game has one way of saying well done.

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// title: the words in large; name: a line under them; more: nodes under that; color: the accent. `then` once it's over.
// Answers { end } to end it early
export function celebrate({ title, name, more = [], color = '#ffcb05', then = null }) {
  const box = el('div', 'quest-celebrate');
  box.style.setProperty('--quest-color', color);
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const canvas = still ? null : el('canvas', 'quest-confetti');
  const card = el('div', 'quest-celebrate-card');
  card.append(el('div', 'quest-celebrate-title', title), el('div', 'quest-celebrate-name', name), ...more);
  if (canvas) box.appendChild(canvas);
  box.appendChild(card);
  document.body.appendChild(box);
  // the confetti: thrown up and out from just over the banner, falling and fluttering
  const W = window.innerWidth, H = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  const colors = ['#ffcb05', '#00274c', '#ffffff', color, color];
  const bits = canvas ? Array.from({ length: 140 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 380 + Math.random() * 620;
    return { x: W / 2 + (Math.random() - 0.5) * 120, y: H * 0.44, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3,
      vr: (Math.random() - 0.5) * 14, w: 6 + Math.random() * 7, h: 4 + Math.random() * 5, c: colors[i % colors.length], flip: Math.random() * 6.3 };
  }) : [];
  let ctx = null;
  if (canvas) { canvas.width = W * dpr; canvas.height = H * dpr; ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr); }
  const t0 = performance.now(), LIFE = 3.2;
  let last = t0, raf = 0, done = false;
  const end = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    box.remove();
    then?.();
  };
  const frame = (now) => {
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (t > LIFE) { end(); return; }
    if (ctx) {
      ctx.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += 900 * dt; b.vx *= 1 - 1.2 * dt; b.vy *= 1 - 0.9 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.flip += dt * 9;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (LIFE - t) / 0.8);
        ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.scale(1, Math.cos(b.flip));
        ctx.fillStyle = b.c;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { end };
}

// a short rising chime, C E G C, through the city's own sound (silent with it off)
export function chime(audio) {
  const ctx = audio?.context;
  if (!ctx || !audio.enabled || ctx.state !== 'running' || !audio.mix) return;
  const t = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), at = t + i * 0.11;
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(i === 3 ? 0.45 : 0.32, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + (i === 3 ? 1.1 : 0.5));
    o.connect(g).connect(audio.mix);
    o.start(at);
    o.stop(at + 1.2);
  });
}
