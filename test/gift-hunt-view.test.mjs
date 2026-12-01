import test from 'node:test';
import assert from 'node:assert/strict';
import {huntBoardPresentation,huntTotalFlow,huntChainRoute,huntReward,huntGiftArt,huntBonusLabel,huntRevealLabel,huntEffectShot} from '../src/gift-hunt-view.js';
import {varietyBoardCell,VARIETY_BOARD_EXPANSION_MS} from '../src/gift-variety-board-motion.js';
import {varietyFinalePresentation} from '../src/gift-variety-presentation.js';
import {HUNT_RANGES,startHuntRound,openHunt,availableHuntCells,publicHuntRound,totalHunt} from '../src/gift-hunt-game.js';

const clone=x=>JSON.parse(JSON.stringify(x));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
function fixture(kind='cash'){
 const old={id:'old',cell:'0:0',startAt:0,revealAt:100,finishAt:500,rowsBefore:5,colsBefore:5,rowsAfter:5,colsAfter:5,prize:{kind:'cash',baseCents:500,awardedCents:500}};
 const before={id:'round',startedAt:-1000,completedAt:null,rows:5,cols:5,opened:[old],bankCents:10000,cashCents:500,multiplier:2,nextCashMultiplier:1,remaining:3,chainQueue:[],chainCount:0};
 const shot={id:'shot',cell:'2:1',startAt:1000,revealAt:2200,finishAt:3640,beforeRound:before,
  rowsBefore:5,colsBefore:5,rowsAfter:5,colsAfter:5,remainingBefore:3,remainingAfter:2,
  cashCentsBefore:500,cashCentsAfter:800,multiplierBefore:2,multiplierAfter:2,totalBefore:11000,totalAfter:11600,
  nextCashMultiplierBefore:1,nextCashMultiplierAfter:1,chainQueueBefore:[],chainQueueAfter:[],chainRemainingBefore:0,chainRemainingAfter:0,chainCountBefore:0,chainCount:0,
  automatic:false,prize:{kind,value:3,baseCents:300,awardedCents:300,appliedMultiplier:1}};
 const round={...before,opened:[old,shot],remaining:2,cashCents:800};
 return {before,shot,round};
}
const point=cell=>{const [r,c]=cell.split(':').map(Number);return {x:c*50,y:r*50};};

test('upfront bank is visible at idle and exact cash collection never scales it',()=>{
 const f=fixture(),initial={...f.before,opened:[],cashCents:0,multiplier:1};
 assert.equal(huntTotalFlow(initial,null,0).total,10000);
 assert.equal(huntTotalFlow(initial,null,0).secured,10000);
 assert.equal(huntTotalFlow(initial,null,0).earned,0);
 for(const [time,total]of [[1000,11000],[2199,11000],[2200,11000],[2819,11000],[2820,11600],[3640,11600],[10000,11600]]){
  const flow=huntTotalFlow(f.round,f.shot,time);
  assert.equal(flow.total,total);assert.equal(flow.secured,10000);assert.equal(flow.earned,total-10000);assert.equal(flow.multiplier,2);
  assert.equal(huntTotalFlow(f.round,f.shot,time,{reduced:true}).total,total);
 }
 assert.equal(huntTotalFlow({...initial,cashCents:800,multiplier:4},null,10000).total,13200);
 assert.equal(huntTotalFlow({...initial,cashCents:800,multiplier:4},null,10000).multiplier,4);
});

test('bonus multiplier waits for contact and doubles only earned cash',()=>{
 const f=fixture('multiply');Object.assign(f.shot,{prize:{kind:'multiply',value:4},cashCentsAfter:500,multiplierAfter:8,totalAfter:14000});
 Object.assign(f.round,{cashCents:500,multiplier:8});
 for(const [time,total,multiplier]of [[2199,11000,2],[2200,11000,2],[2919,11000,2],[2920,14000,8],[9000,14000,8]]){
  const flow=huntTotalFlow(f.round,f.shot,time);assert.equal(flow.total,total);assert.equal(flow.multiplier,multiplier);assert.equal(flow.secured,10000);
 }
 const copy=huntReward(f.shot);assert.equal(copy.title,'Bonus ×2 → ×8');assert.equal(copy.small,'stacked');assert.ok(!copy.detail.includes('whole total'));
});

