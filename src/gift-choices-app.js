import {
 CHOICE_RANGES,startChoiceRound,openChoice,availableChoiceCells,
 validateChoiceRound,publicChoiceRound,replayChoiceRound,
} from './gift-choice-game.js';
import {createChoicesView,CHOICES_DEAL_MS} from './gift-choices-view.js';
import {createChoicesAudio} from './gift-choices-audio.js';
import {randomInt,randomUUID} from './random.js';

// This lab owns its storage. It never imports the live editor or OBS stores.
const PREFS='faith-presents-choices-preferences-v1';
const SESSION='faith-presents-choices-round-v1';
const $=selector=>document.querySelector(selector);
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
let prefs={rangeId:'range1',viewer:'',volume:35,background:'dark'};
let round=null,flight=null,deal=null,reset=null,replayBasis=null,palette='',lastAttempt=null;
let autoplay=false,queuedPick=false,nextAt=0,revealPlayed=null,finalPlayed=null,disposed=false,saveWarning='';

try{const stored=JSON.parse(localStorage.getItem(PREFS));if(stored&&typeof stored==='object')prefs={...prefs,...stored};}catch{}
if(!CHOICE_RANGES.some(range=>range.id===prefs.rangeId))prefs.rangeId='range1';
prefs.viewer=typeof prefs.viewer==='string'?prefs.viewer.slice(0,32):'';
prefs.volume=Math.max(0,Math.min(100,Number(prefs.volume)||0));

// Timing belongs to the committed reveal. Restoring a tab never redeals it.
try{
 const saved=JSON.parse(sessionStorage.getItem(SESSION));
 if(saved){
  if(saved.round)validateChoiceRound(saved.round);
  if(saved.replayBasis)validateChoiceRound(saved.replayBasis);
  round=saved.round??null;replayBasis=saved.replayBasis??null;
  palette=typeof saved.palette==='string'?saved.palette:randomUUID();
  lastAttempt=saved.lastAttempt??null;flight=saved.flight??null;deal=saved.deal??null;
  if(flight){
   const last=round?.opened.at(-1);
   if(!last||last.id!==flight.id||!['startAt','revealAt','finishAt'].every(key=>Number.isFinite(flight[key]))||
      flight.startAt>flight.revealAt||flight.revealAt>=flight.finishAt)throw Error('Invalid saved reveal.');
   if(flight.finishAt<=Date.now()){
    if(!round.completedAt)deal={at:flight.finishAt,previousRound:flight.beforeRound,previousFlight:flight};
    flight=null;
   }
  }
  if(deal&&(!Number.isFinite(deal.at)||!round))deal=null;
  if(deal&&Date.now()-deal.at>=CHOICES_DEAL_MS)deal=null;
  if(round?.completedAt&&!flight)finalPlayed=round.id;
  nextAt=Math.max(Date.now(),deal?deal.at+CHOICES_DEAL_MS:0);
 }
}catch{round=null;flight=null;deal=null;replayBasis=null;saveWarning='This preview round could not be restored. Start a new round; the original game is untouched.';}
if(round&&CHOICE_RANGES.some(range=>range.id===round.range?.id))prefs.rangeId=round.range.id;

const audio=createChoicesAudio();audio.setVolume(prefs.volume);
const view=createChoicesView($('#choices-view'),{onPick:cell=>requestPick(cell)});
$('#choices-viewer').value=prefs.viewer;
$('#choices-volume').value=String(prefs.volume);
$('#choices-volume-value').textContent=prefs.volume+'%';
const ranges=$('#choices-ranges');
for(const range of CHOICE_RANGES){
 const button=document.createElement('button');button.type='button';button.dataset.range=range.id;
 const title=document.createElement('strong'),amount=document.createElement('span');
 title.textContent=range.name;amount.textContent=money(range.min*100)+'–'+money(range.max*100);
 button.append(title,amount);button.addEventListener('click',()=>start(range.id));ranges.append(button);
}

function message(text){$('#choices-status').textContent=text;}
function persist(){
 try{sessionStorage.setItem(SESSION,JSON.stringify({round,flight,deal,replayBasis,palette,lastAttempt}));}
 catch{saveWarning='This browser could not save the preview round. Keep this tab open to finish.';}
 try{localStorage.setItem(PREFS,JSON.stringify(prefs));}
 catch{saveWarning='This browser could not save preview preferences.';}
 if(saveWarning)message(saveWarning);
}

