import {DEFAULT_PINATA,startPinata,swingPinata,advancePinata,HOLD_MS,CLEAR_MS} from './pinata-game.js';
import {createPinataView} from './pinata-view.js';
import {beginPreviewClear} from './pinata-exit.js';
import {PINATA_THEMES,pinataTheme} from './pinata-theme.js';

const $=s=>document.querySelector(s);
const birthdayLabels=[...document.querySelectorAll('#scene option,[data-time],[data-exit]')].map(el=>({el,text:el.textContent}));
function renderTheme(){
 const theme=pinataTheme($('#theme').value),look=PINATA_THEMES[theme],christmas=theme==='christmas';
 $('#preview-eyebrow').textContent=look.label.toUpperCase()+' · ANIMATION STUDIO';
 $('#preview-title').textContent=christmas?'A little Christmas jackpot.':'A little birthday jackpot.';
 document.title=look.title+' — animation close-up';
 for(const {el,text} of birthdayLabels)el.textContent=christmas?text.replaceAll('Grand Royal','Grand Christmas').replaceAll('Birthday','Christmas').replaceAll('Royal','Royal Christmas'):text;
 if(christmas)$('#scene option[value="multiply"]').textContent='Christmas multiplier';
}
let time=0,playing=false,last=performance.now(),base,maxTime=4800;
const resetScenes=['reset','royal-reset','grand-reset'];
const rewardNextScenes=['cash-next','multiply-next','extra-next'];
const exitScenes=['exit','royal-exit','grand-exit','large-exit',...resetScenes],resetAt=3200;
$('#quiet').checked=matchMedia('(prefers-reduced-motion:reduce)').matches;
const view=createPinataView($('#art-preview'),{preview:true,clock:()=>time,quiet:()=>$('#quiet').checked});
function scene(){
 renderTheme();
 const mode=$('#scene').value,preset=structuredClone(DEFAULT_PINATA),finish=['tier-0','tier-1','tier-2','break','last-multiply','large',...exitScenes].includes(mode);
 preset.theme=$('#theme').value;
 maxTime=exitScenes.includes(mode)&&!resetScenes.includes(mode)?9200:4800;$('#time').max=maxTime;
 for(const b of document.querySelectorAll('[data-exit]'))b.disabled=!exitScenes.includes(mode)||(Number(b.dataset.exit)>450&&!resetScenes.includes(mode));
 if(mode==='large'||mode==='large-exit'){preset.outcomes[0].value=1000000;preset.outcomes[1].value=1000000;preset.outcomes[3].value=5;}
 if(mode.startsWith('tier-')||['exit','royal-exit','grand-exit',...resetScenes].includes(mode)){const tier=mode.startsWith('tier-')?Number(mode.at(-1)):mode.startsWith('grand')?2:mode.startsWith('royal')?1:0,amount=[75,750,2500][tier];preset.outcomes[0].value=amount;preset.outcomes[1].value=amount;}
 if(mode==='worn'){preset.outcomes[4].value=3;preset.maxSwings=12;}
 if(finish)preset.swings=3;
 base=startPinata(preset,preset.theme==='christmas'?'Christmas VIP':'Birthday VIP',0);
 if(finish){
  swingPinata(base,-4000,{forcedIndex:0});advancePinata(base,-2500);
  swingPinata(base,-2000,{forcedIndex:mode==='last-multiply'?1:3});advancePinata(base,-500);
 }
 if(['second','multiply','extra','worn','between-back','multiply-next','extra-next'].includes(mode)){
  swingPinata(base,-14000,{forcedIndex:0});advancePinata(base,-12500);
 }
 if(mode==='worn')for(let i=0;i<6;i++){
  swingPinata(base,-12000+i*1800,{forcedIndex:i%2===0?4:0});advancePinata(base,-10500+i*1800);
 }
 swingPinata(base,0,{forcedIndex:['multiply','last-multiply','multiply-next'].includes(mode)?3:['extra','extra-next'].includes(mode)?4:finish?1:0});time=0;playing=false;render();
}
function render(){
 const mode=$('#scene').value;let round=structuredClone(base),readyAt=null;advancePinata(round,time);
 if(!exitScenes.includes(mode))round.hideAt=null;
 if(mode==='intro')readyAt=0;
 if(mode==='between'||mode==='between-back'||rewardNextScenes.includes(mode)){const nextAt=rewardNextScenes.includes(mode)?1500:1850;if(mode==='between-back'){round=structuredClone(base);advancePinata(round,time);}if(time>=nextAt){advancePinata(round,nextAt);swingPinata(round,nextAt,{forcedIndex:0});advancePinata(round,time);}}
 if(resetScenes.includes(mode)){if(time<resetAt)round.hideAt=null;else if(time<resetAt+CLEAR_MS)round=beginPreviewClear(round,resetAt);else{round=null;readyAt=resetAt+CLEAR_MS;}}
 view.update({serverNow:time,widget:base.preset,round},{readyAt});
 $('#time').value=Math.round(time);$('#time-label').textContent=(time/1000).toFixed(2)+'s';$('#pause').textContent=playing?'Pause':'Play';
}
const params=new URLSearchParams(location.search),requested=params.get('scene');
if(params.get('theme')==='christmas')$('#theme').value='christmas';
if(['tier-0','tier-1','tier-2','intro','between','between-back','hit','second','multiply','extra','worn','break','last-multiply','large',...exitScenes,...rewardNextScenes].includes(requested))$('#scene').value=requested;
$('#scene').onchange=scene;
$('#theme').onchange=scene;
$('#backdrop').onchange=e=>{$('.preview-wrap').dataset.bg=e.target.value;};
$('#replay').onclick=()=>{time=0;playing=true;last=performance.now();render();};
$('#pause').onclick=()=>{playing=!playing;if(time>=maxTime)time=0;last=performance.now();render();};
$('#time').oninput=e=>{time=Number(e.target.value);playing=false;render();};
for(const button of document.querySelectorAll('[data-time]'))button.onclick=()=>{time=Number(button.dataset.time);playing=false;render();};
for(const button of document.querySelectorAll('[data-exit]'))button.onclick=()=>{time=(resetScenes.includes($('#scene').value)?resetAt:base.flight.finishAt+HOLD_MS)+Number(button.dataset.exit);playing=false;render();};
function tick(now){if(playing){time=Math.min(maxTime,time+Math.min(100,now-last)*Number($('#speed').value));if(time>=maxTime)playing=false;render();}last=now;frame=requestAnimationFrame(tick);}
scene();let frame=requestAnimationFrame(tick);
window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);view.dispose();},{once:true});
