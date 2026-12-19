import * as THREE from 'three/webgpu';
import { DEFINITIONS } from './drink-quests.js';
const money = (cents) => `$${(cents/100).toFixed(2)}`;
const time = (seconds) => `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
const reasons = {
  insufficient_money:'You need $15 to start. This version has no bailout or other earning action.',
  another_attempt:'Finish or abandon your current run first.', another_activity:'Finish golf or fishing first.', split_screen:'Quests require single-player view.',
  catalog_loading:'Preparing venue entrances…', catalog_fault:'Venue data needs correction. This quest is unavailable.',
  profile_limit:'Your saved profile has reached its arithmetic limit.', clock_unavailable:'Clock unavailable. Try again when the clock is available.',
  storage_read:'Your quest save could not be read.',storage_write:'Your quest save could not be written.',
  storage_conflict:'Your quest save changed in another tab or window. Close the other copies, then reload.',
  unexpected_absence:'Your acknowledged wallet is missing. Money actions are blocked.', unsupported_version:'Unsupported saved data. Use a newer game version.',
  invalid_record:'Invalid saved data. Your wallet has been preserved.',malformed_json:'Invalid saved data. Your wallet has been preserved.',unsupported_adapter:'Quest persistence is unavailable in this environment.',
  timeout:'Time ran out.',abandoned:'Run abandoned.',left:'Your run ended when the page closed.',preparation_timeout:'Preparation timed out.',
  unsafe_spawn:'A safe State Street start could not be prepared.',preparation_failed:'Preparation failed.',destination_unavailable:'A selected entrance is no longer available.',
  clock_changed:'The clock changed unexpectedly. The run ended.',success:'Quest complete! $50 earned.'
};
export function createQuestUI(deps) {
  const {manager,scene,map,ordinaryOpener,mapOpener}=deps;
  const panel=document.getElementById('quest-panel'),summary=document.getElementById('quest-summary'),purchase=document.getElementById('quest-purchase');
  const abort=new AbortController(),signal=abort.signal;
  let opened=false,disposed=false,mapToken=null,inert=[],lastRefresh=-Infinity,lastAnnouncement='',revision=0,lastOverlay='',timerRun=null;
  const announcedThresholds=new Set();
  const geometry=new THREE.CylinderGeometry(.18,.18,3,8),materials={cafe:new THREE.MeshBasicMaterial({color:0xffc567,transparent:true,opacity:.32,depthWrite:false,depthTest:true}),bar:new THREE.MeshBasicMaterial({color:0x75baff,transparent:true,opacity:.32,depthWrite:false,depthTest:true})};
  const markers=Array.from({length:3},()=>{const mesh=new THREE.Mesh(geometry,materials.cafe);mesh.visible=false;scene.add(mesh);return mesh;});
  const text=(id,value)=>{const el=document.getElementById(id);if(el && el.textContent!==value)el.textContent=value;};
  function announce(message){if(message && lastAnnouncement!==message){lastAnnouncement=message;text('quest-announcement',message);}}
  function syncOpeners(){
    if(ordinaryOpener){ordinaryOpener.hidden=map.isFullMapOpen;ordinaryOpener.setAttribute('aria-expanded',String(opened));}
    if(mapOpener){mapOpener.hidden=!map.isFullMapOpen;mapOpener.setAttribute('aria-expanded',String(opened));}
    const quick=document.getElementById('quest-quick-abandon'),mapAbandon=document.getElementById('quest-map-abandon'),restricted=manager.state().restricted;
    if(quick)quick.hidden=!restricted||map.isFullMapOpen;if(mapAbandon)mapAbandon.hidden=!restricted||!map.isFullMapOpen;
  }
  function refresh(){
    if(disposed)return;
    const state=manager.state(),record=state.profile;
    text('quest-wallet',record?money(record.balanceCents):'Wallet unavailable');
    text('quest-map-wallet',record?money(record.balanceCents):'Wallet unavailable');
    text('quest-panel-wallet',record?money(record.balanceCents):'Wallet unavailable');
    for(const def of DEFINITIONS){
      const available=manager.availability(def.id),prefix=def.id;
      let reason=reasons[available.reason] || available.reason || '';
      if(available.reason==='wrong_period') {
        const hour=available.hour,clock=Number.isFinite(hour)?`${Math.floor(hour).toString().padStart(2,'0')}:${Math.floor((hour%1)*60).toString().padStart(2,'0')}`:'';
        reason=def.category==='cafe'?`Coffee Run uses business hour ${clock}. Choose Midday${available.preset==='now'?', or wait for 06:00 in Ann Arbor':''}.`:'Bar Run is offered from 18:00 to 06:00.';
      }
      if(available.reason==='too_few_venues')reason='Too few venues stay open long enough.'+(def.category==='bar'&&available.preset==='now'?' Choosing Night offers Bar Run.':'');
      text(`${prefix}-reason`,reason);text(`${prefix}-warning`,available.warning || '');
      const button=document.getElementById(`${prefix}-start`);
      if(button){button.disabled=!available.available;button.textContent=record?.attempt?.questId===def.id&&['succeeded','failed'].includes(record.attempt.phase)?'Retry':'Start';}
    }
    const retry=document.getElementById('quest-save-retry');if(retry)retry.hidden=!state.storageFault;
    text('quest-error',state.storageFault?(reasons[state.storageFault] || state.storageFault):deps.positionError?.() || '');
    const abandon=document.getElementById('quest-abandon');
    for(const button of [abandon,document.getElementById('quest-quick-abandon'),document.getElementById('quest-map-abandon')]){if(!button)continue;button.hidden=!state.restricted || (button.id==='quest-quick-abandon'&&map.isFullMapOpen) || (button.id==='quest-map-abandon'&&!map.isFullMapOpen);button.textContent=state.unlocked&&!state.catalogLoading?'Abandon — $5':'Abandon — free';}
    const identity=`${state.runId || ''}/${state.phase}/${state.reason || ''}/${record?.attempt?.purchased.length || 0}/${state.storageFault || ''}`;
    if(identity!==lastOverlay){lastOverlay=identity;announce(state.storageFault?(reasons[state.storageFault] || state.storageFault):state.reason?(reasons[state.reason] || state.reason):state.preparing?'Preparing 318 S State St. Abandon is free.':state.phase==='playing'?`${state.rules.label} started. ${time(state.durationSeconds)}. ${record.attempt.purchased.length} of 3 purchased.`:'');}
    syncOpeners();
    if(opened && (!document.activeElement?.isConnected || document.activeElement.disabled))document.getElementById('quest-close')?.focus();
  }
  function open(){
    if(opened || disposed || !panel)return;
    deps.closePopovers();opened=true;
    mapToken=map.isFullMapOpen?map.suspendQuestModal():null;
    // The panel is a body child; preserve every background element's original inert state.
    inert=[...document.body.children].filter(el=>el!==panel && el.tagName!=='SCRIPT').map(el=>({el,value:el.inert}));
    inert.forEach(({el})=>{el.inert=true;});
    panel.hidden=false;panel.setAttribute('aria-modal','true');
    deps.setInputOwner('quest');refresh();document.getElementById('quest-close')?.focus({preventScroll:true});
  }
  function close(){
    if(!opened)return;
    opened=false;panel.hidden=true;panel.removeAttribute('aria-modal');
    inert.forEach(({el,value})=>{if(el.isConnected)el.inert=value;});inert=[];
    if(mapToken){map.restoreQuestModal(mapToken);mapToken=null;}
    deps.setInputOwner(map.isFullMapOpen?'map':'world');syncOpeners();
    const target=map.isFullMapOpen?mapOpener:ordinaryOpener;
    (target?.isConnected&&!target.disabled?target:document.getElementById('close-fullmap-btn'))?.focus({preventScroll:true});
  }
  for(const opener of [ordinaryOpener,mapOpener])opener?.addEventListener('click',open,{signal});
  document.getElementById('quest-close')?.addEventListener('click',close,{signal});
  for(const id of ['quest-abandon','quest-quick-abandon','quest-map-abandon'])document.getElementById(id)?.addEventListener('click',()=>{manager.abandon();refresh();},{signal});
  document.getElementById('quest-save-retry')?.addEventListener('click',()=>{const r=manager.retrySaving();announce(r.ok?'Quest save restored.':reasons[r.reason] || r.reason);refresh();},{signal});
  for(const def of DEFINITIONS)document.getElementById(`${def.id}-start`)?.addEventListener('click',()=>{const r=deps.requestStart(def.id);if(!r.ok)announce(reasons[r.reason]||r.reason);refresh();},{signal});
  // Semantic click is the ONLY purchase listener. Pointerdown never buys.
  purchase?.addEventListener('click',()=>{if(!purchase.disabled&&deps.worldInputOwned())deps.requestPurchase();},{signal});
  window.addEventListener('keydown',e=>{
    if(!opened)return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}
    if(e.key==='Tab'){
      const items=[...panel.querySelectorAll('button')].filter(el=>!el.disabled&&!el.hidden&&el.getClientRects().length);
      if(!items.length)return;
      const i=items.indexOf(document.activeElement);
      if(i<0 || (!e.shiftKey&&i===items.length-1) || (e.shiftKey&&i===0)) {e.preventDefault();items[e.shiftKey?items.length-1:0].focus();}
    }
  },{capture:true,signal});
  const unsubscribe=manager.subscribe(()=>{refresh();update();});
  function update(){
    if(disposed)return;
    const now=performance.now();if(now-lastRefresh>=1000 || now<lastRefresh){lastRefresh=now;refresh();}
    syncOpeners();
    const s=manager.state(),playing=s.phase==='playing',purchased=s.profile?.attempt?.purchased || [];
    if(summary)summary.hidden=!s.restricted && !s.reason;
    const remaining=manager.remainingSeconds();
    const status=s.preparing?s.message || 'Preparing 318 S State St…':playing?`${s.rules.label} · ${time(remaining)} remaining · ${purchased.length}/3`:s.reason?reasons[s.reason] || s.reason:'';
    text('quest-status',status);text('quest-panel-status',status);
    text('quest-limit',playing?`Time limit ${time(s.durationSeconds)} · Any visit order`:'');
    if(timerRun!==s.runId){timerRun=s.runId;announcedThresholds.clear();}
    if(playing){const crossed=[60,30,10].filter(t=>remaining<=t&&!announcedThresholds.has(t));for(const t of crossed)announcedThresholds.add(t);if(crossed.length)announce(`${remaining} seconds remaining.`);}
    const rows=document.getElementById('quest-objectives');
    const targetKey=playing?JSON.stringify(s.targets.map(t=>[t.id,purchased.includes(t.id)])):'';
    if(rows && rows.dataset.revision!==targetKey){rows.dataset.revision=targetKey;rows.replaceChildren();if(playing)s.targets.forEach((t,i)=>{const li=document.createElement('li');li.textContent=`${'ABC'[i]} · ${t.name} · ${t.area}${purchased.includes(t.id)?' · Purchased':''}`;li.classList.toggle('completed',purchased.includes(t.id));rows.append(li);});}
    const cells=playing?s.targets.filter(t=>!purchased.includes(t.id)).map(t=>({id:t.id,label:'ABC'[s.targets.indexOf(t)],name:t.name,cell:t.cell,category:s.rules.category})):[];
    const cellKey=JSON.stringify(cells);if(cellKey!==update.cellKey){update.cellKey=cellKey;map.setQuestCells(cells,++revision);}
    const position=deps.player();
    markers.forEach((mesh,i)=>{
      const target=s.targets?.[i];mesh.visible=!!(playing && !opened && !map.isFullMapOpen && !s.catalogLoading && target && !purchased.includes(target.id) && Math.hypot(position.x-target.standing.x,position.z-target.standing.z)<=s.rules.markerRadius && (deps.markerValid?.(target) ?? true));
      if(mesh.visible){mesh.material=materials[s.rules.category];mesh.position.set(target.standing.x,target.standing.y+1.5,target.standing.z);mesh.updateMatrixWorld(true);}
    });
    const candidate=playing&&deps.worldInputOwned()?deps.purchaseTarget():null;
    if(purchase){purchase.hidden=!candidate;purchase.disabled=!candidate||!!s.storageFault;const label=`${s.rules?.buyLabel || 'Buy drink'} — $5`;purchase.setAttribute('aria-label',label);const words=purchase.querySelector('span');if(words)words.textContent=label;}
  }
  refresh();
  return {open,close,refresh,update,dispose(){if(disposed)return;close();disposed=true;abort.abort();unsubscribe();map.setQuestCells([],++revision);markers.forEach(m=>m.removeFromParent());geometry.dispose();Object.values(materials).forEach(m=>m.dispose());}};
}
