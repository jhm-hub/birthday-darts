import test from 'node:test';
import assert from 'node:assert/strict';
import {createVarietyBonusPreview} from '../src/gift-variety-preview.js';
import {VARIETY_RANGES,openVariety,availableVarietyCells,validateVarietyRound} from '../src/gift-variety-game.js';
const seeded=seed=>n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/2**32*n);};

test('private auditions reach the chosen bonus and keep the whole round valid in every range',()=>{
 for(const range of VARIETY_RANGES)for(const kind of ['double','chain','coal','row','column','multiply']){
  const round=createVarietyBonusPreview({kind,rangeId:range.id,now:1000,draw:seeded(42)});
  const target=round.plan[round.opened.length];assert.equal(target.kind,kind);
  const projected=validateVarietyRound(round),before=round.cashCents*round.multiplier;
  const shot=openVariety(round,round.chainQueue[0]??availableVarietyCells(round)[0],1000);
  assert.equal(shot.prize.kind,kind);assert.ok(shot.totalAfter>=before);
  while(!round.completedAt)openVariety(round,round.chainQueue[0]??availableVarietyCells(round)[0],1000);
  const total=round.cashCents*round.multiplier;assert.equal(total,projected);assert.ok(total>=range.min*100&&total<=range.max*100);
 }
});
test('private auditions reject invalid requests and preserve viewer text safely',()=>{
 assert.throws(()=>createVarietyBonusPreview({kind:'cash'}),/Choose a bonus/);
 const name='<viewer & friends>';
 const round=createVarietyBonusPreview({kind:'coal',rangeId:'fixed90-150',viewer:name,now:1000,draw:seeded(19)});
 assert.equal(round.viewer,name);assert.equal(round.range.min,90);assert.equal(round.range.max,150);
});
