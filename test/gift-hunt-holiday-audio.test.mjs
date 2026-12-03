import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createHuntAudio} from '../src/gift-hunt-audio.js';
import {holidayUnwrapCues,synthesizeHolidayFoley,scheduleHolidayUnwrap} from '../src/gift-hunt-holiday-audio.js';
import {scheduleVarietyUnwrap,varietyUnwrapCues,VARIETY_MASTER_GAIN} from '../src/gift-variety-audio.js';

const materials=['ornaments','stockings','globes'];
function context({hold=true,state='running',sampleRate=48000}={}){
 const nodes=[];
 const param=()=>{
  const p={value:1,calls:[],setValueAtTime(...args){this.calls.push(['set',...args]);},
   linearRampToValueAtTime(...args){this.calls.push(['linear',...args]);},
   exponentialRampToValueAtTime(...args){this.calls.push(['exp',...args]);},
   cancelScheduledValues(...args){this.calls.push(['cancel',...args]);}};
  if(hold)p.cancelAndHoldAtTime=function(...args){this.calls.push(['hold',...args]);};return p;
 };
 const node=kind=>{
  const n={kind,frequency:param(),gain:param(),threshold:param(),ratio:param(),starts:[],stops:[],
   connect(next){this.connectedTo=next;return next;},disconnect(){this.disconnected=true;},
   start(...args){this.starts.push(args);},stop(at){this.stops.push(at);}};nodes.push(n);return n;
 };
 return {nodes,state,currentTime:10,sampleRate,destination:{},
  createGain:()=>node('gain'),createDynamicsCompressor:()=>node('compressor'),
  createOscillator:()=>node('oscillator'),createBufferSource:()=>node('buffer'),
  createBuffer:(_,length,rate)=>{const data=new Float32Array(length);return {length,sampleRate:rate,getChannelData:()=>data};},
  async resume(){this.state='running';},async close(){this.state='closed';}};
}
const sources=ctx=>ctx.nodes.filter(n=>['buffer','oscillator'].includes(n.kind));
const hash=data=>createHash('sha256').update(new Uint8Array(data.buffer,data.byteOffset,data.byteLength)).digest('hex');
const describe=ctx=>sources(ctx).map(n=>({kind:n.kind,starts:n.starts,stops:n.stops,
 gain:n.connectedTo.gain.calls,frequency:n.frequency.calls,type:n.type,
 pcm:n.buffer?hash(n.buffer.getChannelData(0)):null}));
