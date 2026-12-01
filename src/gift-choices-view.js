import {activeGiftSVG} from './gift-concept-art.js';
import {giftUnwrapMotion,applyGiftUnwrap} from './gift-unwrap-motion.js';
import {giftFinalBow} from './gift-finale-art.js';
import {varietyBonusMotion,varietyCoalArt} from './gift-variety-bonus-motion.js';
import {VARIETY_BONUS_BEATS,varietyBonusKind} from './gift-variety-bonus-timing.js';
import {varietyBoardMotion,varietyBoardCell} from './gift-variety-board-motion.js';
import {varietyPresentationShot,varietyTotalFlow,varietyFinalePresentation} from './gift-variety-presentation.js';
import {giftPrizeMotion,applyGiftPrize,giftPrizeSpark} from './gift-prize-motion.js';
import {giftBarReveal} from './gift-bar-reveal.js';
import {giftTotalFlowArt,applyGiftTotalFlow} from './gift-total-flow.js';
import {GIFT_INTRO_LIGHTS,giftIntroLight} from './gift-intro-motion.js';
import {giftConfetti,pixelConfettiPath} from './gift-finale-motion.js';
import {varietySuspenseMotion,varietyPayoffMotion} from './gift-variety-reveal-motion.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
/** Post-collection bonuses share a saved beat after the ordinary reward clears. */
export function choicesEncoreAt(shot){
 if(!shot||!(Number(shot.encoreGranted)>0||Number(shot.earlyBonusGranted)>0||['encore','capacity'].includes(shot.growthReason)))return null;
 return Number.isFinite(shot.encoreAt)?shot.encoreAt:Number.isFinite(shot.revealAt)?shot.revealAt+1180:null;
}

/** Public-only, clock-derived projection of one persistent board. */
export function choicesBoardPresentation(round,flight,time,{reduced=false}={}){
 const history=(round?.opened??[]).map(shot=>varietyPresentationShot(shot)??shot);
 const current=round?varietyPresentationShot(flight):null,last=history.at(-1);
 const shot=current??(Number.isFinite(last?.finishAt)?last:null);
 const active=!!shot&&time<shot.finishAt;
 const unrevealed=active&&time<shot.revealAt;
 const prior=shot?.beforeRound;
 const encoreAt=choicesEncoreAt(shot),granted=Math.max(0,Number(shot?.encoreGranted)||0),birthdayGranted=Math.max(0,Number(shot?.earlyBonusGranted)||0);
 const waiting=encoreAt!==null&&time<encoreAt;
 const delayedGrowth=encoreAt!==null&&['encore','capacity'].includes(shot.growthReason);
 const layoutFlight=delayedGrowth?{...shot,revealAt:encoreAt}:shot;
 const layout=varietyBoardMotion(round,layoutFlight,time,{reduced,maxDimension:6});
 const opened=new Map(history.filter(item=>item.cell&&(!Number.isFinite(item.revealAt)||time>=item.revealAt)).map(item=>[item.cell,item]));
 // The controller may send the just-committed flight before history is refreshed.
 if(shot&&time>=shot.revealAt)opened.set(shot.cell,shot);
 if(unrevealed)opened.delete(shot.cell);
 const remaining=unrevealed?Number(prior?.remaining??shot.remainingBefore??round?.remaining??0):Math.max(0,Number(round?.remaining??0)-(waiting?granted+birthdayGranted:0));
 const queue=[...(unrevealed?(prior?.chainQueue??shot.chainQueueBefore??[]):round?.chainQueue??[])].filter(cell=>!opened.has(cell));
 const chainRemaining=Number(unrevealed?(prior?.chainRemaining??shot.chainRemainingBefore??queue.length):(round?.chainRemaining??queue.length));
 const pending=unrevealed?(prior?.nextCashMultiplier??shot.nextCashMultiplierBefore??1):(round?.nextCashMultiplier??1);
 return {identity:String(round?.boardId??round?.id??''),rows:layout.rows,cols:layout.cols,layout,opened,
  flight:shot,active,unrevealed,remaining,queue,chainRemaining,pending,
  finalCell:round?.finalCell??null,
  finalPending:!!(unrevealed?(prior?.finalPending??shot.finalPendingBefore??false):round?.finalPending),
  encore:{at:encoreAt,granted,birthdayGranted,waiting,active:encoreAt!==null&&time>=encoreAt&&active,growth:delayedGrowth}};
}

