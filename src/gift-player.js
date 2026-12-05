import {bindVersionPicker} from './version-picker.js';
import {createGiftThemeSaveQueue} from './gift-theme-save.js';
import {createLiveGiftView,liveGiftTotal,isHuntPresentation} from './gift-live-view.js';
import {fillGiftThemes,giftThemeName,giftThemeAction,isHolidayGift} from './gift-theme-controls.js';
import {connectGiftControl,connectGiftDisplay} from './gift-session.js';
import {createLiveGiftAudio} from './gift-live-audio.js';
import {bindGiftVolume} from './gift-mixer.js';
import {money,giftModifierDue} from './gift-game.js';
import {renderGiftRangeButtons} from './gift-range-controls.js';
import {giftRangeText} from './gift-ranges.js';
import {bindGiftPreviewVisibility} from './gift-preview-visibility.js';
const $=s=>document.querySelector(s),overlay=document.documentElement.classList.contains('gift-overlay'),audio=createLiveGiftAudio();
let versionPicker,session,snapshot,connected=false,pending=false,viewReady=false,readiness='Loading gifts…',error='',volumeTarget=null,volumeVersion=0,commandVersion=0;
const themeSaves=createGiftThemeSaveQueue(value=>session.setTheme(value));
if(!overlay)fillGiftThemes($('#live-holiday-theme'));
const releasePreviewVisibility=overlay?()=>{}:bindGiftPreviewVisibility({audio,button:$('#live-sound'),offLabel:'Preview sound off'});
const mixer=overlay?null:bindGiftVolume($('#gift-mixer'),audio,changeVolume);
const view=createLiveGiftView($('#gift-control-preview'),{interactive:!overlay,onPick:pick,onReady(){viewReady=true;render();},onError(e){error=e.message;render();},audio});
if(overlay){try{audio.setEnabled(true);}catch{}}
document.addEventListener('pointerdown',()=>{try{audio.unlock();}catch{}},{once:true});
function render(){
 const needsRange=!overlay&&!snapshot?.round&&snapshot?.controls?.ranges.some(r=>r.min!==null);
 const heldTotal=overlay&&(snapshot?.round?.holdFinal&&snapshot.round.completedAt!=null||!!snapshot?.reset);
 if(snapshot)view.update(snapshot,{preview:!overlay,canPick:connected&&!pending&&!needsRange,show:!overlay||connected||heldTotal});
 if(overlay){if(!connected&&!heldTotal)view.hide();return;}
 versionPicker?.update(snapshot,connected&&!pending&&volumeTarget===null&&themeSaves.target===null);mixer.setEnabled(connected);
 const r=snapshot?.round,busy=!!r?.flight,finished=r?.completedAt!==null&&!!r;
 $('#live-unwrap').disabled=false;$('#end-round').disabled=false;
 $('#live-unwrap').textContent=!viewReady?'Loading gifts…':busy?'Unwrapping…':finished?'Total revealed':giftThemeAction(r?.live?.themeId??themeSaves.target??snapshot?.widget?.holidayTheme);
 $('#viewer').disabled=false;
 $('#live-holiday-theme').value=themeSaves.target??snapshot?.widget?.holidayTheme??'candy';
 $('.range-weighting-note').textContent=isHolidayGift(snapshot?.widget)?'New rounds start at $0. Gifts and multipliers build your total; a final boost is shown on the last gift when needed to finish in range.':'Range totals favor the lower end: about 75% in the lower half. Higher totals remain possible.';
 renderGiftRangeButtons($('#live-ranges'),snapshot?.controls?.ranges,{alwaysEnabled:true,activeId:snapshot?.controls?.activeRange?.id,onStart:startRange});
 const active=snapshot?.controls?.activeRange;
 $('#live-range-status').textContent=active?active.name+' · '+giftRangeText(active)+' final total. A game button starts a fresh round; Reset fades out the display.':needsRange?'Enter a viewer, then choose a game. Its final total includes all multipliers and bonus picks.':'Set your four ranges in Edit gift games. Your saved prize setup is available until then.';
 $('#control-status').textContent=error||(!viewReady?'Loading gifts…':!connected?readiness:busy?'Opening one present…':finished?money(liveGiftTotal(r))+' total. Stays on screen until you press Reset.':r?r.remaining+' pick'+(r.remaining===1?'':'s')+' left. Choose any wrapped present.':snapshot?.lastResult?'Ready for the next viewer. Last total: '+money(snapshot.lastResult.totalCents):'First pick: appear + unwrap. Last pick: total reveal.');
 if(!error&&connected&&!busy&&!finished&&!isHuntPresentation(r)&&giftModifierDue(r))$('#control-status').textContent+=' A modifier is guaranteed on this pick.';
}
function receive(next){const previous=snapshot?.round;snapshot=next;const volume=volumeTarget??next.audio?.volume;if(overlay)audio.setVolume(volume);else{mixer.update(volume);$('#control-name').textContent=next.widget.name;document.title=next.widget.name+' — Gift Pile';if(previous&&!next.round)$('#viewer').value='';if(next.round&&next.round.id!==previous?.id&&document.activeElement!==$('#viewer'))$('#viewer').value=next.round.viewer;}render();}
async function changeTheme(value){
 if(!session){$('#holiday-save-status').textContent='Settings are still loading. Please choose the look again in a moment.';return;}
 const {id:version,promise:task}=themeSaves.select(value);
 const status=$('#holiday-save-status');$('#retry-holiday-save').hidden=true;status.classList.remove('error');status.textContent='Saving this look…';
 window.dispatchEvent(new CustomEvent('shared-settings-dirty'));
 try{const next=await task;if(themeSaves.isCurrent(version)){themeSaves.finish(version);if(next)receive(next);status.textContent=giftThemeName(value)+' saved. Starts with your next game; your OBS link stays the same.';window.dispatchEvent(new CustomEvent('shared-settings-clean'));}}
 catch(e){if(themeSaves.isCurrent(version)){status.classList.add('error');status.textContent=e.status===409?'Settings changed on another page. Use Load latest above, then choose your look again.':'This look was not saved. Retry before starting the next game. '+e.message;$('#retry-holiday-save').hidden=false;}}
 finally{if(themeSaves.isCurrent(version))render();}
}
async function changeVolume(value){
 // Keep the thumb under the user's hand while serialized saves/heartbeats arrive.
 volumeTarget=value;const version=++volumeVersion;$('#volume-status').textContent='';
 try{await session.setVolume(value);}catch(e){if(version===volumeVersion)$('#volume-status').textContent='Volume could not be saved. '+e.message;}
 finally{if(version===volumeVersion){volumeTarget=null;mixer.update(snapshot?.audio?.volume);}}
}
async function pick(cell=null){
 if(overlay)return;
 if(!session||!viewReady){error='The presents are still loading. Game buttons and Reset remain available.';render();return;}
 if(pending||snapshot?.round?.flight){error='Opening this present. You can start a new game or press Reset at any time.';render();return;}
 if(!snapshot?.round&&snapshot?.controls?.ranges.some(r=>r.min!==null)||snapshot?.round?.completedAt!==null&&snapshot?.round){error='Choose a game button to start a fresh round.';render();return;}
 const request=++commandVersion;pending=true;error='';render();try{if(audio.enabled)audio.unlock();const next=await session.unwrap($('#viewer').value,cell);if(request===commandVersion)receive(next);}catch(e){if(request===commandVersion)error=e.message;}finally{if(request===commandVersion)pending=false;render();}
}
async function startRange(id){
 if(overlay)return;if(!session){error='Loading saved settings. Try this game button again in a moment.';render();return;}
 const request=++commandVersion;pending=true;error='';render();try{if(audio.enabled)audio.unlock();await themeSaves.wait();if(request!==commandVersion)return;const next=await session.restartRange(id,$('#viewer').value);if(request===commandVersion)receive(next);}catch(e){if(request===commandVersion)error=e.message;}finally{if(request===commandVersion)pending=false;render();}
}
async function endRound(){
 if(overlay)return;if(!session){error='The game is still loading; no round has started here.';render();return;}
 const request=++commandVersion;pending=true;error='';render();try{if(audio.enabled)audio.unlock();const next=await session.endRound();if(request===commandVersion)receive(next);}catch(e){if(request===commandVersion)error=e.message;}finally{if(request===commandVersion)pending=false;render();}
}
async function init(){
 if(overlay){session=connectGiftDisplay(receive,value=>{connected=value;render();});}
 else{
  session=await connectGiftControl(new URLSearchParams(location.search).get('id'),receive,(value,text)=>{connected=value;readiness=text;$('#connection-status').textContent=text;render();});
  versionPicker=bindVersionPicker($('#saved-version-controls'),session,{editor:'gifts.html',onSwitch(){error='';render();}});$('#live-display-url').value=session.displayURL;$('#open-display').href=session.displayURL;
  $('#copy-live').disabled=false;
  $('#copy-live').addEventListener('click',async()=>{const notice=$('#stream-copy-status');notice.hidden=false;try{await navigator.clipboard.writeText(session.displayURL);notice.textContent='Display link copied. Paste it into an OBS Browser Source at 420 × 460.';}catch{$('#stream-link-details').open=true;$('#live-display-url').focus();$('#live-display-url').select();notice.textContent='Select and copy the display address below, then paste it into OBS.'}});
 }
 session.start();
}
if(!overlay)window.addEventListener('shared-settings-discard',()=>{
 // A rejected or queued style is a local edit. Loading latest abandons it;
 // the shared store preserves the viewer's active round independently.
 themeSaves.discard();commandVersion++;pending=false;error='';
 $('#retry-holiday-save').hidden=true;$('#holiday-save-status').classList.remove('error');
 $('#holiday-save-status').textContent='Latest saved look loaded. Game buttons and Reset are ready.';render();
});
if(!overlay){$('#retry-holiday-save').addEventListener('click',()=>void changeTheme($('#live-holiday-theme').value));$('#live-holiday-theme').addEventListener('change',event=>void changeTheme(event.target.value));$('#end-round').addEventListener('click',()=>void endRound());$('#gift-controls').addEventListener('submit',e=>{e.preventDefault();void pick();});$('#live-sound').addEventListener('click',()=>{audio.setEnabled(!audio.enabled);$('#live-sound').textContent=audio.enabled?'Preview sound on':'Preview sound off';$('#live-sound').setAttribute('aria-pressed',String(audio.enabled));});window.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat&&!e.target.closest('input,select,textarea,button,a,summary')){e.preventDefault();void pick();}});}
init().catch(e=>{error=e.message;if(overlay){$('#display-help').hidden=false;$('#display-help').textContent=e.message;}else render();});
window.addEventListener('pagehide',()=>{releasePreviewVisibility();session?.dispose();view.dispose();audio.dispose();},{once:true});
