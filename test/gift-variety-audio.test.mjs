import test from 'node:test';
import assert from 'node:assert/strict';
import {createVarietyAudio,varietyRevealScore,varietyIntroScore,varietyUnwrapCues,varietySuspenseScore,varietyResetScore,varietyFinaleScore,scheduleVarietyScore,scheduleVarietyUnwrap,varietyScorePeakBound,VARIETY_MASTER_GAIN,VARIETY_AUDIO_LATE_TOLERANCE_MS} from '../src/gift-variety-audio.js';
import {VARIETY_BONUS_BEATS} from '../src/gift-variety-bonus-timing.js';
import {CANDY_BOW_RELEASE_MS,CANDY_LID_POP_MS} from '../src/gift-unwrap-motion.js';
import {FIRST_BOW_RELEASE_MS} from '../src/gift-opening-handoff.js';
import {VARIETY_INTRO_CONTACTS,varietyExpansionContactTimes} from '../src/gift-variety-board-motion.js';
import {VARIETY_CASH_BANK_MS,VARIETY_MULTIPLIER_BANK_MS} from '../src/gift-variety-presentation.js';
import {synthesizeGiftFoley} from '../src/gift-unwrap-audio.js';

function context(state='running'){
 const nodes=[];
 const param=()=>({value:1,calls:[],setValueAtTime(...a){this.calls.push(['set',...a]);},linearRampToValueAtTime(...a){this.calls.push(['linear',...a]);},exponentialRampToValueAtTime(...a){this.calls.push(['exp',...a]);},cancelAndHoldAtTime(...a){this.calls.push(['hold',...a]);},cancelScheduledValues(...a){this.calls.push(['cancel',...a]);}});
 const node=kind=>{const n={kind,frequency:param(),gain:param(),threshold:param(),ratio:param(),stops:[],connect(next){this.connectedTo=next;return next;},disconnect(){this.disconnected=true;},start(at){this.started=at;},stop(at){this.stops.push(at);}};nodes.push(n);return n;};
 return {nodes,state,currentTime:10,sampleRate:48000,destination:{},createOscillator:()=>node('oscillator'),createGain:()=>node('gain'),createDynamicsCompressor:()=>node('compressor'),createBufferSource:()=>node('buffer'),createBuffer:(channels,length,sampleRate)=>{const data=new Float32Array(length);return {length,sampleRate,getChannelData:()=>data};},async resume(){this.state='running';},async close(){this.state='closed';}};
}
const shot=(kind,id=kind,extra={})=>({id,prize:{kind,...extra}});
const boosted=()=>shot('cash','boosted',{baseCents:1000,awardedCents:2000,value:20});
const oscillators=ctx=>ctx.nodes.filter(n=>n.kind==='oscillator');
const buffers=ctx=>ctx.nodes.filter(n=>n.kind==='buffer');
const sources=ctx=>ctx.nodes.filter(n=>['oscillator','buffer'].includes(n.kind));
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
  const score=varietyRevealScore(s).filter(n=>n.beat!=='bank'),timing=VARIETY_BONUS_BEATS[kind];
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
 const [relay,first,second]=scores[1];assert.equal(relay.voice,'link');assert.ok(relay.lengthMs>=120&&relay.lengthMs<180);assert.ok(first.frequency<second.frequency);assert.ok(first.gain>=.039&&second.gain>=.039);
 const [impact,bounce]=scores[2];assert.equal(impact.voice,'wood');assert.ok(bounce.gain<impact.gain*.4);
});

test('cash, reset and finale remain unchanged while multiplier gets one cohesive impact and a bank resolve',()=>{
 const simple=score=>score.map(n=>[n.atMs,n.frequency,n.lengthMs,n.gain,n.voice]);
 assert.deepEqual(simple(varietyRevealScore(shot('cash'))),[[150,1175,110,.045,'sine'],[VARIETY_CASH_BANK_MS,1568,150,.04,'sine']]);
 assert.deepEqual(simple(varietyRevealScore(shot('multiply'))),[[VARIETY_BONUS_BEATS.multiply.impact,784,210,.045,'jewel'],[VARIETY_MULTIPLIER_BANK_MS,1568,190,.038,'jewel']]);
 assert.equal(varietyRevealScore(shot('multiply')).length,2,'secondary visual glints do not stack another sound');
 assert.deepEqual(simple(varietyResetScore()),[[0,784,120,.025,'sine'],[120,587,180,.02,'sine']]);
 assert.deepEqual(simple(varietyFinaleScore()),[[0,784,180,.04,'triangle'],[150,988,180,.04,'triangle'],[300,1175,250,.045,'triangle'],[300,1568,240,.025,'sine']]);
});

