import {VARIETY_BONUS_BEATS,varietyBonusKind} from './gift-variety-bonus-timing.js';
import {giftUnwrapCues,synthesizeGiftFoley} from './gift-unwrap-audio.js';
import {VARIETY_INTRO_CONTACTS,varietyExpansionContactTimes} from './gift-variety-board-motion.js';
import {VARIETY_CASH_BANK_MS,VARIETY_MULTIPLIER_BANK_MS} from './gift-variety-presentation.js';

export const VARIETY_MASTER_GAIN=.65;
// The UI advances every 40 ms; allow one ordinary tick plus a little jitter.
// This remains shorter than the gap between any two reward contacts.
export const VARIETY_AUDIO_LATE_TOLERANCE_MS=60;
const RELEASE_SECONDS=.012;
const note=(atMs,frequency,lengthMs,gain,voice='triangle',beat='reward',extra={})=>
 ({atMs,frequency,lengthMs,gain,voice,beat,...extra});

// Partial levels are deliberately small: these are short material sounds, not
// stacked reward melodies. Each partial shares its contact and cancellable bus.
const voices={
 sine:[[1,1,1,'sine']],triangle:[[1,1,1,'triangle']],
 charge:[[1,1,1,'triangle'],[2.03,.12,.55,'sine']],
 metal:[[1,1,1,'sine'],[2.71,.17,.36,'sine'],[4.08,.035,.19,'sine']],
 relay:[[1,1,1,'triangle'],[3.43,.15,.42,'sine']],
 wood:[[1,1,1,'sine'],[2.69,.18,.4,'sine'],[5.17,.03,.2,'sine']],
 jewel:[[1,1,1,'triangle'],[2,.16,.5,'sine'],[3,.045,.28,'sine'],[.5,.18,.8,'sine']],
 link:[[1,1,1,'triangle'],[2.41,.15,.38,'sine'],[.5,.14,.7,'sine']],
 anticipation:[[1,1,1,'sine'],[2.013,.12,.55,'sine']]
};

// Pure score data is also used by OfflineAudioContext QA. Times are milliseconds
// from the visible reveal, including the delayed coal contact.
export function varietyRevealScore(shotOrPrize){
 const prize=shotOrPrize?.prize??shotOrPrize;
 if(!prize)return [];
 const kind=varietyBonusKind({prize}),b=VARIETY_BONUS_BEATS[kind];
 if(kind==='double')return [
  note(b.charge,440,170,.03,'charge','charge',{endFrequency:880}),
  note(b.latch,1400,180,.038,'metal','latch')
 ];
 if(kind==='chain')return [
  note(b.impact,440,130,.035,'link','start',{holdMs:10}),
  note(b.first,980,140,.039,'metal','first',{holdMs:8}),
  note(b.second,1320,180,.04,'metal','second',{holdMs:8})
 ];
 if(kind==='coal')return [
  note(b.impact,220,105,.034,'wood','impact',{endFrequency:185}),
  note(b.bounce,290,58,.012,'wood','bounce')
 ];
 // A doubled award replaces the ordinary cash pair; an automatic chain child
 // with an ordinary cash prize uses the unchanged cash cue below.
 if(kind==='boostedCash')return [
  note(b.first,1175,100,.035,'metal','first'),
  note(b.second,1568,140,.036,'metal','second'),
  note(VARIETY_CASH_BANK_MS,1568,105,.018,'metal','bank')
 ];
 if(prize.kind==='multiply')return [
  note(VARIETY_BONUS_BEATS.multiply.impact,784,210,.045,'jewel','impact',{holdMs:18}),
  note(VARIETY_MULTIPLIER_BANK_MS,1568,190,.038,'jewel','bank',{holdMs:10})
 ];
 if(['extra','row','column'].includes(prize.kind)){
  const contacts=varietyExpansionContactTimes(shotOrPrize?.prize?shotOrPrize:null);
  const score=[note(180,660,100,.034,'triangle','reveal')];
  if(contacts){
   score.push(note(contacts.first,prize.kind==='row'?880:990,95,.024,'wood','arrival-first'));
   if(contacts.last>contacts.first)score.push(note(contacts.last,prize.kind==='row'?1175:1320,140,.026,'metal','arrival-last'));
  }
  return score;
 }
 return [note(150,1175,110,.045,'sine','reveal'),note(VARIETY_CASH_BANK_MS,1568,150,.04,'sine','bank')];
}

export function varietyIntroScore(){return [
 note(VARIETY_INTRO_CONTACTS.first,660,90,.022,'wood','welcome-first'),
 note(VARIETY_INTRO_CONTACTS.last,990,120,.021,'metal','welcome-last')
];}
export function varietyResetScore(){return [note(0,784,120,.025,'sine'),note(120,587,180,.02,'sine')];}
export function varietyFinaleScore(){return [note(0,784,180,.04),note(150,988,180,.04),note(300,1175,250,.045),note(300,1568,240,.025,'sine')];}

