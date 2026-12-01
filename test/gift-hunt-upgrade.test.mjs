import test from 'node:test';
import assert from 'node:assert/strict';
import {startHuntRound as startLegacy,openHunt as openLegacy,availableHuntCells as legacyCells} from '../src/gift-hunt-legacy.js';
import {upgradeHuntRound,validateHuntRound,totalHunt,openHunt,availableHuntCells,publicHuntRound,replayHuntRound} from '../src/gift-hunt-game.js';
const clone=x=>JSON.parse(JSON.stringify(x));

test('legacy sessions upgrade once without losing earned money, board positions, history or queued gifts',()=>{
 for(let seed=0;seed<8;seed++){
  const old=startLegacy({rangeId:'range4',seed:'save-upgrade-'+seed,visualSeed:'old-wraps',now:100});
  for(let i=0;i<3&&old.completedAt===null;i++){
   const cells=legacyCells(old),cell=old.chainQueue[0]??cells.find(c=>old.pool[c].prize.kind==='chain')??cells[0];openLegacy(old,cell,101+i);
  }
  const original=clone(old),r=upgradeHuntRound(old);
  assert.deepEqual(old,original);assert.equal(r.version,2);assert.equal(totalHunt(r),totalHunt(old));
  assert.deepEqual(r.opened,old.opened);assert.deepEqual(r.route,old.route);assert.equal(r.colorSeed,old.colorSeed);assert.equal(r.pileId,old.pileId);
  assert.equal(r.rows,old.rows);assert.equal(r.cols,old.cols);assert.equal(validateHuntRound(r),totalHunt(old));
  assert.deepEqual(upgradeHuntRound(r),r);
  if(r.migration.status==='continued'){
   assert.equal(r.remaining,old.remaining);assert.deepEqual(r.chainQueue,old.chainQueue);
   assert.ok(Object.values(r.assignments).every(a=>a.prize.kind==='cash'&&a.prize.baseCents>0));
   while(r.completedAt===null){const before=totalHunt(r),s=openHunt(r,r.chainQueue[0]??availableHuntCells(r)[0],200+r.opened.length);assert.ok(s.totalAfter>before);assert.equal(s.chainStopped,0);}
   assert.ok(totalHunt(r)<=r.range.max*100);assert.equal(validateHuntRound(clone(r)),totalHunt(r));
  }
  const publicState=publicHuntRound(r);assert.equal(publicState.version,2);assert.ok(!('migration' in publicState));assert.ok(!JSON.stringify(publicState).includes('save-upgrade-'));
 }
});

test('completed old rounds hold their exact total and explicit replay starts the updated no-dud rules',()=>{
 const old=startLegacy({rangeId:'range2',seed:'finished-upgrade',now:100});
 while(old.completedAt===null)openLegacy(old,old.chainQueue[0]??legacyCells(old)[0],101+old.opened.length);
 const r=upgradeHuntRound(old);assert.equal(r.migration.status,'complete');assert.equal(totalHunt(r),totalHunt(old));assert.equal(r.completedAt,old.completedAt);
 assert.deepEqual(r.opened,old.opened);assert.equal(r.remaining,0);assert.deepEqual(r.chainQueue,[]);assert.equal(validateHuntRound(r),totalHunt(old));
 const replay=replayHuntRound(r,{now:10000});assert.equal(replay.version,2);assert.equal(replay.opened.length,0);assert.ok(!replay.migration);
 assert.ok(Object.values(replay.pool).every(a=>a.prize.kind!=='coal'));assert.equal(replay.range.id,old.range.id);
});

test('legacy checkpoints reject changed earnings or history while allowing settled presentation clocks',()=>{
 const old=startLegacy({rangeId:'range3',seed:'checked-upgrade',now:100});openLegacy(old,legacyCells(old)[0],101);
 const r=upgradeHuntRound(old),last=r.opened.at(-1);Object.assign(last,{startAt:200,revealAt:300,finishAt:400});assert.equal(validateHuntRound(r),totalHunt(old));
 for(const change of [x=>x.cashCents++,x=>x.migration.checkpoint.cashCents++,x=>x.opened[0].totalAfter++,x=>x.migration.historyLength++,x=>x.proof.maxTotalCents++]){
  const corrupted=clone(r);change(corrupted);assert.throws(()=>validateHuntRound(corrupted));
 }
});
