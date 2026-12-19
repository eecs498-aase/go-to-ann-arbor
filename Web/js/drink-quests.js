import { normalizeName } from './quest-profile.js';
import { fullWindowOpen, isOpen } from './shop-hours.js';
import { polygonContains, polygonSegmentFraction } from './building-collision.js';

// Approved source inventory; data changes require an explicit fixture/design review.
export const SOURCE_MANIFEST = [[0,"bar","Casey's Tavern",334.4,-912.1],[5,"cafe","Starbucks",4974,2666.6],[7,"bar","Good Time Charley's",1119.3,527.6],[12,"bar","Ashley's Ann Arbor",616.8,174],[19,"bar","Gandy Dancer Jazz",528.9,-843.3],[32,"cafe","Curious Coffee",-16.6,-368],[34,"cafe","Starbucks",614.4,19.4],[42,"bar","Old German",-106.2,-129.6],[45,"bar","Jolly Pumpkin",-8.1,54.4],[55,"bar","Conor O'Neill's",-34,82.1],[70,"cafe","Amer's Delicatessen",615.8,91.8],[71,"cafe","Chicago Reds",615.9,98.9],[73,"cafe","Sharetea",615.6,76.5],[82,"bar","Scorekeepers",514.7,81.5],[83,"cafe","UniTea",505.1,211.6],[89,"cafe","Afternoon Delight",175.6,2.1],[91,"cafe","Fireside Roast",2522.8,-1225.3],[96,"cafe","Bert's Cafe",930.4,488.9],[99,"cafe","M-36 Coffee Roasters",1052.7,507.5],[111,"cafe","Juicy Kitchen",-2661.2,-1782.9],[114,"cafe","Roos Roast",1171.8,2724.2],[122,"cafe","Starbucks",3519.8,-2564.3],[143,"bar","Old Town Tavern",-111,-10],[152,"bar","Wolverine State Brewing Co.",-2157.9,1154.3],[156,"cafe","Biggby Coffee",-2591.4,1.4],[159,"cafe","Pilar's Coffeehouse",-2409.7,652.6],[169,"cafe","The Jefferson Market",-572.8,419.2],[182,"cafe","Sweetwaters",-104.7,-86.8],[183,"bar","Alley Bar",-75.9,-4.5],[191,"bar","Rick's American Cafe",1147.6,576.9],[192,"bar","The Brown Jug",1161.7,525.6],[193,"bar","Champs Lounge",1221.2,524.7],[194,"cafe","Quickly",1228.8,524.6],[197,"cafe","Turkish Village Cafe",69,21.5],[201,"cafe","Stray Hen Cafe",382.9,-90],[204,"cafe","RoosRoast Coffee",51.9,1],[211,"cafe","Moka and Co",-10.6,114.9],[220,"cafe","Vertex Coffee Roasters",1364.6,501.8],[227,"cafe","Café Zola",-77.2,-105.4],[230,"cafe","Hillel Cafe",1497.5,790.6],[252,"bar","HopCat",534.4,80.1],[258,"cafe","Crazy Wisdom Tearoom",-25.3,-140.2],[261,"cafe","Ding Tea",554.8,191.1],[274,"cafe","TeaHaus",107,-312.4],[275,"cafe","TeaHaus",107.2,-317.2],[294,"bar","The Grotto - Watering Hole",-104.4,17.5],[295,"cafe","Sweetwaters",546.7,40.6],[299,"cafe","Tea Ninja",523.9,20],[314,"cafe","Biggby Coffee",3958,5455.2],[316,"cafe","The Drip House",-172.4,1674.8],[319,"bar","mash",135.3,-96.5],[333,"cafe","Lab Cafe",475.3,17.5],[341,"bar","The Last Word",-251.1,-194.1],[384,"cafe","Jasmine",516.2,179.1],[403,"bar","The Blind Pig / 8 Ball Saloon",-230,-61.7],[409,"cafe","Hyperion Coffee Co",-66.2,15.7],[424,"cafe","Sweetwaters Coffee & Tea",572.6,457.9],[425,"bar","The Garage Bar",1127.7,617.4],[429,"bar","LIVE",-224.8,-169.9],[443,"cafe","Grand Grounds",1741.8,-208.5],[453,"cafe","Cupsnchai",76.3,-21.2],[465,"cafe","Songbird Café",3417.8,-2669.6],[466,"bar","Bløm Mead + Cider",81.3,-155.7],[467,"cafe","Curious Coffee",81,-148.2],[471,"bar","North Star Lounge",191.7,-406.5],[484,"cafe","UMMA Cafe",716.6,489.5],[485,"cafe","Hazel Coffee Co.",1816.3,2617.6],[486,"cafe","Recess Work & Play Cafe",-129.3,-45.6],[490,"cafe","Misfit Society Coffee Club",1052.5,569.8],[503,"bar","Uplift",-230.3,-48.2],[525,"cafe","The Common Cup",1646.2,619.2],[575,"bar","Fraser's Pub",1765.1,2499.4],[626,"cafe","Tim Hortons",850.9,5558],[664,"bar","Homes Brewery",-2469.5,-71],[673,"cafe","Bearclaw Coffee Co.",2998.2,2217.5],[697,"cafe","Rawaq Cafe",-3259.7,-303],[705,"cafe","Jabal Coffee House",351.3,-216.3],[723,"cafe","Argus Farm Stop - Packard Cafe",1078.8,1536.7]];
export const GROUP_OVERRIDES = Object.freeze([]);
export const RULES = Object.freeze({ preparationMs: 60000, objectiveCount: 3, minimumCents: 1500, priceCents: 500, rewardCents: 5000,
  abandonPenaltyCents: 500, minimumSeconds: 240, pace: 6, detour: 1.3, doorSeconds: 60,
  anchor: Object.freeze({ x: 598, z: 106 }), eligibilityRadius: 2000, spawnRadius: 40, spawnStep: 0.5, readinessTolerance: 0.5,
  cellOrigin: Object.freeze({ x: 0, z: 0 }), cellSize: 200, markerRadius: 25, purchaseRadius: 2.5,
  entranceOffsets: Object.freeze([0.6, 0.8, 1, 1.2, 1.4]), verticalTolerance: 1.5, continuityTolerance: 0.01,
  personRadius: 0.48, personHeight: 1.9, standingTolerance: 0.30, reachHeight: 0.90, reachMargin: 0.05,
  restrictions: Object.freeze(['transport', 'teleport', 'time', 'activity', 'split', 'quality', 'reset', 'flyover']) });
