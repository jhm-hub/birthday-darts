import test from 'node:test';
import assert from 'node:assert/strict';
import {
 HUNT_RANGES,startHuntRound,openHunt,availableHuntCells,validateHuntRound,
 publicHuntRound,replayHuntRound,totalHunt,huntPoolBound,
} from '../src/gift-hunt-game.js';

const copy=value=>JSON.parse(JSON.stringify(value));
const random=seed=>n=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return Math.floor(((t^t>>>14)>>>0)/4294967296*n);};
const distance=(a,b)=>{const [ar,ac]=a.split(':').map(Number),[br,bc]=b.split(':').map(Number);return Math.abs(ar-br)+Math.abs(ac-bc);};
function complete(round,choose=(r,c)=>c[0],visit=()=>{}){
 const sealed=copy(round.pool),bank=round.bankCents,identity=round.pileId,colors=round.colorSeed;
 while(round.completedAt===null){
  assert.ok(round.opened.length<Object.keys(sealed).length,'A present can open only once');
  const before=copy(round),cells=availableHuntCells(round),cell=round.chainQueue[0]??choose(round,cells);
  const shot=openHunt(round,cell,round.startedAt+round.opened.length+1);
  assert.equal(shot.automatic,before.chainQueue.length>0);
  assert.deepEqual(shot.committedPrize,sealed[cell].prize);
  assert.equal(shot.choiceToken,sealed[cell].token);
  assert.deepEqual(round.pool,sealed);assert.equal(round.bankCents,bank);
  assert.equal(round.pileId,identity);assert.equal(round.colorSeed,colors);
  assert.equal(round.manualOpened,before.manualOpened+(shot.automatic?0:1));
  assert.equal(round.automaticOpened,before.automaticOpened+(shot.automatic?1:0));
  assert.equal(round.remaining,before.remaining-(shot.automatic?0:1)+shot.granted);
  assert.equal(round.manualOpened+round.remaining,round.allocated);
  assert.equal(round.manualOpened+round.automaticOpened,round.opened.length);
  assert.equal(shot.totalBefore,totalHunt(before));assert.equal(shot.totalAfter,totalHunt(round));
  assert.ok(totalHunt(round)>=totalHunt(before));assert.ok(totalHunt(round)<=round.range.max*100);
  assert.equal(shot.totalAfter,bank+round.cashCents*round.multiplier);
  assert.equal(shot.encoreGranted,0);assert.equal(shot.earlyBonusGranted,0);assert.equal(shot.finalGift,false);
  assert.ok(round.rows>=before.rows&&round.cols>=before.cols&&round.rows<=6&&round.cols<=6);
  if(round.rows>before.rows)assert.equal(shot.prize.kind,'row');
  if(round.cols>before.cols)assert.equal(shot.prize.kind,'column');
  assert.equal(new Set(round.route).size,round.route.length);
  for(const [key,entry]of Object.entries(sealed)){
   if(round.route.includes(key))assert.ok(!(key in round.assignments));
   else assert.deepEqual(round.assignments[key],entry,'Untouched gifts keep their contents');
  }
  if(shot.prize.kind==='cash')assert.equal(shot.prize.awardedCents,shot.prize.baseCents*before.nextCashMultiplier);
  assert.notEqual(shot.prize.kind,'coal','A current hunt never reveals a negative pick');
  assert.equal(shot.chainStopped,0,'No reward cancels an earned Chain');
  const carried=before.chainQueue.filter(c=>c!==cell);
  assert.deepEqual(round.chainQueue.slice(0,carried.length),carried,'Every remaining linked gift survives in order');
  assert.ok(shot.totalAfter>shot.totalBefore||shot.granted>0||shot.chainGranted>0||shot.multiplierAfter>shot.multiplierBefore||shot.nextCashMultiplierAfter>shot.nextCashMultiplierBefore,'Every reveal gives cash or an effective bonus');
  if(round.completedAt!==null)assert.ok(shot.totalAfter>shot.totalBefore,'The final pick must pay, never leave an unusable bonus');
  visit(round,shot,before);
 }
 assert.equal(round.remaining,0);assert.deepEqual(round.chainQueue,[]);assert.equal(round.nextCashMultiplier,1,'Every earned next-cash charge is used or paid out');
 assert.ok(totalHunt(round)>=round.range.min*100&&totalHunt(round)<=round.range.max*100);
 assert.equal(validateHuntRound(round),totalHunt(round));
 assert.deepEqual(availableHuntCells(round),[]);return round;
}

