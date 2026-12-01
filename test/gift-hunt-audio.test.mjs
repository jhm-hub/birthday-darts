import test from 'node:test';
import assert from 'node:assert/strict';
import {createHuntAudio,huntRevealScore,huntIntroScore} from '../src/gift-hunt-audio.js';
import {varietyRevealScore,varietyScorePeakBound,VARIETY_MASTER_GAIN} from '../src/gift-variety-audio.js';
import {varietyExpansionContactTimes} from '../src/gift-variety-board-motion.js';
import {huntBonusCue,HUNT_CHAIN_CONTACTS} from '../src/gift-hunt-bonus-cues.js';

function context(state='running'){
 const nodes=[],param=()=>({value:1,calls:[],setValueAtTime(...a){this.calls.push(['set',...a]);},linearRampToValueAtTime(...a){this.calls.push(['linear',...a]);},exponentialRampToValueAtTime(...a){this.calls.push(['exp',...a]);},cancelAndHoldAtTime(...a){this.calls.push(['hold',...a]);},cancelScheduledValues(...a){this.calls.push(['cancel',...a]);}});
 const node=kind=>{const n={kind,frequency:param(),gain:param(),threshold:param(),ratio:param(),stops:[],connect(next){this.connectedTo=next;return next;},disconnect(){this.disconnected=true;},start(at){this.started=at;},stop(at){this.stops.push(at);}};nodes.push(n);return n;};
 return {nodes,state,currentTime:10,sampleRate:48000,destination:{},createOscillator:()=>node('oscillator'),createGain:()=>node('gain'),createDynamicsCompressor:()=>node('compressor'),createBufferSource:()=>node('buffer'),createBuffer:(_,length,sampleRate)=>{const data=new Float32Array(length);return {length,sampleRate,getChannelData:()=>data};},async resume(){this.state='running';},async close(){this.state='closed';}};
}


const sources=ctx=>ctx.nodes.filter(n=>['oscillator','buffer'].includes(n.kind));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const player=()=>{const ctx=context(),a=createHuntAudio({createContext:()=>ctx});a.unlock();return {a,ctx};};
const cash=(id='cash')=>({id,startAt:1000,revealAt:2200,finishAt:3380,prize:{kind:'cash',baseCents:500,awardedCents:500}});

test('ordinary rewards retain the approved stream palette; stronger cues never change prizes',()=>{
 for(const prize of [{kind:'cash',baseCents:100,awardedCents:100},{kind:'multiply',value:2},{kind:'double'},
  {kind:'cash',baseCents:500,awardedCents:1000,appliedMultiplier:2}])assert.deepEqual(huntRevealScore({prize}),varietyRevealScore({prize}));
 for(const multiplier of [4,8]){
  const prize={kind:'cash',baseCents:500,awardedCents:500*multiplier,appliedMultiplier:multiplier};
  const before=structuredClone(prize),score=huntRevealScore({prize});
  assert.equal(score.at(-1).voice,'jewel');assert.deepEqual(prize,before);
 }
});

test('retired and unknown rewards cannot play a losing sound in Bonus Hunt',()=>{
 for(const kind of ['coal','empty','unknown']){
  assert.deepEqual(huntRevealScore({prize:{kind},chainStopped:3}),[]);
  assert.deepEqual(huntRevealScore({kind}),[]);
 }
 const {a,ctx}=player();a.reveal({id:'retired',prize:{kind:'coal'},chainStopped:3});assert.equal(sources(ctx).length,0);
 a.reveal(cash('next-cash'));assert.ok(sources(ctx).length>0);
});

