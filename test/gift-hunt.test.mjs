import test from 'node:test';
import assert from 'node:assert/strict';
import {HUNT_RANGES,startHuntRound,openHunt,availableHuntCells,validateHuntRound,publicHuntRound,replayHuntRound,totalHunt,huntPoolBound,upgradeHuntRound} from '../src/gift-hunt-game.js';
const copy=value=>JSON.parse(JSON.stringify(value));
function random(seed){return n=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return Math.floor(((t^t>>>14)>>>0)/4294967296*n);};}
function finish(r,choose=(r,c)=>c[0],inspect=()=>{}){
 const original=copy(r.pool),color=r.colorSeed,identity=r.pileId;
 while(r.completedAt===null){
  assert.ok(r.opened.length<36);
  const before=copy(r),choices=availableHuntCells(r),cell=r.chainQueue[0]??choose(r,choices),s=openHunt(r,cell,r.startedAt+r.opened.length+1);
  assert.deepEqual(s.committedPrize,original[cell].prize);assert.equal(s.choiceToken,original[cell].token);
  assert.deepEqual(r.pool,original);assert.equal(r.pileId,identity);assert.equal(r.colorSeed,color);
  assert.equal(r.bankCents,r.range.min*100);assert.ok(totalHunt(r)>=totalHunt(before));assert.ok(totalHunt(r)<=r.range.max*100);
  assert.equal(r.manualOpened+r.remaining,r.allocated);assert.equal(r.manualOpened+r.automaticOpened,r.opened.length);
  assert.equal(s.automatic,before.chainQueue.length>0);assert.equal(r.manualOpened-before.manualOpened,s.automatic?0:1);
  assert.equal(r.remaining,before.remaining-(s.automatic?0:1)+s.granted);
  assert.equal(s.encoreGranted,0);assert.equal(s.earlyBonusGranted,0);assert.equal(s.finalGift,false);
  assert.ok(r.rows>=5&&r.cols>=5&&r.rows<=6&&r.cols<=6);
  assert.equal(new Set(r.opened.map(p=>p.cell)).size,r.opened.length);
  assert.ok(r.remaining+r.chainQueue.length<=availableHuntCells(r).length||r.completedAt!==null);
  const opened=new Set(r.opened.map(p=>p.cell));
  for(const [key,value]of Object.entries(original))assert.ok(opened.has(key)?!(key in r.assignments):JSON.stringify(r.assignments[key])===JSON.stringify(value));
  inspect(r,s,before);
 }
 assert.equal(r.remaining,0);assert.deepEqual(r.chainQueue,[]);assert.equal(r.chainRemaining,0);assert.equal(r.nextCashMultiplier,1);assert.ok(r.opened.at(-1).totalAfter>r.opened.at(-1).totalBefore);
 assert.ok(totalHunt(r)>=r.range.min*100&&totalHunt(r)<=r.range.max*100);
 assert.equal(validateHuntRound(r),totalHunt(r));return r;
}

test('upfront bank is safe, all 25 starting presents are choices and the finite bound includes every route',()=>{
 for(const range of HUNT_RANGES)for(let seed=0;seed<100;seed++){
  const r=startHuntRound({rangeId:range.id,seed:'funded-hunt-'+seed,now:0});
  assert.equal(r.poolVersion,3);assert.equal(totalHunt(r),range.min*100);assert.equal(r.remaining,5);assert.equal(r.bankCents,range.min*100);
  assert.equal(availableHuntCells(r).length,25);assert.ok(availableHuntCells(r).includes('4:4'));assert.equal(r.finalCell,null);
  const cards=Object.values(r.pool).map(a=>a.prize),bound=huntPoolBound(cards);
  assert.deepEqual(r.proof,{...bound,budgetCents:(range.max-range.min)*100});
  assert.ok(bound.maxBonusCents<=(range.max-range.min)*100);
  assert.ok(cards.every(p=>p.kind!=='coal'));assert.ok(cards.filter(p=>p.kind==='cash').every(p=>p.value>=1&&p.value<=25&&p.baseCents===p.value*100));
  for(const [cell,a]of Object.entries(r.pool))if(['row','column'].includes(a.prize.kind))assert.ok(cell.split(':').every(n=>Number(n)<5));
 }
});