test('stacked Doubles show actual factors and whole payout while retaining the cash art',()=>{
 const shot={prize:{kind:'cash',baseCents:500,awardedCents:4000,appliedMultiplier:8},multiplierBefore:16,multiplierAfter:16,totalBefore:250000,totalAfter:314000};
 const copy=huntReward(shot);assert.equal(copy.title,'+$640');assert.equal(copy.cell,'$40');assert.equal(copy.small,'$5 ×8');assert.equal(copy.detail,'$5 ×8 · bonus ×16');
 const effects=huntEffectShot(shot);assert.equal(effects.prize.awardedCents,1000);assert.equal(shot.prize.awardedCents,4000);assert.equal(effects.totalAfter,314000);
 const double=huntReward({prize:{kind:'double'},nextCashMultiplierBefore:4,nextCashMultiplierAfter:8});assert.equal(double.title,'Next cash ×8');assert.equal(double.cell,'×8');
});

test('legacy blank picks retain neutral history without inventing money or clearing current links',()=>{
 const shot={prize:{kind:'coal',value:0},chainStopped:3,totalBefore:10000,totalAfter:10000};
 assert.deepEqual(huntReward(shot),{title:'Earlier pick',detail:'Saved before the update',cell:'Opened',small:'',color:'#e8cddd'});
 const route=huntChainRoute({flight:shot,active:true,unrevealed:false,queue:['2:2','2:3'],opened:new Map([['2:1',shot]])},1000,{cellPoint:point});
 assert.ok(route.path);assert.equal(route.opacity,.38);assert.equal(shot.totalAfter,10000);
});

test('a final multiplier includes charged cash at the same 720ms collection contact',()=>{
 const f=fixture('multiply');Object.assign(f.shot,{prize:{kind:'multiply',value:4,chargeCashoutBaseCents:100,chargeCashoutFactor:2,chargeCashoutCents:800},cashCentsAfter:600,multiplierAfter:8,totalAfter:14800});
 Object.assign(f.round,{cashCents:600,multiplier:8});
 assert.equal(huntReward(f.shot).detail,'Double paid +$8');
 assert.equal(huntTotalFlow(f.round,f.shot,2919).total,11000);assert.equal(huntTotalFlow(f.round,f.shot,2920).total,14800);
 assert.equal(huntTotalFlow(f.round,f.shot,2920).secured,10000);
});

test('automatic cash leaves the remaining Chain linked and hides its cash until reveal',()=>{
 const f=fixture('cash');Object.assign(f.before,{chainQueue:['2:1','2:2','2:3'],chainCount:3,nextCashMultiplier:2});
 Object.assign(f.shot,{automatic:true,chainIndex:1,chainCountBefore:3,chainCount:3,remainingAfter:3,
  chainQueueBefore:['2:1','2:2','2:3'],chainQueueAfter:['2:2','2:3'],cashCentsAfter:1100,totalAfter:12200,
  nextCashMultiplierBefore:2,nextCashMultiplierAfter:1,prize:{kind:'cash',value:6,baseCents:300,awardedCents:600,appliedMultiplier:2}});
 Object.assign(f.round,{remaining:3,cashCents:1100,chainQueue:['2:2','2:3'],nextCashMultiplier:1});
 const early=huntBoardPresentation(f.round,f.shot,2199),hit=huntBoardPresentation(f.round,f.shot,2200);
 assert.deepEqual(early.queue,['2:1','2:2','2:3']);assert.equal(early.opened.has('2:1'),false);assert.equal(early.pending,2);
 assert.deepEqual(hit.queue,['2:2','2:3']);assert.equal(hit.remaining,3);assert.equal(hit.opened.has('2:1'),true);assert.equal(hit.pending,1);
 assert.equal(huntTotalFlow(f.round,f.shot,2200).total,11000);assert.equal(huntTotalFlow(f.round,f.shot,2820).total,12200);assert.equal(huntTotalFlow(f.round,f.shot,2820).secured,10000);
 const route=huntChainRoute(hit,2200,{cellPoint:point});assert.ok(route.path);assert.equal(route.opacity,.38);
 for(const time of [2340,2480,2820,3640])assert.deepEqual(huntChainRoute(hit,time,{cellPoint:point}),route);
 assert.deepEqual(huntChainRoute(hit,2200,{cellPoint:point,reduced:true}),route);
 assert.equal(huntReward(f.shot).title,'+$12');assert.equal(huntReward(f.shot).detail,'$3 ×2 · bonus ×2');
});