test('audit: funded starting bank, all 25 choices and no reserved ending',()=>{
 let withoutDouble=0,withoutChain=0,withoutMultiply=0;
 for(const range of HUNT_RANGES)for(let seed=0;seed<12;seed++){
  const r=startHuntRound({rangeId:range.id,seed:'audit-bank-'+seed,now:10});
  assert.equal(r.bankCents,range.min*100);assert.equal(totalHunt(r),r.bankCents);
  assert.equal(r.cashCents,0);assert.equal(r.multiplier,1);assert.equal(r.remaining,5);
  assert.equal(r.rows,5);assert.equal(r.cols,5);assert.equal(availableHuntCells(r).length,25);
  assert.ok(availableHuntCells(r).includes('4:4'));assert.equal(r.finalCell,null);assert.equal(r.finalPending,false);
  assert.ok(!('band' in r));assert.ok(r.proof.maxBonusCents<=100*(range.max-range.min));
  const prizes=Object.values(r.pool).map(entry=>entry.prize);
  assert.ok(prizes.every(p=>p.kind!=='coal'),'Sealed boards contain no coal');
  assert.ok(prizes.filter(p=>p.kind==='cash').every(p=>p.value>=1&&p.value<=25&&p.baseCents===p.value*100));
  withoutDouble+=!prizes.some(p=>p.kind==='double');withoutChain+=!prizes.some(p=>p.kind==='chain');withoutMultiply+=!prizes.some(p=>p.kind==='multiply');
  const fixed=copy(r.pool);openHunt(r,'4:4',11);assert.deepEqual(r.pool,fixed);
 }
 // The no-multiplier board is deliberately rare; search a wider deterministic
 // fixture set rather than assuming it appears in the first twelve seeds.
 for(let seed=12;seed<200&&(!withoutDouble||!withoutChain||!withoutMultiply);seed++){
  const r=startHuntRound({seed:'audit-bank-'+seed,now:10}),prizes=Object.values(r.pool).map(entry=>entry.prize);
  withoutDouble+=!prizes.some(p=>p.kind==='double');withoutChain+=!prizes.some(p=>p.kind==='chain');withoutMultiply+=!prizes.some(p=>p.kind==='multiply');
 }
 assert.ok(withoutDouble>0&&withoutChain>0&&withoutMultiply>0,'Bonus ingredients are not mandatory in every pool');
});

test('audit: independent blind and adversarial routes preserve bank, fixed gifts and ceiling',()=>{
 const strategies=[
  (r,c)=>c[0],
  (r,c)=>c.find(k=>r.pool[k].prize.kind==='multiply')??c.at(-1),
  (r,c)=>c.find(k=>r.pool[k].prize.kind==='double')??[...c].sort((a,b)=>(r.pool[b].prize.baseCents??0)-(r.pool[a].prize.baseCents??0))[0],
  (r,c)=>c.find(k=>['chain','extra','row','column'].includes(r.pool[k].prize.kind))??c[0],
 ];
 let quiet=0,long=0;
 for(const range of HUNT_RANGES)for(let seed=0;seed<4;seed++)for(const choose of strategies){
  const r=complete(startHuntRound({rangeId:range.id,seed:'audit-path-'+seed,now:20}),choose);
  quiet+=r.opened.length===5;long+=r.opened.length>=9;
 }
 for(const range of HUNT_RANGES){const draw=random(701);complete(startHuntRound({rangeId:range.id,seed:'audit-blind',now:20}),(r,c)=>c[draw(c.length)]);}
 assert.ok(quiet>0&&long>0,'Quiet and extended rounds can both finish naturally');
});

test('audit: Chain follows nearest unopened positions and grants automatic openings separately',()=>{
 let links=0;
 for(let seed=0;seed<14;seed++)complete(startHuntRound({rangeId:'range4',seed:'audit-near-'+seed,now:0}),
  (r,c)=>c.find(k=>r.pool[k].prize.kind==='chain')??c[0],(r,s,before)=>{
   if(s.prize.kind!=='chain')return;
   const carried=before.chainQueue.filter(c=>c!==s.cell),added=s.chainQueueAfter.slice(carried.length);
   assert.deepEqual(s.chainQueueAfter.slice(0,carried.length),carried);
   assert.equal(s.chainGranted,added.length);assert.equal(s.granted,0);
   let from=carried.at(-1)??s.cell;
   const candidates=new Set(Object.keys(r.assignments).filter(c=>{const [row,col]=c.split(':').map(Number);return row<r.rows&&col<r.cols&&!carried.includes(c);}));
   for(const target of added){
    assert.ok(candidates.has(target));assert.equal(distance(from,target),Math.min(...[...candidates].map(c=>distance(from,c))));
    candidates.delete(target);from=target;links++;
   }
  });
 assert.ok(links>0,'Real linked presents follow the nearest unopened route');
});