test('finite-opening proof permits a real large boost without charging the guaranteed bank',()=>{
 const cards=[...Array.from({length:18},()=>({kind:'cash',baseCents:1900})),{kind:'multiply',value:64},
  {kind:'chain',value:2},{kind:'chain',value:2},{kind:'extra',value:1},{kind:'extra',value:1},{kind:'extra',value:1},{kind:'coal',value:0}];
 const bound=huntPoolBound(cards);
 assert.equal(bound.productiveCapacity,7);assert.equal(bound.maxBonusCents,729600);assert.ok(bound.maxBonusCents<=750000);
 const doubled=[...cards,{kind:'double',value:2},{kind:'double',value:2}];
 assert.equal(huntPoolBound(doubled).maxBonusCents,851200);
});

test('blind play finishes from actual picks with safe money and a genuine spread of quiet and long rounds',t=>{
 for(const range of HUNT_RANGES){
  let lower=0,opened=0,short=0,long=0,chains=0,stops=0;const endings=new Set(),lengths=new Set();
  for(let seed=0;seed<90;seed++){
   const draw=random(seed*7907+17),r=finish(startHuntRound({rangeId:range.id,seed:'distribution-hunt-'+seed,now:0}),(r,c)=>c[draw(c.length)],(r,s)=>{chains+=s.chainGranted>0;stops+=s.chainStopped>0;});
   lower+=totalHunt(r)<=(range.min+range.max)*50;opened+=r.opened.length;short+=r.opened.length===5;long+=r.opened.length>=10;endings.add(totalHunt(r));lengths.add(r.opened.length);
  }
  t.diagnostic(JSON.stringify({range:range.id,lowerHalf:lower/90,meanOpenings:opened/90,short,long,chains,stops,lengths:[...lengths].sort((a,b)=>a-b)}));
  assert.ok(short>0&&long>0&&chains>0);assert.ok(lengths.size>=5);assert.ok(endings.size>=15);assert.ok(lower/90>.5);
 }
});

test('large boosts, stacked Doubles and grant-first adversarial paths cannot breach the ceiling',()=>{
 const strategies=[
  (r,c)=>c.find(cell=>r.pool[cell].prize.kind==='multiply')??c[0],
  (r,c)=>c.find(cell=>r.pool[cell].prize.kind==='double')??c[0],
  (r,c)=>[...c].sort((a,b)=>(r.pool[b].prize.baseCents??0)-(r.pool[a].prize.baseCents??0))[0],
  (r,c)=>c.find(cell=>['chain','extra','row','column'].includes(r.pool[cell].prize.kind))??c[0],
  (r,c)=>c.find(cell=>r.pool[cell].prize.kind==='coal')??c.at(-1),
 ];
 for(const range of HUNT_RANGES)for(let seed=0;seed<7;seed++)for(const choose of strategies)finish(startHuntRound({rangeId:range.id,seed:'attacks-hunt-'+seed,now:0}),choose);
});

