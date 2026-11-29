import test from 'node:test';
import assert from 'node:assert/strict';
import {createVarietyAudio,varietyRevealScore,varietyResetScore,varietyFinaleScore,scheduleVarietyScore,varietyScorePeakBound,VARIETY_MASTER_GAIN,VARIETY_AUDIO_LATE_TOLERANCE_MS} from '../src/gift-variety-audio.js';
import {VARIETY_BONUS_BEATS} from '../src/gift-variety-bonus-timing.js';

function context(state='running'){
 const nodes=[];
 const param=()=>({value:1,calls:[],setValueAtTime(...a){this.calls.push(['set',...a]);},linearRampToValueAtTime(...a){this.calls.push(['linear',...a]);},exponentialRampToValueAtTime(...a){this.calls.push(['exp',...a]);},cancelAndHoldAtTime(...a){this.calls.push(['hold',...a]);},cancelScheduledValues(...a){this.calls.push(['cancel',...a]);}});
 const node=kind=>{const n={kind,frequency:param(),gain:param(),threshold:param(),ratio:param(),stops:[],connect(next){this.connectedTo=next;return next;},disconnect(){this.disconnected=true;},start(at){this.started=at;},stop(at){this.stops.push(at);}};nodes.push(n);return n;};
 return {nodes,state,currentTime:10,destination:{},createOscillator:()=>node('oscillator'),createGain:()=>node('gain'),createDynamicsCompressor:()=>node('compressor'),async resume(){this.state='running';},async close(){this.state='closed';}};
}
const shot=(kind,id=kind,extra={})=>({id,prize:{kind,...extra}});
const boosted=()=>shot('cash','boosted',{baseCents:1000,awardedCents:2000,value:20});
const oscillators=ctx=>ctx.nodes.filter(n=>n.kind==='oscillator');
const player=()=>{const ctx=context(),a=createVarietyAudio({createContext:()=>ctx});a.unlock();return {ctx,a};};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const starts=ctx=>[...new Set(oscillators(ctx).map(n=>n.started))];

// A score-level contact check catches timing drift even if the scheduler itself
// and its fake clock continue agreeing about an incorrectly moved sound.
test('each bonus strike is tied to its exact visible contact, with breathing room after its tail',()=>{
 for(const [kind,s,beats]of [
  ['double',shot('double'),['charge','latch']],['chain',shot('chain'),['start','first','second']],
  ['coal',shot('coal'),['impact','bounce']],['boostedCash',boosted(),['first','second']]
 ]){
  const score=varietyRevealScore(s),timing=VARIETY_BONUS_BEATS[kind];
  assert.deepEqual(score.map(n=>n.beat),beats);
  assert.deepEqual(score.map(n=>n.atMs),beats.map(beat=>timing[beat]));
  assert.ok(score.every(n=>n.atMs+n.lengthMs+15<timing.end));
  const ctx=context('suspended');scheduleVarietyScore(ctx,score,{start:0});
  assert.deepEqual(starts(ctx),beats.map(beat=>timing[beat]/1000),'offline scheduling does not require a running real-time context');
 }
});

test('bonus identities stay compact and their partials have a conservative peak bound',()=>{
 const scores=['double','chain','coal'].map(kind=>varietyRevealScore(shot(kind)));
 scores.push(varietyRevealScore(boosted()));
 assert.equal(new Set(scores.map(score=>JSON.stringify(score))).size,4);
 for(const score of [...scores,varietyResetScore(),varietyFinaleScore(),...['cash','multiply','extra','row','column'].map(kind=>varietyRevealScore(shot(kind)))]){
  assert.ok(score.length<=4);
  assert.ok(score.every(n=>n.gain>0&&n.gain<=.055&&n.frequency>=185&&n.frequency<=1568&&n.lengthMs>0&&n.atMs>=0));
  assert.ok(varietyScorePeakBound(score)<=.151);
  assert.ok(varietyScorePeakBound(score)*VARIETY_MASTER_GAIN<.1,'even the sum of every peak leaves substantial full-volume headroom');
 }
 const [charge,latch]=scores[0];assert.equal(charge.endFrequency,charge.frequency*2);assert.ok(charge.lengthMs<200);assert.equal(latch.voice,'metal');
 const [relay,first,second]=scores[1];assert.equal(relay.voice,'relay');assert.ok(relay.lengthMs<50);assert.ok(first.frequency<second.frequency);
 const [impact,bounce]=scores[2];assert.equal(impact.voice,'wood');assert.ok(bounce.gain<impact.gain*.4);
});

