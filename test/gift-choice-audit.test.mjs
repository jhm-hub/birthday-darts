import test from 'node:test';
import assert from 'node:assert/strict';
import {CHOICE_RANGES,startChoiceRound,availableChoiceCells,openChoice,validateChoiceRound,publicChoiceRound,replayChoiceRound} from '../src/gift-choice-game.js';

const copy=value=>JSON.parse(JSON.stringify(value));
const money=r=>r.cashCents*r.multiplier;
const grants=new Set(['chain','extra','row','column']);
const finalPotential=r=>(r.cashCents+r.pool[r.finalCell].prize.baseCents*r.nextCashMultiplier)*r.multiplier;
const regularLeft=r=>Object.keys(r.assignments).filter(cell=>cell!==r.finalCell);
const visible=r=>regularLeft(r).filter(cell=>{const [row,col]=cell.split(':').map(Number);return row<r.rows&&col<r.cols;}).sort();

function funding(r){
 const prizes=Object.values(r.pool).map(a=>a.prize),cash=prizes.filter(p=>p.kind==='cash');
 assert.ok(prizes.length<=25);assert.equal(prizes.length,r.poolRows*r.poolCols);
 assert.equal(prizes.filter(p=>p.kind==='double').length,1);
 for(const p of cash)assert.ok(Number.isSafeInteger(p.baseCents)&&p.baseCents>=100&&p.baseCents<=2500&&p.baseCents%100===0);
 const sum=cash.reduce((n,p)=>n+p.baseCents,0),largest=Math.max(...cash.map(p=>p.baseCents));
 const multiplier=prizes.filter(p=>p.kind==='multiply').reduce((n,p)=>{assert.ok([2,4,6].includes(p.value));return n*p.value;},1);
 assert.equal(r.proof.cashBaseCents,sum);assert.equal(r.proof.multiplier,multiplier);
 assert.equal(r.proof.doubleAllowanceCents,largest);
 assert.equal(r.proof.lowerCents,sum*multiplier);assert.equal(r.proof.upperCents,(sum+largest)*multiplier);
 assert.ok(sum*multiplier>=r.band.min*100);assert.ok((sum+largest)*multiplier<=r.band.max*100);
 assert.equal(r.finalCell,'2:2');assert.equal(r.pool[r.finalCell].prize.kind,'cash');
}

