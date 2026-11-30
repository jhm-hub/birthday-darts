import {
 VARIETY_MASTER_GAIN,varietyRevealScore,varietyIntroScore,varietyResetScore,varietyFinaleScore,
 scheduleVarietyScore,scheduleVarietyUnwrap,
} from './gift-variety-audio.js';
import {VARIETY_BONUS_BEATS} from './gift-variety-bonus-timing.js';
import {giftIntroDelay,giftIntroWaveCount,GIFT_INTRO_MS,GIFT_INTRO_POP_MS,GIFT_INTRO_LAND} from './gift-intro-motion.js';
import {CHOICES_DEAL_MS,CHOICES_DEAL_ENTER_MS} from './gift-choices-view.js';

const GROWTH_KINDS=new Set(['row','column','extra']);
const dimension=value=>Number.isInteger(value)&&value>=1&&value<=5?value:null;

// The old pile remains on screen for the entire reveal. Its reward can announce
// growth, but no arriving-box or remote-chain-target sounds belong to that pile.
export function choicesRevealScore(shotOrPrize){
 const prize=shotOrPrize?.prize??shotOrPrize;
 if(!prize)return [];
 const score=varietyRevealScore(shotOrPrize);
 if(GROWTH_KINDS.has(prize.kind))return score.filter(n=>n.beat==='reveal');
 if(prize.kind==='chain')return [
  {...score[0],beat:'source'},
  {...score[1],atMs:VARIETY_BONUS_BEATS.chain.burstEcho,lengthMs:110,gain:.026,holdMs:6,beat:'confirm'}
 ];
 return score;
}

// Tiny contacts accompany an actually enlarged fresh pile. Ordinary replacement
// piles (including automatic Chain children) stay quiet. The contacts use the
// exact welcome-wave compression shown by choicesPilePresentation.
export function choicesDealScore(deal){
 const flight=deal?.previousFlight;
 if(!flight||!GROWTH_KINDS.has(flight.prize?.kind))return [];
 const old=flight.beforeRound??deal.previousRound;
 const fromRows=dimension(flight.rowsBefore??old?.rows),fromCols=dimension(flight.colsBefore??old?.cols);
 const rows=dimension(flight.rowsAfter),cols=dimension(flight.colsAfter);
 if(!fromRows||!fromCols||!rows||!cols||rows<fromRows||cols<fromCols||rows===fromRows&&cols===fromCols)return [];
 const count=giftIntroWaveCount(rows,cols),scale=(CHOICES_DEAL_MS-CHOICES_DEAL_ENTER_MS)/GIFT_INTRO_MS;
 const first=CHOICES_DEAL_ENTER_MS+GIFT_INTRO_POP_MS*GIFT_INTRO_LAND*scale;
 const last=CHOICES_DEAL_ENTER_MS+(giftIntroDelay(count-1,count)+GIFT_INTRO_POP_MS*GIFT_INTRO_LAND)*scale;
 const row=flight.prize.kind==='row';
 return [
  {atMs:first,frequency:row?880:990,lengthMs:70,gain:.012,voice:'wood',beat:'deal-first'},
  ...(last>first?[{atMs:last,frequency:row?1175:1320,lengthMs:90,gain:.013,voice:'metal',beat:'deal-last'}]:[])
 ];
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
  if(begin('intro',round,elapsedMs))play(varietyIntroScore(),elapsedMs);
 }
 function unwrap(flight,{elapsedMs=0}={}){
  if(!begin('unwrap',flight,elapsedMs)||!volume)return;
  const revealMs=Number.isFinite(flight.startAt)&&Number.isFinite(flight.revealAt)?flight.revealAt-flight.startAt:1000;
  scheduleVarietyUnwrap(context,{elapsedMs,destination:master,track,opening:!!flight.opening,revealMs});
 }
 function deal(event,{elapsedMs=0}={}){
  if(!event?.previousFlight||!Number.isFinite(event.at))return;
  const id=String(event.previousFlight.id??event.previousRound?.id??'')+':'+event.at;
  if(!begin('deal',event,elapsedMs,id))return;
  if(elapsedMs>=CHOICES_DEAL_MS)return;
  play(choicesDealScore(event),elapsedMs);
 }
 return {unlock,reveal,intro,unwrap,deal,stop,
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
