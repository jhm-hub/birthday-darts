import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {HUNT_RANGES,startHuntRound,replayHuntRound,validateHuntRound,availableHuntCells,huntPoolBound} from '../src/gift-hunt-game.js';
import {startLiveHunt,beginLiveHunt,advanceLiveHunt,validateLiveHuntRound,publicLiveHuntRound,totalLiveHunt} from '../src/gift-hunt-live.js';
import {createGiftStore,GIFT_STORE_KEY,exportGiftSettings,importGiftSettings} from '../src/gift-store.js';
import {DEFAULT_GIFTS} from '../src/gift-game.js';

const NOW=Date.now()+100000;
const ranges=[{id:'range1',name:'Regular',min:30,max:150},{id:'range2',name:'Game 2',min:100,max:1000},{id:'range3',name:'Game 3',min:1000,max:2500},{id:'range4',name:'Game 4',min:2500,max:10000}];
const settings=()=>({...structuredClone(DEFAULT_GIFTS),gameRanges:structuredClone(ranges),holidayTheme:'ornaments'});
function memory(){const data=new Map();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}
function fixture(options={}){const storage=memory();let tail=Promise.resolve();const locks={request:(_,fn)=>{const run=tail.then(fn);tail=run.catch(()=>{});return run;}};return {storage,locks,store:createGiftStore(storage,locks,options),state:()=>JSON.parse(storage.getItem(GIFT_STORE_KEY)),put:state=>storage.setItem(GIFT_STORE_KEY,JSON.stringify(state))};}
function fixed(seed,range=ranges[0]){const r=startHuntRound({range,seed,visualSeed:'live-colors',viewer:'Viewer',now:NOW});return Object.assign(r,{live:{version:1,themeId:'ornaments',nextAt:NOW+620},flight:null,holdFinal:true,hideAt:null});}
function finish(r){let now=r.startedAt+700,n=0;while(r.completedAt===null||r.flight){assert.ok(n++<100);if(r.flight){now=r.flight.finishAt;advanceLiveHunt(r,now);}else{now=Math.max(now+1,r.live.nextAt);if(r.chainQueue.length)advanceLiveHunt(r,now);else beginLiveHunt(r,availableHuntCells(r).at(-1),now);}}validateLiveHuntRound(r);return r;}
function noSecrets(value){const forbidden=new Set(['seed','visualSeed','range','rangeVersion','pool','poolRows','poolCols','assignments','proof','route','choiceToken','committedPrize','pileBefore','privateRange','prizePlan','edit','key']);if(!value||typeof value!=='object')return;for(const [key,child]of Object.entries(value)){assert.ok(!forbidden.has(key),'private '+key);noSecrets(child);}}

// Canonical requests keep the old serialization; only an explicit saved range
// adds rangeVersion. Its exact limits then participate in validation and replay.
test('custom saved limits preserve the canonical draw and exact replay',()=>{
 const options={rangeId:'range1',seed:'canonical-check',visualSeed:'colors',now:NOW};
 const old=startHuntRound(options),custom=startHuntRound({...options,range:HUNT_RANGES[0]});
 const comparable=structuredClone(custom);delete comparable.rangeVersion;comparable.id=old.id;assert.deepEqual(comparable,old);
 const ended=finish(fixed('custom-replay')),again=replayHuntRound(ended,{now:NOW+1000000});assert.deepEqual(again.range,ranges[0]);assert.deepEqual(again.pool,ended.pool);assert.equal(again.rangeVersion,1);assert.equal(again.bankCents,3000);
 const changed=structuredClone(ended);changed.range.max++;assert.throws(()=>validateHuntRound(changed),/changed/);
});

