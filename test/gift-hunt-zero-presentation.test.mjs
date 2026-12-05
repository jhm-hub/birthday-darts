import test from 'node:test';
import assert from 'node:assert/strict';
import {huntTotalFlow,huntReward,huntRevealLabel,huntEffectShot} from '../src/gift-hunt-view.js';
import {huntRevealScore} from '../src/gift-hunt-audio.js';
import {huntFinalBoostShot} from '../src/gift-hunt-final-boost.js';
import {varietyFinalePresentation} from '../src/gift-variety-presentation.js';

const initial={id:'zero',payoutVersion:1,startedAt:0,bankCents:0,cashCents:0,multiplier:1,opened:[],completedAt:null};
function finishingCash(){
 const before={...initial,cashCents:1000,multiplier:2};
 const shot={id:'final',cell:'2:2',startAt:1000,revealAt:2200,finishAt:4000,beforeRound:before,
  totalBefore:2000,totalAfter:12000,cashCentsBefore:1000,cashCentsAfter:1500,multiplierBefore:2,multiplierAfter:8,
  rowsAfter:5,colsAfter:5,prize:{kind:'cash',baseCents:500,awardedCents:500,appliedMultiplier:1,finishMultiplier:4}};
 return {shot,round:{...before,cashCents:1500,multiplier:8,opened:[shot],completedAt:1000}};
}

test('zero-start presentation remains exactly $0 throughout idle and intro',()=>{
 for(const time of [0,120,620,1500,20000]){const flow=huntTotalFlow(initial,null,time);assert.equal(flow.total,0);assert.equal(flow.secured,0);assert.equal(flow.earned,0);assert.equal(flow.multiplier,1);}
});

test('last cash gift names its real cash plus final multiplier and shows the exact calculation',()=>{
 const {shot}=finishingCash(),copy=huntReward(shot,{zeroStart:true});
 assert.equal(copy.title,'$5 + Final ×4');assert.equal(copy.detail,'$30 ×4 = $120');assert.equal(copy.cell,'$5');assert.equal(copy.small,'Final ×4');
 assert.equal(huntRevealLabel(shot),'FINAL BOOST');assert.equal(huntRevealLabel(shot,{unrevealed:true}),'JUST UNWRAPPED');
});

test('final boost follows the real last gift clock and lands before the held celebration',()=>{
 const {shot,round}=finishingCash();
 for(const reduced of [false,true]){
  assert.equal(huntTotalFlow(round,shot,2199,{reduced}).total,2000);
  assert.equal(huntTotalFlow(round,shot,2919,{reduced}).total,2000);
  const landed=huntTotalFlow(round,shot,2920,{reduced});assert.equal(landed.total,12000);assert.equal(landed.multiplier,8);assert.equal(landed.kind,'multiply');
  assert.equal(varietyFinalePresentation(round,shot,3999,{reduced}).visible,false);
  assert.equal(varietyFinalePresentation(round,shot,4000,{reduced}).visible,true);
  assert.equal(huntTotalFlow(round,null,90000,{reduced}).total,12000);
 }
});

test('a last multiplier presents its composed factor without inventing cash',()=>{
 const {shot}=finishingCash();Object.assign(shot,{totalAfter:24000,cashCentsAfter:1000,multiplierAfter:24,prize:{kind:'multiply',value:4,finishMultiplier:3}});
 const copy=huntReward(shot,{zeroStart:true});assert.equal(copy.title,'Total ×2 → ×24');assert.equal(copy.detail,'$80 ×3 = $240');assert.equal(copy.cell,'×4');assert.equal(copy.small,'Final ×3');
 const effect=huntEffectShot(shot);assert.equal(effect.prize.kind,'multiply');assert.equal(effect.prize.value,12);assert.equal(effect.totalAfter,24000);assert.equal(shot.prize.value,4);
});

test('final multiplier replaces the cash score with one multiplier score and does not mutate the award',()=>{
 const {shot}=finishingCash(),before=structuredClone(shot),effect=huntFinalBoostShot(shot);
 const expected=huntRevealScore({...effect,prize:{...effect.prize,finishMultiplier:1}});
 assert.deepEqual(huntRevealScore(shot),expected);assert.notDeepEqual(huntRevealScore(shot),huntRevealScore({...shot,prize:{...shot.prize,finishMultiplier:1}}));
 assert.deepEqual(shot,before);
});

test('new cash and total boosts use collected-money copy while legacy copy remains intact',()=>{
 const cash={totalBefore:0,totalAfter:500,multiplierAfter:1,prize:{kind:'cash',baseCents:500,awardedCents:500}};
 assert.equal(huntReward(cash,{zeroStart:true}).detail,'Added to your total');assert.equal(huntReward(cash).detail,'Added to your bonus winnings');
 const multiply={multiplierBefore:1,multiplierAfter:2,prize:{kind:'multiply',value:2}};
 assert.equal(huntReward(multiply,{zeroStart:true}).title,'×2 total boost');assert.equal(huntReward(multiply).title,'×2 bonus boost');
 assert.equal(huntTotalFlow({...initial,payoutVersion:undefined,bankCents:10000},null,1000).total,10000);
});
