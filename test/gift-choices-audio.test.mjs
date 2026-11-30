import test from 'node:test';
import assert from 'node:assert/strict';
import {createChoicesAudio,choicesRevealScore,choicesDealScore} from '../src/gift-choices-audio.js';
import {varietyRevealScore,varietyScorePeakBound,VARIETY_MASTER_GAIN} from '../src/gift-variety-audio.js';
import {choicesPilePresentation,CHOICES_DEAL_MS,CHOICES_DEAL_ENTER_MS} from '../src/gift-choices-view.js';
import {varietyBoardCell} from '../src/gift-variety-board-motion.js';
import {VARIETY_BONUS_BEATS} from '../src/gift-variety-bonus-timing.js';

function context(state='running'){
 const nodes=[],param=()=>({value:1,calls:[],setValueAtTime(...a){this.calls.push(['set',...a]);},linearRampToValueAtTime(...a){this.calls.push(['linear',...a]);},exponentialRampToValueAtTime(...a){this.calls.push(['exp',...a]);},cancelAndHoldAtTime(...a){this.calls.push(['hold',...a]);},cancelScheduledValues(...a){this.calls.push(['cancel',...a]);}});
 const node=kind=>{const n={kind,frequency:param(),gain:param(),threshold:param(),ratio:param(),stops:[],connect(next){this.connectedTo=next;return next;},disconnect(){this.disconnected=true;},start(at){this.started=at;},stop(at){this.stops.push(at);}};nodes.push(n);return n;};
 return {nodes,state,currentTime:10,sampleRate:48000,destination:{},createOscillator:()=>node('oscillator'),createGain:()=>node('gain'),createDynamicsCompressor:()=>node('compressor'),createBufferSource:()=>node('buffer'),createBuffer:(_,length,sampleRate)=>{const data=new Float32Array(length);return {length,sampleRate,getChannelData:()=>data};},async resume(){this.state='running';},async close(){this.state='closed';}};
}
function fixture(kind='row',rows=4,cols=3,id='one'){
 const before={id:'round',pileId:'old',rows:3,cols:3,startedAt:0,completedAt:null,opened:[]};
 const flight={id,prize:{kind,value:kind==='extra'?3:1},pileId:'old',pileIdAfter:'new',cell:'1:1',rowsBefore:3,colsBefore:3,rowsAfter:rows,colsAfter:cols,startAt:1000,revealAt:2300,finishAt:3800,beforeRound:before};
 return {flight,deal:{at:flight.finishAt,previousRound:before,previousFlight:flight},round:{...before,pileId:'new',rows,cols,opened:[flight]}};
}
const sources=ctx=>ctx.nodes.filter(n=>['oscillator','buffer'].includes(n.kind));
const tones=ctx=>ctx.nodes.filter(n=>n.kind==='oscillator');
const starts=ctx=>[...new Set(tones(ctx).map(n=>n.started))];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const player=()=>{const ctx=context(),a=createChoicesAudio({createContext:()=>ctx});a.unlock();return {a,ctx};};

test('cash, doubled cash, multiplier, Double and Coal retain the existing palette',()=>{
 for(const prize of [{kind:'cash',baseCents:100,awardedCents:100},{kind:'cash',baseCents:100,awardedCents:200},{kind:'multiply',value:4},{kind:'double'},{kind:'coal'}]){
  const shot={id:'palette',prize,automatic:true};assert.deepEqual(choicesRevealScore(shot),varietyRevealScore(shot));
 }
});

test('growth announces once while the chosen pile is held; Chain does not sound old-pile destinations',()=>{
 for(const kind of ['row','column','extra']){
  const {flight}=fixture(kind,5,5),score=choicesRevealScore(flight);
  assert.equal(score.length,1);assert.equal(score[0].beat,'reveal');assert.equal(score[0].atMs,180);
 }
 const score=choicesRevealScore(fixture('chain').flight);
 assert.deepEqual(score.map(n=>n.beat),['source','confirm']);assert.deepEqual(score.map(n=>n.atMs),[VARIETY_BONUS_BEATS.chain.impact,VARIETY_BONUS_BEATS.chain.burstEcho]);
 assert.ok(score.every(n=>![VARIETY_BONUS_BEATS.chain.first,VARIETY_BONUS_BEATS.chain.second].includes(n.atMs)));
 assert.ok(varietyScorePeakBound(score)<.09);assert.equal(score[1].gain,.026);
});

test('enlarged fresh piles sound exactly the first and last compressed welcome contacts',()=>{
 for(const [kind,rows,cols]of [['row',4,3],['column',3,4],['extra',4,4],['extra',5,5]]){
  const {deal,round}=fixture(kind,rows,cols),score=choicesDealScore(deal);
  assert.equal(score.length,2);assert.ok(score.every(n=>n.atMs>CHOICES_DEAL_ENTER_MS&&n.atMs+n.lengthMs+15<CHOICES_DEAL_MS));
  close(score[0].atMs,259.5806451612903);close(score[1].atMs,465.06451612903226);
  for(const [index,note]of score.entries()){
   const time=deal.at+note.atMs,pile=choicesPilePresentation(round,null,deal,time);
   assert.equal(pile.old,false);assert.equal(pile.id,'new');
   const cell=varietyBoardCell(index?rows-1:0,index?cols-1:0,rows,cols,pile.layout);
   close(cell.sx,1.035);assert.ok(cell.y<0);assert.equal(cell.opacity,1);
  }
  assert.ok(varietyScorePeakBound(score)*VARIETY_MASTER_GAIN<.021,'arrival contacts remain tiny beneath the prize cue');
 }
});

