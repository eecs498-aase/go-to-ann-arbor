import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { FoodDelivery, deliveryRestaurants, loadDeliveryAddresses } from '../Web/js/food-delivery.js';
import { GEO } from '../Web/js/city-geodata.js';
import { inTown } from '../Web/js/city-config.js';

const restaurants = [{ name: 'Restaurant A', x: 0, z: 0 }, { name: 'Restaurant B', x: 400, z: 0 }];
const addresses = [300, 700].map((x) => ({ name: `${x} Main St`, x, z: 0 }));
function setup(options = {}) {
  let position = { x: 0, z: 0 }, able = true;
  const map = { waypoint: { name: 'Original route', x: 12, z: 20 } }, notices = [];
  const activity = new FoodDelivery({ restaurants, loadAddresses: async () => addresses, position: () => position,
    canInteract: () => able, map, random: () => 0, notice: (text) => notices.push(text), ...options });
  return { activity, map, notices, move: (p) => { position = p; }, able: (value) => { able = value; } };
}
function deliver(ctx, id = 1) {
  ctx.activity.selectOrder(id);
  const order = ctx.activity.status().orders.find((o) => o.id === id);
  if (order.stage === 'to-pickup') {
    ctx.move(ctx.map.waypoint); assert.equal(ctx.activity.interact(), true); ctx.activity.selectOrder(id);
  }
  ctx.move(ctx.map.waypoint); assert.equal(ctx.activity.interact(), true);
}

test('orders start with pickup clocks, hide addresses, and require proximity and permission', async () => {
  const ctx = setup(), { activity, map } = ctx;
  await activity.startShift();
  assert.equal(activity.status().orders.length, 2);
  assert.equal(activity.status().stop.name, 'Restaurant A');
  assert.equal(JSON.stringify(activity.status()).includes('Main St'), false);
  activity.update(25); assert.equal(activity.status().remaining, 95);
  ctx.able(false); assert.equal(activity.interact(), false);
  ctx.able(true); ctx.move({x:16,z:0}); assert.equal(activity.interact(), false);
  ctx.move({x:15,z:0}); assert.equal(activity.interact(), true);
  assert.equal(activity.status().remaining, 120);
  assert.equal(map.waypoint.name, '300 Main St');
  ctx.move({x:313,z:0}); assert.equal(activity.interact(), false);
  ctx.move({x:312,z:0}); assert.equal(activity.interact(), true);
  assert.equal(activity.status().delivered, 1);
});

test('pickup resets only that meal to a fresh delivery timer; selection never resets clocks', async () => {
  const ctx = setup(), { activity, map } = ctx;
  await activity.startShift(); activity.update(25); activity.interact();
  assert.deepEqual(activity.status().orders.map((o)=>o.remaining), [120,95]);
  activity.update(5); activity.selectOrder(2); ctx.move(map.waypoint); activity.interact();
  assert.equal(activity.status().carried,2);
  assert.deepEqual(activity.status().orders.map((o)=>o.remaining), [115,120]);
  activity.selectOrder(2); activity.selectOrder(1); activity.update(10);
  assert.deepEqual(activity.status().orders.map((o)=>o.remaining), [105,110]);
});

test('batch pickup collects all meals at one restaurant and allows deliveries in any sequence', async () => {
  const ctx = setup({restaurants:[restaurants[0]]}), {activity}=ctx;
  await activity.startShift(); activity.update(15);
  assert.equal(activity.interactionLabel(),'Pick up 2 orders'); activity.interact();
  assert.equal(activity.status().carried,2);
  assert.ok(activity.status().orders.every((o)=>o.remaining===120 && o.stage==='to-drop-off'));
  deliver(ctx,2); assert.equal(activity.status().carried,1); deliver(ctx,1);
  assert.equal(activity.status().state,'active'); assert.equal(activity.status().delivered,2);
  assert.equal(activity.status().stop,null);
});

test('a nearby unselected order can be collected while another meal is carried', async () => {
  const ctx=setup(), {activity}=ctx; await activity.startShift(); activity.interact();
  ctx.move(restaurants[1]); assert.equal(activity.interactionLabel(),'Pick up food'); activity.interact();
  assert.equal(activity.status().carried,2); assert.equal(activity.selectOrder(99),false);
});

test('pickup expiration fails only that order, keeps its address hidden, and continues the shift', async () => {
  const ctx=setup(), {activity,map}=ctx; await activity.startShift(); activity.update(120);
  const first=activity.status().orders.find((o)=>o.id===1);
  assert.equal(first.stage,'expired'); assert.equal(first.expiredStage,'to-pickup');
  assert.equal(first.stop.name,'Restaurant A'); assert.equal(activity.status().state,'active');
  assert.ok(activity.status().failed>=2); assert.equal(activity.selectOrder(1),false);
  assert.notEqual(map.waypoint?.name,'Original route');
  activity.update(10);
  assert.ok(activity.status().orders.some((o)=>o.stage==='to-pickup'));
});