const shot=(id='holiday',revealMs=1100)=>({id,startAt:1000,revealAt:1000+revealMs,finishAt:1000+revealMs+1440});
const near=(a,b,message='')=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b} ${message}`);
function player(options){const ctx=context(options),audio=createHuntAudio({createContext:()=>ctx});audio.unlock();return {ctx,audio};}

test('holiday objects own two separated material cues with room before every real prize reveal',()=>{
 const signatures=[];
 for(const theme of materials)for(const revealMs of [880,1100,1280])for(const opening of [false,true])for(const automatic of [false,true]){
  const options=Object.freeze({opening,revealMs,automatic}),cues=holidayUnwrapCues(theme,options);
  assert.equal(cues.length,2,theme+' has preparation and release only');
  assert.deepEqual(cues,holidayUnwrapCues(theme,{...options}));
  assert.equal(cues[1].atMs,520,'The release stays on the approved material pop');
  for(const cue of cues){
   assert.ok(Number.isFinite(cue.atMs)&&cue.atMs>=0);assert.ok(cue.length>0&&cue.length<=.25);
   assert.ok(cue.gain>0&&cue.gain<=.08);assert.doesNotMatch(cue.kind,/anticipation|suspense|reward|cash|multiply/);
   assert.ok(cue.atMs+cue.length*1000+11<=revealMs-80,'Full tail plus playback margin clears the prize');
  }
  assert.ok(cues[0].atMs+cues[0].length*1000+15<=cues[1].atMs,'Material contacts do not pile up');
  if(revealMs===1100&&!opening&&!automatic)signatures.push(cues.map(c=>c.kind));
 }
 assert.equal(new Set(signatures.map(x=>JSON.stringify(x))).size,3,'All three materials have distinct voices');
});

test('default Candy, present reskins and invalid themes retain the exact approved unwrap score and buffers',()=>{
 for(const theme of ['candy','peppermint','royale','snowqueen','unknown',null,'<svg onload=alert(1)>'])for(const opening of [false,true]){
  assert.deepEqual(holidayUnwrapCues(theme,{opening,revealMs:1100}),varietyUnwrapCues(opening));
  const old=context(),current=context();
  scheduleVarietyUnwrap(old,{opening,revealMs:1100});scheduleHolidayUnwrap(current,{themeId:theme,opening,revealMs:1100});
  assert.deepEqual(describe(current),describe(old),String(theme));
 }
 const old=context(),{ctx,audio}=player();scheduleVarietyUnwrap(old,{revealMs:1100});audio.unwrap(shot());
 assert.deepEqual(describe(ctx),describe(old),'Omitting themeId retains the original Hunt audio');
});

test('material PCM is deterministic and finite, with clean edges and bounded stream-level energy',()=>{
 const fingerprints=[];
 for(const theme of materials)for(const cue of holidayUnwrapCues(theme))for(const sampleRate of [22050,44100,48000]){
  const data=synthesizeHolidayFoley(Object.freeze({...cue}),sampleRate);
  assert.ok(data instanceof Float32Array);assert.ok(data.length>=sampleRate*.04&&data.length<=Math.ceil(sampleRate*.25));
  assert.deepEqual(data,synthesizeHolidayFoley({...cue},sampleRate));
  let sum=0,energy=0,peak=0;for(const x of data){assert.ok(Number.isFinite(x));sum+=x;energy+=x*x;peak=Math.max(peak,Math.abs(x));}
  const rms=Math.sqrt(energy/data.length),level=cue.gain*VARIETY_MASTER_GAIN;
  assert.equal(data[0],0);assert.equal(data.at(-1),0,'No hard PCM edge can click on completion');
  assert.ok(peak>0&&peak<=1,'Uncompressed PCM does not clip');
  assert.ok(rms>0&&rms<.4,'The texture has finite, restrained RMS');
  assert.ok(peak*level<.055,'The material never needs the limiter to protect stream headroom');
  assert.ok(rms*level<.015,'Full-volume material RMS stays within the stream mix budget');
  assert.ok(Math.abs(sum/data.length)<.02,'No material DC offset');
  const tail=data.slice(-Math.ceil(sampleRate*.008));
  assert.ok(Math.sqrt(tail.reduce((n,x)=>n+x*x,0)/tail.length)<rms*.35,'The last 8ms settle quietly');
  if(sampleRate===48000)fingerprints.push(hash(data));
 }
 assert.equal(new Set(fingerprints).size,6,'Preparation and release are six distinct rendered textures');
});

test('automatic Chain picks use quieter preparation and release without changing the material clock',()=>{
 for(const themeId of materials)for(const opening of [false,true]){
  const manual=holidayUnwrapCues(themeId,{opening,automatic:false}),automatic=holidayUnwrapCues(themeId,{opening,automatic:true});
  assert.equal(automatic.length,manual.length);
  for(let i=0;i<manual.length;i++){
   for(const key of ['kind','atMs','length','seed'])assert.equal(automatic[i][key],manual[i][key],key+' keeps the same material timing/texture');
   near(automatic[i].gain,manual[i].gain*[.7,.85][i]);
  }
  const {ctx,audio}=player();audio.unwrap({...shot('manual'),opening},{themeId});
  audio.unwrap({...shot('automatic'),opening,automatic:true},{themeId});
  const gains=sources(ctx).map(source=>source.connectedTo.gain.calls.find(call=>call[0]==='linear')[1]);
  assert.equal(gains.length,4);near(gains[2],gains[0]*.7);near(gains[3],gains[1]*.85,'Actual flight.automatic reaches the scheduler');
 }
});

test('late joins schedule only current material contacts, keep the quiet gap, and register cleanable shared-bus nodes',()=>{
 for(const theme of materials)for(const revealMs of [880,1100,1280])for(const elapsedMs of [0,250,350,500,560,580,581,800,880,1100,2000]){
  const ctx=context(),destination=ctx.createGain(),tracked=[];
  const entries=scheduleHolidayUnwrap(ctx,{themeId:theme,revealMs,elapsedMs,destination,track:e=>tracked.push(e)});
  assert.deepEqual(entries,tracked);assert.ok(entries.length<=2);assert.equal(sources(ctx).length,entries.length,'No generic suspense layer was added');
  for(const entry of entries){
   assert.equal(entry.source.kind,'buffer');assert.equal(entry.source.connectedTo,entry.envelope);assert.equal(entry.envelope.connectedTo,destination);
   assert.equal(entry.envelope.gain.value,0,'Future voices begin with zero underlying gain');
   assert.ok(entry.at>=ctx.currentTime);assert.ok((entry.end-ctx.currentTime)*1000+elapsedMs+11<=revealMs-80+1e-6);
   near(entry.gainAt(entry.at-.01),0);near(entry.gainAt(entry.end+.01),0);
   assert.ok(entry.gainAt((entry.at+entry.end)/2)>0);assert.deepEqual(entry.nodes,[entry.source,entry.envelope]);
   entry.source.onended();assert.ok(entry.nodes.every(n=>n.disconnected));
  }
  if(elapsedMs>580)assert.equal(entries.length,0,'Expired preparation/release never plays late');
 }
 for(const elapsedMs of [-1,NaN,Infinity]){
  const ctx=context();assert.deepEqual(scheduleHolidayUnwrap(ctx,{themeId:'ornaments',elapsedMs}),[]);assert.equal(sources(ctx).length,0);
 }
});

test('changing the selected skin cannot repeat an active opening; the next pick uses the new material',()=>{
 const {ctx,audio}=player(),flight=shot();
 for(const key of ['prize','pool','totalAfter'])Object.defineProperty(flight,key,{get(){throw Error('Unwrap read hidden reward: '+key);}});
 Object.freeze(flight);audio.unwrap(flight,{themeId:'ornaments'});const original=sources(ctx),firstHash=hash(original[0].buffer.getChannelData(0));
 assert.equal(original.length,2);for(const source of original)assert.equal(source.connectedTo.connectedTo,ctx.nodes[0]);
 audio.unwrap(flight,{themeId:'globes',elapsedMs:100});audio.unwrap({...shot()},{themeId:'stockings'});assert.equal(sources(ctx).length,2);
 audio.unwrap(shot('second'),{themeId:'stockings'});assert.equal(sources(ctx).length,4);
 assert.notEqual(hash(sources(ctx)[2].buffer.getChannelData(0)),firstHash);
 audio.unwrap(shot('expired'),{themeId:'globes',elapsedMs:2000});audio.unwrap(shot('expired'),{themeId:'globes'});assert.equal(sources(ctx).length,4);
 const envelopes=sources(ctx).map(source=>structuredClone(source.connectedTo.gain.calls)),master=ctx.nodes[0];
 audio.setVolume(100);near(master.gain.calls.at(-1)[1],VARIETY_MASTER_GAIN);
 ctx.currentTime+=.015;audio.setVolume(35);near(master.gain.calls.at(-1)[1],.35*VARIETY_MASTER_GAIN);
 assert.ok(master.gain.calls.filter(call=>['set','linear','exp'].includes(call[0])).every(call=>Number.isFinite(call[1])&&call[1]>=0&&call[1]<=VARIETY_MASTER_GAIN));
 for(const call of master.gain.calls.filter(call=>call[0]==='linear'))assert.ok(call[2]>=10.03,'Volume ramps instead of cutting the active material');
 assert.deepEqual(sources(ctx).map(source=>source.connectedTo.gain.calls),envelopes,'35/100 volume changes touch the one shared bus');
});

test('stop, mute, Reset and disposal cancel holiday voices including the no-cancelAndHold fallback',()=>{
 for(const themeId of materials)for(const hold of [false,true])for(const action of ['stop','mute','reset','dispose'])for(const elapsed of [.05,.35,.58,.9]){
  const {ctx,audio}=player({hold}),flight=shot();audio.unwrap(flight,{themeId});const old=sources(ctx);ctx.currentTime+=elapsed;
  if(action==='mute')audio.setVolume(0);else audio[action]();
  for(const source of old){
   near(source.stops.at(-1),ctx.currentTime+.015);const calls=source.connectedTo.gain.calls;
   assert.ok(calls.some(c=>c[0]===(hold?'hold':'cancel')&&c[1]===ctx.currentTime));
   assert.ok(calls.some(c=>c[0]==='linear'&&c[1]===0&&Math.abs(c[2]-ctx.currentTime-.012)<1e-8));
   if(!hold){const held=calls.find(c=>c[0]==='set'&&c[2]===ctx.currentTime);assert.ok(held);assert.ok(held[1]>=0&&held[1]<=.08);}
  }
  const count=sources(ctx).length;audio.setVolume(35);audio.unwrap({...flight},{themeId});assert.equal(sources(ctx).length,count,'An old opening cannot resurrect');
 }
});

test('muted and suspended holiday openings join only their current clock and cannot play after disposal',async()=>{
 const {ctx,audio}=player(),flight=shot();audio.setVolume(0);audio.unwrap(flight,{themeId:'ornaments'});audio.setVolume(35);audio.unwrap(flight,{themeId:'ornaments'});assert.equal(sources(ctx).length,0);
 const paused=context({state:'suspended'});let resume;paused.resume=()=>new Promise(resolve=>{resume=()=>{paused.state='running';resolve();};});
 const late=createHuntAudio({createContext:()=>paused});late.unlock();late.unwrap(flight,{themeId:'globes'});assert.equal(sources(paused).length,0);
 resume();await Promise.resolve();late.unwrap(flight,{themeId:'globes',elapsedMs:500});assert.equal(sources(paused).length,1);
 near(sources(paused)[0].starts[0][0],10.02);late.dispose();const count=paused.nodes.length;
 late.unwrap(shot('after-dispose'),{themeId:'stockings'});late.reset();late.finale();assert.equal(paused.nodes.length,count);
});