test('audit: every earned Chain completes without cancellation and money only grows',()=>{
 let automatic=0,extended=0;
 for(let seed=0;seed<24;seed++)complete(startHuntRound({rangeId:'range4',seed:'audit-positive-chain-'+seed,now:0}),
  (r,c)=>c.find(k=>r.pool[k].prize.kind==='chain')??c.find(k=>['row','column','extra'].includes(r.pool[k].prize.kind))??c[0],
  (r,s,before)=>{
   assert.equal(s.chainStopped,0);assert.ok(r.coalCount===0||r.coalCount===undefined);
   const outstanding=before.chainQueue.filter(c=>c!==s.cell);
   assert.deepEqual(r.chainQueue.slice(0,outstanding.length),outstanding);
   automatic+=Number(s.automatic);extended+=Number(s.automatic&&s.chainGranted>0);
  });
 assert.ok(automatic>0&&extended>0,'Real cascades and Chain-on-Chain extensions remain possible');
});

test('audit: finite-opening ceiling is independently tight on a one-booster example',()=>{
 const cards=[...Array.from({length:24},()=>({kind:'cash',value:25,baseCents:2500})),{kind:'multiply',value:64}];
 const bound=huntPoolBound(cards);
 // Enumerate every possible five-opening kind sequence, with no grants.
 let actualMax=0;
 for(let mask=0;mask<32;mask++){
  if(mask.toString(2).replaceAll('0','').length>1)continue;
  let cash=0,multiplier=1;
  for(let pick=0;pick<5;pick++){if(mask&(1<<pick))multiplier*=64;else cash+=2500;}
  actualMax=Math.max(actualMax,cash*multiplier);
 }
 assert.equal(actualMax,640000);assert.equal(bound.maxBonusCents,actualMax);
 assert.ok(250000+actualMax<=1000000);
});

// Independent finite-state enumerator: every order of these small piles is
// explored, including bonuses that become their committed cash fallback.
function exhaustivePositiveMaximum(cards){
 let maximum=0,terminals=0;
 function visit(left,picks,cash=0,multiplier=1,charge=1){
  if(!picks||!left.length){assert.equal(charge,1);maximum=Math.max(maximum,cash*multiplier);terminals++;return;}
  for(let i=0;i<left.length;i++){
   const card=left[i],rest=left.filter((_,j)=>j!==i);let nextPicks=picks-1,nextCash=cash,nextRate=multiplier,nextCharge=charge;
   const grant=['extra','row','column','chain'].includes(card.kind)?Math.min(card.value,Math.max(0,rest.length-nextPicks)):0;
   const fallback=card.kind!=='cash'&&(
    ['extra','row','column','chain'].includes(card.kind)&&grant===0||
    card.kind==='double'&&nextPicks===0||card.kind==='multiply'&&nextPicks===0&&cash===0);
   if(card.kind==='cash'||fallback){nextCash+=(fallback?card.fallbackCents:card.baseCents)*charge;nextCharge=1;}
   else if(card.kind==='multiply')nextRate*=card.value;
   else if(card.kind==='double')nextCharge*=2;
   else nextPicks+=grant;
   if(nextPicks===0&&nextCharge>1){nextCash+=100*(nextCharge-1);nextCharge=1;}
   visit(rest,nextPicks,nextCash,nextRate,nextCharge);
  }
 }
 visit(cards,Math.min(5,cards.length));return {maximum,terminals};
}

test('audit: independent exhaustive orders fund fallback cash and unused-charge cashouts',()=>{
 const cash=n=>({kind:'cash',value:n,baseCents:n*100});
 const bonus=(kind,value)=>({kind,value,fallbackCents:100});
 const pools=[
  [cash(25),cash(1),bonus('multiply',64),bonus('double',2),bonus('double',2),bonus('extra',1)],
  [cash(1),cash(3),bonus('multiply',2),bonus('multiply',4),bonus('double',2),bonus('chain',2),bonus('extra',3),bonus('extra',1)],
  [bonus('multiply',2),bonus('multiply',4),bonus('multiply',8),bonus('double',2),bonus('double',2)],
 ];
 for(const cards of pools){
  const exact=exhaustivePositiveMaximum(cards),bound=huntPoolBound(cards);
  assert.ok(exact.terminals>=120);assert.ok(exact.maximum>0);
  assert.ok(bound.maxBonusCents>=exact.maximum,'Every draw order must fit: '+exact.maximum+' > '+bound.maxBonusCents);
 }
});

