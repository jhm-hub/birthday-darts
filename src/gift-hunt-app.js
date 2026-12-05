import {
 HUNT_RANGES,startHuntRound,openHunt,availableHuntCells,
 validateHuntRound,publicHuntRound,replayHuntRound,totalHunt,upgradeHuntRound,
} from './gift-hunt-game.js';
import {createHuntView} from './gift-hunt-view.js';
import {createHuntAudio} from './gift-hunt-audio.js';
import {huntFinishMultiplier} from './gift-hunt-final-boost.js';
import {randomInt,randomUUID} from './random.js';
import {normalizeHuntTheme} from './gift-hunt-holiday-art.js';
import {createHolidayControls} from './gift-hunt-holiday-ui.js';

// This comparison prototype never writes to the live games or the v4 preview.
const holidayMode=document.body.dataset.holidayDemo==='true';
const PREFS=holidayMode?'faith-presents-holiday-hunt-preferences-v1':'faith-presents-hunt-preferences-v1';
const SESSION=holidayMode?'faith-presents-holiday-hunt-round-v1':'faith-presents-hunt-round-v1';
const LEGACY_BACKUP=holidayMode?'faith-presents-holiday-hunt-v1-backup-v1':'faith-presents-hunt-v1-backup-v1';
const $=selector=>document.querySelector(selector);
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
let prefs={rangeId:'range1',viewer:'',volume:35,background:'dark'};
let round=null,flight=null,reset=null,replayBasis=null,palette='',lastAttempt=null;
let autoplay=false,queuedPick=false,nextAt=0,revealPlayed=null,finalPlayed=null,disposed=false,saveWarning='',upgradeNotice='';
let savedSessionExists=false;
try{const stored=JSON.parse(localStorage.getItem(PREFS));if(stored&&typeof stored==='object')prefs={...prefs,...stored};}catch{}
prefs.themeId=holidayMode?normalizeHuntTheme(new URLSearchParams(location.search).get('theme')??prefs.themeId??'ornaments'):'candy';
if(!HUNT_RANGES.some(range=>range.id===prefs.rangeId))prefs.rangeId='range1';
prefs.viewer=typeof prefs.viewer==='string'?prefs.viewer.slice(0,32):'';
prefs.volume=Math.max(0,Math.min(100,Number(prefs.volume)||0));
try{
 const savedText=sessionStorage.getItem(SESSION),saved=JSON.parse(savedText);
 savedSessionExists=savedText!==null;
 if(saved){
  if(saved.round)validateHuntRound(saved.round);
  if(saved.replayBasis)validateHuntRound(saved.replayBasis);
  const upgradingRound=saved.round?.version===1,upgrading=upgradingRound||saved.replayBasis?.version===1;
  // Preserve the exact old session before the one-time rules upgrade. Keeping
  // the same live key lets Faith refresh her existing link without losing it.
  if(upgrading)try{if(!sessionStorage.getItem(LEGACY_BACKUP))sessionStorage.setItem(LEGACY_BACKUP,savedText);}catch{saveWarning='The saved hunt is restored, but this browser could not archive its old version. Keep this tab open.';}
  round=saved.round?upgradeHuntRound(saved.round):null;replayBasis=saved.replayBasis?upgradeHuntRound(saved.replayBasis):null;
  palette=typeof saved.palette==='string'?saved.palette:randomUUID();
  lastAttempt=saved.lastAttempt??null;flight=upgradingRound?null:saved.flight??null;
  if(upgrading){
   upgradeNotice=round?.migration?.notice??'Game updated: your collected money is saved. New hunts have no dud gifts.';
   const last=upgradingRound?round?.opened.at(-1):null;
   // The committed old reward is retained, but its old animation does not
   // restart as a new reward after the rules change.
   if(last)Object.assign(last,{startAt:Date.now()-2501,revealAt:Date.now()-1401,finishAt:Date.now()-1});
   try{sessionStorage.setItem(SESSION,JSON.stringify({round,flight,replayBasis,palette,lastAttempt}));}catch{saveWarning='Your collected money is restored, but this browser could not save the update. Keep this tab open to finish.';}
  }
  if(flight){
   const last=round?.opened.at(-1);
   if(!last||last.id!==flight.id||!['startAt','revealAt','finishAt'].every(key=>Number.isFinite(flight[key]))||flight.startAt>flight.revealAt||flight.revealAt>=flight.finishAt)throw Error('Invalid saved reveal.');
   if(flight.finishAt<=Date.now())flight=null;
  }
  if(round?.completedAt!=null&&!flight)finalPlayed=round.id;
  nextAt=Math.max(Date.now(),(round?.opened.at(-1)?.finishAt??round?.startedAt??Date.now())+(round?.opened.length?300:620));
 }
}catch{round=null;flight=null;replayBasis=null;saveWarning='This preview round could not be restored. Start a new hunt; your other games are untouched.';}
if(round&&HUNT_RANGES.some(range=>range.id===round.range?.id)){prefs.rangeId=round.range.id;prefs.viewer=round.viewer;}
const audio=createHuntAudio();audio.setVolume(prefs.volume);
const view=createHuntView($('#hunt-view'),{onPick:cell=>requestPick(cell)});
$('#hunt-viewer').value=prefs.viewer;$('#hunt-volume').value=String(prefs.volume);$('#hunt-volume-value').textContent=prefs.volume+'%';
const ranges=$('#hunt-ranges');
for(const range of HUNT_RANGES){
 const button=document.createElement('button');button.type='button';button.dataset.range=range.id;
 const title=document.createElement('strong'),amount=document.createElement('span');title.textContent=range.name;amount.textContent=money(range.min*100)+'–'+money(range.max*100);
 button.append(title,amount);button.addEventListener('click',()=>start(range.id));ranges.append(button);
}
function message(text){$('#hunt-status').textContent=text;}
function persist(){
 try{sessionStorage.setItem(SESSION,JSON.stringify({round,flight,replayBasis,palette,lastAttempt}));}catch{saveWarning='This browser could not save this hunt. Keep this tab open to finish.';}
 try{localStorage.setItem(PREFS,JSON.stringify(prefs));}catch{saveWarning='This browser could not save preview preferences.';}
 if(saveWarning)message(saveWarning);
}
function project(source){
 if(!source)return null;const result=publicHuntRound(source);result.colorSeed=palette;
 for(let index=0;index<result.opened.length;index++)for(const key of ['startAt','revealAt','finishAt','opening'])if(source.opened[index][key]!==undefined)result.opened[index][key]=source.opened[index][key];
 return result;
}
function prizeText(prize,shot){
 const zeroStart=round?.payoutVersion===1,finish=huntFinishMultiplier({prize});
 if(finish>1)return prizeText({...prize,finishMultiplier:1},shot)+' · Final ×'+finish+' · '+money(shot.totalAfter/finish)+' → '+money(shot.totalAfter);
 if(prize.kind==='cash'){const award=prize.awardedCents??prize.baseCents;const factor=prize.baseCents?award/prize.baseCents:1;return (factor>1?money(prize.baseCents)+' ×'+factor+' = ':'')+money(award)+(zeroStart?' collected':' bonus cash');}
 if(prize.kind==='chain')return 'Chain Reaction · '+(shot?.chainGranted??prize.granted??prize.value)+' linked gifts';
 if(prize.kind==='coal')return 'Earlier pick · saved before the update';
 const label={multiply:'×'+prize.value+(zeroStart?' total boost':' bonus boost'),double:'Double next cash',row:'+1 row',column:'+1 column',extra:'+'+(prize.granted??prize.value)+' picks'}[prize.kind]??'Bonus';
 return label+(prize.chargeCashoutCents?' · Double paid '+money(prize.chargeCashoutCents):'');
}
function render(){
 view.update({round:project(round),flight,reset,themeId:prefs.themeId});
 for(const button of ranges.children)button.setAttribute('aria-pressed',String(button.dataset.range===prefs.rangeId));
 $('#hunt-auto').textContent=autoplay?'Pause autoplay':'Watch a round';$('#hunt-auto').setAttribute('aria-pressed',String(autoplay));
 const history=$('#hunt-history');history.replaceChildren();
 if(round&&round.payoutVersion!==1){const secured=document.createElement('li');secured.className='gh-secured-history';secured.textContent=money(round.bankCents)+' secured at the start';history.append(secured);}
 for(const shot of (round?.opened??[]).filter(shot=>shot.id!==flight?.id||Date.now()>=flight.revealAt).slice(-8).reverse()){
  const li=document.createElement('li'),label=document.createElement('span'),amount=document.createElement('strong');label.textContent=(shot.automatic?'Chain '+shot.chainIndex+' · ':'')+prizeText(shot.prize,shot);amount.textContent=money(shot.totalAfter);li.append(label,amount);history.append(li);
 }
 $('#hunt-view').dataset.auto=String(autoplay);$('#hunt-view').dataset.roundId=round?.id??'';
 $('#hunt-reveal').hidden=round?.completedAt==null||!!flight;
 $('#hunt-replay').textContent=replayBasis?.migration?'Start updated hunt':'Replay this board';
 $('#hunt-comparison-note').textContent=replayBasis?.migration?'Your earlier hunt is preserved. Start an updated hunt for the full bonus board.':lastAttempt?'Previous path: '+money(lastAttempt.total)+' from '+lastAttempt.picks+' presents. Replay to try another route.':'Same presents, different route. Replay restores the exact gifts and colours.';
}
function forgetAudit(){const audit=$('#hunt-unopened');audit.hidden=true;audit.replaceChildren();}
function useRound(next,{replaying=false}={}){
 audio.stop();round=next;flight=null;reset=null;queuedPick=false;autoplay=false;nextAt=Date.now()+620;revealPlayed=null;finalPlayed=null;forgetAudit();
 if(!replaying){palette=randomUUID();replayBasis=structuredClone(round);lastAttempt=null;}
 prefs.rangeId=round.range.id;prefs.viewer=round.viewer;persist();render();
}
function start(id=prefs.rangeId){
 try{audio.unlock();useRound(startHuntRound({rangeId:id,viewer:$('#hunt-viewer').value.trim(),zeroStart:true}));message('Starting at $0. Five picks to build your total.');return true;}
 catch(error){message(error.message);return false;}
}
function replay(){
 audio.unlock();if(!replayBasis){message('Start a hunt first. Replay will restore the same presents.');return;}
 try{const updated=!!replayBasis.migration;if(round?.opened.length)lastAttempt={total:totalHunt(round),picks:round.opened.length,completed:round.completedAt!=null};useRound(replayHuntRound(replayBasis,{now:Date.now()}),{replaying:!updated});message(updated?'Updated hunt ready. Every gift gives cash or a useful bonus.':'Same gifts restored. Choose another starting point.');}catch(error){message(error.message);}
}
function beginPick(cell=null){
 if(!round||round.completedAt!=null||flight)return;
 try{
  const cells=availableHuntCells(round),selected=round.chainQueue[0]??cell??cells[randomInt(cells.length)];
  const beforeRound=project(round),at=Date.now(),shot=openHunt(round,selected,at);
  const revealMs=shot.automatic?880:1100+(shot.index%3)*90;
  const readMs=huntFinishMultiplier(shot)>1?1800:shot.prize.kind==='cash'?1180:1440;
  Object.assign(shot,{startAt:at,revealAt:at+revealMs,finishAt:at+revealMs+readMs,opening:shot.index===0&&at-round.startedAt<620});
  flight={...project(round).opened.at(-1),beforeRound};reset=null;revealPlayed=null;forgetAudit();persist();render();
  message(shot.automatic?'Chain · opening linked present '+shot.chainIndex+'.':'Opening your chosen present…');
 }catch(error){queuedPick=false;autoplay=false;message(error.message);render();}
}
function requestPick(cell=null){
 audio.unlock();if(round?.completedAt!=null&&flight){message('This hunt is finishing. New hunt and Reset are ready whenever you are.');return;}
 if(!round||round.completedAt!=null){if(!start())return;}
 if(cell!==null&&!availableHuntCells(round).includes(cell))return;
 if(flight||Date.now()<nextAt||round.chainQueue.length){queuedPick=cell??true;message(cell===null?'One pick queued after this reveal and its chain.':'Your present is queued after this reveal and its chain.');return;}
 beginPick(cell);
}
function clearRound(){
 audio.unlock();audio.stop();autoplay=false;queuedPick=false;nextAt=0;reset=round?{round:project(round),at:Date.now()}:null;
 round=null;flight=null;forgetAudit();audio.reset();persist();render();message('Reset. Start a new hunt, or Replay the same board.');
}
function showOtherChoices(){
 if(round?.completedAt==null||flight){message('Finish this hunt before looking inside the unopened presents.');return;}
 const audit=$('#hunt-unopened');audit.replaceChildren();const title=document.createElement('strong');title.textContent='What was left on this board';audit.append(title);const list=document.createElement('ul');
 for(const [cell,entry]of Object.entries(round.assignments??{})){if(!entry?.prize)continue;const [row,col]=cell.split(':').map(Number),li=document.createElement('li');li.textContent='Row '+(row+1)+', position '+(col+1)+': '+prizeText(entry.prize);list.append(li);}
 if(!list.children.length){const li=document.createElement('li');li.textContent='Every present opened!';list.append(li);}audit.append(list);audit.hidden=false;
}
$('#hunt-start').addEventListener('click',()=>start());$('#hunt-open').addEventListener('click',()=>requestPick());$('#hunt-reset').addEventListener('click',clearRound);$('#hunt-replay').addEventListener('click',replay);$('#hunt-reveal').addEventListener('click',showOtherChoices);
$('#hunt-auto').addEventListener('click',()=>{
 audio.unlock();if(autoplay){autoplay=false;message('Autoplay paused. Finish the reveal or choose a present.');render();return;}
 if(!round||(round.completedAt!=null&&!flight)){if(!start())return;}autoplay=true;nextAt=Math.max(nextAt,Date.now()+250);message('Watching this route. Pause and Reset stay available.');render();
});
$('#hunt-volume').addEventListener('input',event=>{prefs.volume=Number(event.target.value);audio.unlock();audio.setVolume(prefs.volume);$('#hunt-volume-value').textContent=prefs.volume+'%';persist();});
$('#hunt-viewer').addEventListener('input',()=>{prefs.viewer=$('#hunt-viewer').value;persist();});
function setBackground(){const choice=['dark','light','stream',...(holidayMode?['checker']:[])].includes(prefs.background)?prefs.background:'dark';document.body.dataset.previewBackground=choice;$('.vg-preview').dataset.background=choice;$('#hunt-background').value=choice;}
$('#hunt-background').addEventListener('change',event=>{prefs.background=event.target.value;setBackground();persist();});setBackground();
if(holidayMode)createHolidayControls({themeId:prefs.themeId,onChange:themeId=>{
 prefs.themeId=themeId;persist();render();
}});
const timer=setInterval(()=>{
 if(disposed)return;const now=Date.now();if(reset&&now-reset.at>=650){reset=null;render();}
 if(round&&round.completedAt==null&&now-round.startedAt<620)audio.intro(round,{elapsedMs:now-round.startedAt});
 if(flight){
  if(now<flight.revealAt)audio.unwrap(flight,{elapsedMs:now-flight.startAt,themeId:prefs.themeId});
  if(now>=flight.revealAt&&revealPlayed!==flight.id){revealPlayed=flight.id;if(now<flight.finishAt)audio.reveal(flight,{elapsedMs:now-flight.revealAt});render();message(prizeText(flight.prize,flight)+'. Total '+money(flight.totalAfter)+'.');}
  if(now>=flight.finishAt){
   const finished=flight;if(now-finished.finishAt>=500)audio.stop();flight=null;
   if(round.completedAt!=null){autoplay=false;queuedPick=false;nextAt=0;lastAttempt={total:totalHunt(round),picks:round.opened.length,completed:true};if(finalPlayed!==round.id){finalPlayed=round.id;if(now-finished.finishAt<500)audio.finale();}message('Hunt complete: '+money(totalHunt(round))+'. Total stays until Reset or a new round.');}
   else{nextAt=finished.finishAt+300;message(round.chainRemaining?'Chain Reaction continues…':'Choose your next present. '+round.remaining+' picks remain.');}
   persist();render();
  }
 }
 if(round&&round.completedAt==null&&!flight&&now>=nextAt){
  if(round.chainQueue.length)beginPick(round.chainQueue[0]);
  else if(queuedPick){const chosen=queuedPick;queuedPick=false;if(typeof chosen==='string'&&!availableHuntCells(round).includes(chosen))message('That gift opened during the chain. Choose another present.');else beginPick(typeof chosen==='string'?chosen:null);}
  else if(autoplay)beginPick();
 }
},40);
// The holiday gallery opens with a playable board on a first visit. Reloads,
// including a deliberately cleared board, retain their exact saved state.
if(holidayMode&&!savedSessionExists&&!round&&!saveWarning)useRound(startHuntRound({rangeId:prefs.rangeId,viewer:prefs.viewer,zeroStart:true}));
render();message(saveWarning||upgradeNotice||(round?(holidayMode?'Choose any surprise. Switch themes to compare the same board.':'Hunt restored with the same presents and collected money.'):'Choose a range. Start at $0 and build your total with each surprise.'));
window.addEventListener('pagehide',()=>{disposed=true;clearInterval(timer);persist();view.dispose();audio.dispose();},{once:true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