test('new edges and Chains play only contacts actually awarded',()=>{
 for(const [rows,cols]of [[6,5],[5,6],[6,6]]){
  const shot={rowsBefore:5,colsBefore:5,rowsAfter:rows,colsAfter:cols,prize:{kind:rows===5?'column':cols===5?'row':'extra'}};
  const times=varietyExpansionContactTimes(shot,{maxDimension:6});assert.deepEqual(huntRevealScore(shot).filter(n=>n.beat.startsWith('arrival')).map(n=>n.atMs),[times.first,times.last]);
 }
 for(const count of [0,1,2,3,4]){
  const score=huntRevealScore({chainGranted:count,granted:0,prize:{kind:'chain',value:2,granted:count}});
  assert.deepEqual(score.map(n=>n.beat),['start','first','second','third'].slice(0,Math.min(3,count)+1));
  assert.deepEqual(score.slice(1).map(n=>n.atMs),HUNT_CHAIN_CONTACTS.slice(0,count));
 }
 assert.deepEqual(huntIntroScore({rows:5,cols:5}).map(n=>n.atMs),[126,386]);
});

const chain=(extra={})=>({id:'chain',cell:'0:0',prize:{kind:'chain',value:3,granted:3},chainGranted:3,
 chainQueueBefore:[],chainQueueAfter:['0:1','1:0','1:1'],chainCount:3,...extra});
const multiply=(value,before=1)=>({id:'multiply-'+value+'-'+before,prize:{kind:'multiply',value},multiplierBefore:before,multiplierAfter:before*value});
const charged=(applied=4,rate=1)=>({id:'charged-'+applied+'-'+rate,prize:{kind:'cash',baseCents:500,awardedCents:500*applied,appliedMultiplier:applied},multiplierBefore:rate,multiplierAfter:rate});

test('Chains sound each real new target once, and extensions earn a stronger last contact',()=>{
 const first=chain(),extension=chain({automatic:true,chainCount:6,chainQueueBefore:['0:0','2:0'],chainQueueAfter:['2:0','0:1','1:0','1:1']});
 const ordinary=huntRevealScore(first),stacked=huntRevealScore(extension);
 assert.deepEqual(ordinary.map(n=>n.atMs),[140,360,580,800]);
 assert.equal(stacked.at(-1).voice,'jewel');assert.notDeepEqual(ordinary,stacked);
 const noTargets=huntRevealScore(chain({chainQueueBefore:['1:0'],chainQueueAfter:['1:0'],chainGranted:3}));
 assert.deepEqual(noTargets.map(n=>n.beat),['start'],'the real queue outranks a stale granted count');
 const short=huntRevealScore(chain({chainQueueAfter:['0:1']}));assert.deepEqual(short.map(n=>n.atMs),[140,360]);
});

test('big multipliers and true stacks build briefly, then land exactly with the total',()=>{
 const ordinary=huntRevealScore(multiply(2)),big=huntRevealScore(multiply(8)),huge=huntRevealScore(multiply(32)),stack=huntRevealScore(multiply(2,4));
 assert.equal(ordinary.length,2);
 for(const score of [big,huge,stack]){
  assert.deepEqual(score.map(n=>n.beat),['impact','ratchet','bank']);assert.deepEqual(score.map(n=>n.atMs),[140,420,720]);
  assert.equal(score.at(-1).voice,'jewel');
 }
 assert.notDeepEqual(big,huge);assert.deepEqual(stack,big);
 const settled=multiply(8,2);settled.prize={...settled.prize,chargeCashoutBaseCents:100,chargeCashoutFactor:2,chargeCashoutCents:1600};
 assert.deepEqual(huntRevealScore(settled),huntRevealScore(multiply(8,2)),'final charge cashout shares the existing payoff without another score');
 const singleDouble={prize:{kind:'double'},nextCashMultiplierBefore:1,nextCashMultiplierAfter:2};
 const stackedDouble={...singleDouble,nextCashMultiplierBefore:2,nextCashMultiplierAfter:4};
 assert.notDeepEqual(huntRevealScore(singleDouble),huntRevealScore(stackedDouble));
 assert.deepEqual(huntRevealScore(stackedDouble).map(n=>n.atMs),[0,280]);
 for(const shot of [charged(4),charged(2,8)])assert.deepEqual(huntRevealScore(shot).map(n=>n.atMs),[0,160,620]);
});