test('ordinary rewards, reset and finale preserve their established pitches, spacing and levels',()=>{
 const simple=score=>score.map(n=>[n.atMs,n.frequency,n.lengthMs,n.gain,n.voice]);
 assert.deepEqual(simple(varietyRevealScore(shot('cash'))),[[0,1175,110,.045,'sine'],[140,1568,150,.04,'sine']]);
 assert.deepEqual(simple(varietyRevealScore(shot('multiply'))),[[0,784,150,.055,'triangle'],[190,1568,200,.04,'triangle']]);
 for(const kind of ['extra','row','column'])assert.deepEqual(simple(varietyRevealScore(shot(kind))),[[0,660,110,.04,'triangle'],[160,990,180,.05,'triangle']]);
 assert.deepEqual(simple(varietyResetScore()),[[0,784,120,.025,'sine'],[120,587,180,.02,'sine']]);
 assert.deepEqual(simple(varietyFinaleScore()),[[0,784,180,.04,'triangle'],[150,988,180,.04,'triangle'],[300,1175,250,.045,'triangle'],[300,1568,240,.025,'sine']]);
});

test('doubled cash replaces the base cash cue and automatic child cash has no extra intro',()=>{
 const doubled=varietyRevealScore(boosted()),cash=varietyRevealScore(shot('cash'));
 assert.equal(doubled.length,2);assert.deepEqual(doubled.map(n=>n.atMs),[0,160]);assert.ok(doubled.every(n=>n.voice==='metal'));
 assert.notDeepEqual(doubled,cash);
 assert.deepEqual(varietyRevealScore({...shot('cash'),automatic:true}),cash);
 assert.deepEqual(varietyRevealScore(shot('cash','not-doubled',{baseCents:1000,awardedCents:3000})),cash);
});

test('late starts skip missed notes and retain the remaining contacts on the reveal clock',()=>{
 for(const [s,expected]of [[shot('double'),[.18]],[shot('chain'),[.08,.32]],[shot('coal'),[.01,.185]],[boosted(),[.06]]]){
  const ctx=context();scheduleVarietyScore(ctx,varietyRevealScore(s),{elapsedMs:100});
  assert.equal(starts(ctx).length,expected.length);starts(ctx).forEach((at,i)=>close(at,10+expected[i]));
 }
 const ctx=context();scheduleVarietyScore(ctx,varietyRevealScore(shot('chain')),{elapsedMs:250});assert.deepEqual(starts(ctx),[10.17]);
 for(const elapsedMs of [1000,Infinity,NaN,-1])assert.equal(scheduleVarietyScore(context(),varietyRevealScore(shot('chain')),{elapsedMs}).length,0);
 const justLate=context();scheduleVarietyScore(justLate,varietyRevealScore(shot('double')),{elapsedMs:280+VARIETY_AUDIO_LATE_TOLERANCE_MS});assert.deepEqual(starts(justLate),[10]);
 const tooLate=context();scheduleVarietyScore(tooLate,varietyRevealScore(shot('double')),{elapsedMs:281+VARIETY_AUDIO_LATE_TOLERANCE_MS});assert.equal(oscillators(tooLate).length,0);
});

test('one ordinary UI tick retains the start cue without replaying a missed 100 ms old cue',()=>{
 for(const kind of ['double','chain']){
  const current=context();scheduleVarietyScore(current,varietyRevealScore(shot(kind)),{elapsedMs:40});assert.equal(starts(current)[0],10);
  const stale=context();scheduleVarietyScore(stale,varietyRevealScore(shot(kind)),{elapsedMs:100});assert.ok(starts(stale)[0]>10);
 }
});

test('live reveal uses elapsed time and consumes repeated, muted and stopped events once',()=>{
 const {a,ctx}=player(),s=shot('chain');a.reveal(s,{elapsedMs:100});assert.deepEqual(starts(ctx),[10.08,10.32]);
 const count=oscillators(ctx).length;a.reveal(structuredClone(s));assert.equal(oscillators(ctx).length,count);
 a.stop();a.reveal(s);assert.equal(oscillators(ctx).length,count);
 a.setVolume(0);a.reveal(shot('double','muted'));a.setVolume(35);a.reveal(shot('double','muted'));assert.equal(oscillators(ctx).length,count);
 a.reveal(shot('coal','expired'),{elapsedMs:999});a.reveal(shot('coal','expired'));assert.equal(oscillators(ctx).length,count);
 a.reveal(shot('coal','fresh'));assert.ok(oscillators(ctx).length>count);
});

test('every source shares the master, starts and ends at zero, and disconnects when complete',()=>{
 const {a,ctx}=player();a.reveal(shot('double'));
 const master=ctx.nodes[0];assert.deepEqual(master.gain.calls[0],['set',.35*VARIETY_MASTER_GAIN,10]);
 for(const source of oscillators(ctx)){
  const envelope=source.connectedTo;assert.equal(envelope.connectedTo,master);
  assert.equal(envelope.gain.calls[0][1],0);assert.equal(envelope.gain.calls.at(-1)[1],0);
  assert.equal(envelope.gain.calls.at(-1)[0],'linear');assert.ok(source.stops[0]>envelope.gain.calls.at(-1)[2]);
  source.onended();assert.equal(source.disconnected,true);assert.equal(envelope.disconnected,true);
 }
 a.stop();assert.ok(oscillators(ctx).every(source=>source.stops.length===1),'ended voices leave the cancellation registry');
});

