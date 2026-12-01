import test from 'node:test';
import assert from 'node:assert/strict';
import {createChoicesAudio,choicesRevealScore,choicesEncoreScore,choicesIntroScore} from '../src/gift-choices-audio.js';
import {varietyRevealScore,varietyScorePeakBound,VARIETY_MASTER_GAIN} from '../src/gift-variety-audio.js';
import {varietyExpansionContactTimes} from '../src/gift-variety-board-motion.js';

function context(state='running'){
 const nodes=[],param=()=>({value:1,calls:[],setValueAtTime(...a){this.calls.push(['set',...a]);},linearRampToValueAtTime(...a){this.calls.push(['linear',...a]);},exponentialRampToValueAtTime(...a){this.calls.push(['exp',...a]);},cancelAndHoldAtTime(...a){this.calls.push(['hold',...a]);},cancelScheduledValues(...a){this.calls.push(['cancel',...a]);}});
 const node=kind=>{const n={kind,frequency:param(),gain:param(),threshold:param(),ratio:param(),stops:[],connect(next){this.connectedTo=next;return next;},disconnect(){this.disconnected=true;},start(at){this.started=at;},stop(at){this.stops.push(at);}};nodes.push(n);return n;};
 return {nodes,state,currentTime:10,sampleRate:48000,destination:{},createOscillator:()=>node('oscillator'),createGain:()=>node('gain'),createDynamicsCompressor:()=>node('compressor'),createBufferSource:()=>node('buffer'),createBuffer:(_,length,sampleRate)=>{const data=new Float32Array(length);return {length,sampleRate,getChannelData:()=>data};},async resume(){this.state='running';},async close(){this.state='closed';}};
}

const fixture=(id='one',growth=true)=>({id,prize:{kind:'cash',baseCents:500,awardedCents:500},rowsBefore:3,colsBefore:3,rowsAfter:growth?4:3,colsAfter:3,startAt:1000,revealAt:2200,encoreAt:3380,finishAt:4380,encoreGranted:2});
const sources=ctx=>ctx.nodes.filter(n=>['oscillator','buffer'].includes(n.kind));
const tones=ctx=>ctx.nodes.filter(n=>n.kind==='oscillator');
const starts=ctx=>[...new Set(tones(ctx).map(n=>n.started))];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const player=()=>{const ctx=context(),a=createChoicesAudio({createContext:()=>ctx});a.unlock();return {a,ctx};};

test('cash, doubled cash, multipliers, Double and coal retain the existing palette',()=>{
 for(const prize of [{kind:'cash',baseCents:100,awardedCents:100},{kind:'cash',baseCents:100,awardedCents:200},{kind:'multiply',value:4},{kind:'double'},{kind:'coal'}]){
  const shot={id:'palette',prize,automatic:true};assert.deepEqual(choicesRevealScore(shot),varietyRevealScore(shot));
 }
});

test('growth and Chain contacts correspond to actual edges and actual reserved targets',()=>{
 const row={...fixture(),encoreAt:undefined,prize:{kind:'row',value:1,granted:1}};
 assert.deepEqual(choicesRevealScore(row),varietyRevealScore(row));
 const deferred={...row,encoreAt:3380};assert.deepEqual(choicesRevealScore(deferred).map(n=>n.beat),['reveal']);
 for(const count of [0,1,2]){
  const score=choicesRevealScore({prize:{kind:'chain',value:2,granted:count}});
  assert.deepEqual(score.map(n=>n.beat),['start','first','second'].slice(0,count+1));
 }
});

test('Encore has one quiet cue and contacts matching only the new edge',()=>{
 const shot=fixture(),contacts=varietyExpansionContactTimes(shot),score=choicesEncoreScore(shot);
 assert.deepEqual(score.map(n=>n.atMs),[0,contacts.first,contacts.last]);
 assert.deepEqual(score.map(n=>n.beat),['encore','edge-first','edge-last']);
 assert.ok(score.every(n=>n.atMs+n.lengthMs+15<1000));
 assert.ok(varietyScorePeakBound(score)*VARIETY_MASTER_GAIN<.05);
 assert.deepEqual(choicesEncoreScore(fixture('still',false)).map(n=>n.beat),['encore']);
 assert.deepEqual(choicesEncoreScore(null),[]);assert.deepEqual(choicesEncoreScore({prize:{kind:'cash'}}),[]);
});

test('late Encore joins its clock, skips expired contacts and deduplicates a restored object',()=>{
 const {a,ctx}=player(),shot=fixture(),score=choicesEncoreScore(shot),elapsed=score[1].atMs+61;
 a.encore(shot,{elapsedMs:elapsed});assert.equal(starts(ctx).length,1);
 close(starts(ctx)[0],10+(score[2].atMs-elapsed)/1000);
 const count=tones(ctx).length;a.encore(structuredClone(shot));a.stop();a.encore(shot);assert.equal(tones(ctx).length,count);
 a.encore(fixture('stale'),{elapsedMs:1000});a.encore(fixture('stale'));assert.equal(tones(ctx).length,count);
 a.encore(fixture('next'));assert.ok(tones(ctx).length>count);
});