// Public rendering receives revealed facts only. All unopened prizes, the
// selected interval, proof witnesses and deterministic game seed stay private.
function project(source){
 if(!source)return null;
 const result=publicChoiceRound(source);
 result.colorSeed=palette;
 for(let index=0;index<result.opened.length;index++){
  const original=source.opened[index];
  for(const key of ['startAt','revealAt','finishAt','opening'])if(original[key]!==undefined)result.opened[index][key]=original[key];
 }
 return result;
}
function prizeText(prize){
 if(prize.kind==='cash')return (prize.awardedCents!==prize.baseCents?money(prize.baseCents)+' ×2 = ':'')+money(prize.awardedCents);
 return {multiply:'×'+prize.value+' total',double:'Double next cash',chain:'Chain Reaction',coal:'Coal · cash safe',row:'+1 row',column:'+1 column',extra:'+'+prize.value+' picks'}[prize.kind]??'Bonus';
}
function render(){
 view.update({round:project(round),flight,deal,reset});
 for(const button of ranges.children)button.setAttribute('aria-pressed',String(button.dataset.range===prefs.rangeId));
 $('#choices-auto').textContent=autoplay?'Pause autoplay':'Watch a round';
 $('#choices-auto').setAttribute('aria-pressed',String(autoplay));
 const history=$('#choices-history');history.replaceChildren();
 for(const shot of (round?.opened??[]).filter(shot=>shot.id!==flight?.id||Date.now()>=flight.revealAt).slice(-8).reverse()){
  const li=document.createElement('li'),label=document.createElement('span'),amount=document.createElement('strong');
  label.textContent=(shot.automatic?'Chain '+shot.chainIndex+' · ':'')+prizeText(shot.prize);
  amount.textContent=money(shot.totalAfter);li.append(label,amount);history.append(li);
 }
 $('#choices-view').dataset.auto=String(autoplay);
 $('#choices-view').dataset.roundId=round?.id??'';
 $('#choices-reveal').hidden=!round?.opened.length||!!flight||!!deal;
 $('#choices-comparison-note').textContent=lastAttempt?
  'Previous path: '+money(lastAttempt.total)+' from '+lastAttempt.picks+' presents. Replay and try a different first pick.':
  'Replay the same opening pile with different picks. Each choice leads to a fresh pile.';
}
function forgetAudit(){const audit=$('#choices-unopened');audit.hidden=true;audit.replaceChildren();}
function useRound(next,{replaying=false}={}){
 audio.stop();round=next;flight=null;deal=null;reset=null;queuedPick=false;autoplay=false;
 nextAt=Date.now()+620;revealPlayed=null;finalPlayed=null;forgetAudit();
 if(!replaying){palette=randomUUID();replayBasis=structuredClone(round);lastAttempt=null;}
 prefs.rangeId=round.range.id;prefs.viewer=round.viewer;persist();render();
}
function start(id=prefs.rangeId){
 try{
  audio.unlock();useRound(startChoiceRound({rangeId:id,viewer:$('#choices-viewer').value.trim()}));
  message('Choose any present. Your pick leads to the next pile.');return true;
 }catch(error){message(error.message);return false;}
}
function replay(){
 audio.unlock();
 if(!replayBasis){message('Start a round first, then Replay can bring back that same opening pile.');return;}
 try{
  if(round?.opened.length)lastAttempt={total:round.cashCents*round.multiplier,picks:round.opened.length,completed:round.completedAt!=null};
  useRound(replayChoiceRound(replayBasis,{now:Date.now()}),{replaying:true});
  message('Same opening pile restored. Try a different present to follow another path.');
 }catch(error){message(error.message);}
}
function beginPick(cell=null){
 if(!round||round.completedAt!=null||flight||deal)return;
 try{
  const cells=availableChoiceCells(round);
  const selected=round.chainQueue[0]??cell??cells[randomInt(cells.length)];
  const beforeRound=project(round),at=Date.now(),shot=openChoice(round,selected,at);
  // Anticipation depends on the pile/cascade, never on its hidden outcome.
  const revealMs=shot.automatic?880:1100+(shot.index%3)*90;
  const readMs=shot.prize.kind==='cash'?1180:shot.prize.kind==='coal'?1120:1440;
  Object.assign(shot,{startAt:at,revealAt:at+revealMs,finishAt:at+revealMs+readMs,opening:shot.index===0&&at-round.startedAt<620});
  const exposed=project(round).opened.at(-1);
  flight={...exposed,beforeRound};reset=null;revealPlayed=null;forgetAudit();persist();render();
  message(shot.automatic?'Chain Reaction · opening bonus present '+shot.chainIndex+' of '+beforeRound.chainCount+'.':'Opening your chosen present…');
 }catch(error){queuedPick=false;autoplay=false;message(error.message);render();}
}
function requestPick(cell=null){
 audio.unlock();
 if(!round||(round.completedAt!=null&&!flight)){if(!start())return;}
 if(cell!==null&&!flight&&!deal&&!round.chainQueue.length){queuedPick=false;beginPick(cell);return;}
 if(flight||deal||Date.now()<nextAt||round.chainQueue.length){
  // A retiring pile cannot queue one of its positions on an unseen new pile.
  queuedPick=true;message('One random pick queued after this reveal and any Chain Reaction.');return;
 }
 beginPick(cell);
}
function clearRound(){
 audio.unlock();audio.stop();autoplay=false;queuedPick=false;nextAt=0;
 reset=round?{round:project(round),at:Date.now()}:null;
 round=null;flight=null;deal=null;forgetAudit();audio.reset();persist();render();
 message('Reset. Choose a new round, or Replay to return to the same opening pile.');
}
function showOtherChoices(){
 const shot=round?.opened.at(-1);
 if(!shot||flight||deal){message('Finish this reveal to inspect the other choices from that pile.');return;}
 const audit=$('#choices-unopened');audit.replaceChildren();
 const title=document.createElement('strong');title.textContent='The pile you just left';audit.append(title);
 const list=document.createElement('ul');
 const assignments=shot.pileBefore?.assignments??shot.pileBefore??{};
 for(const [cell,entry]of Object.entries(assignments)){
  if(!entry?.prize)continue;
  const [row,col]=cell.split(':').map(Number),li=document.createElement('li');
  li.textContent='Row '+(row+1)+', position '+(col+1)+': '+prizeText(entry.prize)+(cell===shot.cell?' · your pick':'');list.append(li);
 }
 audit.append(list);audit.hidden=false;
}

