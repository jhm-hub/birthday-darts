import {
 CHOICE_RANGES,startChoiceRound,openChoice,availableChoiceCells,
 validateChoiceRound,publicChoiceRound,replayChoiceRound,
} from './gift-choice-game.js';
import {createChoicesView} from './gift-choices-view.js';
import {createChoicesAudio} from './gift-choices-audio.js';
import {randomInt,randomUUID} from './random.js';

// This lab owns its storage. It never imports the live editor or OBS stores.
const PREFS='faith-presents-choices-preferences-v1';
// Keep earlier prototype saves intact; the new board has its own committed pool.
const SESSION='faith-presents-persistent-round-v4';
const $=selector=>document.querySelector(selector);
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
let prefs={rangeId:'range1',viewer:'',volume:35,background:'dark'};
let round=null,flight=null,reset=null,replayBasis=null,palette='',lastAttempt=null;
let autoplay=false,queuedPick=false,nextAt=0,revealPlayed=null,encorePlayed=null,finalPlayed=null,disposed=false,saveWarning='';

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
  lastAttempt=saved.lastAttempt??null;flight=saved.flight??null;
  if(flight){
   const last=round?.opened.at(-1);
   if(!last||last.id!==flight.id||!['startAt','revealAt','finishAt'].every(key=>Number.isFinite(flight[key]))||
      flight.startAt>flight.revealAt||flight.revealAt>=flight.finishAt)throw Error('Invalid saved reveal.');
   if(flight.encoreAt!==undefined&&(!Number.isFinite(flight.encoreAt)||flight.encoreAt<flight.revealAt||flight.encoreAt>=flight.finishAt))throw Error('Invalid saved Encore.');
   if(flight.finishAt<=Date.now())flight=null;
  }
  if(round?.completedAt&&!flight)finalPlayed=round.id;
  nextAt=Math.max(Date.now(),(round?.opened.at(-1)?.finishAt??round?.startedAt??Date.now())+(round?.finalPending?600:round?.opened.length?240:620));
 }
}catch{round=null;flight=null;replayBasis=null;saveWarning='This preview round could not be restored. Start a new round; the original game is untouched.';}
if(round&&CHOICE_RANGES.some(range=>range.id===round.range?.id)){prefs.rangeId=round.range.id;prefs.viewer=round.viewer;}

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
 try{sessionStorage.setItem(SESSION,JSON.stringify({round,flight,replayBasis,palette,lastAttempt}));}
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
  for(const key of ['startAt','revealAt','finishAt','opening','encoreAt'])if(original[key]!==undefined)result.opened[index][key]=original[key];
 }
 return result;
}
function prizeText(prize){
 if(prize.kind==='cash'){const award=prize.awardedCents??prize.baseCents;return (award!==prize.baseCents?money(prize.baseCents)+' ×2 = ':'')+money(award);}
 return {multiply:'×'+prize.value+' total',double:'Double next cash',chain:'Chain Reaction',coal:'Coal · cash safe',row:'+1 row',column:'+1 column',extra:'+'+(prize.granted??prize.value)+' picks'}[prize.kind]??'Bonus';
}
function render(){
 view.update({round:project(round),flight,reset});
 for(const button of ranges.children)button.setAttribute('aria-pressed',String(button.dataset.range===prefs.rangeId));
 $('#choices-auto').textContent=autoplay?'Pause autoplay':'Watch a round';
 $('#choices-auto').setAttribute('aria-pressed',String(autoplay));
 const history=$('#choices-history');history.replaceChildren();
 for(const shot of (round?.opened??[]).filter(shot=>shot.id!==flight?.id||Date.now()>=flight.revealAt).slice(-8).reverse()){
  const li=document.createElement('li'),label=document.createElement('span'),amount=document.createElement('strong');
  label.textContent=(shot.finalGift?'Final gift · ':shot.automatic?'Chain '+shot.chainIndex+' · ':'')+prizeText(shot.prize)+(shot.earlyBonusGranted&&Date.now()>=(shot.encoreAt??Infinity)?' · Birthday bonus +'+shot.earlyBonusGranted:shot.encoreGranted&&Date.now()>=(shot.encoreAt??Infinity)?' · Encore +'+shot.encoreGranted:'');
  amount.textContent=money(shot.totalAfter);li.append(label,amount);history.append(li);
 }
 $('#choices-view').dataset.auto=String(autoplay);
 $('#choices-view').dataset.roundId=round?.id??'';
 $('#choices-reveal').hidden=round?.completedAt==null||!!flight;
 $('#choices-comparison-note').textContent=lastAttempt?
  'Previous path: '+money(lastAttempt.total)+' from '+lastAttempt.picks+' presents. Replay and try a different first pick.':
  'Replay this same board and try different presents. Unopened gifts keep their contents.';
}
function forgetAudit(){const audit=$('#choices-unopened');audit.hidden=true;audit.replaceChildren();}
function useRound(next,{replaying=false}={}){
 audio.stop();round=next;flight=null;reset=null;queuedPick=false;autoplay=false;
 nextAt=Date.now()+620;revealPlayed=null;encorePlayed=null;finalPlayed=null;forgetAudit();
 if(!replaying){palette=randomUUID();replayBasis=structuredClone(round);lastAttempt=null;}
 prefs.rangeId=round.range.id;prefs.viewer=round.viewer;persist();render();
}
function start(id=prefs.rangeId){
 try{
  audio.unlock();useRound(startChoiceRound({rangeId:id,viewer:$('#choices-viewer').value.trim()}));
  message('Choose a wrapped present. This board stays with you for the whole round.');return true;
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
 if(!round||round.completedAt!=null||flight)return;
 try{
  const cells=availableChoiceCells(round);
  const selected=round.finalPending?round.finalCell:round.chainQueue[0]??cell??cells[randomInt(cells.length)];
  const beforeRound=project(round),at=Date.now(),shot=openChoice(round,selected,at);
  // Anticipation depends on the pile/cascade, never on its hidden outcome.
  const revealMs=shot.finalGift?1400:shot.automatic?880:1100+(shot.index%3)*90;
  const readMs=shot.prize.kind==='cash'?1180:shot.prize.kind==='coal'?1120:1440;
  const continuation=shot.earlyBonusGranted>0||shot.encoreGranted>0||shot.growthReason==='capacity';
  Object.assign(shot,{startAt:at,revealAt:at+revealMs,finishAt:at+revealMs+readMs+(continuation?1000:0),opening:shot.index===0&&at-round.startedAt<620});
  if(continuation)shot.encoreAt=shot.revealAt+readMs;
  const exposed=project(round).opened.at(-1);
  flight={...exposed,beforeRound};reset=null;revealPlayed=null;encorePlayed=null;forgetAudit();persist();render();
  message(shot.finalGift?'One final present…':shot.automatic?'Chain Reaction · opening bonus present '+shot.chainIndex+' of '+beforeRound.chainCount+'.':'Opening your chosen present…');
 }catch(error){queuedPick=false;autoplay=false;message(error.message);render();}
}
function requestPick(cell=null){
 audio.unlock();
 if(!round||(round.completedAt!=null&&!flight)){if(!start())return;}
 if(cell===round.finalCell&&!round.finalPending){message('The gold present is saved for the end of this round.');return;}
 if(cell!==null&&!availableChoiceCells(round).includes(cell))return;
 if(flight||Date.now()<nextAt||round.chainQueue.length){
  // Positions now persist: a queued explicit selection stays that exact gift.
  queuedPick=cell??true;message(cell===null?'One random pick queued after this reveal and any Chain Reaction.':'Your present is queued after this reveal and any Chain Reaction.');return;
 }
 beginPick(cell);
}
function clearRound(){
 audio.unlock();audio.stop();autoplay=false;queuedPick=false;nextAt=0;
 reset=round?{round:project(round),at:Date.now()}:null;
 round=null;flight=null;forgetAudit();audio.reset();persist();render();
 message('Reset. Choose a new round, or Replay to return to the same opening pile.');
}
function showOtherChoices(){
 if(round?.completedAt==null||flight){message('Finish this round before looking inside the presents left behind.');return;}
 const audit=$('#choices-unopened');audit.replaceChildren();
 const title=document.createElement('strong');title.textContent='Gifts left unopened in this round';audit.append(title);
 const list=document.createElement('ul');
 for(const [cell,entry]of Object.entries(round.assignments??{})){
  if(!entry?.prize)continue;
  const [row,col]=cell.split(':').map(Number),li=document.createElement('li');
  li.textContent='Row '+(row+1)+', position '+(col+1)+': '+prizeText(entry.prize);list.append(li);
 }
 if(!list.children.length){const li=document.createElement('li');li.textContent='You opened every present!';list.append(li);}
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
  if(Number.isFinite(flight.encoreAt)&&now>=flight.encoreAt&&encorePlayed!==flight.id){
   encorePlayed=flight.id;if(now<flight.finishAt)audio.encore(flight,{elapsedMs:now-flight.encoreAt});
   render();message(flight.earlyBonusGranted?'Birthday bonus! One extra pick on this board.':flight.encoreGranted?'Encore! '+flight.encoreGranted+' more '+(flight.encoreGranted===1?'pick':'picks')+' on this board.':'More presents join the edge of your board.');
  }
  if(now>=flight.finishAt){
   const finished=flight;if(now-finished.finishAt>=500)audio.stop();flight=null;
   if(round.completedAt!=null){
    autoplay=false;queuedPick=false;nextAt=0;
    lastAttempt={total:round.cashCents*round.multiplier,picks:round.opened.length,completed:true};
    if(finalPlayed!==round.id){finalPlayed=round.id;if(now-finished.finishAt<500)audio.finale();}
    message('Round complete: '+money(round.cashCents*round.multiplier)+'. Total stays until Reset or a new round.');
   }else{
    nextAt=finished.finishAt+(round.finalPending?600:240);
    message(round.finalPending?'Your final present is ready…':round.chainRemaining?'Chain Reaction continues across your board…':'Choose your next wrapped present.');
   }
   persist();render();
  }
 }
 if(round&&round.completedAt==null&&!flight&&now>=nextAt){
  if(round.finalPending)beginPick(round.finalCell);
  else if(round.chainQueue.length)beginPick(round.chainQueue[0]);
  else if(queuedPick){
   const chosen=queuedPick;queuedPick=false;
   if(typeof chosen==='string'&&!availableChoiceCells(round).includes(chosen))message('That present opened during the chain. Choose another wrapped gift.');
   else beginPick(typeof chosen==='string'?chosen:null);
  }else if(autoplay)beginPick();
 }
},40);
render();message(saveWarning||(round?'Round restored with the same presents and prizes.':'Choose a range to try a new path. The previous preview is preserved.'));
window.addEventListener('pagehide',()=>{disposed=true;clearInterval(timer);persist();view.dispose();audio.dispose();},{once:true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