test('Chain selects nearby sealed positions and automatic prizes do not spend manual picks',()=>{
 let chains=0,extensions=0;
 for(let seed=0;seed<65;seed++)finish(startHuntRound({rangeId:'range4',seed:'spatial-hunt-'+seed,now:0}),(r,c)=>c.find(cell=>r.pool[cell].prize.kind==='chain')??c[0],(r,s,before)=>{
  if(!s.chainGranted)return;
  chains++;extensions+=s.automatic;
  const oldQueue=before.chainQueue.filter(c=>c!==s.cell);
  assert.deepEqual(s.chainQueueAfter.slice(0,oldQueue.length),oldQueue);
  const added=s.chainQueueAfter.slice(oldQueue.length);
  const eligible=Object.keys(before.assignments).filter(c=>c!==s.cell&&!oldQueue.includes(c)&&c.split(':').every((n,i)=>Number(n)<(i?s.colsAfter:s.rowsAfter)));
  let from=oldQueue.at(-1)??s.cell;
  const distance=(a,b)=>a.split(':').map(Number).reduce((sum,n,i)=>sum+Math.abs(n-Number(b.split(':')[i])),0);
  for(const target of added){assert.equal(distance(from,target),Math.min(...eligible.map(c=>distance(from,c))));eligible.splice(eligible.indexOf(target),1);from=target;}
  assert.equal(added.length,s.chainGranted);assert.equal(s.prize.granted,s.chainGranted);assert.equal(s.granted,0);
 });
 assert.ok(chains>20);assert.ok(extensions>0);
});

test('every reveal helps, carried Chain targets survive, and terminal ineffective bonuses become cash',()=>{
 let fallbacks=0,carry=0;
 for(let seed=0;seed<120;seed++)finish(startHuntRound({rangeId:HUNT_RANGES[seed%5].id,seed:'positive-hunt-'+seed,now:0}),(r,c)=>c.find(cell=>r.pool[cell].prize.kind==='double')??c.find(cell=>r.pool[cell].prize.kind==='chain')??c[0],(r,s,before)=>{
  assert.notEqual(s.prize.kind,'coal');assert.equal(s.chainStopped,0);
  const carried=before.chainQueue.filter(cell=>cell!==s.cell);assert.deepEqual(s.chainQueueAfter.slice(0,carried.length),carried);carry+=carried.length>0;
  assert.ok(s.totalAfter>s.totalBefore||s.granted>0||s.chainGranted>0||s.multiplierAfter>s.multiplierBefore||s.nextCashMultiplierAfter>s.nextCashMultiplierBefore);
  if(s.prize.fallback){fallbacks++;assert.equal(s.prize.kind,'cash');assert.equal(s.prize.baseCents,100);assert.equal(s.prize.originalKind,s.committedPrize.kind);}
 });
 assert.ok(fallbacks>0&&carry>0);
});

test('multiple Doubles stack and all charges are spent or paid before completion',()=>{
 let stacked=0,spent=0,unused=0;
 for(let seed=0;seed<80;seed++){
  const r=finish(startHuntRound({rangeId:'range4',seed:'double-hunt-'+seed,now:0}),(r,c)=>c.find(cell=>r.pool[cell].prize.kind==='double')??c[0],(r,s,before)=>{
   if(s.prize.kind==='double'){assert.equal(r.nextCashMultiplier,before.nextCashMultiplier*2);stacked+=r.nextCashMultiplier>2;}
   if(s.prize.kind==='cash'){assert.equal(s.prize.appliedMultiplier,before.nextCashMultiplier);assert.equal(s.prize.awardedCents,s.prize.baseCents*before.nextCashMultiplier);assert.equal(r.nextCashMultiplier,1);spent+=before.nextCashMultiplier>2;}
  });
  unused+=r.nextCashMultiplier>1;
 }
 assert.ok(stacked>0&&spent>0);
 // A terminal Double becomes its pre-funded cash alternative.
 let terminalFallback=0;for(let seed=0;seed<150&&!terminalFallback;seed++){
  const r=finish(startHuntRound({rangeId:'range1',seed:'unused-hunt-'+seed,now:0}),(r,c)=>r.remaining===1?c.find(cell=>r.pool[cell].prize.kind==='double')??c[0]:c.find(cell=>r.pool[cell].prize.kind==='cash')??c[0]);terminalFallback+=r.opened.at(-1).prize.originalKind==='double';assert.equal(r.nextCashMultiplier,1);
 }
 assert.equal(unused,0);assert.ok(terminalFallback>0);
});