test('doubled cash replaces the base cash cue and automatic child cash has no extra intro',()=>{
 const doubled=varietyRevealScore(boosted()),cash=varietyRevealScore(shot('cash'));
 assert.equal(doubled.length,3);assert.deepEqual(doubled.map(n=>n.atMs),[0,160,VARIETY_CASH_BANK_MS]);assert.ok(doubled.every(n=>n.voice==='metal'));
 assert.ok(doubled[2].gain<doubled[0].gain*.55,'the bank is a quiet acknowledgement, not a repeated doubled-cash payoff');
 assert.notDeepEqual(doubled,cash);
 assert.deepEqual(varietyRevealScore({...shot('cash'),automatic:true}),cash);
 assert.deepEqual(varietyRevealScore(shot('cash','not-doubled',{baseCents:1000,awardedCents:3000})),cash);
});

test('late starts skip missed notes and retain the remaining contacts on the reveal clock',()=>{
 for(const [s,expected]of [[shot('double'),[.18]],[shot('chain'),[.04,.26,.58]],[shot('coal'),[.01,.185]],[boosted(),[.06,.52]]]){
  const ctx=context();scheduleVarietyScore(ctx,varietyRevealScore(s),{elapsedMs:100});
  assert.equal(starts(ctx).length,expected.length);starts(ctx).forEach((at,i)=>close(at,10+expected[i]));
 }
 const ctx=context();scheduleVarietyScore(ctx,varietyRevealScore(shot('chain')),{elapsedMs:250});assert.deepEqual(starts(ctx),[10.11,10.43]);
 for(const elapsedMs of [1000,Infinity,NaN,-1])assert.equal(scheduleVarietyScore(context(),varietyRevealScore(shot('chain')),{elapsedMs}).length,0);
 const justLate=context();scheduleVarietyScore(justLate,varietyRevealScore(shot('double')),{elapsedMs:280+VARIETY_AUDIO_LATE_TOLERANCE_MS});assert.deepEqual(starts(justLate),[10]);
 const tooLate=context();scheduleVarietyScore(tooLate,varietyRevealScore(shot('double')),{elapsedMs:281+VARIETY_AUDIO_LATE_TOLERANCE_MS});assert.equal(oscillators(tooLate).length,0);
});

test('one ordinary UI tick retains the start cue without replaying a missed 100 ms old cue',()=>{
 for(const kind of ['double','chain']){
  const score=varietyRevealScore(shot(kind)),first=score[0].atMs;
  const current=context();scheduleVarietyScore(current,score,{elapsedMs:first+40});assert.equal(starts(current)[0],10);
  const stale=context();scheduleVarietyScore(stale,score,{elapsedMs:first+100});assert.ok(starts(stale)[0]>10);
 }
});