// Conservative raw peak bound, before the stream master or compressor. Useful
// for checking custom scores without relying on compressor gain reduction.
export function varietyScorePeakBound(score){
 return score.reduce((sum,n)=>sum+n.gain*(voices[n.voice]??voices.sine).reduce((s,p)=>s+p[1],0),0);
}

// Works with AudioContext and OfflineAudioContext. `start` is the context's
// current playback time, not the old reveal time; elapsedMs joins its clock.
// The returned voices expose cleanup/cancellation data for the live player.
export function scheduleVarietyScore(ctx,score,{start=ctx.currentTime,elapsedMs=0,destination=ctx.destination,track=()=>{}}={}){
 const scheduled=[];
 if(!Number.isFinite(elapsedMs)||elapsedMs<0)return scheduled;
 for(const n of score){
  const delayMs=n.atMs-elapsedMs;
  if(delayMs < -VARIETY_AUDIO_LATE_TOLERANCE_MS)continue;
  const at=start+Math.max(0,delayMs)/1000;
  for(const [ratio,level,decay,type]of voices[n.voice]??voices.sine){
   const source=ctx.createOscillator(),envelope=ctx.createGain();
   const length=Math.max(.018,n.lengthMs*decay/1000),attack=Math.min((n.attackMs??6)/1000,length*(n.attackMs==null?.18:.4));
   const hold=Math.min(Math.max(0,(n.holdMs??0)*decay/1000),length-attack-.006);
   const gain=n.gain*level,floor=Math.min(.0001,gain*.01),end=at+length;
   source.type=type;source.frequency.setValueAtTime(n.frequency*ratio,at);
   if(n.endFrequency)source.frequency.exponentialRampToValueAtTime(n.endFrequency*ratio,at+length*.8);
   // GainNode defaults to 1. Set its underlying value to zero as well as the
   // future automation so cancelAndHold before this contact cannot expose 1.
   envelope.gain.value=0;envelope.gain.setValueAtTime(0,at);
   envelope.gain.linearRampToValueAtTime(gain,at+attack);
   if(hold>0)envelope.gain.setValueAtTime(gain,at+attack+hold);
   envelope.gain.exponentialRampToValueAtTime(floor,end);
   envelope.gain.linearRampToValueAtTime(0,end+RELEASE_SECONDS);
   source.connect(envelope).connect(destination);
   const entry={source,envelope,nodes:[source,envelope],at,end:end+RELEASE_SECONDS,beat:n.beat,
    gainAt(time){
     if(time<=at||time>=end+RELEASE_SECONDS)return 0;
     if(time<at+attack)return gain*(time-at)/attack;
     if(time<at+attack+hold)return gain;
     if(time<end)return gain*(floor/gain)**((time-at-attack-hold)/(length-attack-hold));
     return floor*(1-(time-end)/RELEASE_SECONDS);
    }};
   source.onended=()=>entry.nodes.forEach(node=>node.disconnect());
   track(entry);scheduled.push(entry);
   source.start(at);source.stop(end+RELEASE_SECONDS+.003);
  }
 }
 return scheduled;
}

export function varietyUnwrapCues(opening=false){
 return giftUnwrapCues(true,opening).map((cue,index)=>({
  id:cue.id,kind:cue.kind,atMs:cue.at*1000,length:cue.length,gain:[.06,.05,.04,.05][index],seed:cue.seed
 }));
}

// One outcome-independent breath in the longer opening, not a rolling bed.
// Old stored clocks stay unchanged. A late join shortens or skips this accent
// so its complete tail, including the compressor's lookahead, clears reveal.
export function varietySuspenseScore(revealMs=1000,elapsedMs=0){
 if(!Number.isFinite(revealMs)||revealMs<=1000||!Number.isFinite(elapsedMs)||elapsedMs<0)return [];
 const atMs=850;
 if(elapsedMs>atMs+VARIETY_AUDIO_LATE_TOLERANCE_MS)return [];
 const lengthMs=Math.min(190,revealMs-Math.max(atMs,elapsedMs)-80-12-8);
 if(lengthMs<70)return [];
 return [note(atMs,330,lengthMs,.014,'anticipation','suspense',{endFrequency:440,attackMs:35})];
}

const foleyBuffers=new WeakMap();
// Reuse the deterministic paper/air-pocket PCM, but give each source a zeroed,
// cancellable envelope: a Reset before a future rustle must stay silent.
export function scheduleVarietyUnwrap(ctx,{start=ctx.currentTime,elapsedMs=0,destination=ctx.destination,track=()=>{},opening=false,revealMs=1000}={}){
 const scheduled=[];
 if(!Number.isFinite(elapsedMs)||elapsedMs<0)return scheduled;
 let cache=foleyBuffers.get(ctx);if(!cache){cache=new Map();foleyBuffers.set(ctx,cache);}
 for(const cue of varietyUnwrapCues(opening)){
  const delayMs=cue.atMs-elapsedMs;if(delayMs < -VARIETY_AUDIO_LATE_TOLERANCE_MS)continue;
  let buffer=cache.get(cue.id);
  if(!buffer){const data=synthesizeGiftFoley(cue,ctx.sampleRate);buffer=ctx.createBuffer(1,data.length,ctx.sampleRate);buffer.getChannelData(0).set(data);cache.set(cue.id,buffer);}
  const at=start+Math.max(0,delayMs)/1000,end=at+cue.length,attack=.004;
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
  source.onended=()=>entry.nodes.forEach(node=>node.disconnect());track(entry);scheduled.push(entry);
  source.start(at);source.stop(end+.003);
 }
 scheduled.push(...scheduleVarietyScore(ctx,varietySuspenseScore(revealMs,elapsedMs),{start,elapsedMs,destination,track}));
 return scheduled;
}

