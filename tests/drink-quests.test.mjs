import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createQuestModuleLoader} from './quest-module-loader.mjs';
const load=createQuestModuleLoader(),d=await load('drink-quests.js'),h=await load('shop-hours.js'),p=await load('quest-profile.js'),{GEO}=await load('city-geodata.js'),{townTime}=await load('town-clock.js');
const raw=JSON.parse(await readFile(new URL('../Web/data/shop-types.json',import.meta.url),'utf8'));
const plain=v=>JSON.parse(JSON.stringify(v));
test('pinned complete raw manifest, hash and approved 38/23 groups',async()=>{
  const inv=d.sourceInventory(GEO.signs,raw);assert.equal(inv.status,'ready');assert.equal(inv.sources.length,78);assert.equal(GEO.signs.list.length / 7,761);
  const audit=await readFile(new URL('../docs/audits/coffee-shop-quest.md',import.meta.url),'utf8');
  assert.deepEqual(plain(inv.manifest),JSON.parse(audit.match(/```json\n(.*?)\n```/s)[1]));
  assert.equal(createHash('sha256').update(JSON.stringify([GEO.signs.names,GEO.signs.list,raw.types,raw.list])).digest('hex'),'d0d0e6e384580669d8f268c2a713aaeecfeb28b7aee1275fb1270011aa24e55d');
  const groups=d.groupSources(inv.sources).groups.filter(g=>d.inRadius(g));
  assert.equal(groups.filter(g=>g.category==='cafe').length,38);assert.equal(groups.filter(g=>g.category==='bar').length,23);
  assert.equal(inv.sources.filter(g=>g.category==='cafe'&&d.inRadius(g)).length,39);assert.equal(inv.sources.filter(g=>g.category==='bar'&&d.inRadius(g)).length,23);
  assert.deepEqual(plain(groups.find(g=>g.name==='TeaHaus').members.map(m=>m.sourceId)),[274,275]);
  assert.equal(groups.filter(g=>g.name==='Curious Coffee').length,2);assert.equal(groups.filter(g=>g.name==='Sweetwaters').length,2);
  const expected=audit.split('### Expected in-radius groups')[1].split('## Geometry feasibility')[0].split('\n').filter(l=>/^\| (bar|cafe) \|/.test(l)).map(l=>l.split('|')[4].trim().split(',').map(Number));
  assert.deepEqual(plain(groups.map(g=>g.members.map(m=>m.sourceId))).sort((a,b)=>a[0]-b[0]),expected.sort((a,b)=>a[0]-b[0]));
  const addresses=JSON.parse(await readFile(new URL('../Web/data/addresses.json',import.meta.url),'utf8'));
  assert.ok(JSON.stringify(addresses).includes('598,106,318'));
});
test('manifest faults and missing inputs are distinct',()=>{
  assert.equal(d.sourceInventory(null,raw).status,'catalog_loading');const changed=structuredClone(raw);changed.list[0]=3;
  assert.equal(d.sourceInventory(GEO.signs,changed).status,'catalog_fault');
});
test('normalization preserves accents, punctuation, case rules and canonical archival IDs',()=>{
  for(const [input,expected] of [['  CAFÉ\tZola  ','café zola'],['Cafe\u0301 Zola','café zola'],['ＣＡＦＥ','cafe'],['Conor O’Neill’s','conor o’neill’s'],["Conor O'Neill's","conor o'neill's"]])assert.equal(p.normalizeName(input),expected);
  assert.equal(d.destinationId({category:'cafe',name:'TeaHaus',x:107,z:-312.4}),'["drink-destination",1,"cafe","teahaus",107,-312]');
});
test('all-pairs grouping before radius, deterministic branches and collision detection',()=>{
  const sources=[0,10,20].map((x,i)=>({sourceId:i,category:'cafe',name:'Same',x,z:0}));
  assert.deepEqual(plain(d.groupSources(sources).groups.map(g=>g.members.length)),[2,1]);
  assert.deepEqual(plain(d.groupSources([...sources].reverse()).groups),plain(d.groupSources(sources).groups));
  assert.equal(d.groupSources(sources,{separateBranches:()=>true}).groups.length,3);
  const collision=[{...sources[0],x:0.1},{...sources[0],x:0.2,sourceId:5}];assert.deepEqual(plain(d.groupSources(collision,{separateBranches:()=>true}).collisions),['cafe']);
  const cross=[{...sources[0],x:2597,z:106},{...sources[1],x:2602,z:106}];const g=d.groupSources(cross).groups[0];assert.equal(g.members.length,2);assert.equal(d.inRadius(g),true);
});
test('scaled shortest open tour, six orders, fixed cells and broad labels',()=>{
  assert.deepEqual([0,830,831,1500,3000].map(t=>d.timeLimit(t)),[240,240,250,390,710]);
  assert.equal(d.shortestTour({x:0,z:0},[{x:3,z:0},{x:1,z:0},{x:2,z:0}]),3);
  assert.deepEqual(plain(d.searchCell({x:-1,z:-201})),{id:'-200,-400',x:-200,z:-400,size:200});
  assert.equal(d.areaLabel({x:0,z:0},{neighborhoodAt:()=>({name:'N'}),historicDistrictAt:()=>({name:'D'}),nearestRoads:()=>[{name:'Z',dist:5},{name:'A',dist:5}]}),'N · near A');
  assert.equal(d.areaLabel({x:0,z:0},{historicDistrictAt:()=>({name:'D'})}),'D');assert.equal(d.areaLabel({x:0,z:0}),'State Street area');
});
test('period boundaries, shared schedules, overnight and strict closing endpoint',()=>{
  assert.equal(d.inPeriod('day',6),true);assert.equal(d.inPeriod('day',18),false);assert.equal(d.inPeriod('night',18),true);assert.equal(d.inPeriod('night',6),false);
  for(const category of ['cafe','bar'])for(let biz=2;biz<=252;biz++){
    const i=h.openInterval(category,biz);if(!i)continue;
    const start=(i.start+i.end)/2;
    assert.equal(h.fullWindowOpen(category,biz,{kind:'dated',reliable:true,segments:[{startHour:start,endHour:i.end}]}),false);
    assert.equal(h.fullWindowOpen(category,biz,{kind:'dated',reliable:true,segments:[{startHour:start,endHour:i.end-1e-7}]}),true);
  }
  assert.equal(h.isOpen('bar',33,0.25),true);assert.equal(h.fullWindowOpen('bar',33,{kind:'fixed',reliable:true,hour:0.25}),true);
});
test('production world projection uses dated DST sides and cached subminute town hour',()=>{
  for(const preset of ['midday','golden','twilight','midnight'])assert.equal(h.worldHour(preset,0,townTime),h.PRESETS[preset]);
  const epoch=Date.parse('2026-03-08T06:59:30.500Z');assert.ok(Math.abs(h.worldHour('now',epoch,townTime)-(1+59/60+30.5/3600))<1e-10);
  const spring=h.projectWorld('now',epoch,120000,townTime);assert.equal(spring.segments.length,2);assert.equal(spring.segments[1].startHour,3);
  const fall=h.projectWorld('now',Date.parse('2026-11-01T05:59:30Z'),120000,townTime);assert.equal(fall.segments.length,2);assert.equal(fall.segments[1].startHour,1);
});
test('actual elapsed high-water algorithm: sleep, corrections, resets, forward jumps',()=>{
  const s=h.createElapsedState({epochMs:0,performanceMs:0,timeOrigin:10});
  assert.equal(h.sampleElapsed(s,{epochMs:10000,performanceMs:100,timeOrigin:10}).elapsedMs,10000);
  assert.equal(h.sampleElapsed(s,{epochMs:9000,performanceMs:200,timeOrigin:10}).elapsedMs,10100);
  assert.equal(h.sampleElapsed(s,{epochMs:7000,performanceMs:300,timeOrigin:10}).reason,'clock_changed');
  const r=h.createElapsedState({epochMs:0,performanceMs:10,timeOrigin:10});assert.equal(h.sampleElapsed(r,{epochMs:1,performanceMs:9,timeOrigin:10}).healthy,false);
});
test('Fisher–Yates consumes three samples per round; invalid samples and closed windows refuse',()=>{
  const entries=[0,1,2,3].map(i=>({id:String(i),category:'cafe',biz:33,standing:{x:i,z:0}}));let calls=0;
  const result=d.drawTargets([...entries].reverse(),{x:0,z:0},()=>{calls++;return 0;},()=>({kind:'fixed',reliable:true,hour:12.5}));
  assert.equal(result.ok,true);assert.equal(calls,3);assert.deepEqual(plain(result.targets.map(t=>t.id)),['0','1','2']);
  for(const r of [-1,1,NaN,Infinity])assert.equal(d.drawTargets(entries,{x:0,z:0},()=>r,()=>({kind:'fixed',reliable:true,hour:12.5})).ok,false);
  const end=h.openInterval('cafe',33).end;assert.equal(d.drawTargets(entries,{x:0,z:0},()=>0,()=>({kind:'dated',reliable:true,segments:[{startHour:end-239/3600,endHour:end+61/3600}]})).ok,false);
  const far=entries.map((e,i)=>({...e,standing:{x:i*3000,z:0}}));calls=0;
  assert.equal(d.drawTargets(far,{x:0,z:0},()=>{calls++;return 0;},ms=>({kind:'dated',reliable:true,segments:[{startHour:end-400/3600,endHour:end-400/3600+ms/3600000}]})).ok,false);assert.equal(calls,192);
});
const polygon={outer:[{x:0,z:0},{x:4,z:0},{x:4,z:4},{x:0,z:4}],holes:[[{x:1,z:1},{x:3,z:1},{x:3,z:3},{x:1,z:3}]]};
test('reach shapes: wall between clear ends, holes, tangent margin, vertical clipping and OBB',()=>{
  const shape={polygon,minY:0,maxY:2};assert.equal(d.reachShapeBlocked({x:-1,y:1,z:2},{x:5,y:1,z:2},shape),true);
  assert.equal(d.reachShapeBlocked({x:1.5,y:1,z:2},{x:2.5,y:1,z:2},shape),false);
  assert.equal(d.reachShapeBlocked({x:-1,y:1,z:-0.04},{x:5,y:1,z:-0.04},shape),true);
  assert.equal(d.reachShapeBlocked({x:-1,y:1,z:2},{x:5,y:1,z:2},{...shape,maxY:0.2}),false);
  assert.equal(d.reachShapeBlocked({x:-2,y:1,z:0},{x:2,y:1,z:0},{x:0,z:0,hx:0.2,hz:2,yaw:Math.PI/4,minY:0,maxY:2}),true);
});
test('representative owned frontage, door side, offset search and opening identity',()=>{
  const sources=[{sourceId:0,category:'cafe',name:'Tea',x:0,z:0},{sourceId:1,category:'cafe',name:'Tea',x:1,z:0}],group=d.groupSources(sources).groups[0];
  const bay={sign:1,own:true,category:'cafe',biz:99,x:2,z:0,width:4,ux:1,uz:0,nx:0,nz:-1,baseY:0.23,polygon,doorLeft:true,record:{}};
  const local={exteriorGroundAt:()=>({ready:true,height:0}),personSpaceClear:p=>p.z<=-1,reachClear:()=>true};
  const r=d.resolveEntrance(group,[bay],local);assert.equal(r.status,'ready');assert.equal(r.interactionSignId,1);assert.equal(r.biz,99);assert.equal(r.offset,1);assert.equal(r.id,group.id);
  assert.equal(d.doorway(bay).x,0.8);assert.equal(d.doorway({...bay,doorLeft:false}).x,3.2);
});
test('bounded spawn scan is deterministic and uses each segment width',()=>{
  const roads=[['S State St',11,0,0,0,[625,-200,625,300]]];const a=d.spawnCandidates(roads);assert.ok(a.length);
  assert.ok(a.every(p=>Math.hypot(p.x-598,p.z-106)<=40&&p.x<625&&625-p.x>=5.98&&625-p.x<=9.62));
  assert.deepEqual(plain(a),plain(d.spawnCandidates(roads)));assert.equal(d.spawnCandidates([]).length,0);
});
test('purchase predicate checks actual body states, exterior floor, both ranges, reach and opening',()=>{
  const footprint={outer:[{x:-4,z:0},{x:4,z:0},{x:4,z:4},{x:-4,z:4}],holes:[]};
  const entry={category:'cafe',biz:33,door:{x:0,y:.23,z:0},standing:{x:0,y:.22,z:-.6},nx:0,nz:-1,polygon:footprint};
  const player={mode:'person',x:0,y:.22,z:-.7,grounded:true,floorHeight:.22},local={ready:true,exteriorGroundAt:()=>({ready:true,height:.22}),personSpaceClear:()=>true,reachClear:()=>true};assert.ok(d.purchaseEligible(entry,player,local,12.5).ok);
  for(const [key,value] of [['mode','car'],['grounded',false],['jumping',true],['jumpPrep',.1],['swimming',true],['riding','car'],['bus',true],['sitting',{}],['swing',{}],['fall',{}],['ragdoll',true],['chute',{}],['floorHeight',1],['y',1],['z',2],['x',2.51]])assert.equal(d.purchaseEligible(entry,{...player,[key]:value},local,12.5).ok,false,key);
  assert.equal(d.purchaseEligible(entry,player,{...local,ready:false},12.5).reason,'local_loading');assert.equal(d.purchaseEligible(entry,player,{...local,reachClear:()=>false},12.5).reason,'Entrance temporarily blocked');assert.equal(d.purchaseEligible(entry,player,{...local,personSpaceClear:()=>false},12.5).ok,false);assert.equal(d.purchaseEligible(entry,player,local,23).reason,'Venue closed');assert.equal(d.purchaseEligible({...entry,standing:{x:0,y:.22,z:-1.4}},{...player,z:-3},local,12.5).ok,false);
});
test('entrance continuity uses both 3D points and representative identity',()=>{
  const e={status:'ready',interactionSignId:1,biz:33,category:'cafe',door:{x:0,y:0,z:0},standing:{x:0,y:0,z:1}};assert.ok(d.entranceContinuous(e,{...e,door:{x:.009,y:0,z:0}}));assert.equal(d.entranceContinuous(e,{...e,door:{x:.008,y:.008,z:0}}),false);assert.equal(d.entranceContinuous(e,{...e,biz:34}),false);assert.equal(d.entranceContinuous(e,{...e,status:'catalog_loading'}),false);
});
test('clock reset/nonfinite and exact rollback tolerance preserve high-water',()=>{
  const state=()=>h.createElapsedState({epochMs:10000,performanceMs:100,timeOrigin:1});assert.equal(h.sampleElapsed(state(),{epochMs:10001,performanceMs:101,timeOrigin:2}).healthy,false);assert.equal(h.sampleElapsed(state(),{epochMs:NaN,performanceMs:101,timeOrigin:1}).healthy,false);assert.equal(h.sampleElapsed(state(),{epochMs:8001,performanceMs:101,timeOrigin:1}).healthy,true);assert.equal(h.sampleElapsed(state(),{epochMs:8000,performanceMs:101,timeOrigin:1}).healthy,false);const s=state();assert.equal(h.sampleElapsed(s,{epochMs:20000,performanceMs:101,timeOrigin:1}).elapsedMs,10000);assert.equal(h.sampleElapsed(s,{epochMs:19000,performanceMs:102,timeOrigin:1}).elapsedMs,10001);
});
test('longer trio rejected before shorter draw with exact six-sample consumption',()=>{
  const entries=[0,1,2,3].map(i=>({id:String(i),category:'cafe',biz:33,standing:{x:i===3?8000:i,z:0}})),samples=[.999999,0,.5,0,0,0];let n=0;const start=h.openInterval('cafe',33).end-500/3600;const result=d.drawTargets(entries,{x:0,z:0},()=>samples[n++],ms=>({kind:'dated',reliable:true,segments:[{startHour:start,endHour:start+ms/3600000}]}));assert.ok(result.ok);assert.equal(result.rounds,2);assert.equal(n,6);assert.deepEqual(plain(result.targets.map(t=>t.id)),['0','1','2']);
});
test('reach boundary and vertical clipping use shape calculations',()=>{
  const shape={polygon,minY:.8,maxY:1.2};assert.equal(d.reachShapeBlocked({x:-1,y:0,z:0},{x:5,y:2,z:0},shape),true);assert.equal(d.reachShapeBlocked({x:-1,y:3,z:0},{x:5,y:4,z:0},shape),false);assert.equal(d.reachShapeBlocked({x:-1,y:1,z:0},{x:5,y:1,z:0},shape),true);assert.equal(d.reachShapeBlocked({x:1.5,y:1,z:1.02},{x:2.5,y:1,z:1.02},shape),true);
});
test('dated eligibility accepts injected cached business intervals and strict endpoints',()=>{
  const interval=h.openInterval('cafe',33),intervals=new Map([['cafe:33',interval]]);
  const projection={kind:'dated',reliable:true,intervals,segments:[{startHour:12,endHour:13}]};assert.equal(h.fullWindowOpen('cafe',33,projection),true);
  assert.equal(h.fullWindowOpen('cafe',33,{...projection,segments:[{startHour:12,endHour:interval.end}]}),false);
  assert.equal(h.fullWindowOpen('cafe',33,{...projection,intervals:new Map([['cafe:33',null]])}),false);
});
test('frontage conflicts are detected before choosing a representative, regardless of order',()=>{
  const group=d.groupSources([{sourceId:0,category:'cafe',name:'Tea',x:0,z:0},{sourceId:1,category:'cafe',name:'Tea',x:1,z:0}]).groups[0];
  const bay={sign:0,own:true,category:'cafe',biz:99,x:2,z:0,width:4,ux:1,uz:0,nx:0,nz:-1,baseY:.23,polygon,doorLeft:true,record:{}};
  const local={exteriorGroundAt:()=>({ready:true,height:0}),personSpaceClear:()=>true,reachClear:()=>true};
  for(const list of [[bay,{...bay,x:7,biz:98}],[{...bay,x:7,biz:98},bay],[bay,{...bay,sign:1,category:'bar'}],[bay,{...bay,doorLeft:false}]])assert.equal(d.resolveEntrance(group,list,local).status,'catalog_fault');
  const separate={...bay,sign:1,biz:98,x:7};assert.equal(d.resolveEntrance(group,[separate,bay],local).biz,99);assert.equal(d.resolveEntrance(group,[bay,separate],local).biz,99);
});
test('two physical groups cannot own the same frontage; the other category stays independent',()=>{
  const inventory={status:'ready',sources:[{sourceId:0,category:'cafe',name:'A',x:0,z:0},{sourceId:1,category:'cafe',name:'B',x:1,z:0},{sourceId:2,category:'bar',name:'Bar',x:100,z:0}]};
  const bay={sign:0,own:true,category:'cafe',biz:99,x:2,z:0,width:4,ux:1,uz:0,nx:0,nz:-1,baseY:.23,polygon,doorLeft:true,record:{}};
  const local={exteriorGroundAt:()=>({ready:true,height:0}),personSpaceClear:()=>true,reachClear:()=>true};
  const catalog=d.buildCatalog(inventory,[bay,{...bay,sign:1,biz:98}],local);
  assert.equal(catalog.cafe.status,'catalog_fault');assert.equal(catalog.cafe.entries.length,0);assert.ok(catalog.cafe.inspection.every(e=>e.reason==='ownership_conflict'&&e.id&&e.members.length===1));assert.equal(catalog.bar.status,'ready');
});
