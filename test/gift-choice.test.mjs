import test from 'node:test';
import assert from 'node:assert/strict';
import {CHOICE_RANGES,startChoiceRound,openChoice,availableChoiceCells,validateChoiceRound,publicChoiceRound,replayChoiceRound} from '../src/gift-choice-game.js';
const copy=v=>JSON.parse(JSON.stringify(v)),total=r=>r.cashCents*r.multiplier;
function random(seed){return n=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return Math.floor(((t^t>>>14)>>>0)/4294967296*n);};}
function finish(r,choose=(r,c)=>c[0],inspect=()=>{}){
 const original=copy(r.pool),identity=r.pileId,color=r.colorSeed;
 while(r.completedAt===null){
  assert.ok(r.opened.length<Object.keys(original).length);
  const before=copy(r),available=availableChoiceCells(r),cell=r.chainQueue[0]??choose(r,available),fixed=original[cell],s=openChoice(r,cell,r.startedAt+r.opened.length+1);
  assert.equal(s,r.opened.at(-1));assert.deepEqual(s.committedPrize,fixed.prize);assert.equal(s.choiceToken,fixed.token);assert.equal(r.pileId,identity);assert.equal(r.colorSeed,color);assert.deepEqual(r.pool,original);
  assert.ok(total(r)>=total(before));assert.equal(s.totalBefore,total(before));assert.equal(s.totalAfter,total(r));
  assert.equal(r.opened.length+r.remaining,r.allocated);assert.ok(r.chainRemaining<=r.remaining);assert.equal(r.chainRemaining,r.chainQueue.length);assert.ok(!r.chainQueue.includes(r.finalCell));
  assert.ok(r.rows>=before.rows&&r.cols>=before.cols&&r.rows<=6&&r.cols<=6);
  const opened=new Set(r.opened.map(s=>s.cell));assert.equal(opened.size,r.opened.length);
  for(const [key,a]of Object.entries(original)){if(opened.has(key))assert.ok(!(key in r.assignments));else assert.deepEqual(r.assignments[key],a,'An untouched present never changes');}
  for(const key of availableChoiceCells(r)){const [row,col]=key.split(':').map(Number);assert.ok(row<r.rows&&col<r.cols);assert.equal(key===r.finalCell,r.finalPending);}
  if(s.prize.kind==='cash'){assert.equal(s.prize.value,fixed.prize.value);assert.equal(s.prize.awardedCents,fixed.prize.baseCents*before.nextCashMultiplier);assert.equal(r.nextCashMultiplier,1);}
  if(s.prize.kind==='multiply')assert.equal(s.totalAfter,s.totalBefore*s.prize.value);
  if(s.prize.kind==='coal'){assert.equal(s.totalAfter,s.totalBefore);assert.equal(r.nextCashMultiplier,before.nextCashMultiplier);}
  if(s.granted){assert.equal(s.granted,s.prize.granted);assert.ok(s.granted<=s.prize.value);}
  if(s.encoreGranted){assert.ok(s.encoreGranted>=1&&s.encoreGranted<=3);assert.equal(r.finalPending,false);}
  if(s.earlyBonusGranted){assert.equal(s.index,2);assert.equal(s.earlyBonusGranted,1);assert.equal(s.earlyBonusReason,'third-pick');assert.ok(['cash','coal'].includes(s.prize.kind));}
  if(s.finalGift){assert.equal(cell,r.finalCell);assert.equal(s.automatic,true);assert.equal(r.nextCashMultiplier,1);}
  if(r.finalPending){assert.deepEqual(availableChoiceCells(r),[r.finalCell]);assert.deepEqual(r.chainQueue,[]);assert.equal(r.remaining,1);}
  inspect(r,s,before);
 }
 assert.equal(r.opened.at(-1).finalGift,true);assert.equal(r.opened.at(-1).cell,r.finalCell);assert.equal(r.remaining,0);assert.equal(r.chainRemaining,0);assert.equal(r.nextCashMultiplier,1);
 assert.ok(total(r)>=r.band.min*100&&total(r)<=r.band.max*100);assert.ok(total(r)>=r.range.min*100&&total(r)<=r.range.max*100);
 assert.ok(r.opened.slice(0,3).some(s=>!['cash','coal'].includes(s.prize.kind)||s.earlyBonusGranted===1));assert.equal(validateChoiceRound(r),total(r));return r;
}

