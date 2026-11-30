import test from 'node:test';
import assert from 'node:assert/strict';
import {CHOICE_RANGES,startChoiceRound,openChoice,availableChoiceCells,validateChoiceRound,publicChoiceRound,replayChoiceRound,choiceCompletionCertificate} from '../src/gift-choice-game.js';

const copy=value=>JSON.parse(JSON.stringify(value));
const signature=p=>p.kind+':'+(p.baseCents??p.value);
const total=r=>r.cashCents*r.multiplier;
function random(seed){return n=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return Math.floor(((t^t>>>14)>>>0)/4294967296*n);};}
function finish(round,choose=(r,cells)=>cells[0],inspect=()=>{}){
 while(round.completedAt===null){
  assert.ok(round.opened.length<round.maxReveals);
  const before=copy(round),cell=round.chainQueue[0]??choose(round,availableChoiceCells(round)),committed=copy(round.assignments[cell]);
  const shot=openChoice(round,cell,round.startedAt+round.opened.length+1);
  assert.equal(shot,round.opened.at(-1));assert.deepEqual(shot.prize,committed.prize);assert.equal(shot.choiceToken,committed.token);
  assert.equal(shot.pileId,before.pileId);assert.deepEqual(shot.pileBefore.assignments[cell],{prize:committed.prize,token:committed.token});
  assert.equal(shot.totalBefore,total(before));assert.equal(shot.totalAfter,total(round));assert.ok(total(round)>=total(before));
  assert.equal(round.opened.length+round.remaining,round.allocated);assert.ok(round.chainRemaining<=round.remaining);
  assert.ok(round.rows<=5&&round.cols<=5);assert.ok(round.remaining<=round.maxReveals-round.opened.length);
  if(shot.prize.kind==='multiply'){assert.ok(shot.totalBefore>0);assert.equal(shot.totalAfter,shot.totalBefore*shot.prize.value);}
  if(shot.prize.kind==='cash'){assert.ok(shot.prize.baseCents>=100&&shot.prize.baseCents<=2500);assert.equal(shot.prize.baseCents%100,0);assert.equal(shot.prize.awardedCents,shot.prize.baseCents*before.nextCashMultiplier);assert.equal(round.nextCashMultiplier,1);}
  if(shot.prize.kind==='coal'){assert.equal(shot.totalBefore,shot.totalAfter);assert.equal(round.nextCashMultiplier,before.nextCashMultiplier);}
  if(round.completedAt===null){assert.notEqual(round.pileId,before.pileId);assert.equal(Object.keys(round.assignments).length,round.rows*round.cols);assert.ok(round.chainQueue.every(c=>c in round.assignments));}
  inspect(round,shot,before);
 }
 assert.equal(round.remaining,0);assert.equal(round.chainRemaining,0);assert.equal(round.nextCashMultiplier,1);
 assert.ok(total(round)>=round.range.min*100&&total(round)<=round.range.max*100);
 assert.ok(total(round)>=round.band.min*100&&total(round)<=round.band.max*100);
 assert.ok(round.opened.slice(0,3).some(s=>!['cash','coal'].includes(s.prize.kind)));
 assert.ok(['cash','multiply'].includes(round.opened.at(-1).prize.kind));assert.ok(round.opened.length>=round.minReveals);
 assert.equal(validateChoiceRound(round),total(round));return round;
}

test('each cell commits to a reward and replayable continuation before it is chosen',()=>{
 let differentFinishes=0,differentLengths=0;
 for(let seed=0;seed<35;seed++){
  const r=startChoiceRound({rangeId:CHOICE_RANGES[seed%5].id,seed:'choices-'+seed,now:100});
  const entries=Object.entries(r.assignments),a=entries[0],b=entries.find(([,c])=>signature(c.prize)!==signature(a[1].prize));assert.ok(b,'A new board contains distinct choices');
  const left=copy(r),right=copy(r);openChoice(left,a[0],101);openChoice(right,b[0],101);
  assert.notDeepEqual(left.opened[0].prize,right.opened[0].prize);assert.notEqual(left.pileId,right.pileId);
  finish(left);finish(right);differentFinishes+=total(left)!==total(right);differentLengths+=left.opened.length!==right.opened.length;
  const replay=replayChoiceRound(left,{now:1000});assert.deepEqual(replay.assignments,r.assignments);assert.equal(replay.colorSeed,r.colorSeed);
  for(const shot of left.opened)openChoice(replay,shot.cell,1001+replay.opened.length);
  assert.deepEqual(replay.opened.map(s=>s.prize),left.opened.map(s=>s.prize));assert.equal(total(replay),total(left));
 }
 assert.ok(differentFinishes>=25);assert.ok(differentLengths>=15);
});

