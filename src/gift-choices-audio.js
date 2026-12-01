import {
 VARIETY_MASTER_GAIN,varietyRevealScore,varietyIntroScore,varietyResetScore,varietyFinaleScore,
 scheduleVarietyScore,scheduleVarietyUnwrap,
} from './gift-variety-audio.js';
import {varietyExpansionContactTimes} from './gift-variety-board-motion.js';
import {giftIntroDelay,giftIntroWaveCount,GIFT_INTRO_POP_MS,GIFT_INTRO_LAND} from './gift-intro-motion.js';

// Use real same-board arrival and Chain contacts. Capacity/Encore growth has
// its own later clock, after the selected prize has reached the running total.
export function choicesRevealScore(shotOrPrize){
 const prize=shotOrPrize?.prize??shotOrPrize;
 if(!prize)return [];
 let score=varietyRevealScore(shotOrPrize);
 if(['row','column','extra'].includes(prize.kind)){
  score=score.filter(note=>!note.beat.startsWith('arrival-'));
  const contacts=varietyExpansionContactTimes(shotOrPrize,{maxDimension:6});
  if(contacts){
   score.push({atMs:contacts.first,frequency:prize.kind==='row'?880:990,lengthMs:95,gain:.024,voice:'wood',beat:'arrival-first'});
   if(contacts.last>contacts.first)score.push({atMs:contacts.last,frequency:prize.kind==='row'?1175:1320,lengthMs:140,gain:.026,voice:'metal',beat:'arrival-last'});
  }
 }
 if(Number.isFinite(shotOrPrize?.encoreAt))score=score.filter(note=>!note.beat.startsWith('arrival-'));
 if(prize.kind==='chain'){
  const count=Number(prize.granted??shotOrPrize?.chainGranted??2);
  score=score.filter(note=>note.beat==='start'||note.beat==='first'&&count>=1||note.beat==='second'&&count>=2);
 }
 return score;
}

export function choicesEncoreScore(shot){
 if(!Number.isFinite(shot?.encoreAt))return [];
 const contacts=varietyExpansionContactTimes(shot,{maxDimension:6});
 const score=[{atMs:0,frequency:660,lengthMs:110,gain:.023,voice:'relay',beat:'encore'}];
 if(contacts){
  score.push({atMs:contacts.first,frequency:880,lengthMs:75,gain:.014,voice:'wood',beat:'edge-first'});
  if(contacts.last>contacts.first)score.push({atMs:contacts.last,frequency:1175,lengthMs:100,gain:.016,voice:'metal',beat:'edge-last'});
 }
 return score;
}

export function choicesIntroScore(round){
 const score=varietyIntroScore(),count=giftIntroWaveCount(round?.rows??5,round?.cols??5);
 return score.map(note=>note.beat==='welcome-last'?{...note,atMs:Math.round(giftIntroDelay(count-1,count)+GIFT_INTRO_POP_MS*GIFT_INTRO_LAND)}:note);
}

// Private Choice Lab bus. It reuses the approved instruments, never the other
// prototype's player or settings. Every scheduled sound uses this one registry.
export function createChoicesAudio({createContext=()=>{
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
   if(entry.stopping)continue;entry.stopping=true;
   const gain=entry.envelope.gain;
   if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now);
   else{gain.cancelScheduledValues(now);gain.setValueAtTime(entry.gainAt(now),now);}
   gain.linearRampToValueAtTime(0,now+.012);
   try{entry.source.stop(now+.015);}catch{}
  }
 }
 function consume(kind,event,explicitId){
  const id=explicitId??event.id;
  if(id!=null){
   const key=kind+':'+id;if(seen.has(key))return false;seen.add(key);
   if(seen.size>512)seen.delete(seen.values().next().value);
  }else{
   let kinds=seenObjects.get(event);if(!kinds){kinds=new Set();seenObjects.set(event,kinds);}
   if(kinds.has(kind))return false;kinds.add(kind);
  }
  return true;
 }
 function begin(kind,event,elapsedMs,explicitId){
  if(disposed||!event||!Number.isFinite(elapsedMs)||elapsedMs<0)return false;
  // Resume can complete after the gesture; the next heartbeat joins its clock.
  // Muted events are consumed so unmuting cannot resurrect a pending sound.
  if(volume&&(!context||context.state!=='running'))return false;
  return consume(kind,event,explicitId);
 }
 function reveal(shot,{elapsedMs=0}={}){
  if(!shot?.prize||!begin('reveal',shot,elapsedMs))return;
  play(choicesRevealScore(shot),elapsedMs);
 }
 function intro(round,{elapsedMs=0}={}){
  if(begin('intro',round,elapsedMs))play(choicesIntroScore(round),elapsedMs);
 }
 function unwrap(flight,{elapsedMs=0}={}){
  if(!begin('unwrap',flight,elapsedMs)||!volume)return;
  const revealMs=Number.isFinite(flight.startAt)&&Number.isFinite(flight.revealAt)?flight.revealAt-flight.startAt:1000;
  scheduleVarietyUnwrap(context,{elapsedMs,destination:master,track,opening:!!flight.opening,revealMs});
 }
 function encore(shot,{elapsedMs=0}={}){
  if(!Number.isFinite(shot?.encoreAt)||!begin('encore',shot,elapsedMs))return;
  play(choicesEncoreScore(shot),elapsedMs);
 }
 return {unlock,reveal,intro,unwrap,encore,stop,
  setVolume(value){
   if(disposed)return;
   const next=Math.max(0,Math.min(1,Number(value)/100||0));if(next===volume)return;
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
  dispose(){if(disposed)return;stop();disposed=true;if(context&&context.state!=='closed')void context.close().catch(()=>{});}
 };
}