test('fixed whole-pool bound certifies every possible subset/order, including Double',()=>{
 for(const range of CHOICE_RANGES)for(let seed=0;seed<180;seed++){
  const r=startChoiceRound({rangeId:range.id,seed:'funding-'+seed,now:0}),cards=Object.values(r.pool).map(a=>a.prize),cash=cards.filter(p=>p.kind==='cash');
  const sum=cash.reduce((n,p)=>n+p.baseCents,0),mult=cards.filter(p=>p.kind==='multiply').reduce((n,p)=>n*p.value,1),extra=Math.max(...cash.map(p=>p.baseCents));
  assert.equal(cards.filter(p=>p.kind==='double').length,1);assert.ok(cards.filter(p=>p.kind==='coal').length<=1);assert.ok(cards.length<=36);
  assert.ok(cash.every(p=>p.baseCents>=100&&p.baseCents<=2500&&p.baseCents%100===0));assert.equal(r.pool[r.finalCell].prize.kind,'cash');
  assert.ok(sum*mult>=r.band.min*100);assert.ok((sum+extra)*mult<=r.band.max*100);assert.equal(r.proof.lowerCents,sum*mult);assert.equal(r.proof.upperCents,(sum+extra)*mult);
  assert.equal(availableChoiceCells(r).length,24);assert.equal(cards.length,36);assert.ok(cards.some(p=>p.kind==='row'));assert.ok(cards.some(p=>p.kind==='column'));assert.ok(!availableChoiceCells(r).includes(r.finalCell));
 }
});

test('all five ranges preserve immutable presents, exact accounting, varied lengths and lower bias',t=>{
 for(const range of CHOICE_RANGES){let lower=0,sum=0,encores=0,chains=0,doubles=0,cleared=0,minUnopened=36,maxUnopened=0,visibleLeft=0;const lengths=new Set(),finishes=new Set();
  for(let seed=0;seed<80;seed++){
   const draw=random(seed*7919+917),r=finish(startChoiceRound({rangeId:range.id,seed:'paths-'+seed,now:0}),(r,c)=>c[draw(c.length)],(r,s,before)=>{encores+=s.encoreGranted>0;chains+=s.prize.kind==='chain';doubles+=s.prize.kind==='cash'&&before.nextCashMultiplier===2;});
   lower+=total(r)<=(range.min+range.max)*50;sum+=r.opened.length;lengths.add(r.opened.length);finishes.add(total(r));const unopened=Object.keys(r.pool).length-r.opened.length;cleared+=unopened===0;minUnopened=Math.min(minUnopened,unopened);maxUnopened=Math.max(maxUnopened,unopened);visibleLeft+=Object.keys(r.assignments).filter(c=>{const [row,col]=c.split(':').map(Number);return row<r.rows&&col<r.cols;}).length;
  }
  t.diagnostic(JSON.stringify({range:range.id,lowerHalf:lower/80,meanLength:sum/80,lengths:[...lengths].sort((a,b)=>a-b),meanUnopened:36-sum/80,meanVisibleUnopened:visibleLeft/80,minUnopened,maxUnopened,cleared,encores,chains,doubles}));
  assert.ok(lower/80>=.6&&lower/80<=.9);assert.ok(lengths.size>=5);assert.ok(finishes.size>=15);assert.ok(encores>0&&chains>0&&doubles>0);assert.ok(cleared<40);assert.ok(maxUnopened>=5);
 }
});

test('different selections use the same persistent cards but change actual results',()=>{
 let totals=0,lengths=0;
 for(let seed=0;seed<35;seed++){
  const r=startChoiceRound({rangeId:CHOICE_RANGES[seed%5].id,seed:'choice-proof-'+seed,now:0}),left=finish(copy(r),(r,c)=>c[0]),right=finish(copy(r),(r,c)=>c.at(-1));
  assert.deepEqual(left.pool,right.pool);assert.notEqual(left.opened[0].cell,right.opened[0].cell);totals+=total(left)!==total(right);lengths+=left.opened.length!==right.opened.length;
  const replay=replayChoiceRound(left,{now:1000});assert.deepEqual(replay.pool,r.pool);assert.deepEqual(replay.assignments,r.assignments);assert.equal(replay.pileId,r.pileId);assert.equal(replay.colorSeed,r.colorSeed);
  for(const shot of left.opened)openChoice(replay,shot.cell,1001+replay.opened.length);
  assert.deepEqual(replay.opened.map(s=>s.prize),left.opened.map(s=>s.prize));assert.equal(total(replay),total(left));
 }
 assert.ok(totals>=12);assert.ok(lengths>=10);
});