test('Chain extends only at its reveal and automatic openings leave manual picks intact',()=>{
 const f=fixture('chain');Object.assign(f.before,{chainQueue:['2:1','2:2'],chainCount:2});
 Object.assign(f.shot,{automatic:true,chainIndex:1,chainCountBefore:2,chainCount:4,chainGranted:2,granted:0,remainingAfter:3,chainQueueBefore:['2:1','2:2'],chainQueueAfter:['2:2','2:3','3:3'],prize:{kind:'chain',value:2,granted:2}});
 Object.assign(f.round,{chainQueue:['2:2','2:3','3:3'],remaining:3,chainCount:4});
 const before=huntBoardPresentation(f.round,f.shot,2199),after=huntBoardPresentation(f.round,f.shot,2200);
 assert.equal(huntBonusLabel(f.shot,{unrevealed:true}),'CHAIN · 1 OF 2');assert.equal(huntBonusLabel(f.shot),'CHAIN · 1 OF 4');
 assert.deepEqual(before.queue,['2:1','2:2']);assert.deepEqual(after.queue,['2:2','2:3','3:3']);assert.equal(before.remaining,3);assert.equal(after.remaining,3);
 assert.equal(huntReward(f.shot).cell,'+2');assert.ok(huntChainRoute(after,2400,{cellPoint:point}).path.includes('150.00'));
});

test('cascade headlines retain progress through multiplier hits and extensions without leaking new length',()=>{
 const shot={automatic:true,chainIndex:3,chainCountBefore:5,chainCount:7,prize:{kind:'chain',value:2},chainQueueBefore:['1:1'],chainQueueAfter:['1:2','1:3']};
 assert.equal(huntRevealLabel(shot,{unrevealed:true}),'CHAIN · 3 OF 5');
 assert.equal(huntRevealLabel(shot),'CHAIN EXTENDED · 3/7');
 const boost={...shot,prize:{kind:'multiply',value:2},multiplierBefore:4,multiplierAfter:8};
 assert.equal(huntRevealLabel(boost),'BONUS STACKED · CHAIN 3/7');
 const big={...boost,chainIndex:36,chainCountBefore:36,chainCount:36,multiplierBefore:256,multiplierAfter:1024,prize:{kind:'multiply',value:4}};
 assert.equal(huntRevealLabel(big),'MEGA BONUS BOOST · CHAIN 36/36');
 assert.ok(huntRevealLabel(big).length<=30,'fits the existing header without another badge');
 assert.equal(huntReward(big).title,'Bonus ×256 → ×1024');
 assert.equal(huntRevealLabel({...boost,automatic:false}),'BONUS STACKED');
 const secret={...shot};Object.defineProperty(secret,'prize',{get(){throw Error('Unrevealed reward must stay hidden');}});
 assert.equal(huntRevealLabel(secret,{unrevealed:true}),'CHAIN · 3 OF 5');
 assert.equal(huntRevealLabel({...boost,prize:{kind:'cash'}}),'CHAIN · 3 OF 7');
});

test('sixth-edge rewards keep existing poses continuous and preserve opened gifts',()=>{
 for(const [rows,cols]of [[6,5],[5,6],[6,6]]){
  const f=fixture(rows===5?'column':cols===5?'row':'extra');Object.assign(f.shot,{rowsAfter:rows,colsAfter:cols});Object.assign(f.round,{rows,cols});
  const before=huntBoardPresentation(f.round,f.shot,2199),hit=huntBoardPresentation(f.round,f.shot,2200),settled=huntBoardPresentation(f.round,f.shot,2200+VARIETY_BOARD_EXPANSION_MS);
  assert.equal(before.rows,5);assert.equal(before.cols,5);assert.equal(hit.rows,rows);assert.equal(hit.cols,cols);
  for(let r=0;r<5;r++)for(let c=0;c<5;c++){
   const a=varietyBoardCell(r,c,5,5,before.layout),b=varietyBoardCell(r,c,rows,cols,hit.layout);
   for(const k of ['left','top','width','height','x','y','sx','sy'])near(a[k],b[k]);
  }
  assert.equal(settled.opened.get('0:0').id,'old');assert.equal(settled.opened.get('2:1').id,'shot');assert.equal(settled.layout.expansion,null);
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
   const p=varietyBoardCell(r,c,rows,cols,settled.layout);assert.ok(p.left+p.width<=396+.001);assert.ok(p.top+p.height<=326+.001);assert.equal(p.opacity,1);
  }
 }
});