// Independent arithmetic, without using the engine transition or display total.
function expectedAccount(r,p){
 const n={cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier};
 if(p.kind==='cash'){n.cashCents+=p.baseCents*n.nextCashMultiplier;n.nextCashMultiplier=1;}
 else if(p.kind==='multiply')n.multiplier*=p.value;
 else if(p.kind==='double'){assert.equal(n.nextCashMultiplier,1);n.nextCashMultiplier=2;}
 else assert.ok(['coal','chain','extra','row','column'].includes(p.kind));
 return n;
}
function assertOpening(r,cell,sealed,stats={}){
 const before=copy(r),p=sealed[cell].prize,expected=expectedAccount(before,p);
 const shot=openChoice(r,cell,(r.opened.at(-1)?.openedAt??r.startedAt)+1);
 assert.deepEqual(r.pool,sealed,'no action may change a fixed gift');
 assert.equal(r.pileId,before.pileId);assert.equal(r.colorSeed,before.colorSeed);
 assert.deepEqual(shot.committedPrize,p);assert.equal(shot.choiceToken,sealed[cell].token);
 assert.equal(shot.prize.kind,p.kind);assert.equal(shot.prize.value,p.value);
 for(const key of Object.keys(expected))assert.equal(r[key],expected[key]);
 if(p.kind==='cash')assert.equal(shot.prize.awardedCents,p.baseCents*before.nextCashMultiplier);
 assert.equal(shot.totalBefore,money(before));assert.equal(shot.totalAfter,money(expected));
 assert.ok(money(r)>=money(before)&&money(r)<=r.band.max*100);
 assert.equal(shot.automatic,before.finalPending||before.chainQueue.length>0);assert.equal(shot.finalGift,before.finalPending);
 assert.equal(r.opened.length+r.remaining,r.allocated);assert.ok(r.allocated<=Object.keys(sealed).length);
 assert.equal(new Set(r.route).size,r.opened.length);assert.deepEqual(r.route,r.opened.map(s=>s.cell));
 assert.ok(r.rows>=before.rows&&r.rows<=r.poolRows&&r.cols>=before.cols&&r.cols<=r.poolCols);
 for(const [key,a]of Object.entries(r.assignments))assert.deepEqual(a,sealed[key]);
 assert.equal(r.assignments[cell],undefined);
 assert.equal(r.chainRemaining,r.chainQueue.length);assert.equal(new Set(r.chainQueue).size,r.chainQueue.length);
 assert.ok(r.chainRemaining<=r.remaining);assert.ok(!r.chainQueue.includes(r.finalCell));
 for(const target of r.chainQueue)assert.ok(visible(r).includes(target));
 const expectedAvailable=r.completedAt!==null?[]:r.finalPending?[r.finalCell]:visible(r);
 assert.deepEqual(availableChoiceCells(r),expectedAvailable);
 if(r.completedAt===null)assert.ok(expectedAvailable.length>0,'continuation must expose an actual fixed gift');
 const unused=regularLeft(r).length,rawRemaining=before.remaining-1+shot.granted;
 if(grants.has(p.kind)){
  assert.equal(shot.granted,Math.min(p.value,Math.max(0,unused-(before.remaining-1))));
  assert.equal(shot.prize.granted,shot.granted);
 }else assert.equal(shot.granted,0);
 if(shot.encoreGranted){
  assert.equal(rawRemaining,0);assert.ok(finalPotential(r)<r.band.min*100);
  assert.ok(shot.encoreGranted>=1&&shot.encoreGranted<=Math.min(3,unused));
  assert.equal(r.remaining,shot.encoreGranted);assert.equal(r.encoreCount,before.encoreCount+1);
  assert.equal(r.finalPending,false);stats.encores=(stats.encores??0)+1;
 }else assert.equal(r.encoreCount,before.encoreCount);
 if(r.finalPending){
  assert.equal(r.remaining,1);assert.equal(r.chainRemaining,0);assert.ok(finalPotential(r)>=r.band.min*100);
  if(r.nextCashMultiplier===2)stats.chargedFinal=(stats.chargedFinal??0)+1;
 }
 if(p.kind==='chain')stats['chain'+shot.granted]=(stats['chain'+shot.granted]??0)+1;
 if(p.kind==='multiply'&&before.cashCents===0)stats.zeroBankBoost=(stats.zeroBankBoost??0)+1;
 if(shot.finalGift){
  assert.equal(r.completedAt,shot.openedAt);assert.equal(r.remaining,0);assert.equal(r.nextCashMultiplier,1);
  assert.equal(r.opened.filter(s=>s.finalGift).length,1);assert.ok(money(r)>=r.band.min*100);
  assert.equal(money(r),finalPotential(before));
 }
 return shot;
}
function choose(r,mode){
 if(r.finalPending)return r.finalCell;if(r.chainQueue.length)return r.chainQueue[0];
 const options=availableChoiceCells(r);
 const score=p=>mode==='cash'?(p.kind==='cash'?100-p.baseCents/100:0):
  mode==='bonuses'?(grants.has(p.kind)?100+p.value:p.kind==='double'?90:0):
  mode==='multiply'?(p.kind==='multiply'?100+p.value:p.kind==='cash'?p.baseCents/100:0):
  mode==='doubleLast'?(p.kind==='double'?-100:p.kind==='cash'?0:10):
  mode==='chainLast'?(p.kind==='chain'?-100:p.kind==='cash'?0:10):0;
 if(mode==='random')return options[(r.opened.length*17+r.seed.length*7+r.cashCents/100)%options.length];
 return [...options].sort((a,b)=>score(r.pool[b].prize)-score(r.pool[a].prize)||a.localeCompare(b))[0];
}

test('all ranges are independently funded, immutable, and finite under adversarial routes',()=>{
 const stats={};let rounds=0,opened=0;
 for(const range of CHOICE_RANGES)for(let seed=0;seed<4;seed++)for(const mode of ['cash','bonuses','multiply','doubleLast','chainLast','random']){
  const r=startChoiceRound({rangeId:range.id,seed:'persistent-audit-'+seed,now:1000});
  funding(r);assert.equal(r.remaining,3);assert.equal(r.rows,3);assert.equal(r.cols,3);
  const sealed=copy(r.pool);
  while(r.completedAt===null){assert.ok(r.opened.length<25);assertOpening(r,choose(r,mode),sealed,stats);opened++;}
  assert.ok(money(r)>=range.min*100&&money(r)<=range.max*100);assert.ok(r.encoreCount<=21);
  assert.equal(validateChoiceRound(r),money(r));rounds++;
 }
 assert.equal(rounds,120);assert.ok(opened>500);
 assert.ok(stats.encores>0&&stats.chargedFinal>0&&stats.zeroBankBoost>0);
 assert.ok(stats.chain0>0&&stats.chain1>0&&stats.chain2>0,'exercise capped and full Chain grants');
});

test('a first multiplier is selectable, while final and opened gifts stay unavailable',()=>{
 const r=startChoiceRound({rangeId:'range3',seed:'first-boost-audit',now:100});
 const sealed=copy(r.pool),boost=availableChoiceCells(r).find(c=>r.pool[c].prize.kind==='multiply');
 assert.ok(boost);const initial=copy(r);assert.throws(()=>openChoice(r,r.finalCell,101));assert.deepEqual(r,initial);
 assertOpening(r,boost,sealed);assert.equal(r.cashCents,0);assert.equal(r.multiplier,sealed[boost].prize.value);
 const opened=copy(r);assert.throws(()=>openChoice(r,boost,102));assert.deepEqual(r,opened);
});

