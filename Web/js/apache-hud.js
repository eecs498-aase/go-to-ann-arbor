// The Apache's helmet display, IHADSS (design.md 5.5), the minimum built with the weapons (P1): green symbology drawn
// over the city on a canvas of its own, kept sparse. The line-of-sight reticle in the middle of the view (the gun
// follows it), the selected weapon with its rounds left and its burst or salvo, the laser range to what the line of
// sight meets, the gun's "LIMIT" when the turret can't follow it, and for the rockets the steering cursor: where the
// nose points against the line of sight, solid once it's within the fire control's reach. Shown only while the weapons are up
// and the HUD isn't hidden (H, clean view).

const GREEN = '#5dff6a';
const SHADOW = 'rgba(0, 20, 0, 0.75)';

function createApacheHud() {
  let canvas = document.getElementById('apache-hud');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'apache-hud';
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '8' });
    document.body.appendChild(canvas);
  }
  const ctx = canvas.getContext('2d');
  let shown = false, w = 0, h = 0, dpr = 1;

  function fit() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(window.innerWidth * dpr), ch = Math.round(window.innerHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    w = window.innerWidth; h = window.innerHeight;
  }

  // every line drawn twice: a dark edge under the green, so it reads on a bright sky as on dark ground
  function stroke(path, width = 1.6) {
    ctx.lineWidth = width + 2; ctx.strokeStyle = SHADOW; path(); ctx.stroke();
    ctx.lineWidth = width; ctx.strokeStyle = GREEN; path(); ctx.stroke();
  }
  function text(s, x, y, align = 'left', size = 15) {
    ctx.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = SHADOW; ctx.strokeText(s, x, y);
    ctx.fillStyle = GREEN; ctx.fillText(s, x, y);
  }

  // `r`: apache-weapons.js readout(); `visible`: whether it's drawn at all
  function draw(r, visible) {
    const on = Boolean(visible && r?.armed);
    if (!on) {
      if (shown) { ctx.clearRect(0, 0, canvas.width, canvas.height); shown = false; canvas.style.display = 'none'; }
      return;
    }
    if (!shown) { shown = true; canvas.style.display = ''; }
    fit();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const s = Math.max(0.75, Math.min(1.25, Math.min(w, h) / 800));

    // the LOS reticle: a cross with its middle left open
    const a = 9 * s, b = 26 * s;
    stroke(() => {
      ctx.beginPath();
      ctx.moveTo(cx - b, cy); ctx.lineTo(cx - a, cy);
      ctx.moveTo(cx + a, cy); ctx.lineTo(cx + b, cy);
      ctx.moveTo(cx, cy - b); ctx.lineTo(cx, cy - a);
      ctx.moveTo(cx, cy + a); ctx.lineTo(cx, cy + b);
    });
    // a ring round it while the laser designates
    if (r.laser) stroke(() => { ctx.beginPath(); ctx.arc(cx, cy, 34 * s, 0, Math.PI * 2); }, 1.2);

    // the rockets' steering cursor: an I-beam off to the side the nose must turn, solid once within reach
    if (r.weapon === 'hydra') {
      const span = 140 * s;
      const off = Math.max(-1, Math.min(1, r.rocketAz / (r.rocketAzLimit * 3)));
      // (it marks where the nose points against the LOS: an LOS left of the nose (+) puts it right of the reticle, and
      // turning toward the target brings it onto the reticle)
      const x = cx + off * span, top = cy - 30 * s, bot = cy + 30 * s;
      ctx.setLineDash(r.rocketOk ? [] : [5, 5]);
      stroke(() => {
        ctx.beginPath();
        ctx.moveTo(x, top); ctx.lineTo(x, bot);
        ctx.moveTo(x - 8 * s, top); ctx.lineTo(x + 8 * s, top);
        ctx.moveTo(x - 8 * s, bot); ctx.lineTo(x + 8 * s, bot);
      }, 1.8);
      ctx.setLineDash([]);
    }

    // the range: the laser's (a leading L) when the LOS meets something, else a dash
    const L = r.los;
    text(L.hit ? `L${String(Math.round(L.range)).padStart(4, '0')}` : 'L----', cx + 46 * s, cy + 46 * s, 'left', 15 * s);

    // the weapon block, low and left of the middle, clear of the helicopter (which the chase view puts low in the
    // middle): what's selected, rounds left, burst or salvo
    const x0 = cx - 250 * s, y0 = cy + 110 * s;
    const qty = r.weapon === 'gun' ? `BURST ${r.quantity}` : r.weapon === 'hydra' ? `SALVO ${r.quantity}` : '';
    text(`${r.name} ${r.left}`, x0, y0, 'left', 18 * s);
    if (qty) text(qty, x0, y0 + 22 * s, 'left', 14 * s);
    const warn = r.left <= 0 ? (r.weapon === 'gun' ? 'GUN EMPTY' : 'NO RKTS')
      : r.gunLimit ? 'LIMIT' : r.weapon === 'hydra' && !r.rocketOk ? 'ALIGN' : '';
    if (warn) text(warn, cx, cy - 52 * s, 'center', 16 * s);
    if (r.laser) text('LASE', cx - 46 * s, cy + 46 * s, 'right', 15 * s);
  }

  function dispose() { canvas.remove(); }

  return { draw, dispose };
}

export { createApacheHud };