export const DEFINITIONS = Object.freeze([
  Object.freeze({ ...RULES, id: 'coffee-run', label: 'Coffee Run', category: 'cafe', period: 'day', buyLabel: 'Buy coffee' }),
  Object.freeze({ ...RULES, id: 'bar-run', label: 'Bar Run', category: 'bar', period: 'night', buyLabel: 'Buy drink' })
]);
export const inPeriod = (period, hour) => Number.isFinite(hour) && (period === 'day' ? hour >= 6 && hour < 18 : period === 'night' && (hour < 6 || hour >= 18));
export const destinationId = ({ category, name, x, z }) => JSON.stringify(['drink-destination', 1, category, normalizeName(name), Math.round(x), Math.round(z)]);
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const sourceOrder = (a, b) => a.x - b.x || a.z - b.z || a.sourceId - b.sourceId;
export function sourceInventory(signs, rawTypes, { pinned = true } = {}) {
  if (!signs || !rawTypes) return { status: 'catalog_loading', sources: [] };
  const rows = Array.isArray(signs.list) && !Array.isArray(signs.list[0]) ? Array.from({ length: Math.ceil(signs.list.length / 7) }, (_, i) => signs.list.slice(i * 7, i * 7 + 7)) : signs.list;
  if (!Array.isArray(signs.names) || !Array.isArray(signs.list) || !Array.isArray(rawTypes.types) || !Array.isArray(rawTypes.list) ||
      !['cafe', 'bar'].every((c) => rawTypes.types.includes(c)) || rows.length !== rawTypes.list.length || (pinned && rows.length !== 761)) return { status: 'catalog_fault', reason: 'source_shape', sources: [] };
  const sources = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], kind = rawTypes.list[i];
    if (!Array.isArray(row) || row.length !== 7 || !row.every(Number.isFinite) || !Number.isInteger(row[5]) || row[5] < 0 || row[5] >= signs.names.length ||
        typeof signs.names[row[5]] !== 'string' || !Number.isInteger(row[6]) || !Number.isInteger(kind) || !rawTypes.types[kind]) return { status: 'catalog_fault', reason: 'source_shape', sources: [] };
    const category = rawTypes.types[kind];
    if (category === 'cafe' || category === 'bar') sources.push({ sourceId: i, category, name: signs.names[row[5]], x: row[0], z: row[1] });
  }
  const manifest = sources.map((s) => [s.sourceId, s.category, s.name, s.x, s.z]);
  if (pinned && JSON.stringify(manifest) !== JSON.stringify(SOURCE_MANIFEST)) return { status: 'catalog_fault', reason: 'source_manifest', sources, manifest };
  return { status: 'ready', sources, manifest };
}
export function groupSources(sources, { separateBranches = () => false } = {}) {
  const remaining = [...sources].sort(sourceOrder), groups = [];
  while (remaining.length) {
    const canonical = remaining.shift(), members = [canonical];
    for (let i = 0; i < remaining.length;) {
      const s = remaining[i];
      if (s.category === canonical.category && normalizeName(s.name) === normalizeName(canonical.name) &&
          members.every((m) => Math.hypot(s.x - m.x, s.z - m.z) <= 12 && !separateBranches(s, m))) { members.push(s); remaining.splice(i, 1); }
      else i++;
    }
    groups.push({ id: destinationId(canonical), ...canonical, members });
  }
  const seen = new Set(), collisions = new Set();
  for (const g of groups) { if (seen.has(g.id)) collisions.add(g.category); seen.add(g.id); }
  return { groups, collisions: [...collisions] };
}
export const inRadius = (group, rules = RULES) => Math.hypot(group.x - rules.anchor.x, group.z - rules.anchor.z) <= rules.eligibilityRadius;
export function searchCell(point, rules = RULES) {
  const x = rules.cellOrigin.x + Math.floor((point.x - rules.cellOrigin.x) / rules.cellSize) * rules.cellSize;
  const z = rules.cellOrigin.z + Math.floor((point.z - rules.cellOrigin.z) / rules.cellSize) * rules.cellSize;
  return { id: `${x},${z}`, x, z, size: rules.cellSize };
}
export function areaLabel(point, { neighborhoodAt = () => '', historicDistrictAt = () => '', nearestRoads = () => [] } = {}) {
  const name = (v) => (typeof v === 'string' ? v : v?.name || '').trim();
  const area = name(neighborhoodAt(point.x, point.z)) || name(historicDistrictAt(point.x, point.z)) || 'State Street area';
  const roads = nearestRoads(point.x, point.z, 160).filter((r) => name(r) && (r.distance ?? r.dist ?? 0) <= 160)
    .sort((a, b) => (a.distance ?? a.dist ?? 0) - (b.distance ?? b.dist ?? 0) || cmp(name(a), name(b)));
  return area + (roads.length ? ` · near ${name(roads[0])}` : '');
}
export function doorway(bay) {
  const along = (bay.doorLeft ? -1 : 1) * (bay.width / 2 - 0.8);
  return { x: bay.x + bay.ux * along, y: bay.baseY, z: bay.z + bay.uz * along };
}
const bayOrder = (a, b) => a.x - b.x || a.z - b.z || a.width - b.width || a.ux - b.ux || a.uz - b.uz;
export function resolveEntrance(group, frontages, local, labels = {}, rules = RULES) {
  const defects = [];
  const identity={id:group.id,members:group.members.map(m=>m.sourceId)};
  const fault=(reason)=>({...identity,status:'catalog_fault',reason});
  // A source has one authoritative opening identity across its owned bays. Grouped
  // duplicate signs may differ from each other, but malformed ownership may not hide
  // behind an earlier valid representative or input-array order.
  const ownership=new Map();
  for(const member of group.members) {
    const matches=frontages.filter(b=>b.sign===member.sourceId&&b.own);
    if(matches.some(b=>b.category!==group.category||!Number.isSafeInteger(b.biz)) || new Set(matches.map(b=>b.biz)).size>1)
      return fault('opening_identity_conflict');
    for(const bay of matches) {
      const key=JSON.stringify([bay.x,bay.z,bay.width,bay.ux,bay.uz,bay.baseY]);
      const previous=ownership.get(key);
      if(previous && (previous.sign!==bay.sign || previous.doorLeft!==bay.doorLeft))return fault('ownership_conflict');
      ownership.set(key,bay);
    }
  }
  for (const member of [...group.members].sort(sourceOrder)) {
    const bays = frontages.filter((b) => b.sign === member.sourceId && b.own).sort(bayOrder);
    for (const bay of bays) {
      if (bay.category !== group.category || !Number.isSafeInteger(bay.biz)) return fault('opening_identity_conflict');
      if (bay.width < 2.4 || !bay.polygon || !Number.isFinite(bay.baseY)) { defects.push('invalid_owned_frontage'); continue; }
      const door = doorway(bay);
      for (const offset of rules.entranceOffsets) {
        const x = door.x + bay.nx * offset, z = door.z + bay.nz * offset;
        const ground = local.exteriorGroundAt(x, z, door.y);
        if (!ground.ready) return {...identity,status:'catalog_loading'};
        const standing = { x, y: ground.height, z };
        if (!Number.isFinite(standing.y) || Math.abs(standing.y - door.y) > rules.verticalTolerance || polygonContains(bay.polygon, x, z)) continue;
        if (!local.personSpaceClear(standing, { structural: true, rules })) continue;
        const from = { ...standing, y: standing.y + rules.reachHeight };
        const to = { x: door.x + bay.nx * rules.reachMargin, y: door.y + rules.reachHeight, z: door.z + bay.nz * rules.reachMargin };
        if (!local.reachClear(from, to, { structural: true, ignore: bay.record, rules })) continue;
        return { status: 'ready', ...group, interactionSignId: member.sourceId, biz: bay.biz, category: bay.category,
          bay: { sign: bay.sign, x: bay.x, z: bay.z, width: bay.width, ux: bay.ux, uz: bay.uz, doorLeft: bay.doorLeft },
          door, standing, nx: bay.nx, nz: bay.nz, polygon: bay.polygon, cell: searchCell(standing, rules), area: areaLabel(standing, labels), offset };
      }
      defects.push('no_clear_exterior_point');
    }
  }
  return { status: 'excluded', id: group.id, members: group.members.map((m) => m.sourceId), reason: defects[0] || 'no_owned_frontage' };
}
export function buildCatalog(inventory, frontages, local, labels, rules = RULES) {
  if (inventory.status !== 'ready' || !frontages) return { status: inventory.status === 'catalog_fault' ? 'catalog_fault' : 'catalog_loading', entries: [], inspection: [] };
  const { groups, collisions } = groupSources(inventory.sources), catalogs = {};
  const eligibleGroups=groups.filter(g=>inRadius(g,rules)),sourceGroups=new Map(),owned=new Map(),conflicts=new Set();
  for(const group of eligibleGroups)for(const member of group.members)sourceGroups.set(member.sourceId,group);
  for(const bay of frontages) {
    const group=bay.own&&sourceGroups.get(bay.sign);if(!group)continue;
    const key=JSON.stringify([bay.x,bay.z,bay.width,bay.ux,bay.uz,bay.baseY]),previous=owned.get(key);
    if(previous && previous.sign!==bay.sign){conflicts.add(group.id);conflicts.add(sourceGroups.get(previous.sign).id);}
    owned.set(key,bay);
  }
  for (const category of ['cafe', 'bar']) {
    const inspection = eligibleGroups.filter((g) => g.category === category).map((g) => conflicts.has(g.id) ? {status:'catalog_fault',reason:'ownership_conflict',id:g.id,members:g.members.map(m=>m.sourceId)} : resolveEntrance(g, frontages, local, labels, rules));
    const status = collisions.includes(category) || inspection.some((e) => e.status === 'catalog_fault') ? 'catalog_fault' : inspection.some((e) => e.status === 'catalog_loading') ? 'catalog_loading' : 'ready';
    catalogs[category] = { status, entries: inspection.filter((e) => e.status === 'ready').sort((a, b) => cmp(a.id, b.id)), inspection };
  }
  return catalogs;
}
export function shortestTour(spawn, targets) {
  if (targets.length !== 3) throw new Error('three_targets_required');
  const p = targets.map((t) => t.standing || t), d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  return Math.min(...[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]].map(([a,b,c]) => d(spawn,p[a]) + d(p[a],p[b]) + d(p[b],p[c])));
}
export const timeLimit = (tourMetres, rules = RULES) => Math.max(rules.minimumSeconds, 10 * Math.ceil((rules.detour * tourMetres / rules.pace + rules.doorSeconds) / 10));
export function drawTargets(entries, spawn, random, projection, rules = RULES) {
  const open = (e, ms) => fullWindowOpen(e.category, e.biz, projection(ms));
  const pool = entries.filter((e) => open(e, rules.preparationMs + rules.minimumSeconds * 1000)).sort((a, b) => cmp(a.id, b.id));
  if (pool.length < 3) return { ok: false, reason: 'preparation_failed', message: 'Too few venues stay open long enough' };
  for (let round = 0; round < 64; round++) {
    const copy = [...pool], targets = [];
    for (let i = 0; i < 3; i++) {
      const r = random();
      if (!Number.isFinite(r) || r < 0 || r >= 1) return { ok: false, reason: 'preparation_failed', message: 'Invalid random sample' };
      const j = i + Math.floor(r * (copy.length - i));
      [copy[i], copy[j]] = [copy[j], copy[i]]; targets.push(copy[i]);
    }
    const durationSeconds = timeLimit(shortestTour(spawn, targets), rules);
    if (targets.every((e) => open(e, rules.preparationMs + durationSeconds * 1000))) return { ok: true, targets, durationSeconds, rounds: round + 1 };
  }
  return { ok: false, reason: 'preparation_failed', message: 'Too few venues stay open long enough' };
}
export function entranceContinuous(frozen, current, tolerance = RULES.continuityTolerance) {
  return current?.status === 'ready' && frozen.interactionSignId === current.interactionSignId && frozen.biz === current.biz && frozen.category === current.category &&
    ['door', 'standing'].every((k) => Math.hypot(...['x','y','z'].map((axis) => frozen[k][axis] - current[k][axis])) <= tolerance);
}
export function purchaseEligible(entry, player, local, hour, rules = RULES) {
  if (!player || player.mode !== 'person' || !player.grounded || ['jumping','jumpPrep','swimming','riding','bus','sitting','swing','fall','ragdoll','chute'].some((k) => player[k])) return { ok: false, reason: 'on_foot_required' };
  if (!local.ready) return { ok: false, reason: local.reason || 'local_loading' };
  const { standing, door } = entry;
  if ([standing, door].some((p) => Math.hypot(player.x - p.x, player.z - p.z) > rules.purchaseRadius) ||
      Math.abs(player.y - standing.y) > rules.verticalTolerance || (player.x - door.x) * entry.nx + (player.z - door.z) * entry.nz <= 0 ||
      polygonContains(entry.polygon, player.x, player.z)) return { ok: false, reason: 'out_of_range' };
  const ground = local.exteriorGroundAt(player.x, player.z, standing.y);
  if (!ground.ready || !Number.isFinite(player.floorHeight) || Math.abs(player.y - ground.height) > rules.standingTolerance ||
      Math.abs(player.floorHeight - ground.height) > rules.standingTolerance || Math.abs(ground.height - standing.y) > rules.standingTolerance) return { ok: false, reason: 'wrong_floor' };
  if (![player, standing].every((p) => local.personSpaceClear(p, { rules })) || !local.reachClear({ ...player, y: ground.height + rules.reachHeight }, { ...standing, y: standing.y + rules.reachHeight }, { rules })) return { ok: false, reason: 'Entrance temporarily blocked' };
  return isOpen(entry.category, entry.biz, hour) ? { ok: true } : { ok: false, reason: 'Venue closed' };
}
// Segment/shape intersection at reach height, with exact polygon holes and boundary margin.
const dot = (a,b) => a.x*b.x+a.z*b.z;
function pointSegmentDistance(p,a,b) {
  const d = { x:b.x-a.x,z:b.z-a.z }, l=dot(d,d), t=l ? Math.max(0,Math.min(1,dot({x:p.x-a.x,z:p.z-a.z},d)/l)) : 0;
  return Math.hypot(p.x-a.x-t*d.x,p.z-a.z-t*d.z);
}
function segmentsDistance(a,b,c,d) {
  const cross=(p,q,r)=>(q.x-p.x)*(r.z-p.z)-(q.z-p.z)*(r.x-p.x);
  if (cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0) return 0;
  return Math.min(pointSegmentDistance(a,c,d),pointSegmentDistance(b,c,d),pointSegmentDistance(c,a,b),pointSegmentDistance(d,a,b));
}
export function reachShapeBlocked(from, to, shape, margin = RULES.reachMargin) {
  const dy = to.y-from.y, low=shape.minY ?? -Infinity, high=shape.maxY ?? Infinity;
  let enter=0, exit=1;
  if (!dy) { if (from.y < low || from.y > high) return false; }
  else { enter=Math.max(0,Math.min((low-from.y)/dy,(high-from.y)/dy)); exit=Math.min(1,Math.max((low-from.y)/dy,(high-from.y)/dy)); }
  if (enter>exit) return false;
  const dx=to.x-from.x,dz=to.z-from.z;
  if (shape.polygon) {
    if (polygonSegmentFraction(shape.polygon,from.x,from.z,dx,dz,enter,exit)>0) return true;
    const a={x:from.x+dx*enter,z:from.z+dz*enter},b={x:from.x+dx*exit,z:from.z+dz*exit};
    if (polygonContains(shape.polygon,a.x,a.z) || polygonContains(shape.polygon,b.x,b.z)) return true;
    return [shape.polygon.outer,...shape.polygon.holes].some((ring)=>ring.some((p,i)=>segmentsDistance(a,b,p,ring[(i+1)%ring.length])<=margin));
  }
  const cs=shape.cos ?? Math.cos(shape.yaw || 0),sn=shape.sin ?? Math.sin(shape.yaw || 0);
  const x=shape.x ?? (shape.minX+shape.maxX)/2,z=shape.z ?? (shape.minZ+shape.maxZ)/2;
  const hx=shape.hx ?? (shape.maxX-shape.minX)/2,hz=shape.hz ?? (shape.maxZ-shape.minZ)/2;
  for (const [a,d,h] of [[(from.x-x)*cs-(from.z-z)*sn,dx*cs-dz*sn,hx+margin],[(from.x-x)*sn+(from.z-z)*cs,dx*sn+dz*cs,hz+margin]]) {
    if (Math.abs(d)<1e-12) { if (Math.abs(a)>h) return false; }
    else { const t0=(-h-a)/d,t1=(h-a)/d; enter=Math.max(enter,Math.min(t0,t1));exit=Math.min(exit,Math.max(t0,t1));if(enter>exit)return false; }
  }
  return Number.isFinite(hx+hz);
}
export function spawnCandidates(roads, sidewalkBand = 4.6, rules = RULES) {
  const segments=[];
  for (const [name,width,,,,flat] of roads) {
    if(name!=='S State St')continue;
    for(let i=2;i<flat.length;i+=2){let a={x:flat[i-2],z:flat[i-1]},b={x:flat[i],z:flat[i+1]};
      if(a.z>b.z || (a.z===b.z && a.x>b.x))[a,b]=[b,a];
      if(a.x!==b.x || a.z!==b.z)segments.push({a,b,width});}
  }
  const candidates=[], {anchor,spawnRadius,spawnStep,personRadius}=rules;
  for(let iz=-spawnRadius/spawnStep;iz<=spawnRadius/spawnStep;iz++)for(let ix=-spawnRadius/spawnStep;ix<=spawnRadius/spawnStep;ix++){
    const x=anchor.x+ix*spawnStep,z=anchor.z+iz*spawnStep,d2=(x-anchor.x)**2+(z-anchor.z)**2;if(d2>spawnRadius**2)continue;
    const nearest=segments.map((s)=>({...s,d:pointSegmentDistance({x,z},s.a,s.b)})).sort((a,b)=>a.d-b.d || a.a.x-b.a.x || a.a.z-b.a.z || a.b.x-b.b.x || a.b.z-b.b.z)[0];
    if(!nearest)continue;
    const {a,b,width,d}=nearest,side=(p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
    if(side({x,z})*side(anchor)<=0 || d<width/2+personRadius || d>width/2+sidewalkBand-personRadius)continue;
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    candidates.push({x,z,d2,heading:Math.atan2(-(b.x-a.x)/len,-(b.z-a.z)/len)});
  }
  return candidates.sort((a,b)=>a.d2-b.d2 || a.z-b.z || a.x-b.x);
}
