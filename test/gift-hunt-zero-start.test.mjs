import test from 'node:test';
import assert from 'node:assert/strict';
import {HUNT_RANGES,startHuntRound,openHunt,availableHuntCells,totalHunt,validateHuntRound,publicHuntRound,replayHuntRound} from '../src/gift-hunt-game.js';
import {startLiveHunt,beginLiveHunt,advanceLiveHunt,validateLiveHuntRound,publicLiveHuntRound} from '../src/gift-hunt-live.js';
import {DEFAULT_GIFTS} from '../src/gift-game.js';
const clone=structuredClone;
const ranges=[...HUNT_RANGES,{id:'faith-regular',name:'Faith regular',min:30,max:150},{id:'million',name:'Highest narrow',min:999960,max:1000000}];
function finish(r,choose=(r,c)=>c[0],inspect=()=>{}){
 const pool=JSON.stringify(r.pool);while(r.completedAt===null){
  const before=totalHunt(r),cells=availableHuntCells(r),cell=r.chainQueue[0]??choose(r,cells),s=openHunt(r,cell,r.startedAt+r.opened.length+1);
  assert.equal(r.bankCents,0);assert.ok(totalHunt(r)>=before);assert.ok(totalHunt(r)<=r.range.max*100);assert.equal(JSON.stringify(r.pool),pool);assert.deepEqual(s.committedPrize,r.pool[cell].prize);
  if(r.completedAt===null){assert.equal(s.prize.finishMultiplier,undefined);assert.ok(totalHunt(r)<=(r.range.max-r.range.min)*100);}
  inspect(r,s);
 }
 assert.ok(totalHunt(r)>=r.range.min*100);assert.equal(r.nextCashMultiplier,1);validateHuntRound(r);return r;
}

test('zero-start is real accounting; default and existing saved rounds retain their original exact bank',()=>{
 const params={rangeId:'range3',seed:'zero-same-board',visualSeed:'zero-same-colors',now:100};
 const old=startHuntRound(params),zero=startHuntRound({...params,zeroStart:true});assert.equal(totalHunt(zero),0);assert.equal(zero.bankCents,0);assert.equal(zero.cashCents,0);assert.equal(zero.multiplier,1);assert.equal(zero.payoutVersion,1);assert.deepEqual(zero.pool,old.pool);assert.deepEqual(zero.proof,old.proof);assert.equal(zero.colorSeed,old.colorSeed);
 assert.equal(totalHunt(old),100000);assert.equal(old.payoutVersion,undefined);assert.equal(publicHuntRound(old).payoutVersion,undefined);assert.equal(publicHuntRound(zero).payoutVersion,1);
 assert.equal(validateHuntRound(JSON.parse(JSON.stringify(old))),100000);assert.equal(validateHuntRound(JSON.parse(JSON.stringify(zero))),0);
 assert.throws(()=>startHuntRound({...params,zeroStart:true,poolVersion:2}),/current/);
});

test('integer finishing multiplier has independent lower and upper proofs, including exact divisions',()=>{
 for(const range of ranges){const minimum=range.min*100,budget=(range.max-range.min)*100;for(const b of new Set([1,100,Math.max(1,minimum-1),minimum,Math.max(1,Math.floor(minimum/2)),budget])){
  if(b>budget)continue;const k=b<minimum?Math.ceil(minimum/b):1,total=b*k;assert.ok(total>=minimum&&total<=range.max*100);if(k>1){assert.ok((k-1)*b<minimum);assert.ok(total<minimum+b);}
 }}
});

test('actual adversarial zero-start choices remain positive, sealed and within every saved range',t=>{
 const styles=['cash','multiply','double','chain','last-chain'];let boosts=0,plain=0,automaticFinish=0;const kinds=new Set();
 for(const range of ranges)for(let seed=0;seed<12;seed++)for(const style of styles){
  const r=startHuntRound({range,zeroStart:true,seed:'zero-bounds-'+seed,now:100});assert.equal(totalHunt(r),0);
  finish(r,(r,c)=>c.find(cell=>r.pool[cell].prize.kind===(style==='last-chain'?(r.remaining>1?'cash':'chain'):style==='multiply'&&r.remaining>1?'cash':style))??c.at(-1),(r,s)=>{assert.ok(s.totalAfter>s.totalBefore||s.granted>0||s.chainGranted>0||s.multiplierAfter>s.multiplierBefore||s.nextCashMultiplierAfter>s.nextCashMultiplierBefore);});
  const s=r.opened.at(-1),k=s.prize.finishMultiplier??1,b=totalHunt(r)/k;kinds.add(s.prize.kind);automaticFinish+=s.automatic;assert.ok(Number.isSafeInteger(b)&&b>0);assert.ok(b<=r.proof.maxBonusCents);assert.equal(k,b<range.min*100?Math.ceil(range.min*100/b):1);assert.equal(s.multiplierAfter,s.multiplierBefore*(s.prize.kind==='multiply'?s.prize.value:1)*k);
  if(k>1)boosts++;else plain++;
 }
 t.diagnostic(JSON.stringify({finishingBoosts:boosts,alreadyInRange:plain,automaticFinish}));assert.ok(boosts>0&&plain>0&&automaticFinish>0);assert.deepEqual([...kinds].sort(),['cash','multiply']);
});