test('five ranges retain safe arithmetic and distinct round shapes under random choices',t=>{
 for(const range of CHOICE_RANGES){
  let lower=0,cap=0,coal=0,recurringChains=0,zeroBoosts=0,banked=0;const lengths=new Set(),finishes=new Set(),types=new Set(),count=100;
  for(let seed=0;seed<count;seed++){
   const draw=random(917+seed*7919),r=finish(startChoiceRound({rangeId:range.id,seed:'distribution-'+seed,now:0}),(r,cells)=>cells[draw(cells.length)],(r,s)=>{zeroBoosts+=s.prize.kind==='multiply'&&s.totalBefore===0;types.add(s.prize.kind);});
   lower+=total(r)<=(range.min+range.max)*50;cap+=r.opened.length===r.maxReveals;coal+=r.coalCount;recurringChains+=r.opened.filter(s=>s.prize.kind==='chain').length>1;
   lengths.add(r.opened.length);finishes.add(total(r));banked+=r.opened.length;
  }
  const stats={range:range.id,lowerHalf:lower/count,lengths:[...lengths].sort((a,b)=>a-b),atCap:cap/count,meanLength:banked/count,recurringChains,coal};t.diagnostic(JSON.stringify(stats));
  assert.ok(lower/count>=.62&&lower/count<=.87);assert.ok(lengths.size>=7);assert.ok(finishes.size>=20);assert.ok(cap<count*.45);assert.equal(zeroBoosts,0);assert.ok(recurringChains>0);
  for(const kind of ['cash','multiply','double','chain','coal','extra','row','column'])assert.ok(types.has(kind),kind);
 }
});

test('adversarial choices cannot exhaust the bank, exceed the range, or extend forever',()=>{
 const strategies=[
  r=>Object.entries(r.assignments).sort((a,b)=>(a[1].prize.awardedCents??0)-(b[1].prize.awardedCents??0))[0][0],
  r=>Object.entries(r.assignments).sort((a,b)=>(b[1].prize.awardedCents??0)-(a[1].prize.awardedCents??0))[0][0],
  r=>Object.entries(r.assignments).find(([,a])=>a.prize.kind==='chain')?.[0]??Object.keys(r.assignments)[0],
  r=>Object.entries(r.assignments).find(([,a])=>a.prize.kind==='coal')?.[0]??Object.keys(r.assignments).at(-1),
  r=>Object.entries(r.assignments).sort((a,b)=>(b[1].prize.granted??0)-(a[1].prize.granted??0))[0][0],
 ];
 for(const range of CHOICE_RANGES)for(let seed=0;seed<10;seed++)for(const choose of strategies)finish(startChoiceRound({rangeId:range.id,seed:'adversarial-'+seed,now:0}),choose);
});

test('Double survives coal and a chain can consume it or extend itself',()=>{
 let doubleCash=0,doubleCoal=0,chainCash=0,chainInside=0;
 for(let seed=0;seed<100;seed++){
  const r=startChoiceRound({rangeId:'range2',seed:'interactions-'+seed,now:0});
  finish(r,r=>Object.entries(r.assignments).find(([,a])=>a.prize.kind===(r.nextCashMultiplier===1?'double':'coal'))?.[0]??Object.keys(r.assignments)[0],(r,s,before)=>{
   doubleCash+=s.prize.kind==='cash'&&before.nextCashMultiplier===2;
   doubleCoal+=s.prize.kind==='coal'&&before.nextCashMultiplier===2;
   chainCash+=s.automatic&&['cash','multiply'].includes(s.prize.kind);
   chainInside+=s.automatic&&s.prize.kind==='chain';
  });
 }
 assert.ok(doubleCash>20);assert.ok(doubleCoal>0);assert.ok(chainCash>10);assert.ok(chainInside>0);
});