test('unwrap, cash, Encore and welcome have distinct identities and one master bus',()=>{
 const {a,ctx}=player(),shot=fixture();a.intro({id:shot.id});a.unwrap(shot);a.reveal(shot);a.encore(shot);
 const count=sources(ctx).length;assert.ok(count>10);
 for(const s of sources(ctx))assert.equal(s.connectedTo.connectedTo,ctx.nodes[0]);
 a.intro({id:shot.id});a.unwrap(structuredClone(shot));a.reveal(structuredClone(shot));a.encore(structuredClone(shot));assert.equal(sources(ctx).length,count);
 for(const s of sources(ctx)){s.onended();assert.equal(s.disconnected,true);assert.equal(s.connectedTo.disconnected,true);}a.stop();assert.ok(sources(ctx).every(s=>s.stops.length===1));
});

test('Reset, mute, stop and dispose cancel a pending edge contact without resurrecting it',()=>{
 for(const action of ['stop','mute','reset','dispose']){
  const {a,ctx}=player(),shot=fixture();a.encore(shot);const old=sources(ctx);ctx.currentTime=10+choicesEncoreScore(shot)[1].atMs/1000-.005;
  if(action==='mute')a.setVolume(0);else a[action]();
  for(const s of old){close(s.stops.at(-1),ctx.currentTime+.015);assert.equal(s.connectedTo.gain.value,0);assert.deepEqual(s.connectedTo.gain.calls.at(-2),['hold',ctx.currentTime]);}
  const count=sources(ctx).length;a.setVolume(35);a.encore(structuredClone(shot));assert.equal(sources(ctx).length,count);
 }
});

test('muted events stay consumed and volume changes use the shared capped master',()=>{
 const {a,ctx}=player(),shot=fixture();a.setVolume(0);a.encore(shot);a.setVolume(100);a.encore(shot);assert.equal(sources(ctx).length,0);
 assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],VARIETY_MASTER_GAIN);a.setVolume(500);assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],VARIETY_MASTER_GAIN);
 a.setVolume(-1);assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],0);a.setVolume(NaN);assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],0);
});

test('fallback cancellation holds future notes at zero and active notes at their real level',()=>{
 const {a,ctx}=player(),shot=fixture();a.encore(shot);ctx.currentTime=10+.01;
 for(const s of sources(ctx))delete s.connectedTo.gain.cancelAndHoldAtTime;a.stop();
 for(const s of sources(ctx)){const held=s.connectedTo.gain.calls.at(-2);assert.equal(held[0],'set');if(s.started>ctx.currentTime)assert.equal(held[1],0);else assert.ok(held[1]>0&&held[1]<=.023);}
});

test('pending unlock can join a live Encore and disposal prevents a restart',async()=>{
 const ctx=context('suspended');let resume;ctx.resume=()=>new Promise(resolve=>{resume=()=>{ctx.state='running';resolve();};});
 const a=createChoicesAudio({createContext:()=>ctx}),shot=fixture();a.unlock();a.encore(shot);assert.equal(sources(ctx).length,0);
 resume();await Promise.resolve();a.encore(shot,{elapsedMs:choicesEncoreScore(shot)[1].atMs+61});assert.equal(starts(ctx).length,1);a.dispose();const count=ctx.nodes.length;
 a.unlock();a.intro({id:'later'});a.unwrap({id:'later'});a.reveal(fixture());a.encore(fixture('later'));a.reset();a.finale();a.setVolume(100);assert.equal(ctx.nodes.length,count);assert.equal(ctx.state,'closed');
});

test('5×5 welcome and sixth-edge contacts match the actual gift waves',()=>{
 assert.deepEqual(choicesIntroScore({rows:5,cols:5}).map(note=>note.atMs),[126,386]);
 for(const [rows,cols]of [[6,5],[5,6],[6,6]]){
  const shot={...fixture(),rowsBefore:5,colsBefore:5,rowsAfter:rows,colsAfter:cols,prize:{kind:rows===5?'column':cols===5?'row':'extra',value:3},encoreAt:undefined};
  const contacts=varietyExpansionContactTimes(shot,{maxDimension:6});
  assert.deepEqual(choicesRevealScore(shot).filter(n=>n.beat.startsWith('arrival')).map(n=>n.atMs),[contacts.first,contacts.last]);
  assert.deepEqual(choicesEncoreScore({...shot,encoreAt:3380}).slice(1).map(n=>n.atMs),[contacts.first,contacts.last]);
 }
});
