import * as THREE from 'three/webgpu';

// The Apache's helmet display, IHADSS (design.md 5.5): green symbology drawn over the city on a canvas of its own, kept
// sparse. Shown only while the weapons are up and the HUD isn't hidden (H, clean view).
//
// - Flight: the heading tape across the top, airspeed (knots) on the left, the radar altitude (feet over what's under
//   the helicopter) on the right with the barometric altitude under it and the vertical speed beside it, the engine
//   torque, the horizon line and a pitch ladder (where they lie in the view), and the velocity vector: where the
//   helicopter is actually going.
// - Weapons (P1): the line-of-sight reticle in the middle (the gun follows it), the laser range to what it meets, the
//   selected weapon with rounds left and its burst or salvo, LIMIT when the turret can't follow, and for the rockets the
//   steering cursor.
// - Radar (P2, apache-radar.js): each target it has found, drawn where the radar last saw it, with its class symbol and
//   priority number; the selected one boxed with its class and range, or an arrow at the edge toward it when it's out of
//   view; the radar's mode; and a small scope low on the right: the scan sector (or the whole circle in the air mode),
//   the beam, and the targets around the helicopter, nose up.

const GREEN = '#5dff6a';
const DIM = 'rgba(93, 255, 106, 0.45)';
const SHADOW = 'rgba(0, 20, 0, 0.75)';
const KT = 1.94384, FT = 3.28084;
const GROUND_MSL = 270; // m above sea level of the world's y = 0 (planes.js)
const SCOPE_RANGE = 4000; // m at the scope's rim
const DEG = Math.PI / 180;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// the compass bearing (degrees from true north, clockwise) of a heading (the world's: x east, z south)
const compass = (heading) => ((Math.atan2(Math.sin(heading), -Math.cos(heading)) / DEG) + 360) % 360;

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
  const _v = new THREE.Vector3();
  let vsSmooth = 0, trqSmooth = 30;

  function fit() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(window.innerWidth * dpr), ch = Math.round(window.innerHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    w = window.innerWidth; h = window.innerHeight;
  }

  // every line drawn twice: a dark edge under the green, so it reads on a bright sky as on dark ground
  function stroke(path, width = 1.6, color = GREEN) {
    ctx.lineWidth = width + 2; ctx.strokeStyle = SHADOW; path(); ctx.stroke();
    ctx.lineWidth = width; ctx.strokeStyle = color; path(); ctx.stroke();
  }
  function text(s, x, y, align = 'left', size = 15, color = GREEN) {
    ctx.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = SHADOW; ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  // a world point on the screen: { x, y } in CSS pixels, or null behind the camera
  const at = { x: 0, y: 0 };
  function project(camera, x, y, z) {
    _v.set(x, y, z).project(camera);
    if (_v.z > 1 || _v.z < -1) return null;
    at.x = (_v.x + 1) / 2 * w; at.y = (1 - _v.y) / 2 * h;
    return at;
  }

  // --- flight ------------------------------------------------------------------------------------------------------------
  function drawFlight(r, camera, s, dt) {
    const heli = r.heli, cx = w / 2, cy = h / 2;
    // the heading tape: every 10° a tick, every 30° its number (N, E, S, W at the quarters), the heading boxed
    const hdg = compass(heli.heading);
    // (below the game's toolbar across the top of the window)
    const tapeY = 104 * s, half = 150 * s, perDeg = half / 50;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - half - 20 * s, tapeY - 24 * s, (half + 20 * s) * 2, 40 * s); ctx.clip();
    stroke(() => {
      ctx.beginPath();
      for (let d = Math.ceil((hdg - 55) / 10) * 10; d <= hdg + 55; d += 10) {
        const x = cx + (d - hdg) * perDeg;
        ctx.moveTo(x, tapeY); ctx.lineTo(x, tapeY + (d % 30 === 0 ? 10 : 6) * s);
      }
    }, 1.4);
    for (let d = Math.ceil((hdg - 55) / 30) * 30; d <= hdg + 55; d += 30) {
      const n = ((d % 360) + 360) % 360;
      const label = n === 0 ? 'N' : n === 90 ? 'E' : n === 180 ? 'S' : n === 270 ? 'W' : String(n / 10).padStart(2, '0');
      text(label, cx + (d - hdg) * perDeg, tapeY - 11 * s, 'center', 13 * s);
    }
    ctx.restore();
    stroke(() => { ctx.beginPath(); ctx.moveTo(cx, tapeY + 13 * s); ctx.lineTo(cx - 6 * s, tapeY + 22 * s); ctx.lineTo(cx + 6 * s, tapeY + 22 * s); ctx.closePath(); }, 1.4);
    text(String(Math.round(hdg) % 360).padStart(3, '0'), cx, tapeY + 34 * s, 'center', 14 * s);

    // airspeed on the left, radar altitude on the right (barometric under it), vertical speed beside it
    const kt = Math.abs(heli.speed) * KT;
    const sx = cx - 230 * s, ax = cx + 230 * s;
    text(String(Math.round(kt)).padStart(3, ' '), sx, cy, 'right', 18 * s);
    text('KTS', sx, cy + 18 * s, 'right', 11 * s);
    const radAlt = Math.max(0, r.agl * FT);
    text(radAlt < 1000 ? `R${Math.round(radAlt)}` : `R${Math.round(radAlt / 10) * 10}`, ax, cy, 'left', 18 * s);
    text(`${Math.round((heli.position.y + GROUND_MSL) * FT / 10) * 10} MSL`, ax, cy + 18 * s, 'left', 11 * s);
    vsSmooth += (heli.verticalSpeed - vsSmooth) * Math.min(1, dt * 6);
    {
      // a scale of ±1,000 ft/min beside the altitude, the vertical speed a caret on it
      const vx = ax - 14 * s, span = 52 * s;
      stroke(() => {
        ctx.beginPath(); ctx.moveTo(vx, cy - span); ctx.lineTo(vx, cy + span);
        for (const k of [-1, -0.5, 0, 0.5, 1]) { ctx.moveTo(vx - (k === 0 ? 7 : 4) * s, cy - k * span); ctx.lineTo(vx, cy - k * span); }
      }, 1.2);
      const fpm = vsSmooth * FT * 60, k = Math.max(-1, Math.min(1, fpm / 1000));
      stroke(() => { ctx.beginPath(); ctx.moveTo(vx + 1 * s, cy - k * span); ctx.lineTo(vx + 9 * s, cy - k * span - 5 * s); ctx.lineTo(vx + 9 * s, cy - k * span + 5 * s); ctx.closePath(); }, 1.4);
    }
    // the engine torque: the power it takes to hover, more to climb and to go fast (a reading the flight model doesn't
    // have of its own, worked out from what it's doing)
    const trq = Math.max(0, Math.min(120, (r.agl < 0.2 ? 18 : 58) + heli.verticalSpeed * 2.6 + Math.abs(heli.speed) * 0.25 + Math.abs(heli.rollAngle || 0) * 30));
    trqSmooth += (trq - trqSmooth) * Math.min(1, dt * 3);
    text(`${Math.round(trqSmooth)}%`, sx, cy - 64 * s, 'right', 15 * s);
    text('TRQ', sx, cy - 48 * s, 'right', 11 * s);

    // the horizon and a pitch ladder every 10°, where they lie in this view
    const cp = camera.position;
    const yaw = Math.atan2(_v.set(0, 0, -1).applyQuaternion(camera.quaternion).x, _v.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const p of [-20, -10, 0, 10, 20]) {
      const e = p * DEG, far = 3000;
      const pt = project(camera, cp.x + fx * Math.cos(e) * far, cp.y + Math.sin(e) * far, cp.z + fz * Math.cos(e) * far);
      if (!pt || pt.y < tapeY + 50 * s || pt.y > h - 20 * s) continue;
      const y = pt.y, len = p === 0 ? 120 * s : 46 * s, gap = p === 0 ? 46 * s : 30 * s;
      ctx.setLineDash(p < 0 ? [6 * s, 5 * s] : []);
      stroke(() => {
        ctx.beginPath();
        ctx.moveTo(cx - gap - len, y); ctx.lineTo(cx - gap, y);
        ctx.moveTo(cx + gap, y); ctx.lineTo(cx + gap + len, y);
        if (p !== 0) { const tick = (p > 0 ? 6 : -6) * s; ctx.moveTo(cx - gap - len, y); ctx.lineTo(cx - gap - len, y + tick); ctx.moveTo(cx + gap + len, y); ctx.lineTo(cx + gap + len, y + tick); }
      }, p === 0 ? 1.5 : 1.1, p === 0 ? GREEN : DIM);
      ctx.setLineDash([]);
      if (p !== 0) text(String(Math.abs(p)), cx + gap + len + 6 * s, y, 'left', 11 * s, DIM);
    }

    // the velocity vector: a small circle with wings where the helicopter's going, when it's going anywhere
    const vx = Math.sin(heli.heading) * heli.speed, vz = Math.cos(heli.heading) * heli.speed, vy = heli.verticalSpeed;
    const sp = Math.hypot(vx, vy, vz);
    if (sp > 2) {
      const pt = project(camera, cp.x + vx / sp * 1000, cp.y + vy / sp * 1000, cp.z + vz / sp * 1000);
      if (pt) {
        const x = Math.max(40, Math.min(w - 40, pt.x)), y = Math.max(80, Math.min(h - 40, pt.y)), rr = 6 * s;
        stroke(() => {
          ctx.beginPath();
          ctx.arc(x, y, rr, 0, Math.PI * 2);
          ctx.moveTo(x - rr, y); ctx.lineTo(x - rr - 10 * s, y);
          ctx.moveTo(x + rr, y); ctx.lineTo(x + rr + 10 * s, y);
          ctx.moveTo(x, y - rr); ctx.lineTo(x, y - rr - 7 * s);
        }, 1.4);
      }
    }

    // low and coming down: the radar altitude's warning
    if (r.agl < 9 && r.agl > 0.3 && heli.verticalSpeed < -2.5) text('ALT LOW', cx, cy + 86 * s, 'center', 16 * s);
  }

  // --- radar targets ------------------------------------------------------------------------------------------------------
  // a class's symbol at (x, y), `k` its size
  function symbol(cls, x, y, k, moving) {
    stroke(() => {
      ctx.beginPath();
      if (cls === 'heli') {
        ctx.arc(x, y, 5 * k, 0, Math.PI * 2);
        ctx.moveTo(x - 10 * k, y - 8 * k); ctx.lineTo(x + 10 * k, y - 8 * k);
        ctx.moveTo(x, y - 5 * k); ctx.lineTo(x, y - 8 * k);
      } else if (cls === 'fixed') {
        ctx.moveTo(x, y - 7 * k); ctx.lineTo(x, y + 7 * k);
        ctx.moveTo(x - 9 * k, y - 1 * k); ctx.lineTo(x + 9 * k, y - 1 * k);
        ctx.moveTo(x - 4 * k, y + 6 * k); ctx.lineTo(x + 4 * k, y + 6 * k);
      } else {
        const hw = (cls === 'truck' ? 10 : 7) * k, hh = 4.5 * k;
        ctx.rect(x - hw, y - hh, hw * 2, hh * 2);
        // wheels under it
        ctx.moveTo(x - hw * 0.6 + 2.2 * k, y + hh + 2.5 * k); ctx.arc(x - hw * 0.6, y + hh + 2.5 * k, 2.2 * k, 0, Math.PI * 2);
        ctx.moveTo(x + hw * 0.6 + 2.2 * k, y + hh + 2.5 * k); ctx.arc(x + hw * 0.6, y + hh + 2.5 * k, 2.2 * k, 0, Math.PI * 2);
      }
    }, 1.3);
    if (cls === 'police') text('P', x, y, 'center', 8 * k);
    // a moving one's mark: a bar over it
    if (moving) stroke(() => { ctx.beginPath(); ctx.moveTo(x - 6 * k, y - 11 * k); ctx.lineTo(x + 6 * k, y - 11 * k); }, 1.3);
  }

  function drawTargets(rad, camera, heli, s) {
    const sel = rad.selected;
    for (const t of rad.list) {
      const pt = project(camera, t.x, t.y + (t.air ? 0 : 1.2), t.z);
      if (!pt || pt.x < -20 || pt.x > w + 20 || pt.y < -20 || pt.y > h + 20) continue;
      const x = pt.x, y = pt.y, k = s * (t === sel ? 1.15 : 0.95);
      symbol(t.cls, x, y, k, t.moving);
      text(String(t.n), x + 13 * k, y - 10 * k, 'left', 11 * s);
      if (t === sel) {
        const b = 17 * s, c = 6 * s;
        stroke(() => {
          ctx.beginPath();
          for (const [ux, uy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            ctx.moveTo(x + ux * b, y + uy * (b - c)); ctx.lineTo(x + ux * b, y + uy * b); ctx.lineTo(x + ux * (b - c), y + uy * b);
          }
        }, 1.6);
        text(`${t.label} ${(t.range / 1000).toFixed(1)}KM`, x, y + b + 11 * s, 'center', 11 * s);
      }
    }
    // the selected target out of view: an arrow at the edge toward it
    if (sel) {
      const pt = project(camera, sel.x, sel.y, sel.z);
      const inView = pt && pt.x > 0 && pt.x < w && pt.y > 0 && pt.y < h;
      if (!inView) {
        const rel = wrapAngle(Math.atan2(sel.x - heli.position.x, sel.z - heli.position.z) - cameraYaw(camera));
        // (+ left: an arrow on the left edge for a target to the left)
        const a = -rel, R = Math.min(w, h) * 0.42, x = w / 2 + Math.sin(a) * R, y = h / 2 - Math.cos(a) * R * 0.85;
        stroke(() => {
          ctx.beginPath();
          const ux = Math.sin(a), uy = -Math.cos(a);
          ctx.moveTo(x + ux * 12 * s, y + uy * 12 * s);
          ctx.lineTo(x - uy * 7 * s, y + ux * 7 * s);
          ctx.lineTo(x + uy * 7 * s, y - ux * 7 * s);
          ctx.closePath();
        }, 1.6);
        text(`${sel.n}`, x - Math.sin(a) * 16 * s, y + Math.cos(a) * 16 * s, 'center', 11 * s);
      }
    }
  }
  // the camera's own heading (the world's, as the helicopter's is)
  function cameraYaw(camera) {
    _v.set(0, 0, -1).applyQuaternion(camera.quaternion);
    return Math.atan2(_v.x, _v.z);
  }

  // the radar scope on the right, over the game's speed panel in the corner: nose up, the rim SCOPE_RANGE away
  function drawScope(rad, heli, s) {
    const R = 62 * s, x0 = w - R - 40 * s, y0 = h - R - 230 * s;
    const gtm = rad.mode === 'gtm';
    const half = rad.sector / 2;
    stroke(() => {
      ctx.beginPath();
      if (gtm) {
        // the sector: two edges and the rim's arc, the half-range arc inside
        ctx.moveTo(x0, y0); ctx.lineTo(x0 - Math.sin(half) * R, y0 - Math.cos(half) * R);
        ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.sin(half) * R, y0 - Math.cos(half) * R);
        ctx.moveTo(x0 + Math.sin(-half) * R, y0 - Math.cos(half) * R);
        ctx.arc(x0, y0, R, -Math.PI / 2 - half, -Math.PI / 2 + half);
      } else {
        ctx.arc(x0, y0, R, 0, Math.PI * 2);
      }
    }, 1.2);
    stroke(() => {
      ctx.beginPath();
      if (gtm) ctx.arc(x0, y0, R / 2, -Math.PI / 2 - half, -Math.PI / 2 + half);
      else ctx.arc(x0, y0, R / 2, 0, Math.PI * 2);
    }, 1, DIM);
    // the helicopter at the middle
    stroke(() => { ctx.beginPath(); ctx.moveTo(x0, y0 - 5 * s); ctx.lineTo(x0, y0 + 5 * s); ctx.moveTo(x0 - 5 * s, y0); ctx.lineTo(x0 + 5 * s, y0); }, 1.2);
    // the beam (+ left)
    const beam = gtm ? rad.beam : wrapAngle(rad.beam - heli.heading);
    stroke(() => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 - Math.sin(beam) * R, y0 - Math.cos(beam) * R); }, 1, DIM);
    // the targets
    for (const t of rad.list) {
      const dx = t.x - heli.position.x, dz = t.z - heli.position.z;
      const rel = wrapAngle(Math.atan2(dx, dz) - heli.heading);
      const d = Math.min(1, Math.hypot(dx, dz) / SCOPE_RANGE) * R;
      const x = x0 - Math.sin(rel) * d, y = y0 - Math.cos(rel) * d;
      if (t === rad.selected) stroke(() => { ctx.beginPath(); ctx.rect(x - 4.5 * s, y - 4.5 * s, 9 * s, 9 * s); }, 1.3);
      else stroke(() => { ctx.beginPath(); ctx.arc(x, y, 2 * s, 0, Math.PI * 2); }, 1.3);
    }
    text(`FCR ${rad.mode.toUpperCase()}`, x0, y0 + R * (gtm ? 0.3 : 1) + 14 * s, 'center', 12 * s);
    text(`${rad.list.length} TGT  ${SCOPE_RANGE / 1000}KM`, x0, y0 + R * (gtm ? 0.3 : 1) + 28 * s, 'center', 10 * s, DIM);
  }

  // `r`: apache-weapons.js readout(); `visible`: whether it's drawn at all; `camera`: the view it's drawn over
  let last = performance.now();
  function draw(r, visible, camera) {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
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

    if (camera && r.heli) drawFlight(r, camera, s, dt);
    const rad = r.radar;
    if (rad && rad.mode !== 'off' && camera && r.heli) {
      for (const t of rad.list) t.label = rad.classes?.[t.cls]?.name ?? t.cls.toUpperCase();
      drawTargets(rad, camera, r.heli, s);
      drawScope(rad, r.heli, s);
    } else if (rad) {
      text('FCR OFF', w - 40 * s, h - 230 * s, 'right', 12 * s, DIM);
    }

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
