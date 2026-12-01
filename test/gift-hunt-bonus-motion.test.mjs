import test from 'node:test';
import assert from 'node:assert/strict';
import {huntBonusCue,HUNT_CHAIN_CONTACTS} from '../src/gift-hunt-bonus-cues.js';
import {huntBonusMotion} from '../src/gift-hunt-bonus-motion.js';
import {huntReward} from '../src/gift-hunt-view.js';
const point=(rows=5,cols=5)=>cell=>{const [r,c]=cell.split(':').map(Number);return {x:12+(c+.5)*396/cols,y:16+(r+.46)*326/rows};};
const chain={id:'chain',cell:'2:2',revealAt:1000,prize:{kind:'chain',value:3},chainQueueBefore:[],chainQueueAfter:['2:3','3:3','3:4'],chainGranted:3,chainCount:3};
const stacked={...chain,automatic:true,chainQueueBefore:['2:2','2:1'],chainQueueAfter:['2:1','2:3','3:3','3:4'],chainCount:7};
const multiply={cell:'2:2',revealAt:1000,prize:{kind:'multiply',value:8},multiplierBefore:4,multiplierAfter:32};

test('Chain tiers and contacts use only newly awarded queued presents, including the third',()=>{
 const cue=huntBonusCue(chain);assert.equal(cue.tier,2);assert.equal(cue.stacked,false);assert.deepEqual(cue.contacts,HUNT_CHAIN_CONTACTS);assert.deepEqual(cue.targets,chain.chainQueueAfter);
 const big=huntBonusCue(stacked);assert.equal(big.tier,3);assert.equal(big.stacked,true);assert.deepEqual(big.targets,chain.chainQueueAfter);
 const one=huntBonusCue({...chain,chainQueueAfter:['2:3'],chainGranted:1});assert.deepEqual(one.contacts,[360]);
 const none=huntBonusCue({...chain,chainQueueAfter:[],chainGranted:0});assert.deepEqual(none.contacts,[]);assert.deepEqual(none.targets,[]);
 const before=JSON.stringify(stacked);huntBonusCue(stacked);assert.equal(JSON.stringify(stacked),before);
});

test('multiplier tiers describe actual factors; secured bank never enters the cue or text arithmetic',()=>{
 assert.equal(huntBonusCue({...multiply,multiplierBefore:1,multiplierAfter:2,prize:{kind:'multiply',value:2}}).tier,1);
 const cue=huntBonusCue(multiply);assert.equal(cue.tier,2);assert.equal(cue.beforeFactor,4);assert.equal(cue.afterFactor,32);assert.equal(cue.collectAt,720);
 assert.equal(huntBonusCue({...multiply,multiplierAfter:64,prize:{kind:'multiply',value:16}}).tier,3);
 assert.equal(huntReward(multiply).title,'Bonus ×4 → ×32');
 const double={prize:{kind:'double'},nextCashMultiplierBefore:2,nextCashMultiplierAfter:4};
 assert.equal(huntBonusCue(double).tier,2);assert.equal(huntBonusCue(double).collectAt,280);assert.equal(huntReward(double).title,'Next cash ×4');
 const cash={prize:{kind:'cash',baseCents:500,awardedCents:2000,appliedMultiplier:4},multiplierAfter:16};
 assert.equal(huntBonusCue(cash).tier,3);assert.equal(huntBonusCue(cash).collectAt,620);
 Object.defineProperty(multiply,'bankCents',{get(){throw Error('Must not read the secured bank');}});assert.equal(huntBonusCue(multiply).afterFactor,32);
});

test('no suspense-time prize leak, no looping effect and reduced motion keeps exact cue copy without movement',()=>{
 const secret={revealAt:1000,cell:'2:2'};Object.defineProperty(secret,'prize',{get(){throw Error('Too early');}});
 const before=huntBonusMotion(secret,999,{cellPoint:point()});assert.equal(before.revealed,false);assert.equal(before.cue.kind,null);assert.deepEqual(before.particles,[]);
 const reduced=huntBonusMotion(multiply,1420,{cellPoint:point(),reduced:true});assert.equal(reduced.revealed,true);assert.equal(reduced.cue.afterFactor,32);assert.equal(reduced.active,false);assert.equal(reduced.scale,1);assert.deepEqual(reduced.particles,[]);assert.deepEqual(reduced.links,[]);
 const ended=huntBonusMotion(stacked,2180,{cellPoint:point()});assert.equal(ended.active,false);assert.equal(ended.barGlow,0);assert.deepEqual(ended.particles,[]);
});

test('each actual Chain contact visibly lands in order and reload resumes the same pose',()=>{
 for(let i=0;i<3;i++){
  const at=HUNT_CHAIN_CONTACTS[i],before=huntBonusMotion(stacked,1000+at-1,{cellPoint:point()}),hit=huntBonusMotion(stacked,1000+at,{cellPoint:point()});
  assert.equal(before.links[i].reached,false);assert.equal(hit.links[i].reached,true);assert.equal(hit.links[i].arrival,1);assert.equal(hit.links[i].opacity,0);
  assert.equal(hit.links[i].cell,chain.chainQueueAfter[i]);assert.deepEqual(hit.links[i].head,point()(chain.chainQueueAfter[i]));
  assert.deepEqual(hit,huntBonusMotion(JSON.parse(JSON.stringify(stacked)),1000+at,{cellPoint:point()}));
 }
 assert.ok(huntBonusMotion(stacked,1500,{cellPoint:point()}).links[1].path);
});

test('big multiplier gathers at 420ms and resolves exactly at the existing 720ms contact',()=>{
 const a=huntBonusMotion(multiply,1420,{cellPoint:point()}),b=huntBonusMotion(multiply,1720,{cellPoint:point()});
 assert.ok(a.barGlow>=.6);assert.equal(b.barGlow,1);assert.ok(b.particles.length<=16);
 assert.equal(huntBonusMotion(multiply,1720,{cellPoint:point(),reduced:true}).barGlow,0);
});

test('pixel particles remain inside the selected cell gutters on both board sizes and never cross the central number',()=>{
 for(const size of [5,6])for(const cell of ['0:0',`${size-1}:${size-1}`])for(const age of [180,300,480,750,850,1000]){
  const shot={...multiply,cell,multiplierAfter:128},from=point(size,size)(cell),motion=huntBonusMotion(shot,1000+age,{rows:size,cols:size,cellPoint:point(size,size)});
  assert.ok(motion.particles.length<=16);assert.ok(motion.scale<=1.1);
  for(const p of motion.particles){assert.ok(p.x>=12&&p.x<=408);assert.ok(p.y>=16&&p.y<=342);assert.ok(Math.abs(p.x-from.x)>=396/size*.25);assert.ok(Math.abs(p.y-from.y)>=326/size*.27);assert.ok(p.opacity>=0&&p.opacity<=1);}
 }
});