test('a multiplier-only suffix is a valid certificate at the final reveal',()=>{
 const r={band:{min:100,max:325},minReveals:6,maxReveals:20};
 const s={cashCents:2500,multiplier:1,nextCashMultiplier:1,remaining:1,depth:19,bonusSeen:true};
 const c=choiceCompletionCertificate(s,r);assert.ok(c);assert.equal(c.steps.length,1);assert.equal(c.steps[0].kind,'multiply');assert.ok(c.totalCents>=10000&&c.totalCents<=32500);
});

test('JSON restore and tamper rejection preserve sealed choices and committed accounting',()=>{
 let r=startChoiceRound({rangeId:'range3',seed:'restore',now:500});
 for(let i=0;i<8&&r.completedAt===null;i++){const s=openChoice(r,r.chainQueue[0]??availableChoiceCells(r)[0],501+i);s.startAt=501+i;s.revealAt=1801+i;s.finishAt=3301+i;r=copy(r);assert.equal(validateChoiceRound(r),total(r));}
 const corruptions=[r=>r.cashCents++,r=>r.band.max++,r=>r.route[0]='4:4',r=>r.opened[0].prize.value++,r=>r.opened[0].pileBefore.assignments[r.opened[0].cell].token+='x',r=>r.maxReveals++,r=>r.coalCount++];
 if(r.completedAt===null)corruptions.push(r=>r.assignments[Object.keys(r.assignments)[0]].token+='x',r=>r.assignments[Object.keys(r.assignments)[0]].certificate.totalCents++);
 for(const corrupt of corruptions){const bad=copy(r);corrupt(bad);const before=JSON.stringify(bad);assert.throws(()=>openChoice(bad,availableChoiceCells(bad)[0],10000));assert.equal(JSON.stringify(bad),before);}
 const before=JSON.stringify(r);assert.throws(()=>openChoice(r,'9:9',10000));assert.equal(JSON.stringify(r),before);finish(r);
});

test('public state does not expose future cells, certificates, range, seed, or route',()=>{
 const r=startChoiceRound({rangeId:'range4',viewer:'Faith',seed:'secret-seed',now:0});
 openChoice(r,availableChoiceCells(r)[0],1);r.privateMemo='not-for-stream';r.opened[0].privateMemo='not-for-stream';
 const clean=publicChoiceRound(r),text=JSON.stringify(clean);
 for(const forbidden of ['assignments','certificate','completion','pileBefore','choiceToken','range','band','seed','route','flavor','minReveals','maxReveals','privateMemo'])assert.ok(!(forbidden in clean));
 assert.ok(!text.includes('secret-seed')&&!text.includes('not-for-stream'));
 assert.equal(clean.pileId,r.pileId);assert.equal(clean.opened[0].pileId,r.opened[0].pileId);assert.equal(clean.opened[0].totalAfter,total(r));
 assert.equal(publicChoiceRound(null),null);
});

test('public pile and color identities are independent of the outcome generator',()=>{
 const a=startChoiceRound({seed:'private-outcomes-A',visualSeed:'independent-art',now:0}),b=startChoiceRound({seed:'private-outcomes-B',visualSeed:'independent-art',now:0}),c=startChoiceRound({seed:'private-outcomes-A',visualSeed:'different-art',now:0});
 assert.equal(a.pileId,b.pileId);assert.equal(a.colorSeed,b.colorSeed);assert.notDeepEqual(a.assignments,b.assignments);
 assert.notEqual(a.pileId,c.pileId);assert.notEqual(a.colorSeed,c.colorSeed);assert.deepEqual(a.assignments,c.assignments);
 const replay=replayChoiceRound(a,{now:100});assert.equal(replay.pileId,a.pileId);assert.equal(replay.colorSeed,a.colorSeed);assert.deepEqual(replay.assignments,a.assignments);
});