test('stop and zero volume cancel active tails and future contacts with a short click-free fade',()=>{
 for(const action of ['stop','zero']){
  const {a,ctx}=player();a.reveal(shot('chain'));const sources=oscillators(ctx);ctx.currentTime+=.02;
  if(action==='stop')a.stop();else a.setVolume(0);
  for(const source of sources){
   close(source.stops.at(-1),10.035);
   assert.deepEqual(source.connectedTo.gain.calls.slice(-2),[['hold',10.02],['linear',0,10.032]]);
  }
  a.stop();assert.ok(sources.every(s=>s.stops.length===2),'repeated cancellation is idempotent');
  a.setVolume(35);a.reveal(shot('chain'));assert.equal(oscillators(ctx).length,sources.length);
 }
});

test('reset cancels every pending reward and finale voice before the unchanged reset cue',()=>{
 const {a,ctx}=player();a.reveal(shot('double'));a.finale();const old=oscillators(ctx);ctx.currentTime+=.04;a.reset();
 assert.ok(old.every(s=>Math.abs(s.stops.at(-1)-10.055)<1e-9));
 const reset=oscillators(ctx).slice(old.length);assert.equal(reset.length,2);
 assert.deepEqual(reset.map(s=>s.frequency.calls[0][1]),[784,587]);
 a.reveal(shot('double'));assert.equal(oscillators(ctx).length,old.length+2,'an old snapshot cannot restart a cancelled bonus');
 a.stop();assert.ok(reset.every(s=>Math.abs(s.stops.at(-1)-10.055)<1e-9));
});

test('fallback cancellation anchors a real envelope value, including zero for future strikes',()=>{
 const {a,ctx}=player();a.reveal(shot('chain'));const sources=oscillators(ctx);
 for(const s of sources)delete s.connectedTo.gain.cancelAndHoldAtTime;
 ctx.currentTime=10.01;a.stop();
 for(const s of sources){
  const calls=s.connectedTo.gain.calls.slice(-3);assert.equal(calls[0][0],'cancel');assert.equal(calls[1][0],'set');
  if(s.started>ctx.currentTime)assert.equal(calls[1][1],0);else assert.ok(calls[1][1]>0&&calls[1][1]<.018);
  assert.equal(calls[2][0],'linear');assert.equal(calls[2][1],0);
 }
});

test('cancelling just before a future contact holds a zero base gain, never the GainNode default of one',()=>{
 const {a,ctx}=player();a.reveal(shot('coal'));const sources=oscillators(ctx);
 ctx.currentTime=10.105;a.stop();
 for(const source of sources){
  const envelope=source.connectedTo;
  assert.equal(envelope.gain.value,0,'a future voice is silent before its first automation event');
  assert.deepEqual(envelope.gain.calls.at(-2),['hold',10.105]);
  assert.deepEqual(envelope.gain.calls.at(-1),['linear',0,10.117]);
 }
 assert.ok(sources.some(s=>s.started<10.12),'the first contact falls inside the stop fade window');
});

test('volume clamps and rapid slider changes remain continuous; zero cannot resurrect old cues',()=>{
 const {a,ctx}=player(),master=ctx.nodes[0];a.setVolume(100);close(master.gain.calls.at(-1)[1],VARIETY_MASTER_GAIN);
 ctx.currentTime=10.015;a.setVolume(50);const held=master.gain.calls.at(-2);close(held[1],(.35+.65*.5)*VARIETY_MASTER_GAIN);
 a.setVolume(500);assert.equal(master.gain.calls.at(-1)[1],VARIETY_MASTER_GAIN);
 a.setVolume(-10);assert.equal(master.gain.calls.at(-1)[1],0);
 a.reveal(shot('coal'));a.setVolume(80);a.reveal(shot('coal'));assert.equal(oscillators(ctx).length,0);
 a.setVolume(NaN);assert.equal(master.gain.calls.at(-1)[1],0);
});

test('unlock resumes once and disposal cancels sources and prevents all future playback',()=>{
 const ctx=context('suspended');let creations=0;const a=createVarietyAudio({createContext:()=>{creations++;return ctx;}});
 a.unlock();a.unlock();assert.equal(creations,1);assert.equal(ctx.state,'running');a.reveal(shot('chain'));
 const old=oscillators(ctx);a.dispose();assert.equal(ctx.state,'closed');assert.ok(old.every(s=>Math.abs(s.stops.at(-1)-10.015)<1e-9));
 const count=ctx.nodes.length;a.unlock();a.reveal(shot('double'));a.reset();a.finale();a.setVolume(100);a.dispose();assert.equal(ctx.nodes.length,count);
});