test('every supported saved spread funds all board families; tight starts fail explicitly',()=>{
 const mostGenerous=[...Array.from({length:8},()=>({kind:'chain',value:3})),...Array.from({length:4},()=>({kind:'extra',value:3})),...Array.from({length:2},()=>({kind:'double',value:2})),{kind:'row',value:1},{kind:'column',value:1},...Array.from({length:20},()=>({kind:'cash',baseCents:100}))];
 assert.ok(huntPoolBound(mostGenerous).maxBonusCents<=3000);
 for(const range of [...ranges,{id:'mode-90-150',name:'90-150',min:90,max:150},{id:'minimum',name:'Minimum supported',min:1,max:41}])for(let i=0;i<24;i++){
  const r=fixed('live-range-'+i,range);assert.ok(r.proof.maxBonusCents<=(range.max-range.min)*100);if(i<4){finish(r);assert.ok(totalLiveHunt(r)>=range.min*100&&totalLiveHunt(r)<=range.max*100);}
 }
 for(const spread of [0,1,10,39])assert.throws(()=>fixed('tight',{id:'tight',name:'Narrow',min:50,max:50+spread}),/at least \$40/);
 assert.deepEqual(startLiveHunt(settings(),'mode-90-150','Viewer',NOW).range,{id:'mode-90-150',name:'90-150',min:90,max:150});
});

test('chosen cells, saved flight clocks and sanitized before/after projections survive reload',()=>{
 const r=fixed('actual-choice'),chosen='4:4',sealed=structuredClone(r.assignments[chosen].prize);beginLiveHunt(r,chosen,NOW+100);
 assert.deepEqual(r.opened[0].committedPrize,sealed);assert.equal(r.flight.cell,chosen);assert.equal(r.flight.opening,true);assert.equal(r.flight.beforeRound.cashCents,0);assert.equal(r.flight.beforeRound.bankCents,3000);
 const restored=JSON.parse(JSON.stringify(r));validateLiveHuntRound(restored);assert.deepEqual(publicLiveHuntRound(restored),publicLiveHuntRound(r));assert.equal(advanceLiveHunt(restored,r.flight.finishAt-1),false);
 restored.flight.beforeRound.pool={secret:true};restored.flight.seed='secret';restored.live.key='secret';restored.opened[0].prize.seed='secret';
 noSecrets(publicLiveHuntRound(restored));const bad=structuredClone(r);bad.opened[0].revealAt++;assert.throws(()=>validateLiveHuntRound(bad),/clock/);
});

test('Chain resumes one real neighbor at a time, after a 300ms gap, with no reconnect burst',()=>{
 let r,cell;for(let i=0;i<40&&!cell;i++){r=fixed('live-chain-'+i);cell=availableHuntCells(r).find(c=>r.assignments[c].prize.kind==='chain');}assert.ok(cell);
 beginLiveHunt(r,cell,NOW+700);const end=r.flight.finishAt,target=r.chainQueue[0],manual=r.remaining;
 assert.equal(advanceLiveHunt(r,end),true);assert.equal(r.flight,null);assert.equal(advanceLiveHunt(r,end+299),false);assert.equal(advanceLiveHunt(r,end+300),true);assert.equal(r.flight.cell,target);assert.equal(r.flight.automatic,true);assert.equal(r.remaining,manual);assert.equal(r.flight.revealAt-r.flight.startAt,880);
 const reconnect=r.flight.finishAt+1000000,count=r.opened.length;advanceLiveHunt(r,reconnect);assert.ok(r.opened.length<=count+1);if(r.flight){assert.equal(r.flight.startAt,reconnect);assert.equal(advanceLiveHunt(r,reconnect),false);}validateLiveHuntRound(r);
});

test('one permanent room keeps the old birthday round, saves next-theme choice, and switches deliberately',async()=>{
 const f=fixture(),s=f.store;await s.init();const id=s.list()[0].id,room=s.displayKey(),alias=s.roomKey(id);
 await s.restartRange(id,'range1','Birthday',NOW);await s.unwrap(id,'Birthday',null,NOW+1);const old=f.state().widgets[0].round;
 await s.setTheme(id,'ornaments');assert.deepEqual(f.state().widgets[0].round,old);await s.save({...s.list()[0],gameRanges:ranges});
 await s.restartRange(id,'range1','Holiday',NOW+10);assert.equal(f.state().widgets[0].round.bankCents,0);assert.equal(f.state().widgets[0].round.payoutVersion,1);await s.unwrap(id,'Holiday','4:4',NOW+11);const active=f.state().widgets[0].round;
 await s.setTheme(id,'globes');assert.deepEqual(f.state().widgets[0].round,active);assert.equal(s.snapshot(id).round.live.themeId,'ornaments');assert.equal(s.privateControls(id).holidayTheme,'globes');
 const omitted={...s.list()[0]};delete omitted.holidayTheme;await s.save(omitted);assert.equal(s.list()[0].holidayTheme,'globes');
 await s.setTheme(id,'candy');await s.restartRange(id,'range1','Birthday again',NOW+20);assert.notEqual(f.state().widgets[0].round.kind,'bonus-hunt');assert.equal(s.list()[0].holidayTheme,'candy');assert.equal(s.displayKey(),room);assert.equal(s.roomKey(id),alias);assert.equal(s.list().length,1);
});