test('delivery expiration leaves other orders live and never restores the original route', async () => {
  const ctx=setup(), {activity,map}=ctx; await activity.startShift(); activity.interact(); activity.update(30);
  activity.selectOrder(2); ctx.move(map.waypoint); activity.interact(); activity.update(90);
  const orders=activity.status().orders;
  assert.equal(orders.find((o)=>o.id===1).stage,'expired');
  assert.equal(orders.find((o)=>o.id===1).expiredStage,'to-drop-off');
  assert.equal(orders.find((o)=>o.id===2).remaining,30);
  assert.equal(activity.status().state,'active'); deliver(ctx,2);
  assert.equal(activity.status().delivered,1); assert.equal(activity.status().state,'active');
  assert.notEqual(map.waypoint?.name,'Original route');
});

test('continuous arrivals accelerate, preserve selected routes, and keep independent assignment times', async () => {
  const many=Array.from({length:100},(_,i)=>({x:300+i,z:0,name:`${i+1} Test St`}));
  const {activity,map}=setup({loadAddresses:async()=>many}); await activity.startShift();
  const route=map.waypoint; activity.update(29);
  assert.equal(activity.status().issued,2); assert.equal(activity.status().nextArrival,1);
  activity.update(1); assert.equal(activity.status().issued,3);
  assert.equal(activity.status().arrivalInterval,28); assert.equal(map.waypoint,route);
  assert.equal(activity.status().orders.find(o=>o.id===3).remaining,120);
  activity.update(28); assert.equal(activity.status().issued,4);
  assert.equal(activity.status().arrivalInterval,26);
  assert.equal(activity.status().orders.find(o=>o.id===3).remaining,92);
  assert.equal(activity.status().orders.find(o=>o.id===4).remaining,120);
  activity.update(500); assert.equal(activity.status().arrivalInterval,8);
  assert.ok(activity.status().nextArrival>0 && activity.status().nextArrival<=8);
  assert.equal(activity.status().state,'active');
});

test('one large frame and many smaller frames produce the same arrivals and clocks', async () => {
  const many=Array.from({length:80},(_,i)=>({x:300+i,z:0,name:`${i} Test St`}));
  const a=setup({loadAddresses:async()=>many}).activity,b=setup({loadAddresses:async()=>many}).activity;
  await a.startShift(); await b.startShift(); a.update(200);
  for(let i=0;i<200;i++) b.update(1);
  assert.deepEqual(a.status(),b.status());
});

test('after all meals are delivered, new orders continue arriving without a round transition', async () => {
  const ctx=setup(), {activity,map}=ctx; await activity.startShift(); deliver(ctx,1); deliver(ctx,2);
  assert.equal(activity.status().active,0); assert.equal(activity.status().state,'active'); assert.equal(map.waypoint,null);
  activity.update(30); assert.equal(activity.status().active,1); assert.equal(activity.status().issued,3);
  assert.ok(map.waypoint); activity.endShift(); assert.equal(map.waypoint.name,'Original route');
});

test('active destinations stay unique and in the preferred band; completed addresses can be recycled',async()=>{
  const ctx=setup(),{activity}=ctx; await activity.startShift();
  const orders=activity.status().orders;
  for(const o of orders){
    activity.selectOrder(o.id); const pickup={...ctx.map.waypoint}; ctx.move(pickup); activity.interact();
    activity.selectOrder(o.id); const drop=ctx.map.waypoint;
    assert.ok(Math.hypot(drop.x-pickup.x,drop.z-pickup.z)>=250);
    assert.ok(Math.hypot(drop.x-pickup.x,drop.z-pickup.z)<=900);
  }
  assert.equal(new Set(activity.status().orders.map(o=>o.stop.name)).size,2);
  activity.update(30); assert.equal(activity.status().issued,2);
  deliver(ctx,1); activity.update(28); assert.equal(activity.status().issued,3);
  const live=activity.status().orders.filter(o=>['to-pickup','to-drop-off'].includes(o.stage));
  assert.equal(live.length,2);
});

test('manual GPS clearing leaves interaction usable; ending stops arrivals and restores the route once',async()=>{
  const ctx=setup(),{activity,map}=ctx; await activity.startShift(); map.waypoint=null;
  assert.equal(activity.status().stop.name,'Restaurant A'); assert.equal(activity.interact(),true);
  activity.endShift(); assert.equal(map.waypoint.name,'Original route');
  const issued=activity.status().issued; activity.update(1000); assert.equal(activity.status().issued,issued);
  map.waypoint=null; activity.endShift(); assert.equal(map.waypoint,null);
});

test('expired history is bounded while all active orders and cumulative scores remain',async()=>{
  const many=Array.from({length:100},(_,i)=>({x:300+i,z:0,name:`${i} Test St`}));
  const {activity}=setup({loadAddresses:async()=>many}); await activity.startShift(); activity.update(2000);
  assert.ok(activity.status().failed>8);
  assert.ok(activity.status().orders.filter(o=>o.stage==='expired').length<=8);
  assert.equal(activity.status().orders.length,activity.status().active+8);
});