test('same seeded board has real counterfactual totals and identical fixed rewards on replay',()=>{
 const initial=startChoiceRound({rangeId:'range2',seed:'persistent-counterfactual',visualSeed:'same-art',now:100});
 const totals=new Set(),lengths=new Set();
 for(const first of availableChoiceCells(initial)){
  const r=copy(initial),sealed=copy(r.pool);assertOpening(r,first,sealed);
  while(r.completedAt===null)assertOpening(r,choose(r,'random'),sealed);
  totals.add(money(r));lengths.add(r.opened.length);
  const replay=replayChoiceRound(r,{now:1000});assert.deepEqual(replay.pool,initial.pool);assert.deepEqual(replay.assignments,initial.assignments);
  assert.equal(replay.pileId,initial.pileId);assert.equal(replay.colorSeed,initial.colorSeed);
  for(const old of r.opened){const shot=openChoice(replay,old.cell,1001+replay.opened.length);assert.deepEqual(shot.prize,old.prize);assert.equal(shot.encoreGranted,old.encoreGranted);assert.deepEqual(shot.chainQueueAfter,old.chainQueueAfter);}
  assert.equal(money(replay),money(r));
 }
 assert.ok(totals.size>1,'different fixed choices must change attainable final totals');assert.ok(lengths.size>1);
});

test('JSON reload preserves Encore, active Chain, final charge and subsequent rewards',()=>{
 let encore=false,chain=false,final=false;
 for(let seed=0;seed<12&&!(encore&&chain&&final);seed++){
  const r=startChoiceRound({rangeId:'range4',seed:'restore-audit-'+seed,now:100}),sealed=copy(r.pool);
  while(r.completedAt===null){
   const shot=assertOpening(r,choose(r,'bonuses'),sealed);
   if(shot.encoreGranted||r.chainQueue.length||r.finalPending){
    const restored=copy(r),unchanged=copy(restored);validateChoiceRound(restored);validateChoiceRound(restored);assert.deepEqual(restored,unchanged);
    if(r.completedAt===null){const cell=choose(r,'random'),left=copy(r);assert.deepEqual(openChoice(left,cell,1000+left.opened.length).prize,openChoice(restored,cell,1000+restored.opened.length).prize);assert.deepEqual(left.assignments,restored.assignments);assert.equal(left.encoreCount,restored.encoreCount);assert.deepEqual(left.chainQueue,restored.chainQueue);}
    encore ||= shot.encoreGranted>0;chain ||= r.chainQueue.length>0;final ||= r.finalPending;
   }
  }
 }
 assert.ok(encore&&chain&&final);
});

test('public state hides fixed rewards, final value, proof and private outcome identities',()=>{
 const r=startChoiceRound({rangeId:'range4',seed:'private-persistent-seed',visualSeed:'public-independent-art',now:100});
 assertOpening(r,choose(r,'multiply'),copy(r.pool));
 const exposed=publicChoiceRound(r),json=JSON.stringify(exposed);
 for(const key of ['seed','visualSeed','band','pool','assignments','proof','certificate','committedPrize','choiceToken','pileBefore','route'])assert.ok(!json.includes('"'+key+'"'),key);
 assert.ok(!json.includes(r.seed));assert.equal(exposed.finalCell,'2:2');assert.ok(!exposed.opened.some(s=>s.finalGift));
 const a=startChoiceRound({seed:'secret-A',visualSeed:'same-art',now:0}),b=startChoiceRound({seed:'secret-B',visualSeed:'same-art',now:0});
 assert.equal(a.pileId,b.pileId);assert.equal(a.colorSeed,b.colorSeed);
 exposed.opened[0].prize.value=-1;assert.notEqual(r.opened[0].prize.value,-1);assert.equal(publicChoiceRound(null),null);
});

test('tampering with fixed gifts, final cash, bounds, queues or Encore is rejected atomically',()=>{
 const initial=startChoiceRound({rangeId:'range3',seed:'persistent-tamper',now:100}),cell=availableChoiceCells(initial)[0];
 for(const alter of [
  r=>{r.pool[cell].prize.value++;},r=>{r.assignments[cell].prize.value++;},r=>{r.pool[r.finalCell].prize.baseCents++;},
  r=>{r.proof.upperCents++;},r=>{r.band.max++;},r=>{r.cashCents++;},r=>{r.encoreCount++;},
  r=>{r.chainQueue=[r.finalCell];r.chainRemaining=1;},r=>{r.finalPending=true;},r=>{r.version=2;},
 ]){const r=copy(initial);alter(r);const changed=copy(r);assert.throws(()=>openChoice(r,cell,101));assert.deepEqual(r,changed);}
});