test('unfinished reload, completed replay and finishing-prize tamper checks preserve exact dollar history',()=>{
 const r=startHuntRound({rangeId:'range4',zeroStart:true,seed:'zero-replay',visualSeed:'same',now:100});openHunt(r,'4:4',101);const restored=JSON.parse(JSON.stringify(r));assert.equal(validateHuntRound(restored),totalHunt(r));assert.deepEqual(publicHuntRound(restored),publicHuntRound(r));
 finish(restored);const again=replayHuntRound(restored,{now:10000});assert.equal(totalHunt(again),0);assert.equal(again.payoutVersion,1);assert.deepEqual(again.pool,r.pool);for(const shot of restored.opened)openHunt(again,shot.cell,10001+again.opened.length);assert.equal(totalHunt(again),totalHunt(restored));assert.deepEqual(again.opened.map(s=>s.prize),restored.opened.map(s=>s.prize));
 for(const mutate of [r=>delete r.payoutVersion,r=>r.payoutVersion=2,r=>r.bankCents=100,r=>r.opened.at(-1).prize.finishMultiplier=999999]){const bad=clone(restored);mutate(bad);assert.throws(()=>validateHuntRound(bad));}
});

test('live and editor start at zero; finishing boost is public, visible in history and has its own reading time',()=>{
 const w={...structuredClone(DEFAULT_GIFTS),holidayTheme:'ornaments'},fresh=startLiveHunt(w,'range4','Viewer',1000);assert.equal(totalHunt(fresh),0);assert.equal(fresh.payoutVersion,1);
 const r=startHuntRound({rangeId:'range4',seed:'zero-live-cash-ending',visualSeed:'zero-live-clock',viewer:'Viewer',now:1000,zeroStart:true});
 Object.assign(r,{live:{version:1,themeId:'ornaments',nextAt:1620},flight:null,holdFinal:true,hideAt:null});
 assert.ok(availableHuntCells(r).filter(c=>r.pool[c].prize.kind==='cash').length>=5);
 let now=1700;while(r.completedAt===null||r.flight){if(r.flight){now=r.flight.finishAt;advanceLiveHunt(r,now);}else{now=Math.max(now+1,r.live.nextAt);if(r.chainQueue.length)advanceLiveHunt(r,now);else{const c=availableHuntCells(r),cell=c.find(c=>r.pool[c].prize.kind==='cash')??c[0];beginLiveHunt(r,cell,now);if(r.flight.prize.finishMultiplier>1){assert.equal(r.flight.finishAt-r.flight.revealAt,1800);const projected=publicLiveHuntRound(r);assert.equal(projected.flight.prize.finishMultiplier,r.flight.prize.finishMultiplier);assert.equal(projected.flight.beforeRound.multiplier,r.flight.multiplierBefore);assert.equal(projected.flight.beforeRound.bankCents,0);validateLiveHuntRound(JSON.parse(JSON.stringify(r)));}}}}
 assert.ok(r.opened.at(-1).prize.finishMultiplier>1);assert.ok(totalHunt(r)>=250000&&totalHunt(r)<=1000000);assert.equal(r.holdFinal,true);validateLiveHuntRound(r);
});

test('last Double, exhausted extra pick and exhausted Chain retain their positive cash alternatives before the final multiplier',()=>{
 for(const [seed,strategy,originalKind]of [[3,'chain','double'],[13,'chain','extra'],[77,'double','chain']]){
  const r=startHuntRound({rangeId:HUNT_RANGES[seed%5].id,seed:'zero-fixture-'+seed,now:0,zeroStart:true});
  finish(r,(r,c)=>c.find(cell=>r.pool[cell].prize.kind===strategy)??c[0]);const last=r.opened.at(-1);assert.equal(last.prize.kind,'cash');assert.equal(last.prize.originalKind,originalKind);assert.equal(last.prize.baseCents,100);assert.equal(last.prize.awardedCents,100*last.prize.appliedMultiplier);assert.equal(r.nextCashMultiplier,1);assert.ok(totalHunt(r)>=r.range.min*100);
 }
});

test('pending Double cash settles before a terminal multiplier and the explicit finishing boost',()=>{
 let r,route;
 for(let seed=0;seed<60&&!route;seed++){
  r=startHuntRound({rangeId:'range4',zeroStart:true,seed:'zero-last-charge-'+seed,now:0});const cells=availableHuntCells(r),cash=cells.filter(c=>r.pool[c].prize.kind==='cash').slice(0,3),double=cells.find(c=>r.pool[c].prize.kind==='double'),multiply=cells.find(c=>r.pool[c].prize.kind==='multiply'&&r.pool[c].prize.value<=8);
  if(cash.length===3&&double&&multiply)route=[...cash,double,multiply];
 }
 assert.ok(route);for(const cell of route)openHunt(r,cell,r.opened.length+1);assert.ok(r.completedAt!==null);const shot=r.opened.at(-1),p=shot.prize;
 assert.equal(p.kind,'multiply');assert.equal(p.chargeCashoutFactor,2);assert.equal(p.chargeCashoutBaseCents,100);assert.equal(p.chargeCashoutCents,100*shot.multiplierBefore*p.value);assert.ok(p.finishMultiplier>1);assert.equal(r.cashCents,shot.cashCentsBefore+100);assert.equal(totalHunt(r),(shot.cashCentsBefore+100)*shot.multiplierBefore*p.value*p.finishMultiplier);assert.equal(r.nextCashMultiplier,1);validateHuntRound(r);
});