/** Footer copy exists only once the committed post-collection beat is visible. */
export function choicesContinuationCopy(continuation){
 if(!continuation?.active)return null;
 const {granted=0,birthdayGranted=0}=continuation;
 if(birthdayGranted)return {label:'BIRTHDAY BONUS',title:'+'+birthdayGranted+' extra '+(birthdayGranted===1?'pick':'picks'),detail:'Keep your total. Keep unwrapping.',color:'#ffd2e3'};
 return {label:granted?'ENCORE':'MORE TO UNWRAP',title:granted?'+'+granted+' more '+(granted===1?'pick':'picks'):'More presents!',detail:granted?'Keep your total. Keep unwrapping.':'Your next picks are ready',color:'#ffe3a5'};
}

export function choicesBonusLabel(shot,{unrevealed=false}={}){
 if(shot?.finalGift)return 'FINAL GIFT';
 if(!shot?.automatic)return 'JUST UNWRAPPED';
 const index=Number(shot.chainIndex);
 if(!Number.isInteger(index)||index<1)return 'CHAIN REACTION';
 // A newly extended cascade is part of the reward; do not advertise its new
 // length before that reward has appeared.
 const count=Number(unrevealed?shot.chainCountBefore??shot.beforeRound?.chainCount:shot.chainCount);
 return Number.isInteger(count)&&count>=index?'CHAIN · '+index+' OF '+count:'CHAIN · BONUS '+index;
}
const cents=value=>{try{return BigInt(value??0);}catch{return 0n;}};
function money(value){
 const n=cents(value),sign=n<0n?'-':'',amount=n<0n?-n:n;
 return sign+'$'+(amount/100n).toLocaleString('en-US')+(amount%100n?'.'+String(amount%100n).padStart(2,'0'):'');
}
function copyRound(round){return round?{...round,chainQueue:[...(round.chainQueue??[])],opened:(round.opened??[]).map(shot=>({...shot,prize:{...shot.prize}}))}:null;}
function colorIndex(seed,cell){let h=2166136261;for(const c of seed+':'+cell)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)%5;}
/** The reserved gift uses the same Candy Confetti drawing with gold paper. */
export function choicesGiftArt(seed,cell,{final=false}={}){
 const art=activeGiftSVG(final?3:colorIndex(String(seed),cell));
 if(!final)return art;
 const gold={'#f3c693':'#f4cd78','#da9f7c':'#c9954d','#a5666c':'#8d6741','#fff0c5':'#fff0b0'};
 return art.replace(/#f3c693|#da9f7c|#a5666c|#fff0c5/g,color=>gold[color]);
}
export function choicesReward(shot){
 const p=shot?.prize??{},kind=p.kind,base=cents(p.baseCents??p.value),awarded=cents(p.awardedCents??p.value);
 if(kind==='cash')return {title:'+'+money(awarded),detail:base>0n&&awarded===base*2n?money(base)+' ×2 · doubled cash':'Added to your cash',cell:money(awarded),small:base>0n&&awarded===base*2n?money(base)+' ×2':'',color:'#fff0b2'};
 if(kind==='multiply')return {title:'×'+p.value+' total boost',detail:'Every cash present counts more',cell:'×'+p.value,small:'total',color:'#dec1ff'};
 if(kind==='double')return {title:'Double next cash',detail:'Your next cash present gets ×2',cell:'×2',small:'next cash',color:'#ffd1a1'};
 if(kind==='chain'){
  const before=new Set(shot.chainQueueBefore??[]),targets=shot.chainQueueAfter?.filter(cell=>cell!==shot.cell&&!before.has(cell));
  const count=Math.max(0,Number(p.granted??shot.chainGranted??targets?.length??p.value??2));
  return {title:count?'Chain reaction!':'Every pick is yours',detail:count?count+' bonus '+(count===1?'present opens':'presents open')+' for you':'All remaining picks are already yours',cell:count?'+'+count:'Ready',small:count?(count===1?'open':'opens'):'',color:'#aff2d9'};
 }
 if(kind==='coal')return {title:'A little coal',detail:'Total safe · no cash lost',cell:'Coal',small:'',color:'#d2cddd'};
 if(kind==='row'||kind==='column'){
  const added=Math.max(0,Number(kind==='row'?shot.rowsAfter-shot.rowsBefore:shot.colsAfter-shot.colsBefore)||0);
  const count=Math.max(0,Number(p.granted??p.value??1));
  return {title:added?(added===1?'A new '+kind+'!':added+' new '+kind+'s!'):count?'+'+count+' extra '+(count===1?'pick':'picks'):'Every pick is yours',
   detail:added?(count?'More presents, '+count+' extra '+(count===1?'pick':'picks'):'Your remaining picks carry on'):count?'Keep the presents coming':'All remaining picks are already yours',
   cell:added?'+'+added:count?'+'+count:'Ready',small:added?kind+(added===1?'':'s'):count?(count===1?'pick':'picks'):'',color:kind==='row'?'#bfe7ff':'#ffb8db'};
 }
 if(kind==='extra'){const count=Math.max(0,Number(p.granted??p.value??1));return {title:count?'+'+count+' extra '+(count===1?'pick':'picks'):'Every pick is yours',detail:count?'Keep the presents coming':'All remaining picks are already yours',cell:count?'+'+count:'Ready',small:count?(count===1?'pick':'picks'):'',color:'#aff2d9'};}
 return {title:'A little surprise',detail:'Keep unwrapping',cell:'Bonus',small:'',color:'#ffb8db'};
}

/** A private renderer: it only consumes snapshots and reports a chosen cell. */
export function createChoicesView(root,{onPick=()=>{}}={}){
 root.classList.add('vg-screen');
 root.innerHTML=`<section class="vg-stage" aria-label="Presents round" aria-hidden="true">
  <svg class="vg-bonus-links" viewBox="0 0 420 460" aria-hidden="true"><g class="vg-chain-links"><path/><path/></g><g class="vg-travel-glints">${'<path d="M-1 -4h2v3h3v2H1v3h-2V1h-3v-2h3Z"/>'.repeat(4)}</g></svg>
  <div class="vg-board" aria-label="Presents"></div>
  <svg class="vg-intro-lights" viewBox="0 0 396 314" aria-hidden="true">${GIFT_INTRO_LIGHTS.map(([x,y],i)=>`<g opacity="0"><path d="M${x} ${y}h4v4h-4Z" fill="${i%3?'#f6cf86':'#ffb8d7'}"/><path d="M${x} ${y}h2v1h-2Z" fill="#fff3d5"/></g>`).join('')}</svg>
  <svg class="vg-finish-trail" viewBox="0 0 420 460" aria-hidden="true">${'<path d="M-1 -4h2v3h3v2H1v3h-2V1h-3v-2h3Z"/>'.repeat(3)}</svg>
  <svg class="vg-confetti" viewBox="0 0 420 460" aria-hidden="true">${'<path/>'.repeat(108)}</svg>
  <div class="vg-finale" hidden><i class="vg-final-bow" aria-hidden="true">${giftFinalBow()}</i><small>ROUND COMPLETE</small><span class="vg-final-viewer"></span><strong></strong><p></p></div>
  <div class="vg-bar"><div class="vg-bar-copy"><small class="vg-bar-label"></small><strong class="vg-bar-title"></strong><span class="vg-bar-detail"></span><div class="vg-meta"><span class="vg-picks"></span><span class="vg-total-multiplier" hidden></span><span class="vg-double-pending" hidden>Next cash ×2</span></div></div><div class="vg-bank"><small>TOTAL</small><strong>$0</strong></div></div>
 </section>`;
 const $=selector=>root.querySelector(selector),stage=$('.vg-stage'),board=$('.vg-board'),bar=$('.vg-bar'),finale=$('.vg-finale');
 const chainPaths=[...root.querySelectorAll('.vg-chain-links path')],travelGlints=[...root.querySelectorAll('.vg-travel-glints path')];
 const introLights=[...root.querySelectorAll('.vg-intro-lights g')],finishGlints=[...root.querySelectorAll('.vg-finish-trail path')],confetti=[...root.querySelectorAll('.vg-confetti path')];
 bar.insertAdjacentHTML('beforeend',giftTotalFlowArt());const bankArt=$('.gift-total-flow');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),buttons=new Map();
 let state={round:null,flight:null,reset:null},before=null,identity=null,raf=0,disposed=false,lastFlightId=null;
 let frozen=null;
 const resize=()=>{const width=root.clientWidth||420,height=root.clientHeight||width*460/420;stage.style.transform=`translate(-50%,-50%) scale(${Math.min(width/420,height/460)})`;if(frozen)frozen.style.transform=stage.style.transform;};
 const observer=new ResizeObserver(resize);observer.observe(root);resize();
 const motionChange=()=>render();reduced.addEventListener?.('change',motionChange);
 function render(){
  cancelAnimationFrame(raf);if(disposed)return;
  const now=Date.now(),reset=state.round?null:state.reset,fadeAge=reset?now-reset.at:0;
  if(reset&&frozen){
   frozen.style.opacity=String(reduced.matches?0:1-ease(fadeAge/600));
   stage.hidden=true;stage.setAttribute('aria-hidden','true');root.dataset.phase='resetting';
   if(!reduced.matches&&fadeAge<600){raf=requestAnimationFrame(render);return;}
   frozen.remove();frozen=null;
  }
  const round=state.round;
  if(!round){stage.hidden=true;stage.setAttribute('aria-hidden','true');root.dataset.phase='idle';return;}
  stage.hidden=false;stage.setAttribute('aria-hidden','false');
  const presentation=choicesBoardPresentation(round,state.flight,now,{reduced:reduced.matches});
  const {flight,active,unrevealed,rows,cols,layout,opened,queue,chainRemaining,encore}=presentation;
  const finished=round.completedAt!=null&&!active;
  const ending=varietyFinalePresentation(round,flight,now,{reduced:reduced.matches});
  const collection=varietyTotalFlow(round,flight,now,{reduced:reduced.matches});
  if(identity!==presentation.identity){board.replaceChildren();buttons.clear();identity=presentation.identity;}
  const cellPoint=cell=>{const [r,c]=String(cell).split(':').map(Number);if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||c<0||r>=rows||c>=cols)return null;const p=varietyBoardCell(r,c,rows,cols,layout);return {x:12+p.left+p.width/2+p.x,y:16+p.top+p.height*.7-p.height*.24*p.sy+p.y};};
  const bonusFlight=active?flight:null;
  let bonus=varietyBonusMotion(bonusFlight,now,{rows,cols,reduced:reduced.matches,cellPoint});
  // Six-cell boards retain the smallest shared particles without changing the
  // original preview's supported dimensions or motion defaults.
  const glintOptions={rows:Math.min(rows,5),cols:Math.min(cols,5),reduced:reduced.matches};
  const suspense=varietySuspenseMotion(active?flight:null,now,glintOptions);
  const payoff=varietyPayoffMotion(active?flight:null,now,glintOptions);
  stage.dataset.suspense=String(suspense.active);
  board.style.setProperty('--vg-cols',cols);board.style.setProperty('--vg-rows',rows);
  board.style.opacity=String(ending.boardOpacity);
  introLights.forEach((g,i)=>g.setAttribute('opacity',String(giftIntroLight(i,layout.intro))));
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   const cell=row+':'+col,shot=opened.get(cell),selected=active&&flight.cell===cell,queued=!shot&&queue.includes(cell),finalGift=cell===presentation.finalCell;
   let button=buttons.get(cell);
   if(!button){
    button=document.createElement('button');button.type='button';button.className='vg-cell';button.dataset.cell=cell;
    button.innerHTML=choicesGiftArt(round.colorSeed??round.id,cell,{final:finalGift})+'<span class="gc-final-gift-label" aria-hidden="true">FINAL GIFT</span><span class="vg-selection" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="vg-bonus-glow" aria-hidden="true"></span><span class="vg-suspense-glow" aria-hidden="true"></span><span class="vg-reveal-glints" aria-hidden="true">'+'<i></i>'.repeat(10)+'</span>'+varietyCoalArt()+'<span class="vg-prize"><strong></strong><small></small></span><span class="vg-sparks" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="vg-spawn-glints" aria-hidden="true">'+Array.from({length:6},(_,i)=>`<i style="--angle:${i*60}deg"></i>`).join('')+'</span><span class="vg-prize-glints" aria-hidden="true">'+'<i></i>'.repeat(8)+'</span>';
    button.addEventListener('click',()=>onPick(cell));board.append(button);buttons.set(cell,button);
   }
   const arrival=varietyBoardCell(row,col,rows,cols,layout);
   Object.assign(button.style,{left:arrival.left+'px',top:arrival.top+'px',width:arrival.width+'px',height:arrival.height+'px',transform:`translate(${arrival.x}px,${arrival.y}px) scale(${arrival.sx},${arrival.sy})`});
   button.style.setProperty('--vg-arrival-opacity',String(arrival.opacity));button.style.setProperty('--vg-spawn-opacity',String(arrival.spark));button.style.setProperty('--vg-spawn-radius',arrival.radius+'px');button.classList.toggle('vg-new',arrival.newCell);
   button.classList.toggle('gc-final-gift',finalGift);button.classList.toggle('gc-final-ready',finalGift&&presentation.finalPending&&!shot);button.querySelector('.gc-final-gift-label').hidden=!finalGift||!!shot;
   button.classList.toggle('vg-selected',selected);button.classList.toggle('vg-opening',selected);button.classList.toggle('vg-opened',!!shot);button.classList.toggle('vg-queued',queued);button.classList.toggle('vg-queue-next',queued&&queue[0]===cell);
   button.classList.toggle('vg-bonus-opening',selected&&!!flight.automatic);
   const chainArrival=bonus.links.find(link=>link.cell===cell);
   button.style.setProperty('--vg-chain-arrival',String(chainArrival?.arrival??0));
   button.style.setProperty('--vg-cell-glow',String(selected?Math.max(bonus.cellGlow,payoff.glow):0));
   button.style.setProperty('--vg-suspense-glow',String(selected?suspense.glow:0));
   const revealGlints=selected?(unrevealed?suspense.glints:payoff.glints):[];
   [...button.querySelectorAll('.vg-reveal-glints i')].forEach((star,i)=>{const p=revealGlints[i];star.style.opacity=String(p?.opacity??0);if(p){star.style.left=p.x+'%';star.style.top=p.y+'%';star.style.width=p.size+'px';star.style.height=p.size+'px';star.style.background=p.color;}});
   button.disabled=!!shot||!!active||finished||finalGift||presentation.finalPending||chainRemaining>0||Number(round.remaining)<=0;
   button.dataset.boardId=presentation.identity;
   button.setAttribute('aria-label',shot?'Opened present: '+choicesReward(shot).title:finalGift?'Final gift — opens at the end of your round':'Open present, row '+(row+1)+', column '+(col+1));
   const copy=shot?choicesReward(shot):null;
   button.dataset.kind=shot?.prize.kind??'';button.style.setProperty('--vg-reward',copy?.color??'#ffe6ba');
   button.querySelector('.vg-prize strong').textContent=copy?.cell??'';button.querySelector('.vg-prize small').textContent=copy?.small??'';
   const font=Math.min(37,Math.max(12,(arrival.width-8)/(Math.max(2,copy?.cell.length??2)*.59)),arrival.height*.4);
   button.style.setProperty('--vg-prize-size',font+'px');button.style.setProperty('--vg-detail-size',Math.max(10,Math.min(14,arrival.height*.19))+'px');
   applyGiftUnwrap(button,giftUnwrapMotion(selected?flight:null,now,{opened:!!shot,reduced:reduced.matches,opening:selected&&!!flight.opening}));
   const prize=giftPrizeMotion(selected?flight:shot??null,now,{reduced:reduced.matches});applyGiftPrize(button,prize);
   if(selected&&payoff.active)button.style.setProperty('--prize-scale',String(payoff.scale));
   button.dataset.prizeVisible=String(!!shot&&prize.visible);
   [...button.querySelectorAll('.vg-prize-glints i')].forEach((star,i)=>{const p=giftPrizeSpark(i,prize.age,{reduced:reduced.matches});star.style.left=p.x+'%';star.style.top=p.y+'%';star.style.opacity=String(selected&&prize.visible&&!varietyBonusKind(flight)?p.opacity:0);});
   const coal=selected&&bonus.kind==='coal'?bonus.coal:{y:0,squash:0,puffs:[]};
   button.style.setProperty('--vg-coal-y',coal.y+'px');button.style.setProperty('--vg-coal-squash',String(coal.squash));
   [...button.querySelectorAll('.vg-coal i')].forEach((puff,i)=>{
    const p=coal.puffs[i];puff.style.opacity=String(p?.opacity??0);
    puff.style.transform=`translate(${p?.x??0}px,${p?.y??0}px) scale(${p?.scale??1})`;
   });
   button.style.setProperty('--vg-spark','0');
  }
  for(const [cell,button] of buttons){const [r,c]=cell.split(':').map(Number);button.hidden=r>=rows||c>=cols;}
  board.classList.toggle('vg-board-busy',!!active);stage.classList.toggle('vg-finished',finished);
  const bank=collection.total,multiplier=collection.multiplier;
  const {pending,remaining}=presentation;
  const last=varietyPresentationShot((round.opened??[]).at(-1));
  const afterEncore=encore.at!==null&&now>=encore.at;
  const announcement=afterEncore?null:active&&!unrevealed?flight:!active&&!finished&&last&&now<last.finishAt+200?last:null;
  const encoreCopy=choicesContinuationCopy(encore);
  const copy=encoreCopy??(announcement?choicesReward(announcement):null);
  const finalOpening=active&&flight.cell===presentation.finalCell;
  const finalReady=!active&&!finished&&presentation.finalPending;
  $('.vg-bar-label').textContent=encoreCopy?encoreCopy.label:copy?(finalOpening?'FINAL GIFT':announcement.automatic?choicesBonusLabel(announcement):announcement.prize.kind==='multiply'?'TOTAL BOOST':announcement.prize.kind==='chain'?(copy.cell==='Ready'?'PICKS READY':'BONUS PRESENTS UNLOCKED'):choicesBonusLabel(announcement)):finalOpening||finalReady?'FINAL GIFT':active&&flight.automatic?choicesBonusLabel(flight,{unrevealed:true}):finished?'ROUND COMPLETE':round.viewer?'PLAYING FOR':'FAITH’S PRESENTS';
  $('.vg-bar-title').textContent=copy?.title??(finalReady?'One last surprise…':active?(finalOpening?'Your final surprise…':flight.automatic?'A bonus surprise…':'Unwrapping…'):(round.viewer||(finished?'All yours!':'Pick a little magic')));
  $('.vg-bar-title').title=$('.vg-bar-title').textContent;
  const longName=!copy&&!active&&!finalReady&&!!round.viewer&&round.viewer.length>20;
  bar.classList.toggle('vg-long-name',longName);
  $('.vg-bar-title').style.fontSize=longName?'17px':Math.min(22,218/(Math.max(1,$('.vg-bar-title').textContent.length)*.55))+'px';
  $('.vg-bar-detail').textContent=copy?.detail??(finished?'A little magic, all yours.':finalReady?'Your gold present opens next':active?(finalOpening?'A little extra to finish':flight.automatic?'The chain keeps going':'Let’s see what’s inside'):chainRemaining>0?'More bonus presents on the way':'Choose any wrapped present');
  if(announcement&&collection.pending)$('.vg-bar-detail').textContent=collection.kind==='cash'?'Into your total…':'Boosting your whole total…';
  $('.vg-bar-detail').style.fontSize=Math.min(12,218/(Math.max(1,$('.vg-bar-detail').textContent.length)*.51))+'px';
  $('.vg-picks').textContent=finished?'Round complete':finalReady||finalOpening?'Final present':remaining+' '+(remaining===1?'pick':'picks')+' left';
  $('.vg-total-multiplier').hidden=finished||cents(multiplier)<=1n;$('.vg-total-multiplier').textContent='×'+String(multiplier??1)+' total';
  const badge=$('.vg-double-pending'),release=bonus.kind==='boostedCash'&&bonus.age<VARIETY_BONUS_BEATS.boostedCash.end;
  badge.hidden=finished||(cents(pending)<=1n&&!release);badge.textContent=release?'×2 applied':'Next cash ×2';
  badge.classList.toggle('vg-double-used',release);
  bar.classList.toggle('vg-has-double',!badge.hidden);bar.classList.toggle('vg-announcing',!!copy);
  const barAnnouncement=encoreCopy?{shot:{revealAt:encore.at,prize:{kind:'extra'}},until:flight.finishAt}:announcement?{shot:announcement,until:Math.min(announcement.finishAt+200,encore.at??Infinity)}:null;
  const barMotion=giftBarReveal(barAnnouncement,now,{reduced:reduced.matches});
  bar.style.setProperty('--vg-title-opacity',String(copy?barMotion.opacity:1));bar.style.setProperty('--vg-detail-opacity',String(copy?barMotion.detail:1));bar.style.setProperty('--vg-title-y',(copy?barMotion.titleY:0)+'px');
  bar.style.setProperty('--vg-bank-impact',String(collection.impact));applyGiftTotalFlow(bankArt,collection);
  // Measure the stationary badge in logical stage coordinates. The same flight
  // resumes at its actual age after every snapshot, resize, or restored tab.
  if(!badge.hidden&&bonus.kind==='double'){
   const stageRect=stage.getBoundingClientRect(),badgeRect=badge.getBoundingClientRect(),scale=stageRect.width/420;
   if(scale>0)bonus=varietyBonusMotion(bonusFlight,now,{rows,cols,reduced:reduced.matches,cellPoint,badge:{x:(badgeRect.left+badgeRect.width/2-stageRect.left)/scale,y:(badgeRect.top+badgeRect.height/2-stageRect.top)/scale}});
  }
  badge.style.setProperty('--vg-badge-glow',String(bonus.badgeGlow));badge.style.setProperty('--vg-badge-charge',String(bonus.badgeCharge));
  badge.style.setProperty('--vg-badge-release',String(bonus.release));
  stage.dataset.bonus=bonus.kind??'';
  chainPaths.forEach((path,i)=>{const link=bonus.links[i];path.setAttribute('d',link?.path??'');path.setAttribute('opacity',String(link?.opacity??0));});
  const glints=bonus.kind==='chain'?bonus.links.filter(link=>link.opacity>0).map(link=>({...link.head,opacity:link.opacity,size:3,color:'#b9ffe5'})):bonus.glints;
  travelGlints.forEach((glint,i)=>{const p=glints[i];glint.setAttribute('opacity',String(p?.opacity??0));if(p){glint.setAttribute('transform',`translate(${p.x} ${p.y}) scale(${p.size/4})`);glint.setAttribute('fill',p.color);}});
  bar.style.setProperty('--vg-reward',copy?.color??'#ffb8db');
  $('.vg-bank strong').textContent=money(bank);$('.vg-bank strong').style.fontSize=Math.min(34,112/(money(collection.fitTotal).length*.6))+'px';
  root.dataset.totalFlow=collection.pending?'pending':'settled';
  finale.hidden=!ending.visible;
  finishGlints.forEach((path,i)=>{const p=ending.glints[i];path.setAttribute('opacity',String(p?.opacity??0));if(p)path.setAttribute('transform',`translate(${p.x} ${p.y}) scale(${p.size/4})`);});
  confetti.forEach((path,i)=>{const p=ending.visible&&ending.active&&!reduced.matches?giftConfetti(round.id,i,ending.age-80,1):null;path.setAttribute('d',p?pixelConfettiPath(p):'');if(p){const clear=ease((p.x-65)/20)*ease((355-p.x)/20)*ease((p.y-115)/20)*ease((325-p.y)/20);path.setAttribute('opacity',String(p.opacity*(1-.92*clear)));path.setAttribute('fill',['#ffe4a2','#ffafd1','#c7b2ef','#afe4d0','#c3ddff'][p.color]);}});
  if(ending.visible){
   finale.style.opacity=String(ending.contentOpacity);finale.style.transform=`translateY(${ending.contentY}px)`;
   $('.vg-final-bow').style.transform=`translateY(${ending.crestY}px) scale(${ending.crestScale})`;
   $('.vg-final-viewer').textContent=round.viewer?round.viewer+'’s total':'Your round total';
   $('.vg-finale>strong').textContent=money(bank);$('.vg-finale>strong').style.fontSize=Math.min(66,350/(money(bank).length*.61))+'px';
   $('.vg-finale>p').textContent=money(round.cashCents)+' collected'+(cents(round.multiplier)>1n?' × '+round.multiplier:'')+' · '+round.opened.length+' presents opened';
  }
  root.dataset.phase=finished?'total':encore.active?'encore':active?'unwrapping':finalReady?'final':chainRemaining>0?'chain':'ready';
  root.dataset.boardId=presentation.identity;root.dataset.encore=String(encore.active);root.dataset.birthdayBonus=String(encore.active&&encore.birthdayGranted>0);root.dataset.chainRemaining=String(chainRemaining);
  root.dataset.displayedTotal=String(bank);root.dataset.rows=String(rows);root.dataset.cols=String(cols);
  if(active||layout.active||ending.active||announcement)raf=requestAnimationFrame(render);
 }
 function update({round=null,flight=null,reset=null}={}){
  if(disposed)return;
  const nextFlight=varietyPresentationShot(flight?{...(flight.shot??{}),...flight}:null);
  const flightId=nextFlight?.id??(nextFlight?nextFlight.cell+':'+nextFlight.startAt:null);
  if(flightId!==lastFlightId&&nextFlight){
   before=copyRound(nextFlight.beforeRound??(state.round?.id===round?.id?state.round:null));
   if(!before&&round){before=copyRound(round);before.opened=before.opened.filter(shot=>shot.id!==nextFlight.id);before.cashCents=nextFlight.cashCentsBefore;before.multiplier=nextFlight.multiplierBefore;before.nextCashMultiplier=nextFlight.nextCashMultiplierBefore;before.rows=nextFlight.rowsBefore??before.rows;before.cols=nextFlight.colsBefore??before.cols;before.remaining=nextFlight.remainingBefore??before.remaining;before.chainQueue=[...(nextFlight.chainQueueBefore??[])];before.completedAt=null;before.finalPending=nextFlight.finalPendingBefore??false;before.chainRemaining=nextFlight.chainRemainingBefore??before.chainRemaining;}
   lastFlightId=flightId;
   if(before)nextFlight.beforeRound=copyRound(before);
  }
  if(!nextFlight)lastFlightId=null;
  if(!round&&reset&&state.round&&!frozen){
   render();frozen=stage.cloneNode(true);frozen.classList.add('vg-reset-snapshot');frozen.setAttribute('aria-hidden','true');
   for(const button of frozen.querySelectorAll('button')){button.disabled=true;button.tabIndex=-1;}
   root.append(frozen);
  }
  if(round&&frozen){frozen.remove();frozen=null;}
  state={round:copyRound(round),flight:nextFlight,reset};render();
 }
 return {update,dispose(){disposed=true;cancelAnimationFrame(raf);observer.disconnect();reduced.removeEventListener?.('change',motionChange);root.replaceChildren();}};
}