// A small, isolated sound bus for the gameplay prototype. No live-game settings.
export function createVarietyAudio({createContext=()=>{
 const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
 return Audio?new Audio():null;
}}={}){
 let context=null,master=null,volume=.35,disposed=false,masterFrom=volume*VARIETY_MASTER_GAIN,masterStart=0;
 const active=new Set(),seen=new Set(),seenObjects=new WeakMap();
 function unlock(){
  if(disposed)return;
  try{
   if(!context){
    context=createContext();if(!context)return;
    master=context.createGain();master.gain.setValueAtTime(volume*VARIETY_MASTER_GAIN,context.currentTime);
    masterFrom=volume*VARIETY_MASTER_GAIN;masterStart=context.currentTime-.03;
    const limit=context.createDynamicsCompressor();limit.threshold.value=-18;limit.ratio.value=5;
    master.connect(limit).connect(context.destination);
   }
   if(context.state==='suspended')void context.resume().catch(()=>{});
  }catch{}
 }
 function track(entry){
  active.add(entry);
  entry.source.onended=()=>{for(const node of entry.nodes)node.disconnect();active.delete(entry);};
 }
 function play(score,elapsedMs=0){
  if(disposed||!context||context.state!=='running'||!volume)return;
  scheduleVarietyScore(context,score,{elapsedMs,destination:master,track});
 }
 function stop(){
  if(!context)return;
  const now=context.currentTime;
  for(const entry of active){
   if(entry.stopping)continue;
   entry.stopping=true;
   const gain=entry.envelope.gain;
   if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now);
   else{gain.cancelScheduledValues(now);gain.setValueAtTime(entry.gainAt(now),now);}
   gain.linearRampToValueAtTime(0,now+RELEASE_SECONDS);
   try{entry.source.stop(now+RELEASE_SECONDS+.003);}catch{}
  }
 }
 function consume(kind,event){
  // A consumed event stays consumed through mute, reset and stale heartbeats.
  // Unwrap and reward share a flight ID but have separate event identities.
  if(event.id!=null){
   const key=kind+':'+event.id;
   if(seen.has(key))return false;seen.add(key);
   if(seen.size>512)seen.delete(seen.values().next().value);
  }else{
   let kinds=seenObjects.get(event);if(!kinds){kinds=new Set();seenObjects.set(event,kinds);}
   if(kinds.has(kind))return false;kinds.add(kind);
  }
  return true;
 }
 function reveal(shot,{elapsedMs=0}={}){
  if(disposed||!shot?.prize||elapsedMs<0||!consume('reveal',shot))return;
  play(varietyRevealScore(shot),elapsedMs);
 }
 function intro(round,{elapsedMs=0}={}){
  if(disposed||!round||elapsedMs<0)return;
  if(volume&&(!context||context.state!=='running'))return;
  if(!consume('intro',round))return;
  play(varietyIntroScore(),elapsedMs);
 }
 function unwrap(flight,{elapsedMs=0}={}){
  if(disposed||!flight||elapsedMs<0)return;
  if(volume&&(!context||context.state!=='running'))return;
  if(!consume('unwrap',flight))return;
  if(!context||context.state!=='running'||!volume)return;
  const revealMs=Number.isFinite(flight.startAt)&&Number.isFinite(flight.revealAt)?flight.revealAt-flight.startAt:1000;
  scheduleVarietyUnwrap(context,{elapsedMs,destination:master,track,opening:!!flight.opening,revealMs});
 }
 return {unlock,reveal,intro,unwrap,stop,
  setVolume(value){
   if(disposed)return;
   const next=Math.max(0,Math.min(1,Number(value)/100||0));
   if(next===volume)return;
   if(master){
    const now=context.currentTime,progress=Math.max(0,Math.min(1,(now-masterStart)/.03));
    const held=masterFrom+(volume*VARIETY_MASTER_GAIN-masterFrom)*progress;
    master.gain.cancelScheduledValues(now);master.gain.setValueAtTime(held,now);
    master.gain.linearRampToValueAtTime(next*VARIETY_MASTER_GAIN,now+.03);
    masterFrom=held;masterStart=now;
   }
   volume=next;if(!volume)stop();
  },
  reset(){if(disposed)return;stop();play(varietyResetScore());},
  finale(){play(varietyFinaleScore());},
  dispose(){
   if(disposed)return;stop();disposed=true;
   if(context&&context.state!=='closed')void context.close().catch(()=>{});
  }
 };
}