test('unsupported limits preserve active play; Reset is immediate, public and never blocks restart',async()=>{
 const f=fixture(),s=f.store;await s.init();const id=s.list()[0].id;await s.save({...s.list()[0],...settings(),id});await s.restartRange(id,'range1','Holiday',NOW);await s.unwrap(id,'Holiday','4:4',NOW+1);const before=f.state().widgets[0].round;
 await s.save({...s.list()[0],gameRanges:ranges.map((r,i)=>i? r:{...r,min:99,max:99})});await assert.rejects(s.restartRange(id,'range1','No',NOW+2),/at least \$40/);assert.deepEqual(f.state().widgets[0].round,before);
 const reset=await s.endRound(id,NOW+3);assert.equal(reset.round,null);assert.equal(reset.reset.round.id,before.id);noSecrets(reset.reset.round);
 await s.setTheme(id,'stockings');assert.equal(s.snapshot(id).reset.round.live.themeId,'ornaments');await s.restartRange(id,'range2','Next',NOW+4);assert.equal(s.snapshot(id).reset,undefined);assert.equal(s.snapshot(id).round.live.themeId,'stockings');await s.endRound(id,NOW+5);await s.advance(NOW+604);assert.ok(s.snapshot(id).reset);await s.advance(NOW+605);assert.equal(s.snapshot(id).reset,undefined);
});

test('final accounting includes the protected bank, holds across reload, and Reset keeps result history',async()=>{
 const f=fixture(),s=f.store;await s.init();const id=s.list()[0].id;const r=finish(fixed('held-final'));const last=r.opened.at(-1);r.flight={...last};r.live.nextAt=last.finishAt+300;
 const state=f.state();Object.assign(state.widgets[0],settings(),{id,round:r});f.put(state);await s.advance(last.finishAt);const snapshot=s.snapshot(id);assert.equal(snapshot.lastResult.totalCents,String(totalLiveHunt(r)));assert.ok(Number(snapshot.lastResult.totalCents)>=3000);assert.equal(snapshot.round.holdFinal,true);assert.equal(snapshot.round.hideAt,null);
 await s.init();await s.advance(last.finishAt+86400000);assert.equal(s.snapshot(id).round.id,r.id);assert.equal(s.snapshot(id).lastResult.totalCents,snapshot.lastResult.totalCents);await s.endRound(id,last.finishAt+86400001);assert.equal(s.snapshot(id).round,null);assert.deepEqual(s.snapshot(id).lastResult,snapshot.lastResult);
});