test('audit: a final Double pays cash instead of leaving an unusable charge',()=>{
 let round=null,endingCell=null;
 for(let seed=0;seed<100&&!round;seed++){
  const candidate=startHuntRound({rangeId:'range4',seed:'audit-positive-ending-'+seed,now:0}),cells=availableHuntCells(candidate);
  const end=cells.find(c=>candidate.pool[c].prize.kind==='double');
  if(end&&cells.filter(c=>candidate.pool[c].prize.kind==='cash').length>=4){round=candidate;endingCell=end;}
 }
 assert.ok(round);
 for(let pick=0;pick<4;pick++)openHunt(round,availableHuntCells(round).find(c=>round.pool[c].prize.kind==='cash'),pick+1);
 const banked=totalHunt(round),shot=openHunt(round,endingCell,5);
 assert.equal(shot.committedPrize.kind,'double');assert.equal(shot.prize.kind,'cash');assert.ok(totalHunt(round)>banked);
 assert.equal(round.opened.length,5);assert.equal(round.completedAt,5);assert.equal(round.remaining,0);
 assert.deepEqual(round.chainQueue,[]);assert.equal(round.finalPending,false);assert.equal(shot.encoreGranted,0);assert.equal(shot.finalGift,false);
 assert.equal(round.nextCashMultiplier,1);assert.equal(validateHuntRound(round),totalHunt(round));
});

test('audit: reload and replay retain exact rewards, bank, choices and pending cascades',()=>{
 for(const range of HUNT_RANGES){
  const r=startHuntRound({rangeId:range.id,seed:'audit-replay-'+range.id,visualSeed:'visible-art',now:0});
  complete(r,(r,c)=>c.find(k=>r.pool[k].prize.kind==='chain')??c[0],(r,s)=>{
   s.startAt=s.openedAt;s.revealAt=s.openedAt+1200;s.finishAt=s.openedAt+2500;
   assert.equal(validateHuntRound(copy(r)),totalHunt(r));
  });
  const again=replayHuntRound(copy(r),{now:1000});assert.deepEqual(again.pool,r.pool);assert.equal(again.bankCents,r.bankCents);assert.equal(again.colorSeed,r.colorSeed);
  for(const old of r.opened){const shot=openHunt(again,old.cell,1001+again.opened.length);assert.deepEqual(shot.prize,old.prize);assert.deepEqual(shot.chainQueueAfter,old.chainQueueAfter);assert.equal(shot.totalAfter,old.totalAfter);}
  assert.equal(totalHunt(again),totalHunt(r));assert.equal(again.manualOpened,r.manualOpened);assert.equal(again.automaticOpened,r.automaticOpened);
 }
});

test('audit: malformed saves and invalid picks fail without modifying the round',()=>{
 const r=startHuntRound({rangeId:'range4',seed:'audit-corruption',now:10});openHunt(r,'4:4',11);
 const mutations=[x=>x.bankCents++,x=>x.cashCents++,x=>x.multiplier++,x=>x.remaining++,x=>x.manualOpened++,x=>x.range.max++,x=>x.proof.maxBonusCents++,x=>x.pool['0:0'].prize.value++,x=>x.opened[0].chainStopped++,x=>x.opened[0].totalAfter++,x=>x.chainQueue.push('0:0')];
 for(const change of mutations){const bad=copy(r);change(bad);const saved=copy(bad);assert.throws(()=>openHunt(bad,availableHuntCells(bad)[0],12));assert.deepEqual(bad,saved);}
 for(const cell of ['4:4','9:9','not-a-cell']){const saved=copy(r);assert.throws(()=>openHunt(r,cell,12));assert.deepEqual(r,saved);}
 const saved=copy(r);assert.throws(()=>openHunt(r,availableHuntCells(r)[0],9));assert.deepEqual(r,saved);
});

test('audit: public round contains only the secured bank and revealed gameplay facts',()=>{
 const r=startHuntRound({rangeId:'range4',seed:'never-share-this-seed',now:0});openHunt(r,'4:4',1);
 r.privateMemo='private';r.opened[0].privateMemo='private';const publicState=publicHuntRound(r),text=JSON.stringify(publicState);
 for(const key of ['pool','assignments','proof','range','band','seed','visualSeed','route','privateMemo'])assert.ok(!(key in publicState));
 for(const shot of publicState.opened)for(const key of ['pileBefore','choiceToken','committedPrize','privateMemo'])assert.ok(!(key in shot));
 assert.ok(!text.includes('never-share-this-seed'));assert.equal(publicState.bankCents,250000);
 assert.equal(publicState.bankCents+publicState.cashCents*publicState.multiplier,totalHunt(r));assert.equal(publicHuntRound(null),null);
});