test('adversarial choices always finish safely without a reroll or a repeated cell',()=>{
 const strategies=[
  (r,c)=>c.find(k=>r.pool[k].prize.kind==='double')??c[0],
  (r,c)=>c.find(k=>r.pool[k].prize.kind==='coal')??c.at(-1),
  (r,c)=>c.find(k=>r.pool[k].prize.kind==='multiply')??c[0],
  (r,c)=>[...c].sort((a,b)=>(r.pool[b].prize.baseCents??0)-(r.pool[a].prize.baseCents??0))[0],
  (r,c)=>c.find(k=>['row','column','extra','chain'].includes(r.pool[k].prize.kind))??c[0],
 ];
 for(const range of CHOICE_RANGES)for(let seed=0;seed<6;seed++)for(const choose of strategies)finish(startChoiceRound({rangeId:range.id,seed:'adversarial-'+seed,now:0}),choose);
});

test('Encore only adds access and picks; frozen final cash consumes any pending Double',()=>{
 let encored=0,finalDoubled=0,capped=0,chargedAtZero=0;
 for(let seed=0;seed<100;seed++){
  const r=startChoiceRound({rangeId:CHOICE_RANGES[seed%5].id,seed:'effects-'+seed,now:0});
  const before=JSON.stringify(r);assert.throws(()=>openChoice(r,r.finalCell,1));assert.equal(JSON.stringify(r),before);
  finish(r,(r,c)=>c.find(k=>r.pool[k].prize.kind==='double')??c[0],(r,s,before)=>{
   encored+=s.encoreGranted>0;finalDoubled+=s.finalGift&&before.nextCashMultiplier===2;capped+=s.prize.granted!==undefined&&s.prize.granted<s.prize.value;chargedAtZero+=s.prize.kind==='multiply'&&s.totalBefore===0;
   if(s.encoreGranted)assert.equal(s.totalAfter,total(before)+(s.prize.kind==='cash'?s.prize.awardedCents*before.multiplier:s.prize.kind==='multiply'?total(before)*(s.prize.value-1):0));
  });
 }
 assert.ok(encored>0&&capped>0&&chargedAtZero>0);
 // A separate strategy leaves the Double sealed until the final regular pick.
 for(let seed=0;seed<80&&!finalDoubled;seed++)finish(startChoiceRound({rangeId:'range2',seed:'late-double-'+seed,now:0}),(r,c)=>c.find(k=>r.pool[k].prize.kind!=='double')??c[0],(r,s,before)=>{finalDoubled+=s.finalGift&&before.nextCashMultiplier===2;});
 assert.ok(finalDoubled>0);
});

test('restore preserves every sealed gift; invalid actions and tampering are transactional',()=>{
 let r=startChoiceRound({rangeId:'range3',seed:'restore-v3',now:500});
 for(let i=0;i<7&&r.completedAt===null;i++){const s=openChoice(r,r.chainQueue[0]??availableChoiceCells(r)[0],501+i);s.startAt=501+i;s.revealAt=1801+i;s.finishAt=3301+i;r=copy(r);assert.equal(validateChoiceRound(r),total(r));}
 const changes=[r=>r.cashCents++,r=>r.band.max++,r=>r.pool[r.finalCell].prize.baseCents++,r=>r.poolRows++,r=>r.opened[0].prize.value++,r=>r.opened[0].committedPrize.value++,r=>r.opened[0].encoreGranted++,r=>r.route[0]='4:4',r=>r.finalPending=!r.finalPending];
 for(const change of changes){const bad=copy(r);change(bad);const before=JSON.stringify(bad);assert.throws(()=>openChoice(bad,availableChoiceCells(bad)[0],10000));assert.equal(JSON.stringify(bad),before);}
 const before=JSON.stringify(r);assert.throws(()=>openChoice(r,r.opened[0].cell,10000));assert.equal(JSON.stringify(r),before);finish(r);
});

test('public state exposes only opened effects, never sealed rewards or funding rules',()=>{
 const r=startChoiceRound({rangeId:'range4',viewer:'Faith',seed:'secret-v3',now:0});openChoice(r,availableChoiceCells(r)[0],1);r.privateMemo='not-for-stream';r.opened[0].privateMemo='not-for-stream';
 const clean=publicChoiceRound(r),text=JSON.stringify(clean);
 for(const key of ['assignments','pool','poolRows','poolCols','proof','seed','visualSeed','band','range','route','privateMemo'])assert.ok(!(key in clean));
 for(const key of ['choiceToken','pileBefore','committedPrize','privateMemo'])assert.ok(!(key in clean.opened[0]));
 assert.ok(!text.includes('secret-v3')&&!text.includes('not-for-stream'));assert.equal(clean.finalCell,r.finalCell);assert.equal(clean.finalPending,r.finalPending);assert.equal(publicChoiceRound(null),null);
});

