import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuestModuleLoader } from './quest-module-loader.mjs';
const load=createQuestModuleLoader(),p=await load('quest-profile.js'),q=await load('quest-system.js');
const flush=()=>new Promise((r)=>setImmediate(r));
function fixture() {
  let onRead=()=>{},raw=null,now=0,reject=false,lag=0,hour=12.5,healthy=true,gate=null,cleanups=0,catStatus='ready',catGeneration=1,geometry={ok:true};
  const targets=[0,1,2,3].map((i)=>({status:'ready',id:JSON.stringify(['drink-destination',1,'cafe','cafe '+i,i,0]),category:'cafe',biz:33,
    interactionSignId:i,door:{x:i,y:0,z:0},standing:{x:i,y:0,z:1},nx:0,nz:1}));
  const profile=p.createProfileStore({readRaw:()=>{onRead();return raw;},writeRecord:r=>{now+=lag;if(reject)return false;raw=JSON.stringify(r);return true;}});profile.initialize();
  const clock={sample:()=>({healthy,elapsedMs:now,epochMs:100000+now,hour,preset:'midday'}),probe:()=>({hour,epochMs:100000+now,preset:'midday'}),reset(){},project:()=>({kind:'fixed',reliable:true,hour})};
  const env={activity:()=>null,catalog:()=>({status:catStatus,entries:targets,generation:catGeneration}),catalogGeneration:()=>catGeneration,
    async prepareLocation(){if(gate)await gate;return {ok:true,position:{x:0,y:0,z:0}};},renderLocked:async()=>{},validatePlacement:()=>true,certify:async()=>({ok:true}),validatePurchase:()=>geometry,cleanup(){cleanups++;}};
  const session={},manager=q.createQuestManager({profile,clock,random:()=>0,environment:env},session);
  return {profile,clock,env,session,manager,targets, set onRead(fn){onRead=fn;},get raw(){return raw;},set raw(v){raw=v;},set now(v){now=v;},get now(){return now;},set reject(v){reject=v;},set lag(v){lag=v;},set hour(v){hour=v;},set healthy(v){healthy=v;},set gate(v){gate=v;},set catStatus(v){catStatus=v;},set geometry(v){geometry=v;},get cleanups(){return cleanups;},load};
}
test('start locks immediately; unlock waits for readiness and grants full duration',async()=>{
  const f=fixture();let resolve;f.gate=new Promise(r=>resolve=r);assert.ok(f.manager.start('coffee-run').ok);
  assert.equal(f.manager.state().preparing,true);assert.equal(f.manager.may('transport'),false);assert.equal(f.profile.record.attempt.targets.length,0);
  assert.equal(f.manager.start('coffee-run').ok,false);f.now=20000;resolve();await flush();
  assert.equal(f.session.phase,'playing');assert.equal(f.session.deadline,260000);assert.equal(f.profile.record.attempt.deadlineEpochMs,360000);
});
test('never-settling preparation can abandon or expire and late callbacks cannot activate',async()=>{
  for(const abandon of [true,false]){
    const f=fixture();let resolve;f.gate=new Promise(r=>resolve=r);f.manager.start('coffee-run');
    if(abandon)f.manager.abandon();else{f.now=60000;f.manager.tick();}
    assert.equal(f.session.phase,'terminal');assert.equal(f.profile.record.balanceCents,100000);assert.equal(f.manager.may('transport'),true);
    resolve();await flush();assert.equal(f.session.phase,'terminal');assert.equal(f.profile.record.attempt.phase,'failed');
  }
});
test('third admitted purchase succeeds even when synchronous write crosses deadline',async()=>{
  const f=fixture();f.manager.start('coffee-run');await flush();const ids=f.session.targets.map(t=>t.id);
  f.manager.purchase(ids[0]);f.manager.purchase(ids[1]);f.now=f.session.deadline-1;f.lag=100;
  assert.ok(f.manager.purchase(ids[2]).ok);assert.equal(f.profile.record.balanceCents,103500);assert.equal(f.session.reason,'success');
  f.manager.tick();f.manager.pageHide();assert.equal(f.session.reason,'success');
});
test('expiry or current closure after raw reread refuses without spending',async()=>{
  for(const close of [true,false]){
    const f=fixture();f.manager.start('coffee-run');await flush();const before=f.profile.record.balanceCents;
    if(close)f.hour=22;else f.now=f.session.deadline;
    assert.equal(f.manager.purchase(f.session.targets[0].id).ok,false);assert.equal(f.profile.record.balanceCents,before);
  }
});
test('failed purchase is never replayed; expired Retry saves failure from committed progress',async()=>{
  const f=fixture();f.manager.start('coffee-run');await flush();f.manager.purchase(f.session.targets[0].id);f.reject=true;
  assert.equal(f.manager.purchase(f.session.targets[1].id).ok,false);assert.equal(f.profile.record.attempt.purchased.length,1);
  f.now=f.session.deadline;f.manager.tick();assert.equal(f.session.reason,'timeout');assert.ok(f.session.pendingFailure);
  f.reject=false;assert.ok(f.manager.retrySaving().ok);assert.equal(f.profile.record.balanceCents,99500);assert.equal(f.profile.record.attempt.phase,'failed');
});
test('terminal precedence is latched and penalties distinguish loading/expiry',async()=>{
  const f=fixture();f.manager.start('coffee-run');await flush();f.healthy=false;f.now=f.session.deadline;f.manager.pageHide();
  assert.equal(f.session.reason,'clock_changed');f.manager.abandon();assert.equal(f.session.reason,'clock_changed');
  const g=fixture();g.manager.start('coffee-run');await flush();g.catStatus='catalog_loading';g.manager.tick();g.manager.abandon();assert.equal(g.profile.record.balanceCents,100000);
  const h=fixture();h.manager.start('coffee-run');await flush();h.manager.abandon();assert.equal(h.profile.record.balanceCents,99500);
});
test('new-page recovery uses saved deadline and is idempotent',async()=>{
  for(const elapsed of [false,true]){
    const f=fixture();f.manager.start('coffee-run');await flush();if(elapsed)f.now=240000;
    const next=q.createQuestManager({profile:f.profile,clock:f.clock,environment:f.env,random:()=>0},{});next.recover();next.recover();
    assert.equal(f.profile.record.balanceCents,elapsed?100000:99500);assert.equal(f.profile.record.attempt.reason,elapsed?'timeout':'left');
  }
});
test('hot replacement invalidates old readiness without restarting expiry or rerolling',async()=>{
  const f=fixture();let resolve;f.gate=new Promise(r=>resolve=r);f.manager.start('coffee-run');const expiry=f.session.preparationExpiry;
  f.manager.invalidate();f.gate=null;const next=q.createQuestManager({profile:f.profile,clock:f.clock,environment:f.env,random:()=>0.9},f.session);next.reattach();await flush();
  const ids=JSON.stringify(f.session.targets.map(t=>t.id));resolve();await flush();assert.equal(f.session.preparationExpiry,expiry);assert.equal(JSON.stringify(f.session.targets.map(t=>t.id)),ids);
});
test('unrelated/completed entrance changes do not fail a run; unfinished movement does',async()=>{
  const f=fixture();f.manager.start('coffee-run');await flush();f.manager.purchase(f.session.targets[0].id);f.targets[0].standing.x=500;f.manager.tick();assert.equal(f.session.phase,'playing');
  f.targets[1].standing.x=500;f.manager.tick();assert.equal(f.session.reason,'destination_unavailable');
});
test('unrelated catalog faults preserve active valid entrances while blocking new draws',async()=>{
  const f=fixture();f.manager.start('coffee-run');await flush();f.manager.purchase(f.session.targets[0].id);f.targets.shift();f.catStatus='catalog_fault';f.manager.tick();
  assert.equal(f.session.phase,'playing');assert.equal(f.session.catalogLoading,false);assert.ok(f.manager.purchase(f.session.targets[1].id).ok);
  f.targets.splice(1,1);f.manager.tick();assert.equal(f.session.reason,'destination_unavailable');
  const g=fixture();g.catStatus='catalog_fault';assert.equal(g.manager.availability('coffee-run').reason,'catalog_fault');
  const h=fixture();h.manager.start('coffee-run');await flush();h.targets.push({...h.targets[0]});h.catStatus='catalog_fault';h.manager.tick();assert.equal(h.session.reason,'destination_unavailable');
});
test('failed activation ends preparation; retry never resumes or adopts rejected targets',async()=>{
  const f=fixture();let resolve;f.gate=new Promise(r=>resolve=r);f.manager.start('coffee-run');f.reject=true;resolve();await flush();
  assert.equal(f.session.phase,'terminal');assert.equal(f.profile.record.attempt.phase,'preparing');assert.equal(f.session.pendingFailure.attempt.targets.length,0);
  f.reject=false;assert.ok(f.manager.retrySaving().ok);assert.equal(f.profile.record.attempt.phase,'failed');assert.ok(f.manager.start('coffee-run').ok);await flush();assert.equal(f.session.phase,'playing');
});
test('Start clock reset read failure refuses before persistence',()=>{
  const f=fixture(),before=f.raw;f.clock.reset=()=>{throw Error('clock read');};assert.equal(f.manager.start('coffee-run').reason,'clock_unavailable');assert.equal(f.raw,before);
});
test('cold recovery clock read failure cleans up free with clock_changed',async()=>{
  const f=fixture();f.manager.start('coffee-run');await flush();f.clock.probe=()=>{throw Error('clock read');};
  const next=q.createQuestManager({profile:f.profile,clock:f.clock,environment:f.env,random:()=>0},{});assert.doesNotThrow(()=>next.recover());assert.equal(f.profile.record.attempt.reason,'clock_changed');assert.equal(f.profile.record.balanceCents,100000);
});
test('save crossing preparation expiry cannot grant control',async()=>{
  const f=fixture();let resolve;f.gate=new Promise(r=>resolve=r);f.manager.start('coffee-run');f.now=59999;f.lag=1;resolve();await flush();assert.equal(f.session.phase,'terminal');assert.equal(f.session.unlocked,false);
});
test('subscriber and cleanup exceptions cannot retain restrictions',async()=>{
  const f=fixture();f.manager.subscribe(()=>{throw Error('presentation');});f.manager.start('coffee-run');await flush();f.env.cleanup=()=>{throw Error('cleanup');};f.manager.abandon();assert.equal(f.session.reason,'abandoned');assert.equal(f.manager.may('transport'),true);assert.equal(f.profile.record.balanceCents,99500);
});
test('hot rules stay frozen despite replacement definitions',async()=>{
  const f=fixture();f.manager.start('coffee-run');await flush();const deadline=f.session.deadline,targets=JSON.stringify(f.session.targets);f.manager.invalidate();
  const next=q.createQuestManager({profile:f.profile,clock:f.clock,environment:f.env,random:()=>.99,definitions:[{...f.session.rules,priceCents:12345,purchaseRadius:100}]},f.session);next.reattach();assert.equal(f.session.rules.priceCents,500);assert.equal(f.session.rules.purchaseRadius,2.5);assert.equal(f.session.deadline,deadline);assert.equal(JSON.stringify(f.session.targets),targets);
});
test('raw reread reaching closing time or deadline refuses payment',async()=>{
  for(const closure of [true,false]){const f=fixture();f.manager.start('coffee-run');await flush();const before=f.raw;f.onRead=()=>{if(closure)f.hour=22;else f.now=f.session.deadline;};assert.equal(f.manager.purchase(f.session.targets[0].id).ok,false);assert.equal(f.profile.record.balanceCents,100000);if(closure)assert.equal(f.raw,before);else assert.equal(f.profile.record.attempt.reason,'timeout');}
});
test('dated unlock certificate rejects a healthy small wall correction outside its certified interval',async()=>{
  const f=fixture();let offset=0;const sample=f.clock.sample,probe=f.clock.probe;
  f.clock.sample=()=>({...sample(),preset:'now',epochMs:sample().epochMs+offset,hour:12.5+offset/3600000});f.clock.probe=()=>({...probe(),preset:'now'});
  f.clock.project=(s,ms)=>({kind:'dated',reliable:true,segments:[{startEpochMs:s.epochMs,endEpochMs:s.epochMs+ms,startHour:s.hour,endHour:s.hour+ms/3600000}]});
  f.onRead=()=>{if(f.profile.record.attempt?.phase==='active'&&f.profile.record.attempt.deadlineEpochMs===null)offset=-1000;};
  f.manager.start('coffee-run');await flush();assert.equal(f.session.phase,'terminal');assert.equal(f.session.reason,'preparation_failed');assert.equal(f.session.unlocked,false);assert.equal(f.profile.record.balanceCents,100000);
});