test('ordinary replacements, Chain children and unchanged dimensions are silent',()=>{
 for(const kind of ['cash','multiply','double','coal','chain'])assert.deepEqual(choicesDealScore(fixture(kind,4,4).deal),[]);
 for(const kind of ['row','column','extra'])assert.deepEqual(choicesDealScore(fixture(kind,3,3).deal),[]);
 for(const value of [1,2]){const f=fixture('extra',3,3);f.flight.prize.value=value;assert.deepEqual(choicesDealScore(f.deal),[]);}
 assert.deepEqual(choicesDealScore(null),[]);assert.deepEqual(choicesDealScore({previousFlight:{prize:{kind:'row'}}}),[]);
 const f=fixture();Object.defineProperty(f.deal.previousRound,'assignments',{get(){throw Error('Private assignments were read');}});assert.equal(choicesDealScore(f.deal).length,2);
});

test('the deal joins its absolute clock, skips expired contacts and deduplicates restored objects',()=>{
 const {a,ctx}=player(),{deal}=fixture(),score=choicesDealScore(deal);a.deal(deal,{elapsedMs:400});
 assert.equal(starts(ctx).length,1);close(starts(ctx)[0],10+(score[1].atMs-400)/1000);
 const count=tones(ctx).length;a.deal(structuredClone(deal),{elapsedMs:410});assert.equal(tones(ctx).length,count);
 a.stop();a.deal(structuredClone(deal));assert.equal(tones(ctx).length,count);
 const stale=fixture('row',4,3,'stale').deal;a.deal(stale,{elapsedMs:650});a.deal(stale);assert.equal(tones(ctx).length,count);
 const newDeal=fixture('row',4,3,'next').deal;a.deal(newDeal);assert.ok(tones(ctx).length>count);
});

test('reveal, unwrap, initial welcome and later deal have distinct identities and one master bus',()=>{
 const {a,ctx}=player(),{flight,deal}=fixture();a.intro({id:flight.id});a.unwrap(flight);a.reveal(flight);a.deal(deal);
 const count=sources(ctx).length;assert.ok(count>10);for(const s of sources(ctx))assert.equal(s.connectedTo.connectedTo,ctx.nodes[0]);
 a.intro({id:flight.id});a.unwrap(structuredClone(flight));a.reveal(structuredClone(flight));a.deal(structuredClone(deal));assert.equal(sources(ctx).length,count);
 for(const s of sources(ctx)){s.onended();assert.equal(s.disconnected,true);assert.equal(s.connectedTo.disconnected,true);}a.stop();assert.ok(sources(ctx).every(s=>s.stops.length===1));
});

test('stop, mute, reset and dispose cancel contacts five milliseconds before the fresh pile lands',()=>{
 for(const action of ['stop','mute','reset','dispose']){
  const {a,ctx}=player(),{deal}=fixture();a.deal(deal);const old=sources(ctx);ctx.currentTime=10+choicesDealScore(deal)[0].atMs/1000-.005;
  if(action==='mute')a.setVolume(0);else a[action]();
  for(const s of old){close(s.stops.at(-1),ctx.currentTime+.015);assert.equal(s.connectedTo.gain.value,0);assert.deepEqual(s.connectedTo.gain.calls.at(-2),['hold',ctx.currentTime]);}
  const count=sources(ctx).length;a.setVolume(35);a.deal(structuredClone(deal));assert.equal(sources(ctx).length,count);
 }
});

test('muted and stale deals remain consumed; volume clamps and adjusts the shared bus',()=>{
 const {a,ctx}=player(),{deal}=fixture();a.setVolume(0);a.deal(deal);a.setVolume(100);a.deal(deal);assert.equal(sources(ctx).length,0);
 assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],VARIETY_MASTER_GAIN);a.setVolume(500);assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],VARIETY_MASTER_GAIN);
 a.setVolume(-1);assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],0);a.setVolume(NaN);assert.equal(ctx.nodes[0].gain.calls.at(-1)[1],0);
});

test('fallback cancellation anchors future notes at zero and active notes at their real envelope level',()=>{
 const {a,ctx}=player(),{deal}=fixture();a.deal(deal);const first=choicesDealScore(deal)[0].atMs/1000;ctx.currentTime=10+first+.01;
 for(const s of sources(ctx))delete s.connectedTo.gain.cancelAndHoldAtTime;a.stop();
 for(const s of sources(ctx)){const held=s.connectedTo.gain.calls.at(-2);assert.equal(held[0],'set');if(s.started>ctx.currentTime)assert.equal(held[1],0);else assert.ok(held[1]>0&&held[1]<=.012);}
});

test('pending unlock joins a live deal and disposal prevents a later restart',async()=>{
 const ctx=context('suspended');let resume;ctx.resume=()=>new Promise(resolve=>{resume=()=>{ctx.state='running';resolve();};});
 const a=createChoicesAudio({createContext:()=>ctx}),{deal}=fixture();a.unlock();a.deal(deal);assert.equal(sources(ctx).length,0);
 resume();await Promise.resolve();a.deal(deal,{elapsedMs:400});assert.equal(starts(ctx).length,1);a.dispose();const count=ctx.nodes.length;
 a.unlock();a.intro({id:'later'});a.unwrap({id:'later'});a.reveal(fixture().flight);a.deal(fixture('row',4,3,'later').deal);a.reset();a.finale();a.setVolume(100);assert.equal(ctx.nodes.length,count);assert.equal(ctx.state,'closed');
});