test('shared saves carry themes and limits, never private play, and deliberate candy survives',async()=>{
 const connection={workspace:'test-workspace-123456',key:'A'.repeat(43)},records=new Map();let puts=0;
 const fetcher=async(url,options)=>{const old=records.get(url)??{settings:null,revision:0};if(options.method==='GET')return Response.json(old);puts++;if(Number(options.headers['If-Match'])!==old.revision)return Response.json({error:'Newer settings exist.'},{status:409});const next={settings:JSON.parse(options.body),revision:old.revision+1};records.set(url,next);return Response.json({revision:next.revision});};
 const a=fixture({connection,fetcher,browser:null}).store;await a.init();const id=a.list()[0].id;await a.save({...a.list()[0],gameRanges:ranges,holidayTheme:'globes'});const before=puts;await a.restartRange(id,'range1','Secret viewer',NOW);await a.unwrap(id,'Secret viewer','4:4',NOW+1);assert.equal(puts,before);
 const b=fixture({connection,fetcher,browser:null}).store;await b.init();assert.deepEqual(b.list()[0].gameRanges,ranges);assert.equal(b.list()[0].holidayTheme,'globes');assert.equal(b.snapshot(id).round,null);
 const exported=exportGiftSettings(a.list()),imported=importGiftSettings(exported);assert.equal(imported[0].holidayTheme,'globes');assert.deepEqual(imported[0].gameRanges,ranges);
 await a.setTheme(id,'candy');assert.equal([...records.values()][0].settings.widgets[0].config.holidayTheme,'candy');const payload=JSON.stringify([...records.values()]);for(const value of ['Secret viewer','"round"','"pool"','"seed"','"room"','"stream"','"flight"'])assert.ok(!payload.includes(value),value);
});

test('a conservative full 36-cell flight and pre-reveal history fit the OBS packet limit',()=>{
 const r=fixed('largest-wire',{id:'range4',name:'Largest legal numbers',min:1000,max:1000000});beginLiveHunt(r,'0:0',NOW+700);const source=r.opened[0],cells=Array.from({length:36},(_,i)=>`${Math.floor(i/6)}:${i%6}`);
 r.viewer='😀'.repeat(16);r.opened=cells.map((cell,i)=>({...structuredClone(source),id:'00000000-0000-4000-a000-000000000000',cell,index:i,rowsBefore:6,rowsAfter:6,colsBefore:6,colsAfter:6,totalBefore:99999999,totalAfter:100000000,cashCentsBefore:99999999,cashCentsAfter:100000000,multiplierBefore:262144,multiplierAfter:262144,chainQueueBefore:cells.slice(i+1),chainQueueAfter:cells.slice(i+2),chainCount:36,chainCountBefore:35}));r.flight=structuredClone(r.opened.at(-1));r.rows=6;r.cols=6;
 const {outcomes,gameRanges,rangeCashMax,...widget}=settings(),snapshot={kind:'faith-gifts',serverNow:NOW,widget,round:publicLiveHuntRound(r),lastResult:{viewer:r.viewer,totalCents:'100000000',opened:36,completedAt:NOW}};
 const json=JSON.stringify({type:'gift-state',snapshot});assert.ok(Buffer.byteLength(json)<85000,'36-cell state leaves transport headroom');noSecrets(snapshot.round);
});

test('same-room controllers share a broadcaster while independent rooms each keep their own leader',async()=>{
 const f=fixture(),g=fixture();await f.store.init();await g.store.init();const held=new Set(),hosts=[];const nav={locks:{request:async(name,opts,fn)=>{if(held.has(name))return fn(null);held.add(name);try{return await fn({});}finally{held.delete(name);}}}};
 const source=(await readFile(new URL('../src/gift-session.js',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replaceAll('export ','');
 const factory=store=>new Function('giftStore','connectRoom','validKey','navigator','window','location','setInterval','clearInterval','setTimeout','clearTimeout',source+'\nreturn connectGiftControl;')(store,options=>{const h={key:options.key,disposed:false,send(){},dispose(){h.disposed=true;}};hosts.push(h);return h;},()=>true,nav,{addEventListener(){}},{href:'https://example.test/gift-play.html'},()=>1,()=>{},()=>1,()=>{});
 const first=factory(f.store),second=factory(g.store),a=await first(f.store.list()[0].id,()=>{},()=>{}),b=await first(f.store.list()[0].id,()=>{},()=>{}),c=await second(g.store.list()[0].id,()=>{},()=>{}),tick=()=>new Promise(setImmediate);
 a.start();await tick();b.start();await tick();c.start();await tick();assert.equal(hosts.filter(h=>!h.disposed).length,2);assert.equal(held.size,2);assert.notEqual(a.displayURL,c.displayURL);assert.equal(a.displayURL,b.displayURL);a.dispose();b.dispose();c.dispose();await tick();assert.equal(held.size,0);
});