test('public board and colors are independent of outcome RNG and remain stable through replay',()=>{
 const a=startChoiceRound({seed:'private-A',visualSeed:'art',now:0}),b=startChoiceRound({seed:'private-B',visualSeed:'art',now:0}),c=startChoiceRound({seed:'private-A',visualSeed:'other-art',now:0});
 assert.equal(a.pileId,b.pileId);assert.equal(a.colorSeed,b.colorSeed);assert.notDeepEqual(a.pool,b.pool);assert.deepEqual(a.pool,c.pool);assert.notEqual(a.pileId,c.pileId);assert.notEqual(a.colorSeed,c.colorSeed);
});

test('all five ranges use half bands with three initial picks on the complete board',()=>{
 for(const range of CHOICE_RANGES){let lower=0,mid=Math.floor((range.min+range.max)/2);for(let seed=0;seed<500;seed++){
  const r=startChoiceRound({rangeId:range.id,seed:'half-'+seed,now:0});
  assert.deepEqual(r.band,r.band.min===range.min?{min:range.min,max:mid}:{min:mid+1,max:range.max});
  assert.equal(r.rows,5);assert.equal(r.cols,5);assert.equal(r.remaining,3);assert.equal(r.finalCell,'4:4');lower+=r.band.min===range.min;
 }assert.ok(lower/500>.69&&lower/500<.81);}
});

test('the third-pick bonus is explicit, grants one pick and never rewrites a present',()=>{
 for(let seed=0;seed<40;seed++){
  const r=startChoiceRound({rangeId:CHOICE_RANGES[seed%5].id,seed:'third-pick-'+seed,now:0}),original=copy(r.pool);
  for(let i=0;i<3;i++){
   const cell=availableChoiceCells(r).find(c=>r.pool[c].prize.kind==='cash'),s=openChoice(r,cell,i+1);
   assert.equal(s.earlyBonusGranted,i===2?1:0);assert.deepEqual(s.committedPrize,original[cell].prize);assert.equal(s.prize.baseCents,original[cell].prize.baseCents);
  }
  assert.equal(r.earlyBonusCount,1);assert.equal(r.bonusSeen,true);assert.equal(r.remaining,1);assert.equal(r.finalPending,false);assert.deepEqual(r.pool,original);finish(r);
  const other=startChoiceRound({rangeId:r.range.id,seed:r.seed,now:0});
  const bonus=availableChoiceCells(other).find(c=>!['cash','coal'].includes(other.pool[c].prize.kind));openChoice(other,bonus,1);
  for(let i=0;i<2;i++)openChoice(other,other.chainQueue[0]??availableChoiceCells(other).find(c=>other.pool[c].prize.kind==='cash'),i+2);
  assert.equal(other.earlyBonusCount,0);assert.ok(other.opened.every(s=>s.earlyBonusGranted===0));
 }
});

test('bonuses are shuffled across the whole pool, including the sealed sixth edges',()=>{
 const hits=new Map();for(let seed=0;seed<300;seed++){
  const r=startChoiceRound({rangeId:'range2',seed:'placement-'+seed,now:0});
  for(const [cell,a]of Object.entries(r.pool))if(!['cash','coal'].includes(a.prize.kind))hits.set(cell,(hits.get(cell)??0)+1);
 }
 for(const row of [0,1,2,3,4,5])for(const col of [0,1,2,3,4,5])if(row!==4||col!==4)assert.ok(hits.get(row+':'+col)>45);
 const initial=[...hits].filter(([c])=>{const [r,col]=c.split(':').map(Number);return r<5&&col<5;}).reduce((n,[,v])=>n+v,0)/24;
 const edges=[...hits].filter(([c])=>{const [r,col]=c.split(':').map(Number);return r>=5||col>=5;}).reduce((n,[,v])=>n+v,0)/11;
 assert.ok(Math.abs(initial-edges)<20,{initial,edges});
});

test('a sixth row or column reveals existing sealed cards without moving or replacing old gifts',()=>{
 let rowGrown=0,columnGrown=0,full=0;
 for(let seed=0;seed<40;seed++){
  const r=startChoiceRound({rangeId:'range2',seed:'sixth-edges-'+seed,now:0}),original=copy(r.pool);
  finish(r,(r,c)=>c.find(k=>['row','column','extra'].includes(r.pool[k].prize.kind))??c[0],(r,s)=>{
   rowGrown+=s.rowsBefore===5&&s.rowsAfter===6;columnGrown+=s.colsBefore===5&&s.colsAfter===6;full+=s.rowsAfter===6&&s.colsAfter===6;
   if(s.rowsBefore!==s.rowsAfter||s.colsBefore!==s.colsAfter){assert.ok(s.growthReason);assert.deepEqual(r.pool,original);for(const [cell,a]of Object.entries(r.assignments))assert.deepEqual(a,original[cell]);}
  });
 }
 assert.ok(rowGrown>0&&columnGrown>0&&full>0);
});
