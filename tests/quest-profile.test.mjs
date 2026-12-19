import test from 'node:test';
import assert from 'node:assert/strict';
import { loadQuestModule } from './quest-module-loader.mjs';
const p = await loadQuestModule('quest-profile.js');
const ids = [0,1,2].map((i)=>JSON.stringify(['drink-destination',1,'cafe','café',i,0]));
function fixture() {
  let raw = null, reject = false, readFail = false;
  const state = {}, store = p.createProfileStore({readRaw(){if(readFail)throw Error();return raw;},writeRecord(r){if(reject)return false;raw=JSON.stringify(r);return true;}},state);
  return {store, get raw(){return raw;}, set raw(v){raw=v;},reject(v=true){reject=v;},readFail(v=true){readFail=v;}};
}
function active(f) {
  assert.ok(f.store.initialize().ok);
  assert.ok(f.store.commit(p.startRecord(f.store.record,'coffee-run','midday')).ok);
  assert.ok(f.store.commit(p.activateRecord(f.store.record,ids)).ok);
  assert.ok(f.store.commit(p.unlockRecord(f.store.record,999999)).ok);
}
test('genuine absence initializes one canonical shared wallet',()=>{
  const f=fixture();assert.ok(f.store.initialize().ok);assert.equal(f.store.record.balanceCents,100000);
  assert.equal(f.raw,'{"version":1,"balanceCents":100000,"attemptCounter":0,"attempt":null}');
});
test('read errors, malformed/newer/invalid saves never refill',()=>{
  for(const raw of ['{','null','{"version":2}','{"version":1,"balanceCents":-1,"attemptCounter":0,"attempt":null}']){
    const f=fixture();f.raw=raw;assert.equal(f.store.initialize().ok,false);assert.equal(f.raw,raw);
  }
  const f=fixture();f.readFail();assert.equal(f.store.initialize().ok,false);assert.equal(f.raw,null);
});
test('atomic spending, final reward once, both quests share funds',()=>{
  const f=fixture();active(f);
  for(const id of ids)assert.ok(f.store.commit(p.purchaseRecord(f.store.record,id)).ok);
  assert.equal(f.store.record.balanceCents,103500);assert.equal(f.store.record.attempt.phase,'succeeded');
  assert.throws(()=>p.purchaseRecord(f.store.record,ids[2]));
  assert.ok(f.store.commit(p.startRecord(f.store.record,'bar-run','midnight')).ok);assert.equal(f.store.record.balanceCents,103500);
});
test('failed writes acknowledge neither charge nor rejected success',()=>{
  const f=fixture();active(f);for(const id of ids.slice(0,2))f.store.commit(p.purchaseRecord(f.store.record,id));
  const before=f.raw;f.reject();assert.equal(f.store.commit(p.purchaseRecord(f.store.record,ids[2])).ok,false);
  assert.equal(f.raw,before);assert.equal(f.store.record.balanceCents,99000);f.reject(false);assert.ok(f.store.retry().ok);
  assert.equal(f.store.record.attempt.purchased.length,2);
});
test('pending failure retry is exact, idempotent, no repeat penalty',()=>{
  const f=fixture();active(f);const failed=p.failureRecord(f.store.record,'left',500);
  f.reject();assert.equal(f.store.commit(failed).ok,false);f.reject(false);assert.ok(f.store.retry(failed).ok);
  assert.equal(f.store.record.balanceCents,99500);assert.ok(f.store.retry(failed).ok);assert.equal(f.store.record.balanceCents,99500);
});
test('unexpected deletion, foreign changes and formatting conflict block writes',()=>{
  for(const change of [()=>null,(s)=>s+' ',()=>JSON.stringify({...p.initialRecord(),balanceCents:99999})]){
    const f=fixture();active(f);f.raw=change(f.raw);const raw=f.raw;assert.equal(f.store.commit(p.purchaseRecord(f.store.record,ids[0])).ok,false);assert.equal(f.raw,raw);
  }
});
test('attempt schema, archival identities and safe-integer limits',()=>{
  const f=fixture();active(f);const record=JSON.parse(f.raw);
  for(const edit of [(r)=>r.balanceCents=-1,(r)=>r.attempt.runId='bad',(r)=>r.attempt.targets[1]=ids[0],(r)=>r.attempt.purchased=[ids[0],ids[0]],(r)=>r.attempt.reason='success',(r)=>r.extra=1]){
    const r=structuredClone(record);edit(r);assert.equal(p.validateRecord(r).ok,false);
  }
  assert.ok(p.parseDestinationId(ids[0]));assert.equal(p.parseDestinationId(ids[0]+' '),null);
  assert.equal(p.parseDestinationId('["drink-destination",2,"cafe","a",1,1]'),null);
  assert.throws(()=>p.startRecord({...p.initialRecord(),balanceCents:Number.MAX_SAFE_INTEGER},'coffee-run','midday'));
  assert.throws(()=>p.startRecord({...p.initialRecord(),attemptCounter:Number.MAX_SAFE_INTEGER},'coffee-run','midday'));
});
test('initial failure does not advance counter; failed activation retains zero-target preparation',()=>{
  const f=fixture();f.store.initialize();f.reject();assert.equal(f.store.commit(p.startRecord(f.store.record,'coffee-run','midday')).ok,false);
  assert.equal(f.store.record.attemptCounter,0);f.reject(false);f.store.retry();f.store.commit(p.startRecord(f.store.record,'coffee-run','midday'));
  f.reject();f.store.commit(p.activateRecord(f.store.record,ids));assert.equal(f.store.record.attempt.targets.length,0);
});