test('ending during loading cancels startup; loading failures allow a fresh start',async()=>{
  let finish; const ctx=setup({loadAddresses:()=>new Promise(resolve=>{finish=resolve;})});
  const pending=ctx.activity.startShift(); assert.equal(await ctx.activity.startShift(),false);
  ctx.activity.endShift(); finish(addresses); assert.equal(await pending,false);
  assert.equal(ctx.activity.status().state,'idle'); assert.equal(ctx.map.waypoint.name,'Original route');
  let attempts=0; const retry=setup({loadAddresses:async()=>{if(++attempts===1)throw new Error('Offline');return addresses;}});
  assert.equal(await retry.activity.startShift(),false); assert.equal(await retry.activity.startShift(),true);
});

test('public status is immutable and uncollected customer addresses never appear',async()=>{
  const {activity}=setup(); await activity.startShift(); const s=activity.status();
  assert.ok(Object.isFrozen(s.orders) && Object.isFrozen(s.orders[0]) && Object.isFrozen(s.orders[0].stop));
  assert.equal(JSON.stringify(s).includes('Main St'),false);
  assert.throws(()=>{s.orders[0].remaining=1;},TypeError);
});

test('address loading accepts gzip and already decompressed bytes, rejects invalid and duplicate targets', async () => {
  const bytes = Buffer.from(JSON.stringify({ streets: ['Main St'], a: [300, 0, 1, 0, 300, 0, 2, 0,
    400, 0, 1, 0, 500, 0, 3, 0, 600, 0, 4, 9, 700, 0, 0, 0, 9999, 0, 5, 0] }));
  for (const buffer of [bytes, gzipSync(bytes)]) {
    const result = await loadDeliveryAddresses(async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      (x) => x < 1000);
    assert.deepEqual(result, [{ x: 300, z: 0, name: '1 Main St' }, { x: 500, z: 0, name: '3 Main St' }]);
  }
  await assert.rejects(() => loadDeliveryAddresses(async () => null, () => true), /could not be loaded/);
});

test('real city data supplies named food businesses and valid in-town address routes', async () => {
  const types = JSON.parse(await readFile(new URL('../Web/data/shop-types.json', import.meta.url)));
  const candidates = deliveryRestaurants(GEO.signs, (i) => types.types[types.list[i]], () => null, inTown);
  const book = await loadDeliveryAddresses(async () => {
    const b = await readFile(new URL('../Web/data/address-search.json.gz', import.meta.url));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }, inTown);
  assert.ok(candidates.length > 10); assert.ok(book.length > 1000);
  for (const restaurant of candidates) {
    assert.ok(book.some((a) => { const d = Math.hypot(a.x - restaurant.x, a.z - restaurant.z); return d >= 250 && d <= 900; }), restaurant.name);
  }
  const ctx = setup({ restaurants: candidates, loadAddresses: async () => book });
  assert.equal(await ctx.activity.startShift(), true);
  ctx.move(ctx.map.waypoint); ctx.activity.interact();
  assert.equal(inTown(ctx.map.waypoint.x, ctx.map.waypoint.z), true);
});

test('restaurant extraction pairs names with their placed signs and excludes nonfood or invalid businesses', () => {
  const signs = { names: ['Cafe', 'Burger shop', 'Restaurant', ''], list: [
    1, 2, 0, 1, 0, 0, 0, 3, 4, 0, 1, 0, 1, 0, 5, 6, 0, 1, 0, 2, 0, 7, 8, 0, 1, 0, 3, 0,
    999, 0, 0, 1, 0, 2, 0, NaN, 0, 0, 1, 0, 2, 0 ] };
  const types = ['cafe', 'fast_food', 'restaurant', 'restaurant', 'restaurant', 'restaurant'];
  const result = deliveryRestaurants(signs, (i) => types[i], (i) => i === 1 ? { x: 30, z: 40 } : null, (x) => x < 100);
  assert.deepEqual(result, [{ name: 'Burger shop', x: 30, z: 40, sign: 1 }, { name: 'Restaurant', x: 5, z: 6, sign: 2 }]);
});

test('missing candidates leave the shift idle and preserve a null waypoint', async () => {
  for (const options of [{ restaurants: [] }, { loadAddresses: async () => [] }]) {
    const { activity, map, notices } = setup(options); map.waypoint = null;
    assert.equal(await activity.startShift(), false);
    assert.equal(activity.status().state, 'idle'); assert.equal(map.waypoint, null);
    assert.match(notices[0], /Cannot start deliveries/);
  }
  const ctx = setup(); ctx.map.waypoint = null;
  await ctx.activity.startShift(); ctx.activity.endShift(); assert.equal(ctx.map.waypoint, null);
});
