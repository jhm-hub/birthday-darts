import {VARIETY_BONUS_BEATS,varietyBonusKind} from './gift-variety-bonus-timing.js';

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
 wood:[[1,1,1,'sine'],[2.69,.18,.4,'sine'],[5.17,.03,.2,'sine']]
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
  note(b.start,270,48,.018,'relay','start'),
  note(b.first,980,80,.034,'metal','first'),
  note(b.second,1320,110,.032,'metal','second')
 ];
 if(kind==='coal')return [
  note(b.impact,220,105,.034,'wood','impact',{endFrequency:185}),
  note(b.bounce,290,58,.012,'wood','bounce')
 ];
 // A doubled award replaces the ordinary cash pair; an automatic chain child
 // with an ordinary cash prize uses the unchanged cash cue below.
 if(kind==='boostedCash')return [
  note(b.first,1175,100,.035,'metal','first'),
  note(b.second,1568,140,.036,'metal','second')
 ];
 if(prize.kind==='multiply')return [note(0,784,150,.055),note(190,1568,200,.04)];
 if(['extra','row','column'].includes(prize.kind))return [note(0,660,110,.04),note(160,990,180,.05)];
 return [note(0,1175,110,.045,'sine'),note(140,1568,150,.04,'sine')];
}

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
   const length=Math.max(.018,n.lengthMs*decay/1000),attack=Math.min(.006,length*.18);
   const gain=n.gain*level,floor=Math.min(.0001,gain*.01),end=at+length;
   source.type=type;source.frequency.setValueAtTime(n.frequency*ratio,at);
   if(n.endFrequency)source.frequency.exponentialRampToValueAtTime(n.endFrequency*ratio,at+length*.8);
   // GainNode defaults to 1. Set its underlying value to zero as well as the
   // future automation so cancelAndHold before this contact cannot expose 1.
   envelope.gain.value=0;envelope.gain.setValueAtTime(0,at);
   envelope.gain.linearRampToValueAtTime(gain,at+attack);
   envelope.gain.exponentialRampToValueAtTime(floor,end);
   envelope.gain.linearRampToValueAtTime(0,end+RELEASE_SECONDS);
   source.connect(envelope).connect(destination);
   const entry={source,envelope,nodes:[source,envelope],at,end:end+RELEASE_SECONDS,beat:n.beat,
    gainAt(time){
     if(time<=at||time>=end+RELEASE_SECONDS)return 0;
     if(time<at+attack)return gain*(time-at)/attack;
     if(time<end)return gain*(floor/gain)**((time-at-attack)/(length-attack));
     return floor*(1-(time-end)/RELEASE_SECONDS);
    }};
   source.onended=()=>entry.nodes.forEach(node=>node.disconnect());
   track(entry);scheduled.push(entry);
   source.start(at);source.stop(end+RELEASE_SECONDS+.003);
  }
 }
 return scheduled;
}

// A small, isolated sound bus for the gameplay prototype. No live-game settings.
export function createVarietyAudio({createContext=()=>{
 const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
 return Audio?new Audio():null;
}}={}){
 let context=null,master=null,volume=.35,disposed=false,masterFrom=volume*VARIETY_MASTER_GAIN,masterStart=0;
 const active=new Set(),seen=new Set(),seenObjects=new WeakSet();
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
 function reveal(shot,{elapsedMs=0}={}){
  if(disposed||!shot?.prize||elapsedMs<0)return;
  // A consumed event stays consumed through mute, reset and stale heartbeats.
  // IDs include the round in the engine; object identity covers test/demo shots.
  if(shot.id!=null){
   if(seen.has(shot.id))return;seen.add(shot.id);
   if(seen.size>512)seen.delete(seen.values().next().value);
  }else{if(seenObjects.has(shot))return;seenObjects.add(shot);}
  play(varietyRevealScore(shot),elapsedMs);
 }
 return {unlock,reveal,stop,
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
