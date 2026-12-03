import {holidayTheme} from './gift-hunt-holiday-art.js';
import {CANDY_LID_POP_MS} from './gift-unwrap-motion.js';
import {synthesizeGiftFoley} from './gift-unwrap-audio.js';
import {varietyUnwrapCues,scheduleVarietyUnwrap,VARIETY_AUDIO_LATE_TOLERANCE_MS} from './gift-variety-audio.js';

// Two material contacts replace the complete generic unwrap/suspense score.
// These levels are before the existing .65 stream master and volume slider.
// The quiet budget includes the compressor lookahead and source-stop margin.
const QUIET_MS=80,LOOKAHEAD_MS=8,STOP_MARGIN_MS=3,RELEASE_SECONDS=.012,MIN_LENGTH_MS=40;
const materialCues={
 ornament:[
  {id:'holiday-ornament-clasp-v1',kind:'ornament-clasp',atMs:320,firstAtMs:340,length:.145,gain:.032,seed:271},
  {id:'holiday-ornament-release-v1',kind:'ornament-release',atMs:520,length:.2,gain:.042,seed:353}
 ],
 stocking:[
  {id:'holiday-stocking-pull-v1',kind:'stocking-pull',atMs:210,firstAtMs:250,length:.21,gain:.042,seed:431},
  {id:'holiday-stocking-puff-v1',kind:'stocking-puff',atMs:520,length:.17,gain:.041,seed:547}
 ],
 globe:[
  {id:'holiday-globe-snow-v1',kind:'globe-snow',atMs:220,firstAtMs:260,length:.2,gain:.038,seed:659},
  {id:'holiday-globe-catch-v1',kind:'globe-catch',atMs:520,length:.18,gain:.039,seed:761}
 ]
};
const deadline=revealMs=>revealMs-QUIET_MS-LOOKAHEAD_MS-STOP_MARGIN_MS;

/** Outcome-independent cue data. Gift skins keep the exact original score;
 * automatic object openings use the same contacts with a quieter preparation.
 */
export function holidayUnwrapCues(themeId,{opening=false,revealMs=1000,automatic=false}={}){
 const object=holidayTheme(themeId).object;
 if(object==='gift')return varietyUnwrapCues(opening);
 if(!Number.isFinite(revealMs)||revealMs<=0)return [];
 const releaseAt=Math.min(CANDY_LID_POP_MS,revealMs*.7),scale=releaseAt/CANDY_LID_POP_MS;
 return materialCues[object].flatMap((cue,index)=>{
  const atMs=index===1?releaseAt:(opening?cue.firstAtMs:cue.atMs)*scale;
  const endLimit=Math.min(deadline(revealMs),index===0?releaseAt-35:Infinity);
  const length=Math.min(cue.length,(endLimit-atMs)/1000);
  if(length*1000<MIN_LENGTH_MS)return [];
  return [{id:cue.id,kind:cue.kind,atMs,length,gain:cue.gain*(automatic?(index===0?.7:.85):1),seed:cue.seed}];
 });
}

/** Deterministic mono material PCM, with no recordings, melodies or live RNG.
 * Inharmonic short modes suggest ceramic/glass; cloth and snow use differently
 * filtered grains. Every transient has rounded, exactly zero-ended edges.
 */
export function synthesizeHolidayFoley(cue,sampleRate){
 if(cue?.kind==='ribbon'||cue?.kind==='pop')return synthesizeGiftFoley(cue,sampleRate);
 if(!Number.isFinite(sampleRate)||sampleRate<8000||sampleRate>192000)throw RangeError('A supported finite audio sample rate is required.');
 if(!cue||!Object.values(materialCues).flat().some(item=>item.kind===cue.kind)||!Number.isFinite(cue.length)||cue.length<=0||cue.length>.35)throw RangeError('A bounded holiday material cue is required.');
 const count=Math.max(2,Math.ceil(cue.length*sampleRate)),length=count/sampleRate,data=new Float32Array(count);
 let seed=Number.isFinite(cue.seed)?cue.seed|0:1;if(!seed)seed=1;
 let fast=0,mid=0,bass=0;
 const fastRate=1-Math.exp(-2*Math.PI*4400/sampleRate),midRate=1-Math.exp(-2*Math.PI*1250/sampleRate),bassRate=1-Math.exp(-2*Math.PI*170/sampleRate);
 for(let i=0;i<count;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const noise=(seed>>>0)/2147483648-1,t=i/sampleRate,u=i/(count-1);
  fast+=fastRate*(noise-fast);mid+=midRate*(noise-mid);bass+=bassRate*(noise-bass);
  const fine=fast-mid,wool=mid-bass;
  const attack=cue.kind==='stocking-pull'||cue.kind==='globe-snow'?.018:.005;
  const edge=Math.sin(Math.PI/2*Math.min(1,t/attack))**2*Math.sin(Math.PI/2*Math.min(1,(length-t)/.03))**2;
  let signal=0;
  if(cue.kind==='ornament-clasp'){
   // One small weighted clasp contact, with a short dry metal overtone.
   signal=.23*Math.sin(2*Math.PI*245*t)*Math.exp(-48*t)
    +.17*Math.sin(2*Math.PI*1723*t)*Math.exp(-57*t)
    +.055*Math.sin(2*Math.PI*2879*t)*Math.exp(-80*t)+.12*fine*Math.exp(-72*t);
  }else if(cue.kind==='ornament-release'){
   // Rounded hollow shell, not an explosion or a sustained musical bell.
   const phase=2*Math.PI*(205*t+175*(1-Math.exp(-26*t))/26);
   signal=.46*Math.sin(phase)*Math.exp(-21*t)
    +.145*Math.sin(phase*2.13)*Math.exp(-35*t)
    +.065*Math.sin(phase*3.62)*Math.exp(-50*t)+.15*wool*Math.exp(-42*t);
  }else if(cue.kind==='stocking-pull'){
   const folds=.76+.17*Math.sin(2*Math.PI*31*t)+.07*Math.sin(2*Math.PI*67*t);
   signal=Math.sin(Math.PI*u)**1.2*folds*(.92*wool+.12*bass);
  }else if(cue.kind==='stocking-puff'){
   const phase=2*Math.PI*(62*t+125*(1-Math.exp(-32*t))/32);
   signal=(.36*Math.sin(phase)+.72*wool+.12*bass)*Math.exp(-28*t);
  }else if(cue.kind==='globe-snow'){
   // A contained granular sweep: faster grains than cloth, no extra pitch bed.
   const grains=.45+.35*Math.sin(2*Math.PI*41*t+.4)**2+.2*Math.sin(2*Math.PI*97*t)**2;
   signal=.78*fine*grains*Math.sin(Math.PI*u)**.9;
  }else if(cue.kind==='globe-catch'){
   // Inharmonic glass catch decays well before the reveal, without a melody.
   signal=.49*Math.sin(2*Math.PI*1453*t)*Math.exp(-34*t)
    +.18*Math.sin(2*Math.PI*2377*t)*Math.exp(-48*t)
    +.055*Math.sin(2*Math.PI*3987*t)*Math.exp(-70*t)+.11*fine*Math.exp(-85*t);
  }
  data[i]=edge*signal;
 }
 data[0]=0;data[count-1]=0;
 return data;
}