$('#choices-start').addEventListener('click',()=>start());
$('#choices-open').addEventListener('click',()=>requestPick());
$('#choices-reset').addEventListener('click',clearRound);
$('#choices-replay').addEventListener('click',replay);
$('#choices-reveal').addEventListener('click',showOtherChoices);
$('#choices-auto').addEventListener('click',()=>{
 audio.unlock();
 if(autoplay){autoplay=false;message('Autoplay paused. Finish the current reveal or pick yourself.');render();return;}
 if(!round||(round.completedAt!=null&&!flight)){if(!start())return;}
 autoplay=true;nextAt=Math.max(nextAt,Date.now()+250);message('Playing this path. Pause and Reset remain available.');render();
});
$('#choices-volume').addEventListener('input',event=>{
 prefs.volume=Number(event.target.value);audio.unlock();audio.setVolume(prefs.volume);
 $('#choices-volume-value').textContent=prefs.volume+'%';persist();
});
$('#choices-viewer').addEventListener('input',()=>{prefs.viewer=$('#choices-viewer').value;persist();});
function setBackground(){
 const choice=['dark','light','stream'].includes(prefs.background)?prefs.background:'dark';
 document.body.dataset.previewBackground=choice;$('.vg-preview').dataset.background=choice;$('#choices-background').value=choice;
}
$('#choices-background').addEventListener('change',event=>{prefs.background=event.target.value;setBackground();persist();});setBackground();

const timer=setInterval(()=>{
 if(disposed)return;
 const now=Date.now();
 if(reset&&now-reset.at>=650){reset=null;render();}
 if(round&&round.completedAt==null&&now-round.startedAt<620)audio.intro(round,{elapsedMs:now-round.startedAt});
 if(flight){
  if(now<flight.revealAt)audio.unwrap(flight,{elapsedMs:now-flight.startAt});
  if(now>=flight.revealAt&&revealPlayed!==flight.id){
   revealPlayed=flight.id;if(now<flight.finishAt)audio.reveal(flight,{elapsedMs:now-flight.revealAt});
   render();message(prizeText(flight.prize)+'. Total '+money(flight.totalAfter)+'.');
  }
  if(now>=flight.finishAt){
   const finished=flight;if(now-finished.finishAt>=500)audio.stop();flight=null;
   if(round.completedAt!=null){
    deal=null;autoplay=false;queuedPick=false;nextAt=0;
    lastAttempt={total:round.cashCents*round.multiplier,picks:round.opened.length,completed:true};
    if(finalPlayed!==round.id){finalPlayed=round.id;if(now-finished.finishAt<500)audio.finale();}
    message('Round complete: '+money(round.cashCents*round.multiplier)+'. Total stays until Reset or a new round.');
   }else{
    deal={at:finished.finishAt,previousRound:finished.beforeRound,previousFlight:finished};
    nextAt=finished.finishAt+CHOICES_DEAL_MS;
    message(round.chainRemaining?'Chain Reaction continues into the next pile…':'Fresh presents are arriving.');
   }
   persist();render();
  }
 }
 if(deal&&now<deal.at+CHOICES_DEAL_MS)audio.deal(deal,{elapsedMs:now-deal.at});
 if(deal&&now>=deal.at+CHOICES_DEAL_MS){deal=null;persist();render();}
 if(round&&round.completedAt==null&&!flight&&!deal&&now>=nextAt){
  if(round.chainQueue.length)beginPick(round.chainQueue[0]);
  else if(queuedPick){queuedPick=false;beginPick();}
  else if(autoplay)beginPick();
 }
},40);
render();message(saveWarning||(round?'Choice Lab round restored at the same pile.':'Choose a range to try a new path. The previous preview is preserved.'));
window.addEventListener('pagehide',()=>{disposed=true;clearInterval(timer);persist();view.dispose();audio.dispose();},{once:true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
