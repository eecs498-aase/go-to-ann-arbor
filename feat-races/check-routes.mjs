// Checks the race routes against the game's road graph (GEO.roadGraph in Web/js/city-geodata.js).
// Each leg is [street, from cross street, to cross street]. For each leg it prints the length, the speed limit,
// and whether any link is driven the wrong way on a one-way street; at the end, whether the loop closes.
// Usage (from the repo root): node --no-warnings feat-races/check-routes.mjs
// Or with your own legs:     node --no-warnings feat-races/check-routes.mjs '{"Name": [["S Main St","W Huron St","W William St"], ...]}'
// Add a third argument, 'a|b', to list the street names containing a or b.
// Emit a track as a RACE_TRACKS entry (prints only, writes no files):  node --no-warnings feat-races/check-routes.mjs --emit downtown
const TRACKS = {
  'Downtown Loop': [['S Main St', 'W Huron St', 'W William St'], ['E William St', 'S Main St', 'S Division St'], ['S Division St', 'E William St', 'E Huron St'], ['E Huron St', 'S Division St', 'S Main St']],
  'Big House Circuit': [['E Stadium Blvd', 'S Main St', 'Kipke Dr'], ['Kipke Dr', 'E Stadium Blvd', 'Greene St'], ['Greene St', 'Kipke Dr', 'E Hoover Ave'], ['E Hoover Ave', 'Greene St', 'S Main St'], ['S Main St', 'E Hoover Ave', 'E Stadium Blvd']],
  'Central Campus': [['S State St', 'N University Ave', 'E Madison St'], ['E Madison St', 'S State St', 'Thompson St'], ['Thompson St', 'E Madison St', 'E Liberty St'], ['E Liberty St', 'Thompson St', 'S State St'], ['S State St', 'E Liberty St', 'E Huron St'], ['E Huron St', 'S State St', 'Fletcher St'], ['Fletcher St', 'E Huron St', 'N University Ave'], ['N University Ave', 'Fletcher St', 'S State St']],
};
const { GEO } = await import(new URL('../Web/js/city-geodata.js', import.meta.url).href);
const RG = GEO.roadGraph, N = RG.nodes, names = RG.names;
const nNodes = N.length / 2;
// node -> set of street names
const nodeNames = Array.from({ length: nNodes }, () => new Set());
const adj = Array.from({ length: nNodes }, () => []);
RG.links.forEach((L, i) => {
  const [a, b, nm, w, lanes, dir, inner, cls] = L;
  nodeNames[a].add(names[nm]); nodeNames[b].add(names[nm]);
  let len = 0, x = N[a*2], z = N[a*2+1];
  const pts = [...(inner||[]), N[b*2], N[b*2+1]];
  for (let k = 0; k < pts.length; k += 2) { len += Math.hypot(pts[k]-x, pts[k+1]-z); x = pts[k]; z = pts[k+1]; }
  adj[a].push({ to: b, len, li: i, ok: dir !== -1, dir });
  adj[b].push({ to: a, len, li: i, ok: dir !== 1, dir });
});
function junction(s1, s2) {
  const out = [];
  for (let i = 0; i < nNodes; i++) {
    const ns = [...nodeNames[i]].map(n => n.toLowerCase());
    if (ns.includes(s1.toLowerCase()) && ns.includes(s2.toLowerCase())) out.push(i);
  }
  return out;
}
function dijkstra(from, to, oneWays) {
  const dist = new Float64Array(nNodes).fill(Infinity), via = new Array(nNodes);
  dist[from] = 0; const q = [[0, from]];
  while (q.length) {
    q.sort((a,b)=>a[0]-b[0]); const [d,u] = q.shift();
    if (d > dist[u]) continue; if (u === to) break;
    for (const e of adj[u]) { if (oneWays && !e.ok) continue; const nd = d + e.len; if (nd < dist[e.to]) { dist[e.to] = nd; via[e.to] = { from: u, e }; q.push([nd, e.to]); } }
  }
  if (!isFinite(dist[to])) return null;
  const steps = []; for (let v = to; v !== from; v = via[v].from) steps.unshift(via[v].e);
  return { len: dist[to], steps };
}
// a leg = directly along one street from junction A to junction B: restrict to links named `street`
function along(street, from, to) {
  const dist = new Map([[from, 0]]), via = new Map(); const q = [[0, from]];
  while (q.length) {
    q.sort((a,b)=>a[0]-b[0]); const [d,u] = q.shift(); if (u === to) break;
    for (const e of adj[u]) {
      if (names[RG.links[e.li][2]].toLowerCase() !== street.toLowerCase()) continue;
      const nd = d + e.len; if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); via.set(e.to, { from: u, e }); q.push([nd, e.to]); }
    }
  }
  if (!dist.has(to)) return null;
  const steps = []; for (let v = to; v !== from; v = via.get(v).from) steps.unshift(via.get(v).e);
  return { len: dist.get(to), steps, wrongWay: steps.filter(e => !e.ok).length, mph: [...new Set(steps.map(e => RG.links[e.li][11]))] };
}
const pick = (js, ref) => ref == null ? js[0] : js.reduce((b, j) => Math.hypot(N[j*2]-ref[0], N[j*2+1]-ref[1]) < Math.hypot(N[b*2]-ref[0], N[b*2+1]-ref[1]) ? j : b);
const EMIT = process.argv[2] === '--emit' ? (process.argv[3] || '') : null;
// per track (for --emit): the world position where the lap starts and finishes, and the id/name/laps/circle spot
const META = {
  downtown: { name: 'Downtown Loop', laps: 3, spot: { x: 330, z: 24, radius: 3 }, start: { x: -19.2, z: 112 } },
  bighouse: { name: 'Big House Circuit', laps: 3, spot: { x: -120, z: 1712.5, radius: 3 }, start: { x: -70, z: 1711.5 } },
  campus: { name: 'Central Campus', laps: 2, spot: { x: 700, z: 521.4, radius: 3 }, start: { x: 628, z: 165 } },
};
const tracks = EMIT != null ? Object.fromEntries(Object.entries(TRACKS).filter(([n]) => META[EMIT]?.name === n)) : process.argv[2] ? JSON.parse(process.argv[2]) : TRACKS;
if (EMIT != null && !Object.keys(tracks).length) { console.error(`--emit: no such track "${EMIT}" (known: ${Object.keys(META).join(', ')})`); process.exit(1); }
const emitted = {};
const say = EMIT == null ? console.log : () => {}; // (--emit prints only the entry)
for (const [tname, legs] of Object.entries(tracks)) {
  say(`\n=== ${tname}`);
  // legs: [street, fromCross, toCross]
  let total = 0, prevEnd = null, firstStart = null, pts = [];
  for (const [street, c1, c2] of legs) {
    const A = junction(street, c1), B = junction(street, c2);
    if (!A.length || !B.length) { say(`  !! ${street}: junction missing (${c1}: ${A.length}, ${c2}: ${B.length})`); prevEnd = null; continue; }
    let best = null;
    for (const a of (prevEnd != null && A.includes(prevEnd) ? [prevEnd] : A)) for (const b of B) {
      const r = along(street, a, b); if (r && (!best || r.len < best.r.len)) best = { a, b, r };
    }
    if (!best) { say(`  !! ${street} from ${c1} to ${c2}: not continuous along that street`); prevEnd = null; continue; }
    if (prevEnd != null && best.a !== prevEnd) say(`  ~~ gap: previous leg ended at node ${prevEnd}, this starts at ${best.a} (${Math.hypot(N[prevEnd*2]-N[best.a*2], N[prevEnd*2+1]-N[best.a*2+1]).toFixed(0)} m)`);
    total += best.r.len;
    // the leg's centreline as points [x, z, link width], each with how far along the lap it is (for --emit)
    {
      const pl = emitted[tname] ||= { pts: [], corners: [] };
      let at = best.a;
      for (const e of best.r.steps) {
        const L = RG.links[e.li], fwd = L[1] === e.to && L[0] === at, w = L[3];
        const inner = []; for (let k = 0; k < (L[6]?.length || 0); k += 2) inner.push([L[6][k], L[6][k + 1]]);
        if (!fwd) inner.reverse();
        if (!pl.pts.length) pl.pts.push([N[at*2], N[at*2+1], w]);
        for (const q of inner) pl.pts.push([q[0], q[1], w]);
        pl.pts.push([N[e.to*2], N[e.to*2+1], w]);
        at = e.to;
      }
      pl.corners.push(pl.pts.length - 1); // the junction this leg ends at
    }
    if (firstStart == null) firstStart = best.a;
    prevEnd = best.b;
    say(`  ${street.padEnd(18)} ${c1} -> ${c2}: ${best.r.len.toFixed(0)} m, ${best.r.wrongWay ? `WRONG WAY on ${best.r.wrongWay} links` : 'ok'}, mph ${best.r.mph.join('/')}  (${N[best.a*2]},${N[best.a*2+1]}) -> (${N[best.b*2]},${N[best.b*2+1]})`);
  }
  say(`  closes loop: ${prevEnd === firstStart}  lap ≈ ${total.toFixed(0)} m`);
}
if (EMIT != null) for (const [tname, { pts, corners }] of Object.entries(emitted)) {
  const m = META[EMIT];
  // lap length so far at each point; the loop closes back on pts[0]
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i-1] + Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]));
  const lap = cum[cum.length - 1];
  const at = (s) => { // x, z and road width at arc length s
    let i = 1; while (i < pts.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i-1]) / ((cum[i] - cum[i-1]) || 1), a = pts[i-1], b = pts[i];
    return [a[0] + (b[0]-a[0]) * t, a[1] + (b[1]-a[1]) * t, b[2], Math.atan2(b[0]-a[0], b[1]-a[1])];
  };
  // where the start line is: the point on the centreline nearest it
  let s0 = 0, bd = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i-1], b = pts[i], dx = b[0]-a[0], dz = b[1]-a[1], l2 = dx*dx + dz*dz || 1;
    const t = Math.max(0, Math.min(1, ((m.start.x-a[0])*dx + (m.start.z-a[1])*dz) / l2)), d = Math.hypot(a[0]+dx*t-m.start.x, a[1]+dz*t-m.start.z);
    if (d < bd) { bd = d; s0 = cum[i-1] + Math.sqrt(l2) * t; }
  }
  // a checkpoint at each corner and, along each leg, evenly about every 120 m
  const marks = [];
  let from = 0;
  for (const ci of corners) {
    const to = cum[ci], n = Math.max(1, Math.round((to - from) / 120));
    for (let k = 1; k <= n; k++) marks.push(from + (to - from) * k / n);
    from = to;
  }
  const along = (s) => ((s - s0) % lap + lap) % lap;
  const gates = marks.map((s) => along(s)).filter((d) => d > 30 && d < lap - 30).sort((a, b) => a - b).concat([lap]);
  const W = (w) => Math.round((w + 4) * 10) / 10;
  console.log(`// ${tname}: ${gates.length} checkpoints, lap ${lap.toFixed(0)} m, start at ${s0.toFixed(0)} m along the walked legs (${bd.toFixed(1)} m off the road centre)`);
  const st = at(s0);
  console.log(`{ id: '${EMIT}', name: '${m.name}', laps: ${m.laps},`);
  console.log(`  spot: { x: ${m.spot.x}, z: ${m.spot.z}, radius: ${m.spot.radius} },`);
  console.log(`  start: { x: ${st[0].toFixed(1)}, z: ${st[1].toFixed(1)}, heading: ${st[3].toFixed(3)} },`);
  // the parked cars to take away while racing: along the centreline simplified to within a metre, [x0, z0, x1, z1, half width]
  const dp = (a, b) => { // Douglas-Peucker on pts[a..b]
    let worst = -1, wd = 1;
    const [ax, az] = pts[a], [bx, bz] = pts[b], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, ((pts[i][0]-ax)*ex + (pts[i][1]-az)*ez) / l2)), d = Math.hypot(ax+ex*t-pts[i][0], az+ez*t-pts[i][1]);
      if (d > wd) { wd = d; worst = i; }
    }
    return worst < 0 ? [a, b] : [...dp(a, worst).slice(0, -1), ...dp(worst, b)];
  };
  const keep = dp(0, pts.length - 1), hide = [];
  for (let i = 1; i < keep.length; i++) { const a = pts[keep[i-1]], b = pts[keep[i]]; hide.push(`[${a[0].toFixed(0)}, ${a[1].toFixed(0)}, ${b[0].toFixed(0)}, ${b[1].toFixed(0)}, 3.8]`); }
  console.log(`  hide: [${hide.join(', ')}],`);
  console.log(`  medals: { gold: 0, silver: 0, bronze: 0 },`);
  console.log(`  checkpoints: [ // [x, z, gate width], the last is the finish`);
  for (const d of gates) { const p = at((s0 + d) % lap); console.log(`    [${p[0].toFixed(1)}, ${p[1].toFixed(1)}, ${W(p[2])}],`); }
  console.log(`  ] },`);
}
if (EMIT == null && process.argv[3]) for (const q of process.argv[3].split('|')) console.log('name?', q, '→', names.filter(n => n.toLowerCase().includes(q.toLowerCase())).join(', '));
