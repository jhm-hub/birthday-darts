import test from 'node:test';
import assert from 'node:assert/strict';
import {createHuntAudio,huntRevealScore,huntIntroScore} from '../src/gift-hunt-audio.js';
import {varietyRevealScore,varietyScorePeakBound,VARIETY_MASTER_GAIN} from '../src/gift-variety-audio.js';
import {varietyExpansionContactTimes} from '../src/gift-variety-board-motion.js';

function context(state='running'){
 const nodes=[],param=()=>({value:1,calls:[],setValueAtTime(...a){this.calls.push(['set',...a]);},linearRampToValueAtTime(...a){this.calls.push(['linear',...a]);},exponentialRampToValueAtTime(...a){this.calls.push(['exp',...a]);},cancelAndHoldAtTime(...a){this.calls.push(['hold',...a]);},cancelScheduledValues(...a){this.calls.push(['cancel',...a]);}});
 const node=kind=>{const n={kind,frequency:param(),gain:param(),threshold:param(),ratio:param(),stops:[],connect(next){this.connectedTo=next;return next;},disconnect(){this.disconnected=true;},start(at){this.started=at;},stop(at){this.stops.push(at);}};nodes.push(n);return n;};
 return {nodes,state,currentTime:10,sampleRate:48000,destination:{},createOscillator:()=>node('oscillator'),createGain:()=>node('gain'),createDynamicsCompressor:()=>node('compressor'),createBufferSource:()=>node('buffer'),createBuffer:(_,length,sampleRate)=>{const data=new Float32Array(length);return {length,sampleRate,getChannelData:()=>data};},async resume(){this.state='running';},async close(){this.state='closed';}};
}


const sources=ctx=>ctx.nodes.filter(n=>['oscillator','buffer'].includes(n.kind));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const player=()=>{const ctx=context(),a=createHuntAudio({createContext:()=>ctx});a.unlock();return {a,ctx};};
const cash=(id='cash')=>({id,startAt:1000,revealAt:2200,finishAt:3380,prize:{kind:'cash',baseCents:500,awardedCents:500}});

test('ordinary rewards retain the approved stream palette; stacked cash uses one charged accent',()=>{
 for(const prize of [{kind:'cash',baseCents:100,awardedCents:100},{kind:'multiply',value:32},{kind:'double'},{kind:'coal'}])assert.deepEqual(huntRevealScore({prize}),varietyRevealScore({prize}));
 for(const multiplier of [2,4,8]){
  const prize={kind:'cash',baseCents:500,awardedCents:500*multiplier,appliedMultiplier:multiplier};
  assert.deepEqual(huntRevealScore({prize}),varietyRevealScore({prize:{...prize,awardedCents:1000}}));assert.equal(prize.awardedCents,500*multiplier);
 }
});

test('a real coal break replaces the bounce with one short descending relay',()=>{
 const simple=huntRevealScore({prize:{kind:'coal'},chainStopped:0}),stopped=huntRevealScore({prize:{kind:'coal'},chainStopped:3});
 assert.deepEqual(simple.map(n=>n.beat),['impact','bounce']);assert.deepEqual(stopped.map(n=>n.beat),['impact','chain-stop']);
 const cue=stopped[1];assert.equal(cue.atMs,285);assert.ok(cue.endFrequency<cue.frequency);assert.ok(cue.lengthMs<=180);
 assert.ok(varietyScorePeakBound(stopped)*VARIETY_MASTER_GAIN<.05);assert.ok(stopped.every(n=>n.atMs+n.lengthMs<720));
});

test('new edges and Chains play only contacts actually awarded',()=>{
 for(const [rows,cols]of [[6,5],[5,6],[6,6]]){
  const shot={rowsBefore:5,colsBefore:5,rowsAfter:rows,colsAfter:cols,prize:{kind:rows===5?'column':cols===5?'row':'extra'}};
  const times=varietyExpansionContactTimes(shot,{maxDimension:6});assert.deepEqual(huntRevealScore(shot).filter(n=>n.beat.startsWith('arrival')).map(n=>n.atMs),[times.first,times.last]);
 }
 for(const count of [0,1,2,4]){
  const score=huntRevealScore({chainGranted:count,granted:0,prize:{kind:'chain',value:2,granted:count}});
  assert.deepEqual(score.map(n=>n.beat),['start','first','second'].slice(0,Math.min(2,count)+1));
 }
 assert.deepEqual(huntIntroScore({rows:5,cols:5}).map(n=>n.atMs),[126,386]);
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