test('live reveal uses elapsed time and consumes repeated, muted and stopped events once',()=>{
 const {a,ctx}=player(),s=shot('chain');a.reveal(s,{elapsedMs:100});assert.deepEqual(starts(ctx),[10.04,10.26,10.58]);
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
 ctx.currentTime=10.15;a.stop();
 for(const s of sources){
  const calls=s.connectedTo.gain.calls.slice(-3);assert.equal(calls[0][0],'cancel');assert.equal(calls[1][0],'set');
  if(s.started>ctx.currentTime)assert.equal(calls[1][1],0);else assert.ok(calls[1][1]>0&&calls[1][1]<=.035);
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

test('expansion accents mark only the reveal and first/last actual gift arrivals',()=>{
 for(const [kind,rowsBefore,colsBefore,rowsAfter,colsAfter]of [
  ['row',3,3,4,3],['column',3,3,3,4],['extra',3,3,4,4],['extra',4,4,5,5],['extra',3,4,5,5]
 ]){
  const flight={...shot(kind),rowsBefore,colsBefore,rowsAfter,colsAfter},score=varietyRevealScore(flight),contacts=varietyExpansionContactTimes(flight);
  assert.deepEqual(score.map(n=>n.atMs),[180,contacts.first,contacts.last]);
  assert.deepEqual(score.map(n=>n.beat),['reveal','arrival-first','arrival-last']);
  assert.ok(score.every(n=>n.atMs+n.lengthMs+15<1000));assert.ok(varietyScorePeakBound(score)<.1);
 }
 const steady={...shot('row'),rowsBefore:5,colsBefore:5,rowsAfter:5,colsAfter:5};assert.equal(varietyRevealScore(steady).length,1,'no invented arrival cue when the board does not grow');
 assert.deepEqual(varietyRevealScore({...shot('chain'),rowsBefore:3,colsBefore:3,rowsAfter:4,colsAfter:4}),varietyRevealScore(shot('chain')),'Chain growth keeps its own three contacts without a stacked expansion melody');
});

test('the welcome marks the first and last board contacts and clears the opening',()=>{
 const score=varietyIntroScore();assert.deepEqual(score.map(n=>n.atMs),[VARIETY_INTRO_CONTACTS.first,VARIETY_INTRO_CONTACTS.last]);
 assert.equal(score.length,2);assert.ok(score.every(n=>n.atMs+n.lengthMs+15<VARIETY_INTRO_CONTACTS.end));assert.ok(varietyScorePeakBound(score)<.06);
 const {ctx,a}=player();a.intro({id:'round'},{elapsedMs:300});assert.deepEqual(starts(ctx),[10+(VARIETY_INTRO_CONTACTS.last-300)/1000]);
 const count=oscillators(ctx).length;a.intro({id:'round'},{elapsedMs:320});a.intro({id:'stale'},{elapsedMs:620});assert.equal(oscillators(ctx).length,count);
 a.stop();a.intro({id:'round'});assert.equal(oscillators(ctx).length,count);
});

test('ribbon and lid PCM are quiet, deterministic and aligned with the actual unwrap motion',()=>{
 const cues=varietyUnwrapCues();assert.deepEqual(cues.map(c=>c.atMs),[CANDY_BOW_RELEASE_MS,CANDY_BOW_RELEASE_MS+160,CANDY_BOW_RELEASE_MS+320,CANDY_LID_POP_MS]);
 assert.ok(cues.every(c=>c.atMs+c.length*1000<=680),'leave at least320ms of quiet before the1000ms prize reveal');
 for(const rate of [44100,48000])for(const cue of cues){
  const samples=synthesizeGiftFoley(cue,rate);assert.deepEqual(samples,synthesizeGiftFoley(cue,rate));assert.equal(samples[0],0);assert.equal(samples.at(-1),0);
  const peak=samples.reduce((max,n)=>Math.max(max,Math.abs(n)),0)*cue.gain*VARIETY_MASTER_GAIN;assert.ok(peak<.025,'opening texture stays underneath reward peaks at full slider');
  assert.ok(samples.every(Number.isFinite));
 }
 const ctx=context('suspended'),entries=scheduleVarietyUnwrap(ctx,{start:0});assert.deepEqual(entries.map(e=>e.at),cues.map(c=>c.atMs/1000));
 for(const e of entries){assert.equal(e.envelope.gain.value,0);assert.equal(e.envelope.gain.calls[0][1],0);assert.equal(e.envelope.gain.calls.at(-1)[1],0);}
});

test('unwrap joins future contacts, reuses buffers, and cannot replay old rustles',()=>{
 const {a,ctx}=player(),flight={id:'flight',startAt:0,revealAt:1000,prize:{kind:'cash'}};
 a.unwrap(flight,{elapsedMs:350});assert.deepEqual(buffers(ctx).map(n=>n.started),[10.07,10.17]);
 a.unwrap(structuredClone(flight),{elapsedMs:400});assert.equal(buffers(ctx).length,2);
 a.reveal(flight);assert.equal(oscillators(ctx).length,2,'unwrap and reveal have independent identities on the same flight');
 const old=buffers(ctx);a.unwrap({...flight,id:'next'},{elapsedMs:350});const next=buffers(ctx).slice(2);
 assert.equal(next[0].buffer,old[0].buffer);assert.notEqual(next[0],old[0]);
 a.unwrap({...flight,id:'stale'},{elapsedMs:1000});a.unwrap({...flight,id:'stale'});assert.equal(buffers(ctx).length,4);
});

test('an immediate first pick waits for the welcome before its first ribbon and keeps shorter first-pick buffers',()=>{
 const first=varietyUnwrapCues(true);assert.deepEqual(first.map(c=>c.atMs),[FIRST_BOW_RELEASE_MS,370,460,CANDY_LID_POP_MS]);
 assert.deepEqual(first.map(c=>c.length),[.105,.085,.055,.16]);
 assert.ok(first[0].atMs>VARIETY_INTRO_CONTACTS.first+varietyIntroScore()[0].lengthMs+15,'first welcome contact clears before the ribbon pull');
 const {a,ctx}=player();a.unwrap({id:'normal'});const normal=buffers(ctx);a.unwrap({id:'immediate',opening:true});const opening=buffers(ctx).slice(normal.length);
 assert.deepEqual(opening.map(n=>n.started),[10+FIRST_BOW_RELEASE_MS/1000,10.37,10.46,10.52]);
 assert.notEqual(opening[0].buffer,normal[0].buffer);assert.equal(opening[0].buffer.length,Math.ceil(.105*ctx.sampleRate));assert.equal(opening[3].buffer,normal[3].buffer,'the unchanged lid PCM remains shared');
 const late=context();scheduleVarietyUnwrap(late,{opening:true,elapsedMs:350});assert.deepEqual(buffers(late).map(n=>n.started),[10.02,10.11,10.17]);
});

test('zero volume consumes intro and unwrap events without resurrecting them on unmute',()=>{
 const {a,ctx}=player();a.setVolume(0);a.intro({id:'same'});a.unwrap({id:'same'});a.setVolume(35);a.intro({id:'same'});a.unwrap({id:'same'});assert.equal(sources(ctx).length,0);
 a.intro({id:'new'});a.unwrap({id:'new'});assert.ok(oscillators(ctx).length>0);assert.equal(buffers(ctx).length,4);
});

test('reset, mute and dispose cancel every pending welcome, ribbon, lid and bank contact',()=>{
 for(const action of ['reset','mute','dispose']){
  const {a,ctx}=player();a.intro({id:'round'});a.unwrap({id:'opening'});a.reveal(shot('cash'));const old=sources(ctx);ctx.currentTime=10.095;
  if(action==='reset')a.reset();else if(action==='mute')a.setVolume(0);else a.dispose();
  for(const source of old){close(source.stops.at(-1),10.11);assert.equal(source.connectedTo.gain.value,0);assert.deepEqual(source.connectedTo.gain.calls.at(-2),['hold',10.095]);}
  const count=sources(ctx).length;a.setVolume(35);a.intro({id:'round'});a.unwrap({id:'opening'});a.reveal(shot('cash'));assert.equal(sources(ctx).length,count);
  for(const source of old){source.onended();assert.equal(source.disconnected,true);assert.equal(source.connectedTo.disconnected,true);}
 }
});

test('the paper gain fallback holds its actual value and leaves future lid gains at zero',()=>{
 const {a,ctx}=player();a.unwrap({id:'opening'});for(const source of buffers(ctx))delete source.connectedTo.gain.cancelAndHoldAtTime;
 ctx.currentTime=10.12;a.stop();
 for(const source of buffers(ctx)){
  const held=source.connectedTo.gain.calls.at(-2);assert.equal(held[0],'set');assert.equal(held[1],source.started<ctx.currentTime?.06:0);
 }
});

test('a pending browser unlock joins the welcome and unwrap clocks instead of consuming them early',async()=>{
 const ctx=context('suspended');let finishResume;ctx.resume=()=>new Promise(resolve=>{finishResume=()=>{ctx.state='running';resolve();};});
 const a=createVarietyAudio({createContext:()=>ctx});a.unlock();a.intro({id:'round'});a.unwrap({id:'opening'});assert.equal(sources(ctx).length,0);
 finishResume();await Promise.resolve();a.intro({id:'round'},{elapsedMs:300});a.unwrap({id:'opening'},{elapsedMs:350});
 assert.deepEqual(starts(ctx),[10.058]);assert.deepEqual(buffers(ctx).map(n=>n.started),[10.07,10.17]);
});

test('suspense is one quiet outcome-independent breath that fits the actual reveal clock',()=>{
 const score=varietySuspenseScore(1300);assert.equal(score.length,1);assert.equal(score[0].atMs,850);assert.equal(score[0].gain,.014);assert.equal(score[0].voice,'anticipation');assert.ok(varietyScorePeakBound(score)<.016);
 for(const revealMs of [700,850,1000,1010,Infinity,NaN])assert.deepEqual(varietySuspenseScore(revealMs),[],'old or too-short openings do not acquire a late suspense cue');
 for(const revealMs of [1020,1100,1300,1800])for(const elapsedMs of [0,850,870,910])for(const n of varietySuspenseScore(revealMs,elapsedMs)){
  assert.ok(n.lengthMs>=70&&n.lengthMs<=190);
  assert.ok(Math.max(n.atMs,elapsedMs)+n.lengthMs+12+8<=revealMs-80,'full release plus compressor latency leaves80ms of silence even on a late join');
 }
 for(const elapsedMs of [911,1000,Infinity,NaN,-1])assert.deepEqual(varietySuspenseScore(1300,elapsedMs),[]);
 const snapshots=[];
 for(const kind of ['cash','double','chain','multiply','coal']){
  const {a,ctx}=player();a.unwrap({id:kind,startAt:50,revealAt:1350,prize:{kind}});
  snapshots.push(oscillators(ctx).map(s=>({at:s.started,frequency:s.frequency.calls,envelope:s.connectedTo.gain.calls})));
 }
 for(const snapshot of snapshots)assert.deepEqual(snapshot,snapshots[0],'the pending outcome cannot change the suspense sound');
});

test('unwrap schedules its prelude on the same cancellable bus while preserving old stored clocks',()=>{
 const {a,ctx}=player();a.unwrap({id:'new',startAt:100,revealAt:1400});assert.equal(buffers(ctx).length,4);assert.equal(oscillators(ctx).length,2);assert.deepEqual(starts(ctx),[10.85]);
 for(const s of oscillators(ctx)){assert.equal(s.connectedTo.connectedTo,ctx.nodes[0]);assert.equal(s.connectedTo.gain.value,0);}
 const old=context(),legacy=createVarietyAudio({createContext:()=>old});legacy.unlock();legacy.unwrap({id:'old',startAt:100,revealAt:1100});assert.equal(buffers(old).length,4);assert.equal(oscillators(old).length,0);
 const custom=context();const entries=scheduleVarietyUnwrap(custom,{revealMs:1100,elapsedMs:900});assert.equal(entries.length,2);
 assert.ok(entries.every(e=>e.at===10&&e.end<=10.112000000001),'a late custom opening trims the tail to protect its real reveal');
});

test('stop, mute, reset and dispose cancel a future suspense accent without replaying it',()=>{
 for(const action of ['stop','mute','reset','dispose']){
  const {a,ctx}=player(),flight={id:'pending',startAt:0,revealAt:1300};a.unwrap(flight);const prelude=oscillators(ctx);assert.equal(prelude.length,2);ctx.currentTime=10.845;
  if(action==='mute')a.setVolume(0);else a[action]();
  for(const s of prelude){close(s.stops.at(-1),10.86);assert.equal(s.connectedTo.gain.value,0);assert.deepEqual(s.connectedTo.gain.calls.at(-2),['hold',10.845]);}
  const count=sources(ctx).length;a.setVolume(35);a.unwrap(flight);assert.equal(sources(ctx).length,count);
 }
 const {a,ctx}=player(),flight={id:'late',startAt:0,revealAt:1300};a.unwrap(flight,{elapsedMs:950});assert.equal(sources(ctx).length,0);a.unwrap(flight);assert.equal(sources(ctx).length,0);
});

test('held payoff envelopes retain a continuous cancellation value through attack, body and decay',()=>{
 const ctx=context(),entries=scheduleVarietyScore(ctx,varietyRevealScore(shot('multiply')));
 for(const entry of entries){
  const calls=entry.envelope.gain.calls,peak=calls.find(c=>c[0]==='linear')[1],attackAt=calls.find(c=>c[0]==='linear')[2];
  close(entry.gainAt(attackAt),peak);assert.ok(entry.gainAt(entry.at+.001)>0);assert.equal(entry.gainAt(entry.end),0);
  assert.ok(calls.some(c=>c[0]==='set'&&c[1]===peak&&c[2]>attackAt),'the short held body adds weight without increasing peak');
 }
});