test('replay preserves the full sealed board while different choices can change its ending',()=>{
 let different=0;
 for(let seed=0;seed<20;seed++){
  const original=startHuntRound({rangeId:HUNT_RANGES[seed%5].id,seed:'replay-hunt-'+seed,visualSeed:'same-colors',now:50});
  const left=finish(copy(original),(r,c)=>c[0]),right=finish(copy(original),(r,c)=>c.at(-1));
  different+=totalHunt(left)!==totalHunt(right)||left.opened.length!==right.opened.length;
  const replay=replayHuntRound(left,{now:500});assert.deepEqual(replay.pool,original.pool);assert.equal(replay.colorSeed,original.colorSeed);
  for(const shot of left.opened)openHunt(replay,shot.cell,501+replay.opened.length);
  assert.equal(totalHunt(replay),totalHunt(left));assert.deepEqual(replay.opened.map(s=>s.prize),left.opened.map(s=>s.prize));
 }
 assert.ok(different>=10);
});

test('invalid actions and altered saves are rejected transactionally, while public state omits sealed rewards',()=>{
 const r=startHuntRound({rangeId:'range3',seed:'private-hunt',visualSeed:'private-art',viewer:'Viewer',now:100});
 const first=openHunt(r,availableHuntCells(r)[0],101);
 assert.equal(validateHuntRound(copy(r)),totalHunt(r));
 const snapshot=JSON.stringify(r);assert.throws(()=>openHunt(r,first.cell,102));assert.equal(JSON.stringify(r),snapshot);
 for(const change of [r=>r.bankCents++,r=>r.cashCents++,r=>r.pool['4:4'].prize.value++,r=>r.proof.maxBonusCents++,r=>r.remaining++,r=>r.opened[0].chainStopped++,r=>r.opened[0].prize.value++]){
  const bad=copy(r);change(bad);const before=JSON.stringify(bad);assert.throws(()=>openHunt(bad,availableHuntCells(bad)[0],102));assert.equal(JSON.stringify(bad),before);
 }
 const publicRound=publicHuntRound(r),text=JSON.stringify(publicRound);
 for(const key of ['pool','assignments','range','seed','visualSeed','proof','route','poolVersion'])assert.ok(!(key in publicRound));
 assert.ok(!text.includes('private-hunt')&&!text.includes('private-art'));assert.equal(publicRound.bankCents,r.bankCents);
 assert.ok(!('choiceToken' in publicRound.opened[0])&&!('pileBefore' in publicRound.opened[0]));
});


test('new sealed-board generation yields more real stacks and Chain extensions while retaining short rounds',t=>{
 const results=[];
 for(const poolVersion of [2,3]){
  const stats={poolVersion,chain:0,extensions:0,stacks:0,short:0,cleared:0};
  for(let seed=0;seed<120;seed++){
   const draw=random(seed*13007+419),r=startHuntRound({rangeId:HUNT_RANGES[seed%5].id,seed:'cascade-regression-'+seed,now:0,poolVersion});
   let chain=false,extension=false,boosts=0;
   while(r.completedAt===null){const choices=availableHuntCells(r),s=openHunt(r,r.chainQueue[0]??choices[draw(choices.length)],r.opened.length+1);chain||=s.chainGranted>0;extension||=s.automatic&&s.chainGranted>0;boosts+=s.prize.kind==='multiply';}
   stats.chain+=chain;stats.extensions+=extension;stats.stacks+=boosts>=2;stats.short+=r.opened.length===5;stats.cleared+=r.opened.length===r.rows*r.cols;
  }
  results.push(stats);t.diagnostic(JSON.stringify(stats));
 }
 const [before,after]=results;
 assert.ok(after.chain>=before.chain+8);assert.ok(after.extensions>=before.extensions+5);assert.ok(after.stacks>=before.stacks+5);
 assert.ok(after.short>=10);assert.ok(after.cleared<12);
});
