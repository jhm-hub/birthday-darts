import {VARIETY_RANGES,startVarietyRound,openVariety,availableVarietyCells,validateVarietyRound} from './gift-variety-game.js';
import {createVarietyView} from './gift-variety-view.js';
import {createVarietyAudio} from './gift-variety-audio.js';
import {randomInt} from './random.js';
import {createVarietyBonusPreview} from './gift-variety-preview.js';
import {VARIETY_REVEAL_MS,VARIETY_MANUAL_PICK_MS,VARIETY_AUTO_PICK_MS} from './gift-variety-presentation.js';

// Preferences are local to this prototype. A tab's round survives reload without
// competing with another lab tab, the private desk, or the live OBS controller.
const PREFS='faith-presents-variety-preferences-v1',SESSION='faith-presents-variety-round-v1';
const $=s=>document.querySelector(s),money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:c%100?2:0}).format(c/100);
const defaults={rangeId:'range1',viewer:'',volume:35,background:'dark'};
let prefs={...defaults},round=null,flight=null,reset=null,autoplay=false,queuedPick=null,nextAt=0,revealPlayed=null,finalPlayed=null,disposed=false,saveWarning='';
try{const stored=JSON.parse(localStorage.getItem(PREFS));if(stored&&typeof stored==='object')prefs={...defaults,...stored};}catch{}
if(!VARIETY_RANGES.some(r=>r.id===prefs.rangeId))prefs.rangeId=VARIETY_RANGES[0].id;
prefs.viewer=typeof prefs.viewer==='string'?prefs.viewer.slice(0,32):'';prefs.volume=Number.isFinite(Number(prefs.volume))?Math.max(0,Math.min(100,Number(prefs.volume))):35;
try{
 const saved=JSON.parse(sessionStorage.getItem(SESSION));
 if(saved?.round){validateVarietyRound(saved.round);round=saved.round;flight=saved.flight??null;
  if(flight&&(!Number.isFinite(flight.startAt)||!Number.isFinite(flight.revealAt)||!Number.isFinite(flight.finishAt)||flight.id!==round.opened.at(-1)?.id))throw Error('Invalid saved reveal');
  // Preserve this reveal's original clock even after its in-flight record clears.
  if(flight)Object.assign(round.opened.at(-1),{startAt:flight.startAt,revealAt:flight.revealAt,finishAt:flight.finishAt,opening:!!flight.opening});
  if(flight&&flight.finishAt<=Date.now())flight=null;
  if(round.completedAt&&!flight)finalPlayed=round.id;
 }
}catch{round=null;flight=null;saveWarning='The last prototype round could not be restored. Start a new round.';}
if(round&&VARIETY_RANGES.some(r=>r.id===round.range?.id))prefs.rangeId=round.range.id;
const audio=createVarietyAudio();audio.setVolume(prefs.volume);
const view=createVarietyView($('#variety-view'),{onPick:cell=>requestPick(cell)});
$('#variety-viewer').value=prefs.viewer;$('#variety-volume').value=String(prefs.volume);
const ranges=$('#variety-ranges');
for(const range of VARIETY_RANGES){const button=document.createElement('button');button.type='button';button.dataset.range=range.id;const title=document.createElement('strong'),span=document.createElement('span');title.textContent=range.name;span.textContent=money(range.min*100)+'–'+money(range.max*100);button.append(title,span);button.addEventListener('click',()=>start(range.id));ranges.append(button);}
function message(value){$('#variety-status').textContent=value;}
function persist(){
 try{sessionStorage.setItem(SESSION,JSON.stringify({round,flight}));}catch{saveWarning='This browser could not save the prototype round. Keep this tab open to finish.';}
 try{localStorage.setItem(PREFS,JSON.stringify(prefs));}catch{saveWarning='This browser could not save prototype preferences.';}
 if(saveWarning)message(saveWarning);
}
function shotCopy(shot){
 const p=shot.prize;
 if(p.kind==='cash')return (p.baseCents!==p.awardedCents?money(p.baseCents)+' ×2 = ':'')+money(p.awardedCents??Math.round(p.value*100));
 return {double:'Double the next cash pick',chain:'Chain Reaction · 2 extra openings',coal:'Coal · no money lost',multiply:'×'+p.value+' total',extra:'+'+p.value+' picks',row:'Bonus row',column:'Bonus column'}[p.kind]??p.kind;
}
function render(){
 view.update({round,flight,reset});
 for(const button of ranges.children)button.setAttribute('aria-pressed',String(button.dataset.range===prefs.rangeId));
 $('#variety-auto').textContent=autoplay?'Pause autoplay':'Watch a round';$('#variety-auto').setAttribute('aria-pressed',String(autoplay));
 const list=$('#variety-history');list.replaceChildren();
 for(const shot of (round?.opened??[]).filter(s=>s.id!==flight?.id||Date.now()>=flight.revealAt).slice(-6).reverse()){
  const item=document.createElement('li'),label=document.createElement('span'),value=document.createElement('strong');label.textContent=(shot.automatic?'Chain · ':'')+shotCopy(shot);value.textContent=money(shot.totalAfter);item.append(label,value);list.append(item);
 }
 $('#variety-view').dataset.roundId=round?.id??'';
 $('#variety-view').dataset.auto=String(autoplay);
}
function start(id=prefs.rangeId){
 try{
  audio.unlock();const next=startVarietyRound({rangeId:id,viewer:$('#variety-viewer').value.trim()});
  audio.stop();round=next;flight=null;reset=null;queuedPick=null;nextAt=Date.now()+600;autoplay=false;revealPlayed=null;finalPlayed=null;
  prefs.rangeId=id;prefs.viewer=round.viewer;persist();render();message('New round ready. Pick a present or let the game choose.');return true;
 }catch(e){message(e.message);return false;}
}
function beginPick(cell=null){
 if(!round||round.completedAt||flight)return;
 try{
  const cells=availableVarietyCells(round),selected=round.chainQueue[0]??cell??cells[randomInt(cells.length)];
  const beforeRound=structuredClone(round);delete beforeRound.plan;delete beforeRound.range;
  const at=Date.now(),shot=openVariety(round,selected,at),duration=shot.automatic?VARIETY_AUTO_PICK_MS:VARIETY_MANUAL_PICK_MS;
  Object.assign(shot,{startAt:at,revealAt:at+VARIETY_REVEAL_MS,finishAt:at+duration,opening:shot.index===0&&at-round.startedAt<620});
  flight={...shot,beforeRound};reset=null;revealPlayed=null;persist();render();
  message(shot.automatic?'Chain Reaction is opening an extra present…':'Opening the selected present…');
 }catch(e){queuedPick=null;autoplay=false;message(e.message);render();}
}
function requestPick(cell=null){
 audio.unlock();
 if(!round||round.completedAt&&!flight){if(!start())return;}
 if(flight||round.chainQueue.length){queuedPick=cell??'random';message('Next pick queued. It will open after this reveal and any Chain Reaction.');return;}
 beginPick(cell);
}
function clearRound(){
 audio.unlock();audio.stop();autoplay=false;queuedPick=null;nextAt=0;
 let shown=round?structuredClone(round):null;
 if(shown&&flight&&Date.now()<flight.revealAt){shown.opened=shown.opened.filter(s=>s.id!==flight.id);shown.cashCents=flight.cashCentsBefore;shown.multiplier=flight.multiplierBefore;shown.nextCashMultiplier=flight.nextCashMultiplierBefore??1;shown.completedAt=null;}
 reset=shown?{round:shown,at:Date.now()}:null;round=null;flight=null;audio.reset();persist();render();message('Reset. Choose a range to start the next round.');
}
function previewBonus(kind){
 try{
  audio.unlock();const next=createVarietyBonusPreview({kind,rangeId:prefs.rangeId,viewer:$('#variety-viewer').value.trim()});
  audio.stop();round=next;flight=null;reset=null;queuedPick=null;autoplay=false;nextAt=0;revealPlayed=null;finalPlayed=null;
  persist();render();beginPick();
 }catch(e){message(e.message);}
}
for(const button of document.querySelectorAll('[data-preview-bonus]'))button.addEventListener('click',()=>previewBonus(button.dataset.previewBonus));
$('#variety-start').addEventListener('click',()=>start());$('#variety-open').addEventListener('click',()=>requestPick());$('#variety-reset').addEventListener('click',clearRound);
$('#variety-auto').addEventListener('click',()=>{
 audio.unlock();if(autoplay){autoplay=false;message('Autoplay paused. You can still pick presents yourself.');render();return;}
 if(!round||round.completedAt&&!flight){if(!start())return;}
 autoplay=true;nextAt=Math.max(nextAt,Date.now()+350);message('Playing this round automatically. Pause or Reset stays available.');render();
});
$('#variety-volume').addEventListener('input',event=>{prefs.volume=Number(event.target.value);audio.unlock();audio.setVolume(prefs.volume);const output=$('#variety-volume-value');if(output)output.textContent=prefs.volume+'%';persist();});
$('#variety-viewer').addEventListener('input',()=>{prefs.viewer=$('#variety-viewer').value;persist();});
const background=$('#variety-background');
function setBackground(){const choice=['dark','light','stream'].includes(prefs.background)?prefs.background:'dark';document.body.dataset.previewBackground=choice;const preview=$('.vg-preview');if(preview)preview.dataset.background=choice;if(background)background.value=choice;}
if(background)background.addEventListener('change',()=>{prefs.background=background.value;setBackground();persist();});setBackground();
const volumeLabel=$('#variety-volume-value');if(volumeLabel)volumeLabel.textContent=prefs.volume+'%';
const timer=setInterval(()=>{
 if(disposed)return;const now=Date.now();
 if(reset&&now-reset.at>=650){reset=null;render();}
 if(round&&!round.completedAt&&now-round.startedAt<620)audio.intro(round,{elapsedMs:now-round.startedAt});
 if(flight){
  if(now<flight.revealAt)audio.unwrap(flight,{elapsedMs:now-flight.startAt});
  if(now>=flight.revealAt&&revealPlayed!==flight.id){revealPlayed=flight.id;if(now<flight.finishAt)audio.reveal(flight,{elapsedMs:now-flight.revealAt});render();message(shotCopy(flight)+'. Total '+money(flight.totalAfter)+'.');}
  if(now>=flight.finishAt){const finishedAt=flight.finishAt;if(now-finishedAt>=500)audio.stop();flight=null;nextAt=now+550;persist();render();
   if(round?.completedAt){autoplay=false;queuedPick=null;if(finalPlayed!==round.id){finalPlayed=round.id;if(now-finishedAt<500)audio.finale();}render();message('Round complete: '+money(round.cashCents*round.multiplier)+'. Total stays until Reset or a new round.');}
   else message(round?.chainQueue.length?'Chain Reaction continues…':'Pick your next present.');
  }
 }
 if(round&&!round.completedAt&&!flight&&now>=nextAt){
  if(round.chainQueue.length)beginPick(round.chainQueue[0]);
  else if(queuedPick!==null){const wanted=queuedPick;queuedPick=null;beginPick(wanted==='random'||!availableVarietyCells(round).includes(wanted)?null:wanted);}
  else if(autoplay)beginPick();
 }
},40);
render();message(saveWarning||(round?'Prototype round restored. Pick a present to continue.':'Choose a range to try the new round flow. Your live game is unchanged.'));
window.addEventListener('pagehide',()=>{disposed=true;clearInterval(timer);persist();view.dispose();audio.dispose();},{once:true});
// A browser Back action may restore a disposed page from the memory cache.
// Rehydrate the saved prototype round instead of leaving dead controls behind.
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