test('cash and bonus can all finish naturally and reload the same held total',()=>{
 for(const kind of ['cash','double','multiply','chain']){
  const f=fixture(kind);f.round.completedAt=f.shot.startAt;f.round.remaining=0;f.shot.remainingAfter=0;
  if(kind!=='cash'){Object.assign(f.shot,{cashCentsAfter:500,totalAfter:11000});f.round.cashCents=500;}
  const saved=JSON.stringify(f);
  for(const t of [1000,2199,2200,2819,2920,3639,3640,7000,100000]){
   const restored=JSON.parse(saved);assert.deepEqual(huntBoardPresentation(restored.round,null,t),huntBoardPresentation(f.round,f.shot,t));
   assert.deepEqual(huntTotalFlow(restored.round,null,t),huntTotalFlow(f.round,f.shot,t));
   const finale=varietyFinalePresentation(f.round,f.shot,t);assert.equal(finale.visible,t>=3640);
  }
  assert.equal(JSON.stringify(f),saved);
 }
});

test('all 25 positions are ordinary stable art and public projection reads no sealed rewards',()=>{
 const f=fixture();for(const object of [f.round,f.before])for(const key of ['pool','assignments','proof','range'])Object.defineProperty(object,key,{get(){throw Error('Read private '+key);}});
 const p=huntBoardPresentation(f.round,f.shot,2199);assert.equal(p.rows,5);assert.equal(p.cols,5);assert.ok(!('finalCell'in p));
 for(let r=0;r<5;r++)for(let c=0;c<5;c++){const cell=r+':'+c;assert.equal(huntGiftArt('same',cell),huntGiftArt('same',cell));assert.ok(!huntGiftArt('same',cell).includes('FINAL'));}
});


test('real engine snapshots keep the guaranteed bank exact through every reveal and terminal reward',()=>{
 const project=round=>{const publicRound=publicHuntRound(round);publicRound.opened.forEach((shot,i)=>{for(const k of ['startAt','revealAt','finishAt'])shot[k]=round.opened[i][k];});return publicRound;};
 for(const range of HUNT_RANGES)for(let seed=0;seed<3;seed++){
  const round=startHuntRound({rangeId:range.id,seed:'view-contract-'+seed,now:1000});
  assert.equal(huntTotalFlow(project(round),null,1000).total,range.min*100);
  while(round.completedAt==null){
   const before=project(round),cells=availableHuntCells(round),cell=round.chainQueue[0]??cells[(seed+round.opened.length*7)%cells.length];
   const at=2000+round.opened.length*3000,shot=openHunt(round,cell,at);Object.assign(shot,{startAt:at,revealAt:at+1100,finishAt:at+2500});
   const exposed=project(round),flight={...exposed.opened.at(-1),beforeRound:before};
   const prior=huntBoardPresentation(exposed,flight,flight.revealAt-1);
   assert.equal(prior.opened.has(cell),false);assert.equal(prior.remaining,before.remaining);assert.deepEqual(prior.queue,before.chainQueue);
   const contact=shot.prize.kind==='cash'?620:shot.prize.kind==='multiply'?720:0;
   for(const [time,total]of [[flight.revealAt-1,shot.totalBefore],[flight.revealAt+contact,shot.totalAfter],[flight.finishAt,shot.totalAfter]]){
    const flow=huntTotalFlow(exposed,flight,time);assert.equal(flow.total,total);assert.equal(flow.secured,range.min*100);assert.equal(flow.earned,total-range.min*100);
   }
   if(contact)assert.equal(huntTotalFlow(exposed,flight,flight.revealAt+contact-1).total,shot.totalBefore);
  }
  const final=project(round),last=final.opened.at(-1);assert.equal(huntTotalFlow(final,null,last.finishAt+100000).total,totalHunt(round));
  assert.equal(varietyFinalePresentation(final,null,last.finishAt+100000).visible,true);
 }
});
