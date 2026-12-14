import * as THREE from 'three/webgpu';

// The Apache's helmet display, IHADSS (design.md 5.5, design-p2-p3-p4-fusion-zh.md 3.4):
// - Flight symbology (heading tape, airspeed, radar/barometric altitude, VSI, torque, horizon, pitch ladder, VV)
// - P1/P2: LOS reticle, laser range, rocket steering cursor, FCR target symbols & scope
// - P3: missile launch constraint box (solid RDY / double LOAL / dashed blocked), Stinger IR seeker ring & lock diamond,
//   LASE TRK spot box & LASE BLK warning, compact in-flight missile status line, Spike NLOS EO viewfinder & status bar
// - P4 + ASE: flare count (FLR), two-stage RWR LOCK (amber) & MISSILE MAW (red) warnings with directional bearing chevrons

const GREEN = '#5dff6a';
const DIM = 'rgba(93, 255, 106, 0.45)';
const AMBER = '#ffb84d';
const RED = '#ff4b4b';
const SHADOW = 'rgba(0, 20, 0, 0.82)';
const PILL_BG = 'rgba(8, 16, 10, 0.78)';
const KT = 1.94384, FT = 3.28084;
const GROUND_MSL = 270;
const SCOPE_RANGE = 4000;
const DEG = Math.PI / 180;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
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

  function stroke(path, width = 1.6, color = GREEN) {
    ctx.lineWidth = width + 2; ctx.strokeStyle = SHADOW; path(); ctx.stroke();
    ctx.lineWidth = width; ctx.strokeStyle = color; path(); ctx.stroke();
  }
  function text(s, x, y, align = 'left', size = 15, color = GREEN) {
    ctx.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.2; ctx.strokeStyle = SHADOW; ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function pill(x, y, pw, ph, border = GREEN) {
    ctx.fillStyle = PILL_BG;
    ctx.fillRect(x, y, pw, ph);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = border;
    ctx.strokeRect(x, y, pw, ph);
  }

  const at = { x: 0, y: 0 };
  function project(camera, x, y, z) {
    _v.set(x, y, z).project(camera);
    if (_v.z > 1 || _v.z < -1) return null;
    at.x = (_v.x + 1) / 2 * w; at.y = (1 - _v.y) / 2 * h;
    return at;
  }
  function cameraYaw(camera) {
    _v.set(0, 0, -1).applyQuaternion(camera.quaternion);
    return Math.atan2(_v.x, _v.z);
  }

  // --- flight ------------------------------------------------------------------------------------------------------------
  function drawFlight(r, camera, s, dt) {
    const heli = r.heli, cx = w / 2, cy = h / 2;
    const hdg = compass(heli.heading);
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

    const kt = Math.abs(heli.speed) * KT;
    const sx = cx - 230 * s, ax = cx + 230 * s;
    text(String(Math.round(kt)).padStart(3, ' '), sx, cy, 'right', 18 * s);
    text('KTS', sx, cy + 18 * s, 'right', 11 * s);
    const radAlt = Math.max(0, r.agl * FT);
    text(radAlt < 1000 ? `R${Math.round(radAlt)}` : `R${Math.round(radAlt / 10) * 10}`, ax, cy, 'left', 18 * s);
    text(`${Math.round((heli.position.y + GROUND_MSL) * FT / 10) * 10} MSL`, ax, cy + 18 * s, 'left', 11 * s);
    vsSmooth += (heli.verticalSpeed - vsSmooth) * Math.min(1, dt * 6);
    {
      const vx = ax - 14 * s, span = 52 * s;
      stroke(() => {
        ctx.beginPath(); ctx.moveTo(vx, cy - span); ctx.lineTo(vx, cy + span);
        for (const k of [-1, -0.5, 0, 0.5, 1]) { ctx.moveTo(vx - (k === 0 ? 7 : 4) * s, cy - k * span); ctx.lineTo(vx, cy - k * span); }
      }, 1.2);
      const fpm = vsSmooth * FT * 60, k = Math.max(-1, Math.min(1, fpm / 1000));
      stroke(() => { ctx.beginPath(); ctx.moveTo(vx + 1 * s, cy - k * span); ctx.lineTo(vx + 9 * s, cy - k * span - 5 * s); ctx.lineTo(vx + 9 * s, cy - k * span + 5 * s); ctx.closePath(); }, 1.4);
    }
    const trq = Math.max(0, Math.min(120, (r.agl < 0.2 ? 18 : 58) + heli.verticalSpeed * 2.6 + Math.abs(heli.speed) * 0.25 + Math.abs(heli.rollAngle || 0) * 30));
    trqSmooth += (trq - trqSmooth) * Math.min(1, dt * 3);
    text(`${Math.round(trqSmooth)}%`, sx, cy - 64 * s, 'right', 15 * s);
    text('TRQ', sx, cy - 48 * s, 'right', 11 * s);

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

    if (r.agl < 9 && r.agl > 0.3 && heli.verticalSpeed < -2.5) text('ALT LOW', cx, cy + 86 * s, 'center', 16 * s, AMBER);
  }

  // --- radar targets ------------------------------------------------------------------------------------------------------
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
        ctx.moveTo(x - hw * 0.6 + 2.2 * k, y + hh + 2.5 * k); ctx.arc(x - hw * 0.6, y + hh + 2.5 * k, 2.2 * k, 0, Math.PI * 2);
        ctx.moveTo(x + hw * 0.6 + 2.2 * k, y + hh + 2.5 * k); ctx.arc(x + hw * 0.6, y + hh + 2.5 * k, 2.2 * k, 0, Math.PI * 2);
      }
    }, 1.3);
    if (cls === 'police') text('P', x, y, 'center', 8 * k);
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
    if (sel) {
      const pt = project(camera, sel.x, sel.y, sel.z);
      const inView = pt && pt.x > 0 && pt.x < w && pt.y > 0 && pt.y < h;
      if (!inView) {
        const rel = wrapAngle(Math.atan2(sel.x - heli.position.x, sel.z - heli.position.z) - cameraYaw(camera));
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

  function drawScope(rad, heli, s, weapon) {
    const R = 62 * s, x0 = w - R - 40 * s, y0 = h - R - 230 * s;
    const gtm = rad.mode === 'gtm';
    const half = rad.sector / 2;
    stroke(() => {
      ctx.beginPath();
      if (gtm) {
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
    stroke(() => { ctx.beginPath(); ctx.moveTo(x0, y0 - 5 * s); ctx.lineTo(x0, y0 + 5 * s); ctx.moveTo(x0 - 5 * s, y0); ctx.lineTo(x0 + 5 * s, y0); }, 1.2);
    const beam = gtm ? rad.beam : wrapAngle(rad.beam - heli.heading);
    stroke(() => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 - Math.sin(beam) * R, y0 - Math.cos(beam) * R); }, 1, DIM);
    for (const t of rad.list) {
      const dx = t.x - heli.position.x, dz = t.z - heli.position.z;
      const rel = wrapAngle(Math.atan2(dx, dz) - heli.heading);
      const d = Math.min(1, Math.hypot(dx, dz) / SCOPE_RANGE) * R;
      const x = x0 - Math.sin(rel) * d, y = y0 - Math.cos(rel) * d;
      if (t === rad.selected) stroke(() => { ctx.beginPath(); ctx.rect(x - 4.5 * s, y - 4.5 * s, 9 * s, 9 * s); }, 1.3);
      else stroke(() => { ctx.beginPath(); ctx.arc(x, y, 2 * s, 0, Math.PI * 2); }, 1.3);
    }
    const base = y0 + R * (gtm ? 0.3 : 1);
    text(`FCR ${rad.mode.toUpperCase()}`, x0, base + 14 * s, 'center', 12 * s);
    text(`${rad.list.length} TGT  ${SCOPE_RANGE / 1000}KM`, x0, base + 28 * s, 'center', 10 * s, DIM);
    if (rad.lost) text('TGT LOST', x0, base + 44 * s, 'center', 11 * s, AMBER);
    else if (weapon === 'stinger' && gtm) text('PRESS [U] ATM', x0, base + 44 * s, 'center', 10 * s, AMBER);
  }

  // --- ASE two-stage warning symbology (RWR LOCK -> MISSILE MAW) -------------------------------------------------------
  function drawASE(ase, camera, s, now) {
    if (!ase || !camera) return;
    const cx = w / 2, cy = h / 2;
    const blink = Math.floor(now / 180) % 2 === 0;
    const drawBearingArrow = (worldBearing, color, label) => {
      const rel = wrapAngle(worldBearing - cameraYaw(camera));
      const a = -rel;
      const R = 112 * s;
      const x = cx + Math.sin(a) * R, y = cy - Math.cos(a) * R;
      const ux = Math.sin(a), uy = -Math.cos(a);
      stroke(() => {
        ctx.beginPath();
        ctx.moveTo(x + ux * 14 * s, y + uy * 14 * s);
        ctx.lineTo(x - uy * 8 * s, y + ux * 8 * s);
        ctx.lineTo(x + uy * 8 * s, y - ux * 8 * s);
        ctx.closePath();
      }, 2.0, color);
      if (label) text(label, x + ux * 24 * s, y + uy * 24 * s, 'center', 11 * s, color);
    };

    if (ase.impact) {
      text('IMPACT', cx, cy - 118 * s, 'center', 22 * s, RED);
    } else if (ase.mawActive) {
      drawBearingArrow(ase.mawBearing, RED, `${Math.round(ase.mawRange)}M`);
      if (blink) {
        const bw = 248 * s, bh = 28 * s;
        pill(cx - bw / 2, cy - 134 * s, bw, bh, RED);
        text('MISSILE · [J] FLARES', cx, cy - 120 * s, 'center', 15 * s, RED);
      }
    } else if (ase.rwrLock) {
      drawBearingArrow(ase.rwrBearing, AMBER, 'RWR');
      const bw = 186 * s, bh = 26 * s;
      pill(cx - bw / 2, cy - 132 * s, bw, bh, AMBER);
      text(blink ? 'RWR LOCK' : 'RWR TRACK', cx, cy - 119 * s, 'center', 14 * s, AMBER);
      // Lock countdown bar
      const prog = Math.max(0, Math.min(1, ase.rwrProgress));
      ctx.fillStyle = AMBER;
      ctx.fillRect(cx - bw / 2 + 2, cy - 104 * s, (bw - 4) * prog, 3 * s);
    } else if (ase.evaded) {
      text('MSL EVADED', cx, cy - 118 * s, 'center', 16 * s, GREEN);
    }
  }

  // --- Spike NLOS EO Missile Camera HUD (design-p2-p3-p4-zh.md & fusion-zh.md 3.3C) ------------------------------------
  function drawSpikeCam(sc, camera, s) {
    const cx = w / 2, cy = h / 2;
    // Subtle EO viewfinder vignette border & corner brackets
    const pad = 34 * s, cLen = 28 * s;
    stroke(() => {
      ctx.beginPath();
      for (const [x, y, ux, uy] of [
        [pad, pad + 36 * s, 1, 1], [w - pad, pad + 36 * s, -1, 1],
        [pad, h - pad - 36 * s, 1, -1], [w - pad, h - pad - 36 * s, -1, -1]
      ]) {
        ctx.moveTo(x + ux * cLen, y); ctx.lineTo(x, y); ctx.lineTo(x, y + uy * cLen);
      }
    }, 1.5, DIM);

    // Precision EO crosshair
    const a = 12 * s, b = 42 * s;
    stroke(() => {
      ctx.beginPath();
      ctx.moveTo(cx - b, cy); ctx.lineTo(cx - a, cy);
      ctx.moveTo(cx + a, cy); ctx.lineTo(cx + b, cy);
      ctx.moveTo(cx, cy - b); ctx.lineTo(cx, cy - a);
      ctx.moveTo(cx, cy + a); ctx.lineTo(cx, cy + b);
      ctx.rect(cx - 10 * s, cy - 10 * s, 20 * s, 20 * s);
    }, 1.5, GREEN);

    // Optical lock box projected over locked target
    if (sc.lockedTarget && camera) {
      const pt = project(camera, sc.lockedTarget.x, sc.lockedTarget.y, sc.lockedTarget.z);
      if (pt) {
        const lb = 18 * s;
        stroke(() => { ctx.beginPath(); ctx.rect(pt.x - lb, pt.y - lb, lb * 2, lb * 2); }, 2.0, GREEN);
        text('OPTICAL LOCK', pt.x, pt.y - lb - 12 * s, 'center', 12 * s, GREEN);
      }
    }

    // Top telemetry strip
    const fovLabel = sc.fov <= 15 ? 'NARROW' : sc.fov <= 32 ? 'MED' : 'WIDE';
    const topStr = `SPIKE NLOS · EO   ALT ${sc.alt}M   SPD ${sc.spd}M/S   RNG ${(sc.rng / 1000).toFixed(1)}KM   FOV ${fovLabel}`;
    const tw = Math.min(w - 40, topStr.length * 8.4 * s + 24);
    pill(cx - tw / 2, 74 * s, tw, 26 * s, DIM);
    text(topStr, cx, 87 * s, 'center', 12.5 * s, GREEN);

    // Bottom status bar (clear mode ownership, remaining time, and explicit [Esc] Back)
    const modeTag = sc.live ? `SPIKE CAM · ${sc.mode} · ${sc.rem}s` : 'SPIKE CAM · IMPACT';
    const hints = sc.mode === 'MANUAL' ? '[;] Auto   [Click] Lock   [Esc] Back' : sc.mode === 'LOCKED' ? '[Esc] Back' : '[Drag/WASD] Steer   [Click] Lock   [Esc] Back';
    const narrow = w < 720;
    const barStr = narrow ? `${modeTag}   [Esc] Back` : `${modeTag}     ${hints}`;
    const bw = Math.min(w - 32, barStr.length * 8.3 * s + 32);
    const by = h - 62 * s;
    pill(cx - bw / 2, by, bw, 30 * s, GREEN);
    text(barStr, cx, by + 15 * s, 'center', 13 * s, GREEN);

    // Left badge: Aircraft is safely in AUTO-HOVER HOLD
    if (!narrow) {
      const hw = 148 * s;
      pill(24 * s, by, hw, 30 * s, DIM);
      text('ACFT HOVER HOLD', 24 * s + hw / 2, by + 15 * s, 'center', 11.5 * s, GREEN);
    }
  }

  // --- main draw ---------------------------------------------------------------------------------------------------------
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

    const msl = r.missiles;
    if (msl?.spikeCam?.active) {
      drawSpikeCam(msl.spikeCam, camera, s);
      if (msl.ase) drawASE(msl.ase, camera, s, now);
      return;
    }

    if (camera && r.heli) drawFlight(r, camera, s, dt);
    const rad = r.radar;
    if (rad && rad.mode !== 'off' && camera && r.heli) {
      for (const t of rad.list) t.label = rad.classes?.[t.cls]?.name ?? t.cls.toUpperCase();
      drawTargets(rad, camera, r.heli, s);
      drawScope(rad, r.heli, s, r.weapon);
    } else if (rad) {
      text('FCR OFF', w - 40 * s, h - 230 * s, 'right', 12 * s, DIM);
    }

    // Center LOS reticle
    const a = 9 * s, b = 26 * s;
    stroke(() => {
      ctx.beginPath();
      ctx.moveTo(cx - b, cy); ctx.lineTo(cx - a, cy);
      ctx.moveTo(cx + a, cy); ctx.lineTo(cx + b, cy);
      ctx.moveTo(cx, cy - b); ctx.lineTo(cx, cy - a);
      ctx.moveTo(cx, cy + a); ctx.lineTo(cx, cy + b);
    });

    // Laser designator ring & tracked laser spot marker
    const lt = r.laserTrack;
    if (r.laser) {
      stroke(() => { ctx.beginPath(); ctx.arc(cx, cy, 34 * s, 0, Math.PI * 2); }, 1.2, lt?.blocked ? AMBER : GREEN);
      if (lt?.tracking && !lt.blocked && camera) {
        const pt = project(camera, lt.x, lt.y + 0.8, lt.z);
        if (pt) {
          const lb = 11 * s;
          stroke(() => {
            ctx.beginPath();
            ctx.moveTo(pt.x - lb, pt.y - lb); ctx.lineTo(pt.x + lb, pt.y + lb);
            ctx.moveTo(pt.x + lb, pt.y - lb); ctx.lineTo(pt.x - lb, pt.y + lb);
          }, 1.5, GREEN);
        }
      }
    }

    // Rockets steering cursor
    if (r.weapon === 'hydra') {
      const span = 140 * s;
      const off = Math.max(-1, Math.min(1, r.rocketAz / (r.rocketAzLimit * 3)));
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

    // Missile launch constraint box (Hellfire, JAGM, Spike)
    if (r.weapon === 'hellfire' || r.weapon === 'jagm' || r.weapon === 'spike') {
      const env = r.mslEnv || {};
      const box = 42 * s;
      ctx.setLineDash(env.canFire ? [] : [6 * s, 5 * s]);
      stroke(() => { ctx.beginPath(); ctx.rect(cx - box, cy - box, box * 2, box * 2); }, env.canFire ? 1.8 : 1.2, env.canFire ? GREEN : DIM);
      ctx.setLineDash([]);
      if (env.canFire && env.loal) {
        const ib = 37 * s;
        stroke(() => { ctx.beginPath(); ctx.rect(cx - ib, cy - ib, ib * 2, ib * 2); }, 1.0, DIM);
      }
    }

    // Stinger IR seeker circle & lock diamond
    if (r.weapon === 'stinger' && msl?.seeker) {
      const sk = msl.seeker;
      const sr = 66 * s;
      ctx.setLineDash(sk.locked ? [] : [7 * s, 6 * s]);
      stroke(() => { ctx.beginPath(); ctx.arc(cx, cy, sr, 0, Math.PI * 2); }, sk.locked ? 1.8 : 1.3, sk.locked ? GREEN : DIM);
      ctx.setLineDash([]);
      if ((sk.acquiring || sk.locked) && camera) {
        const pt = project(camera, sk.tx, sk.ty, sk.tz);
        if (pt) {
          const dr = (sk.locked ? 14 : 26 - sk.progress * 12) * s;
          stroke(() => {
            ctx.beginPath();
            ctx.moveTo(pt.x, pt.y - dr); ctx.lineTo(pt.x + dr, pt.y);
            ctx.lineTo(pt.x, pt.y + dr); ctx.lineTo(pt.x - dr, pt.y);
            ctx.closePath();
          }, sk.locked ? 2.0 : 1.3, sk.aspect === 'FLARE' ? AMBER : GREEN);
          const tag = sk.locked ? `LOCK ${sk.aspect} ${(sk.range / 1000).toFixed(1)}KM` : `ACQ ${Math.round(sk.progress * 100)}%`;
          text(tag, pt.x, pt.y + dr + 13 * s, 'center', 11 * s, sk.aspect === 'FLARE' ? AMBER : GREEN);
        }
      }
    }

    // Laser range & designator state beside reticle
    const L = r.los;
    text(L.hit ? `L${String(Math.round(L.range)).padStart(4, '0')}` : 'L----', cx + 46 * s, cy + 46 * s, 'left', 15 * s);
    if (r.laser) {
      const lStr = lt?.blocked ? 'LASE BLK' : lt?.tracking ? 'LASE TRK' : 'LASE';
      text(lStr, cx - 46 * s, cy + 46 * s, 'right', 15 * s, lt?.blocked ? AMBER : GREEN);
    }

    // Bottom-left weapon block + submode + flares + in-flight missile line
    const x0 = cx - 250 * s, y0 = cy + 106 * s;
    const headStr = r.hellfireCounts ? `MSL ${r.hellfireCounts.L}L/${r.hellfireCounts.K}K` : `${r.name} ${r.left}`;
    text(headStr, x0, y0, 'left', 18 * s);
    const subStr = r.weapon === 'gun' ? `BURST ${r.quantity}` : r.weapon === 'hydra' ? `SALVO ${r.quantity}` : r.submode || '';
    if (subStr) text(subStr, x0, y0 + 21 * s, 'left', 13.5 * s);
    const flrColor = r.flares <= 0 ? RED : r.flares <= 6 ? AMBER : GREEN;
    text(`FLR ${r.flares}${r.flares <= 6 && r.flares > 0 ? ' LOW' : ''}`, x0, y0 + 42 * s, 'left', 13.5 * s, flrColor);

    if (msl?.inFlight) {
      const inf = msl.inFlight;
      const stColor = inf.state === 'DECOYED' || inf.state === 'STALL' || inf.state === 'BALLISTIC' ? AMBER : GREEN;
      const infStr = inf.canCam ? `${inf.name} ${inf.rem}s [;] CAM` : `${inf.name} TOF ${String(inf.tof).padStart(2, '0')}s ${inf.state}`;
      text(infStr, x0, y0 + 62 * s, 'left', 12.5 * s, stColor);
    }

    // Center weapon readiness / constraint warning
    let warn = '';
    let warnColor = GREEN;
    if (r.weapon === 'gun') warn = r.left <= 0 ? 'GUN EMPTY' : r.gunLimit ? 'LIMIT' : '';
    else if (r.weapon === 'hydra') warn = r.left <= 0 ? 'NO RKTS' : !r.rocketOk ? 'ALIGN' : '';
    else if (r.mslEnv?.reason) { warn = r.mslEnv.reason; warnColor = r.mslEnv.canFire ? DIM : AMBER; }
    if (warn) text(warn, cx, cy - 58 * s, 'center', 15 * s, warnColor);

    // ASE RWR / MAW warnings
    if (msl?.ase) drawASE(msl.ase, camera, s, now);
  }

  function dispose() { canvas.remove(); }

  return { draw, dispose };
}

export { createApacheHud };
