import {createGiftReset} from './gift-reset.js';
import {prepareGiftPlay,giftPlaybackScale} from './gift-playback.js';
import {giftStore,exportGiftSettings,importGiftSettings} from './gift-store.js';
import {GIFT_CLEAR_MS,GIFT_HOLD_MS,DEFAULT_GIFTS,validateGiftWidget,startGiftRound,unwrapGift,advanceGiftRound,eligibleGiftOutcomes,giftModifierDeadline,giftModifierDue,sampleGiftFinale,prizeLabel,giftTotal,money,isGiftExpansion} from './gift-game.js';
import {createLiveGiftView,liveGiftTotal} from './gift-live-view.js';
import {fillGiftThemes,isHolidayGift,giftThemeAction} from './gift-theme-controls.js';
import {isLiveHunt,startLiveHunt,beginLiveHunt,advanceLiveHunt,publicLiveHuntRound} from './gift-hunt-live.js';
import {createLiveGiftAudio} from './gift-live-audio.js';
import {bindGiftPreviewVolume} from './gift-mixer.js';
import {GIFT_CELEBRATIONS,giftCelebrationLevel} from './gift-celebration.js';
import {bindGiftRangeFields,renderGiftRangeButtons} from './gift-range-controls.js';
import {configuredGiftRanges} from './gift-ranges.js';
import {startGiftRange} from './gift-range-round.js';
import {sampleGiftTierFinale} from './gift-finale-preview.js';
import {bindGiftPreviewVisibility} from './gift-preview-visibility.js';
const $=s=>document.querySelector(s),audio=createLiveGiftAudio();
const releasePreviewVisibility=bindGiftPreviewVisibility({audio,button:$('#demo-sound'),offLabel:'Sound off'});
fillGiftThemes($('#holiday-theme'));
bindGiftPreviewVolume($('#gift-mixer'),audio);
const rangeFields=bindGiftRangeFields($('#gift-range-fields'),changed);
let widgets=[],selected=null,dirty=false,draftValue=null,draftError='',demo=null,demoReset=null,ready=false,refreshTimer,draftVersion=0,draftContext=0,draftId=null;
const view=createLiveGiftView($('#gift-preview'),{interactive:true,onPick:pick,onReady(){ready=true;renderDemo();},onError(e){$('#demo-status').textContent=e.message;},audio});
function message(text,error=false){$('#editor-status').textContent=text;$('#editor-status').classList.toggle('error',error);}
function readDraft(){if([...$('#gift-settings').querySelectorAll('input')].some(i=>!i.validity.valid))throw Error('Finish the highlighted settings before playing the demo.');const value=validateGiftWidget({id:selected??draftId??undefined,name:$('#game-name').value,holidayTheme:$('#holiday-theme').value,gameRanges:rangeFields.read(),rangeCashMax:Number($('#range-cash-max').value),side:Number($('#board-size').value),picks:Number($('#pick-count').value),maxSide:Number($('#max-board').value),maxPicks:Number($('#max-picks').value),celebration:{big:Number($('#celebration-big').value),royal:Number($('#celebration-royal').value)},outcomes:[...$('#prize-rows').children].map(r=>({kind:r.querySelector('select').value,value:Number(r.querySelector('.prize-value').value),weight:Number(r.querySelector('.prize-weight').value)}))});draftId=value.id;return value;}
function row(prize={kind:'cash',value:25,weight:10}){
 const r=document.createElement('div');r.className='prize-row';r.innerHTML='<select aria-label="Prize type"><option value="cash">Money $</option><option value="multiply">×Y total</option><option value="extra">Grow board</option><option value="row">Bonus row</option><option value="column">Bonus column</option></select><input class="prize-value" aria-label="Prize value" type="number" required><input class="prize-weight" aria-label="Relative odds" type="number" min="0" max="1000" step=".01" required><output aria-label="Chance"></output><button type="button" aria-label="Remove prize">×</button>';
 const kind=r.querySelector('select'),value=r.querySelector('.prize-value'),weight=r.querySelector('.prize-weight');kind.value=prize.kind;value.value=prize.value;weight.value=prize.weight;
 function typeChanged(change=false){const k=kind.value,fixed=k==='row'||k==='column';value.disabled=fixed;value.min=k==='cash'?'0':k==='multiply'?'2':'1';value.max=k==='cash'?'1000000':k==='multiply'?'10':k==='extra'?'5':'1';value.step=k==='cash'?'.01':'1';if(fixed)value.value=1;else if(change)value.value=k==='multiply'?2:k==='extra'?3:25;value.title=k==='multiply'?'Multiply the final total by this number':isGiftExpansion(k)?'Extra picks awarded with the board expansion':'Dollar amount';}
 typeChanged();kind.addEventListener('change',()=>{typeChanged(true);changed();});
 for(const input of [value,weight])input.addEventListener('input',changed);
 r.querySelector('button').addEventListener('click',()=>{if($('#prize-rows').children.length===1)return message('Keep at least one money prize.',true);r.remove();changed();});$('#prize-rows').append(r);
}
function refresh(){
 clearTimeout(refreshTimer);demo=null;demoReset=null;audio.reset();
 const bonusAllowed=Number($('#max-board').value)>Number($('#board-size').value)&&Number($('#max-picks').value)>Number($('#pick-count').value);
 const startWeight=r=>isGiftExpansion(r.querySelector('select').value)&&!bonusAllowed?0:Number(r.querySelector('.prize-weight').value);
 const total=[...$('#prize-rows').children].reduce((s,r)=>s+startWeight(r),0);
 for(const r of $('#prize-rows').children)r.querySelector('output').textContent=total>0?(startWeight(r)/total*100).toFixed(2).replace(/\.?0+$/,'')+'%':'—';
 $('#add-prize').disabled=$('#prize-rows').children.length>=10;
 try{draftValue=readDraft();draftError='';}catch(e){draftError=e.message;}
 const holiday=isHolidayGift(draftValue);$('#holiday-rules').hidden=!holiday;
 for(const section of document.querySelectorAll('[data-classic-settings]'))section.hidden=holiday;
 $('#celebration-rule').textContent=draftError?'Finish the settings to preview celebration levels.':'Standard below '+money(Math.round(draftValue.celebration.big*100))+'. Big win from '+money(Math.round(draftValue.celebration.big*100))+'. Royal win from '+money(Math.round(draftValue.celebration.royal*100))+'.';
 $('#celebration-summary').textContent=draftError?'':money(Math.round(draftValue.celebration.big*100))+' / '+money(Math.round(draftValue.celebration.royal*100));
 const guaranteed=!draftError&&giftModifierDeadline(draftValue)>0;
 $('#modifier-rule').textContent=draftError?'Finish the settings to check the modifier guarantee.':guaranteed?'Modifier guaranteed by pick 3. If the first two picks reveal money, the third draws only from available modifiers, using their relative odds.':draftValue.picks<3?'The modifier guarantee applies to rounds with at least 3 starting picks. This shorter round uses normal odds.':'To guarantee a modifier, add a multiplier or an available board bonus with odds above zero. This setup currently uses normal odds.';
 $('#modifier-rule').classList.toggle('inactive',!guaranteed);
 $('#gift-preview').style.opacity=draftError?'.45':'1';
 const select=$('#demo-prize'),previous=select.value;select.replaceChildren(new Option('Random prize',''));
 if(!draftError)draftValue.outcomes.forEach((o,i)=>{if(o.weight>0)select.add(new Option(prizeLabel(o),String(i)));});
 if([...select.options].some(o=>o.value===previous))select.value=previous;
 renderDemo();
}
function changed(){draftVersion++;window.dispatchEvent(new CustomEvent('shared-settings-dirty'));dirty=true;$('#save-game').textContent=selected?'Save changes':'Create game';clearTimeout(refreshTimer);refreshTimer=setTimeout(refresh,120);}
function savedAddress(id){if(id){const link=new URL(location.href);link.searchParams.set('id',id);history.replaceState(null,'',link);}}
function edit(w){draftVersion++;draftContext++;draftId=w.id??null;window.dispatchEvent(new CustomEvent('shared-settings-clean'));savedAddress(w.id);rangeFields.set(w.gameRanges);selected=w.id??null;dirty=false;$('#game-name').value=w.name;$('#holiday-theme').value=w.holidayTheme??'candy';$('#range-cash-max').value=w.rangeCashMax??25;$('#board-size').value=w.side;$('#pick-count').value=w.picks;$('#max-board').value=w.maxSide;$('#max-picks').value=w.maxPicks;$('#celebration-big').value=w.celebration.big;$('#celebration-royal').value=w.celebration.royal;$('#prize-rows').replaceChildren();w.outcomes.forEach(row);$('#save-game').textContent=selected?'Save game':'Create game';$('#duplicate').disabled=!selected;message('');refresh();list();links();}
async function saveDraft(duplicate=false){
 const version=draftVersion,context=draftContext;
 try{
  const draft=readDraft(),w=await giftStore.save(duplicate?{...draft,id:undefined,name:draft.name.slice(0,34)+' copy'}:draft);
  widgets=giftStore.list();
  // A finished request must not switch back to a form the user has left.
  if(context!==draftContext){list();return;}
  if(version===draftVersion){edit(w);message(duplicate?'Created a separate gift game.':'Saved. Ready for the next viewer.');return;}
  // First saves adopt their accepted ID without replacing edits made meanwhile.
  // Later saves update this same game, rather than creating another widget.
  if(!duplicate&&!selected){selected=w.id;draftId=w.id;savedAddress(w.id);$('#duplicate').disabled=false;}
  dirty=true;window.dispatchEvent(new CustomEvent('shared-settings-dirty'));$('#save-game').textContent=selected?'Save changes':'Create game';list();links();
  message(duplicate?'Created a separate gift game. Your latest edits are not saved.':'Saved earlier changes. Your latest edits are not saved.');
 }catch(e){if(context===draftContext)message(e.message,true);}
}
function list(){const container=$('#gift-list');container.replaceChildren();for(const w of widgets){const b=document.createElement('button');b.className='saved-game';b.type='button';b.textContent=w.name;b.setAttribute('aria-current',String(w.id===selected));b.addEventListener('click',()=>{if(dirty&&!confirm('Discard these unsaved game changes?'))return;edit(w);});container.append(b);}}
function links(){const open=$('#open-controls'),live=$('#open-live'),input=$('#gift-display-url');if(!selected){live.removeAttribute('href');live.setAttribute('aria-disabled','true');live.textContent='Save this game first';open.removeAttribute('href');open.textContent='Save this game first';input.value='Save this game to create its display link.';$('#copy-display').disabled=true;return;}const url=new URL('./gift-display.html',location.href);url.hash='room='+giftStore.displayKey();input.value=url.href;open.href='./gift-play.html?id='+encodeURIComponent(selected);open.textContent='Open controls ↗';live.href=open.href;live.removeAttribute('aria-disabled');live.textContent='Open live game →';$('#copy-display').disabled=false;}
function previewRound(value){return isLiveHunt(value)?publicLiveHuntRound(value):value;}
function renderDemo(){
 if(!draftValue)return;
 const holiday=isHolidayGift(draftValue),hunt=isLiveHunt(demo),needsRange=!demo&&(holiday||configuredGiftRanges(draftValue).length>0);
 renderGiftRangeButtons($('#demo-ranges'),draftValue.gameRanges,{alwaysEnabled:true,activeId:demo?.privateRange?.id??demo?.range?.id,onStart:startDemoRange});
 $('#manual-demo-prize').hidden=holiday||configuredGiftRanges(draftValue).length>0;
 const reset=demoReset?{...demoReset,round:previewRound(demoReset.round)}:null;
 view.update({widget:draftValue,round:previewRound(demo),reset,serverNow:Date.now()},{preview:true,canPick:!draftError&&ready&&!needsRange});
 const busy=!!demo?.flight,finished=demo?.completedAt!=null;
 $('#demo-unwrap').disabled=false;$('#demo-reset').disabled=false;$('#demo-finale').disabled=!ready||!!draftError;
 $('#demo-unwrap').textContent=busy?'Opening…':finished?'Total revealed':giftThemeAction(demo?.live?.themeId??draftValue.holidayTheme);
 if(!hunt&&!holiday){
  const eligible=eligibleGiftOutcomes(demo??{preset:draftValue,side:draftValue.side,allocated:draftValue.picks});
  for(const option of $('#demo-prize').options)if(option.value!=='')option.disabled=eligible[Number(option.value)]?.weight<=0;
  if($('#demo-prize').selectedOptions[0]?.disabled)$('#demo-prize').value='';
 }
 const text=draftError||(needsRange?'Choose a game button above to preview its saved range.':!ready?'Loading gifts…':busy?'Opening your chosen surprise…':finished?money(liveGiftTotal(demo))+' total · '+demo.opened.length+' surprises opened. Press Reset to clear.':demo?demo.remaining+' picks left. Choose any unopened surprise.':'Choose a present to preview your birthday settings.');
 $('#demo-status').textContent=text+(!draftError&&demo&&!hunt&&!busy&&!finished&&giftModifierDue(demo)?' A modifier is guaranteed on this pick.':'');
 $('#demo-status').classList.toggle('error',!!draftError);
}
function pick(cell=null){
 if(!ready||draftError)return;
 if(demo?.flight){$('#demo-status').textContent='This surprise is opening. Game buttons and Reset remain ready.';return;}
 if(demo?.completedAt!=null||!demo&&(isHolidayGift(draftValue)||configuredGiftRanges(draftValue).length)){$('#demo-status').textContent='Choose a game button to start a fresh private preview.';return;}
 try{
  if(audio.enabled)audio.unlock();demoReset=null;
  if(isLiveHunt(demo))beginLiveHunt(demo,cell);
  else{demo??=prepareGiftPlay(startGiftRound(draftValue,'Demo viewer'));const forced=demo.privateRange?'':$('#demo-prize').value;unwrapGift(demo,Date.now(),{cell,forcedIndex:forced===''?null:Number(forced)});}
  renderDemo();
 }catch(e){$('#demo-status').textContent=e.message;}
}
function startDemoRange(id){
 if(!ready||draftError)return;
 try{if(audio.enabled)audio.unlock();const next=isHolidayGift(draftValue)?startLiveHunt(draftValue,id,'Demo viewer'):prepareGiftPlay(startGiftRange(draftValue,id,'Demo viewer'));audio.reset();demoReset=null;demo=next;renderDemo();}catch(e){$('#demo-status').textContent=e.message;}
}
$('#demo-unwrap').addEventListener('click',()=>pick());
$('#demo-reset').addEventListener('click',()=>{if(audio.enabled)audio.unlock();if(demo)demoReset=createGiftReset(demo);demo=null;renderDemo();});
$('#demo-finale').addEventListener('click',()=>{
 if(draftError||isHolidayGift(draftValue))return;
 demoReset=null;audio.reset();const tier=$('#demo-finale-level').value;
 const rangeId=demo?.privateRange?.id??configuredGiftRanges(draftValue)[0]?.id;
 try{
  if(tier===''&&rangeId){
   demo=startGiftRange(draftValue,rangeId,'Demo viewer',Date.now()-120000);
   let time=demo.startedAt;
   while(demo.remaining){const shot=unwrapGift(demo,time);advanceGiftRound(demo,shot.finishAt);time=shot.finishAt;}
   demo.completedAt=Date.now();demo.hideAt=demo.completedAt+GIFT_HOLD_MS;
  }else demo=tier===''?sampleGiftFinale(draftValue):sampleGiftTierFinale(draftValue,Number(tier));
  prepareGiftPlay(demo);renderDemo();
 }catch(e){$('#demo-status').textContent=e.message;}
});
$('#demo-sound').addEventListener('click',()=>{audio.setEnabled(!audio.enabled);$('#demo-sound').textContent=audio.enabled?'Sound on':'Sound off';$('#demo-sound').setAttribute('aria-pressed',String(audio.enabled));});
for(const id of ['holiday-theme','game-name','range-cash-max','board-size','pick-count','max-board','max-picks','celebration-big','celebration-royal'])$('#'+id).addEventListener('input',changed);
$('#add-prize').addEventListener('click',()=>{row();changed();});
$('#gift-settings').addEventListener('submit',e=>{e.preventDefault();void saveDraft();});
$('#new-game').addEventListener('click',()=>{if(dirty&&!confirm('Discard these unsaved game changes?'))return;edit({...structuredClone(DEFAULT_GIFTS),id:undefined,name:'A little something'});});
$('#duplicate').addEventListener('click',()=>{void saveDraft(true);});
$('#copy-display').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('#gift-display-url').value);message('Display link copied.');}catch{$('#gift-display-url').select();message('Select and copy the display link.');}});
$('#export-gifts').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(exportGiftSettings(giftStore.list()),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='faith-gift-pile-settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
$('#import-gifts').addEventListener('change',async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>200000)throw Error('This settings file is too large.');await giftStore.import(importGiftSettings(JSON.parse(await file.text())));widgets=giftStore.list();list();message('Imported gift games. Existing games were kept.');}catch(e){message(e.message,true);}finally{e.target.value='';}});
const timer=setInterval(()=>{if(!demo)return;if(isLiveHunt(demo)?advanceLiveHunt(demo):advanceGiftRound(demo))renderDemo();if(demo?.hideAt&&Date.now()>=demo.hideAt+GIFT_CLEAR_MS*giftPlaybackScale(demo)){demo=null;renderDemo();}},50);
window.addEventListener('pagehide',()=>{releasePreviewVisibility();clearInterval(timer);view.dispose();audio.dispose();},{once:true});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
giftStore.init().then(()=>{widgets=giftStore.list();edit(widgets.find(w=>w.id===new URLSearchParams(location.search).get('id'))??widgets[0]);}).catch(e=>message(e.message,true));

window.addEventListener('shared-settings-updated',()=>{widgets=giftStore.list();const latest=widgets.find(w=>w.id===selected);if(latest)edit(latest);});

window.addEventListener('shared-settings-before-update',event=>{if(dirty)event.preventDefault();});