const buffers=new WeakMap();
/** Schedule only future or just-late contacts on the existing private bus.
 * Late joins shorten/skip a cue instead of piling a finished preparation onto
 * the release. All nodes are tracked and gain starts at zero for safe cancel.
 */
export function scheduleHolidayUnwrap(ctx,{themeId,start=ctx.currentTime,elapsedMs=0,destination=ctx.destination,track=()=>{},opening=false,revealMs=1000,automatic=false}={}){
 if(holidayTheme(themeId).object==='gift')return scheduleVarietyUnwrap(ctx,{start,elapsedMs,destination,track,opening,revealMs});
 const scheduled=[];
 if(!Number.isFinite(elapsedMs)||elapsedMs<0||!Number.isFinite(start)||!Number.isFinite(revealMs)||revealMs<=0)return scheduled;
 const score=holidayUnwrapCues(themeId,{opening,revealMs,automatic});
 let cache=buffers.get(ctx);if(!cache){cache=new Map();buffers.set(ctx,cache);}
 for(let i=0;i<score.length;i++){
  const original=score[i],delayMs=original.atMs-elapsedMs;
  if(delayMs < -VARIETY_AUDIO_LATE_TOLERANCE_MS)continue;
  const cueStart=Math.max(original.atMs,elapsedMs);
  const endLimit=Math.min(deadline(revealMs),score[i+1]?score[i+1].atMs-35:Infinity);
  const length=Math.min(original.length,(endLimit-cueStart)/1000);
  if(length*1000<MIN_LENGTH_MS)continue;
  const cue={...original,length},count=Math.max(2,Math.ceil(length*ctx.sampleRate));
  const key=[cue.id,cue.kind,cue.seed,ctx.sampleRate,count].join(':');
  let buffer=cache.get(key);
  if(!buffer){
   const data=synthesizeHolidayFoley(cue,ctx.sampleRate);
   buffer=ctx.createBuffer(1,data.length,ctx.sampleRate);buffer.getChannelData(0).set(data);cache.set(key,buffer);
   // Historical short clocks/late joins cannot grow a tab's buffer cache forever.
   if(cache.size>64)cache.delete(cache.keys().next().value);
  }
  const at=start+Math.max(0,delayMs)/1000,end=at+length,attack=Math.min(.004,length*.15);
  const source=ctx.createBufferSource(),envelope=ctx.createGain();source.buffer=buffer;
  envelope.gain.value=0;envelope.gain.setValueAtTime(0,at);
  envelope.gain.linearRampToValueAtTime(cue.gain,at+attack);
  envelope.gain.setValueAtTime(cue.gain,end-RELEASE_SECONDS);
  envelope.gain.linearRampToValueAtTime(0,end);
  source.connect(envelope).connect(destination);
  const entry={source,envelope,nodes:[source,envelope],at,end,beat:cue.id,
   gainAt(time){
    if(time<=at||time>=end)return 0;
    if(time<at+attack)return cue.gain*(time-at)/attack;
    if(time>end-RELEASE_SECONDS)return cue.gain*(end-time)/RELEASE_SECONDS;
    return cue.gain;
   }};
  source.onended=()=>entry.nodes.forEach(node=>node.disconnect());
  track(entry);scheduled.push(entry);source.start(at);source.stop(end+STOP_MARGIN_MS/1000);
 }
 return scheduled;
}