test('even the strongest stacks are short separated contacts within the existing stream headroom',()=>{
 const shots=[chain(),chain({automatic:true,chainCount:9}),multiply(2),multiply(8),multiply(64,64),
  {prize:{kind:'double'},nextCashMultiplierBefore:2,nextCashMultiplierAfter:4},charged(4),charged(4,64)];
 for(const shot of shots){
  const score=huntRevealScore(shot),cue=huntBonusCue(shot);
  assert.ok(score.length<=4);assert.ok(varietyScorePeakBound(score)*VARIETY_MASTER_GAIN<.1);
  assert.ok(score.every(n=>n.gain>0&&n.gain<=.045&&n.frequency>=185&&n.frequency<=1568));
  for(let i=1;i<score.length;i++)assert.ok(score[i-1].atMs+score[i-1].lengthMs+15<=score[i].atMs,'each impact tail clears before the next');
  assert.ok(score.at(-1).atMs+score.at(-1).lengthMs+15<cue.endAt);
 }
});

test('reveal and unwrap have distinct identities, late replay skips expired notes, all voices share the master',()=>{
 const {a,ctx}=player(),shot=cash();a.intro({id:shot.id,rows:5,cols:5});a.unwrap(shot);a.reveal(shot);
 const count=sources(ctx).length;assert.ok(count>10);
 for(const source of sources(ctx))assert.equal(source.connectedTo.connectedTo,ctx.nodes[0]);
 a.intro({id:shot.id});a.unwrap(structuredClone(shot));a.reveal(structuredClone(shot));assert.equal(sources(ctx).length,count);
 a.reveal(cash('stale'),{elapsedMs:2000});a.reveal(cash('stale'));assert.equal(sources(ctx).length,count);
 a.reveal(cash('later'),{elapsedMs:300});assert.equal(sources(ctx).filter(n=>n.started===10+.32).length,1);
});

test('Reset, mute, stop and dispose cancel future cash contacts and cannot resurrect them',()=>{
 for(const action of ['stop','mute','reset','dispose']){
  const {a,ctx}=player(),shot=cash();a.reveal(shot);const old=sources(ctx);ctx.currentTime=10.2;
  if(action==='mute')a.setVolume(0);else a[action]();
  for(const source of old){close(source.stops.at(-1),ctx.currentTime+.015);assert.equal(source.connectedTo.gain.value,0);}
  const count=sources(ctx).length;a.setVolume(35);a.reveal(structuredClone(shot));assert.equal(sources(ctx).length,count);
 }
});

test('muted events remain consumed and resumed contexts join the current sound clock',async()=>{
 const {a,ctx}=player(),shot=cash();a.setVolume(0);a.reveal(shot);a.setVolume(100);a.reveal(shot);assert.equal(sources(ctx).length,0);
 assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],VARIETY_MASTER_GAIN);
 const paused=context('suspended');let resume;paused.resume=()=>new Promise(resolve=>{resume=()=>{paused.state='running';resolve();};});
 const b=createHuntAudio({createContext:()=>paused});b.unlock();b.reveal(shot);assert.equal(sources(paused).length,0);resume();await Promise.resolve();
 b.reveal(shot,{elapsedMs:300});assert.equal(sources(paused).length,1);b.dispose();const count=paused.nodes.length;b.reveal(cash('new'));b.unwrap(cash('new'));b.intro({id:'new'});b.reset();b.finale();assert.equal(paused.nodes.length,count);
});

test('stacked effects join late, cancel on Reset or mute, and never replay an old chain contact',()=>{
 for(const shot of [chain({automatic:true,chainCount:8}),multiply(64,2),charged(4,32)]){
  for(const action of ['reset','mute']){
   const {a,ctx}=player();a.reveal(shot,{elapsedMs:550});
   const score=huntRevealScore(shot).filter(n=>n.atMs>=490),scheduled=sources(ctx);
   assert.ok(scheduled.length>0);
   for(const source of scheduled)assert.ok(score.some(n=>Math.abs(source.started-(10+Math.max(0,n.atMs-550)/1000))<1e-8));
   if(action==='mute')a.setVolume(0);else a.reset();
   for(const source of scheduled)close(source.stops.at(-1),10.015);
   const count=sources(ctx).length;a.setVolume(35);a.reveal(structuredClone(shot));assert.equal(sources(ctx).length,count);
  }
 }
});
