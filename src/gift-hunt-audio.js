import {
 VARIETY_MASTER_GAIN,varietyRevealScore,varietyIntroScore,varietyResetScore,varietyFinaleScore,
 scheduleVarietyScore,
} from './gift-variety-audio.js';
import {scheduleHolidayUnwrap} from './gift-hunt-holiday-audio.js';
import {varietyExpansionContactTimes} from './gift-variety-board-motion.js';
import {giftIntroDelay,giftIntroWaveCount,GIFT_INTRO_POP_MS,GIFT_INTRO_LAND} from './gift-intro-motion.js';
import {huntBonusCue} from './gift-hunt-bonus-cues.js';
import {huntFinishMultiplier,huntFinalBoostShot} from './gift-hunt-final-boost.js';

const note=(atMs,frequency,lengthMs,gain,voice,beat,extra={})=>({atMs,frequency,lengthMs,gain,voice,beat,...extra});

// Intensify the material and cadence, not the stream volume. A chain has one
// relay and one contact per new present; a boost has room before its payout.
function bonusScore(shot){
 const cue=huntBonusCue(shot);
 if(cue.kind==='chain'){
  const extended=cue.stacked,frequencies=extended?[990,1320,1568]:[880,1175,1480];
  return [note(cue.impactAt,extended?550:440,120,.025,'link','start',{holdMs:10}),
   ...cue.contacts.map((atMs,index)=>note(atMs,frequencies[index],index===cue.contacts.length-1?165:100,
    [.027,.029,.032][index],cue.tier===3&&index===cue.contacts.length-1?'jewel':'metal',
    ['first','second','third'][index],{holdMs:8}))];
 }
 if(cue.kind==='multiply'&&cue.tier>1){
  const royal=cue.tier===3;
  return [
   note(cue.impactAt,royal?330:660,royal?185:150,.029,'relay','impact',{endFrequency:royal?660:990,holdMs:12}),
   note(420,royal?1175:1320,90,.024,'metal','ratchet',{holdMs:6}),
   note(cue.collectAt,royal?1175:1568,royal?245:215,.043,'jewel','bank',{holdMs:22})
  ];
 }
 if(cue.kind==='double'&&cue.stacked)return [
  note(0,440,170,.03,'charge','charge',{endFrequency:1175}),
  note(cue.collectAt,1568,210,.038,'jewel','latch',{holdMs:12})
 ];
 if(cue.kind==='boostedCash'&&cue.tier>1)return [
  note(0,1175,100,.03,'metal','first'),
  note(160,1320,140,.032,'metal','second'),
  note(cue.collectAt,1568,185,.028,'jewel','bank',{holdMs:14})
 ];
 return null;
}

// Each reward owns one short score; actual edge contacts keep the same voices.
export function huntRevealScore(shotOrPrize){
 const prize=shotOrPrize?.prize??shotOrPrize;
 if(!prize||!['cash','multiply','double','chain','row','column','extra'].includes(prize.kind))return [];
 const shot=shotOrPrize?.prize?shotOrPrize:{prize};
 if(huntFinishMultiplier(shot)>1){const finalShot=huntFinalBoostShot(shot);return bonusScore(finalShot)??varietyRevealScore(finalShot);}
 const bonus=bonusScore(shot);if(bonus)return bonus;
 const amplified=prize.kind==='cash'&&Number(prize.awardedCents)>Number(prize.baseCents)&&Number(prize.baseCents)>0;
 const soundShot=amplified?{...shotOrPrize,prize:{...prize,awardedCents:Number(prize.baseCents)*2}}:shotOrPrize;
 let score=varietyRevealScore(soundShot);
 if(['row','column','extra'].includes(prize.kind)){
  score=score.filter(note=>!note.beat.startsWith('arrival-'));
  const contacts=varietyExpansionContactTimes(shotOrPrize,{maxDimension:6});
  if(contacts){
   score.push({atMs:contacts.first,frequency:prize.kind==='row'?880:990,lengthMs:95,gain:.024,voice:'wood',beat:'arrival-first'});
   if(contacts.last>contacts.first)score.push({atMs:contacts.last,frequency:prize.kind==='row'?1175:1320,lengthMs:140,gain:.026,voice:'metal',beat:'arrival-last'});
  }
 }
 return score;
}

export function huntIntroScore(round){
 const score=varietyIntroScore(),count=giftIntroWaveCount(round?.rows??5,round?.cols??5);
 return score.map(note=>note.beat==='welcome-last'?{...note,atMs:Math.round(giftIntroDelay(count-1,count)+GIFT_INTRO_POP_MS*GIFT_INTRO_LAND)}:note);
}

// Private Bonus Hunt bus. It reuses the approved instruments, never the other
// prototype's player or settings. Every scheduled sound uses this one registry.
export function createHuntAudio({createContext=()=>{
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
  play(huntRevealScore(shot),elapsedMs);
 }
 function intro(round,{elapsedMs=0}={}){
  if(begin('intro',round,elapsedMs))play(huntIntroScore(round),elapsedMs);
 }
 function unwrap(flight,{elapsedMs=0,themeId='candy'}={}){
  if(!begin('unwrap',flight,elapsedMs)||!volume)return;
  const revealMs=Number.isFinite(flight.startAt)&&Number.isFinite(flight.revealAt)?flight.revealAt-flight.startAt:1000;
  // A flight owns one material opening. Switching art cannot stack or restart
  // its sounds; the next flight uses the newly selected theme.
  scheduleHolidayUnwrap(context,{themeId,elapsedMs,destination:master,track,opening:!!flight.opening,revealMs,automatic:!!flight.automatic});
 }
 return {unlock,reveal,intro,unwrap,stop,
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
