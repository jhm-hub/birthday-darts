import {activeGiftSVG} from './gift-concept-art.js';
import {giftUnwrapMotion,applyGiftUnwrap} from './gift-unwrap-motion.js';
import {giftFinalBow} from './gift-finale-art.js';
import {varietyBonusMotion,varietyBonusLabel,varietyCoalArt} from './gift-variety-bonus-motion.js';
import {VARIETY_BONUS_BEATS,varietyBonusKind} from './gift-variety-bonus-timing.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const cents=value=>{try{return BigInt(value??0);}catch{return 0n;}};
const cashTotal=round=>cents(round?.cashCents)*cents(round?.multiplier??1);
function money(value){
 const n=cents(value),sign=n<0n?'-':'',amount=n<0n?-n:n;
 return sign+'$'+(amount/100n).toLocaleString('en-US')+(amount%100n?'.'+String(amount%100n).padStart(2,'0'):'');
}
function copyRound(round){return round?{...round,chainQueue:[...(round.chainQueue??[])],opened:(round.opened??[]).map(shot=>({...shot,prize:{...shot.prize}}))}:null;}
function colorIndex(seed,cell){let h=2166136261;for(const c of seed+':'+cell)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)%5;}
function reward(shot){
 const p=shot?.prize??{},kind=p.kind,base=cents(p.baseCents??p.value),awarded=cents(p.awardedCents??p.value);
 if(kind==='cash')return {title:'+'+money(awarded),detail:base>0n&&awarded===base*2n?money(base)+' ×2 · doubled cash':'Added to your cash',cell:money(awarded),small:base>0n&&awarded===base*2n?money(base)+' ×2':'',color:'#fff0b2'};
 if(kind==='multiply')return {title:'×'+p.value+' total boost',detail:'Every cash present counts more',cell:'×'+p.value,small:'total',color:'#dec1ff'};
 if(kind==='double')return {title:'Double next cash',detail:'Your next cash present gets ×2',cell:'×2',small:'next cash',color:'#ffd1a1'};
 if(kind==='chain')return {title:'Chain reaction!',detail:'Two bonus presents open for you',cell:'+2',small:'opens',color:'#aff2d9'};
 if(kind==='coal')return {title:'A little coal',detail:'Total safe · no cash lost',cell:'Coal',small:'',color:'#d2cddd'};
 if(kind==='row')return {title:'A new row!',detail:'More presents, one extra pick',cell:'+1',small:'row',color:'#bfe7ff'};
 if(kind==='column')return {title:'A new column!',detail:'More presents, one extra pick',cell:'+1',small:'column',color:'#ffb8db'};
 if(kind==='extra')return {title:'+'+(p.value??1)+' extra '+(Number(p.value??1)===1?'pick':'picks'),detail:'Keep the presents coming',cell:'+'+(p.value??1),small:Number(p.value??1)===1?'pick':'picks',color:'#aff2d9'};
 return {title:'A little surprise',detail:'Keep unwrapping',cell:'Bonus',small:'',color:'#ffb8db'};
}

/** A private renderer: it only consumes snapshots and reports a chosen cell. */
export function createVarietyView(root,{onPick=()=>{}}={}){
 root.classList.add('vg-screen');
 root.innerHTML=`<section class="vg-stage" aria-label="Presents round" aria-hidden="true">
  <svg class="vg-bonus-links" viewBox="0 0 420 460" aria-hidden="true"><g class="vg-chain-links"><path/><path/></g><g class="vg-travel-glints">${'<path d="M-1 -4h2v3h3v2H1v3h-2V1h-3v-2h3Z"/>'.repeat(4)}</g></svg>
  <div class="vg-board" aria-label="Presents"></div>
  <div class="vg-finale" hidden><i class="vg-final-bow" aria-hidden="true">${giftFinalBow()}</i><small>ALL UNWRAPPED</small><span class="vg-final-viewer"></span><strong></strong><p></p></div>
  <div class="vg-bar"><div class="vg-bar-copy"><small class="vg-bar-label"></small><strong class="vg-bar-title"></strong><span class="vg-bar-detail"></span><div class="vg-meta"><span class="vg-picks"></span><span class="vg-total-multiplier" hidden></span><span class="vg-double-pending" hidden>Next cash ×2</span></div></div><div class="vg-bank"><small>TOTAL</small><strong>$0</strong></div></div>
 </section>`;
 const $=selector=>root.querySelector(selector),stage=$('.vg-stage'),board=$('.vg-board'),bar=$('.vg-bar'),finale=$('.vg-finale');
 const chainPaths=[...root.querySelectorAll('.vg-chain-links path')],travelGlints=[...root.querySelectorAll('.vg-travel-glints path')];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),buttons=new Map();
 let state={round:null,flight:null,reset:null},before=null,identity=null,raf=0,disposed=false,lastFlightId=null,lastFinalId=null,finalAt=0;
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
  const flight=state.flight,active=flight&&now<flight.finishAt,unrevealed=active&&now<flight.revealAt;
  const shown=unrevealed&&before?.id===round.id?before:round;
  const finished=round.completedAt!=null&&!active;
  const rows=Math.max(1,Number(shown.rows??3)),cols=Math.max(1,Number(shown.cols??3));
  const opened=new Map((round.opened??[]).filter(shot=>!(unrevealed&&shot.cell===flight.cell)).map(shot=>[shot.cell,shot]));
  const queue=shown.chainQueue??[];
  if(identity!==round.id){board.replaceChildren();buttons.clear();identity=round.id;lastFinalId=null;}
  const width=396/cols,height=326/rows;
  let bonus=varietyBonusMotion(active?flight:null,now,{rows,cols,reduced:reduced.matches});
  board.style.setProperty('--vg-cols',cols);board.style.setProperty('--vg-rows',rows);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   const cell=row+':'+col,shot=opened.get(cell),selected=active&&flight.cell===cell,queued=!shot&&queue.includes(cell);
   let button=buttons.get(cell);
   if(!button){
    button=document.createElement('button');button.type='button';button.className='vg-cell';button.dataset.cell=cell;
    button.innerHTML=activeGiftSVG(colorIndex(String(round.colorSeed??round.id),cell))+'<span class="vg-selection" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="vg-bonus-glow" aria-hidden="true"></span>'+varietyCoalArt()+'<span class="vg-prize"><strong></strong><small></small></span><span class="vg-sparks" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
    button.addEventListener('click',()=>onPick(cell));board.append(button);buttons.set(cell,button);
   }
   button.style.left=col*width+'px';button.style.top=row*height+'px';button.style.width=width+'px';button.style.height=height+'px';
   button.classList.toggle('vg-selected',selected);button.classList.toggle('vg-opening',selected);button.classList.toggle('vg-opened',!!shot);button.classList.toggle('vg-queued',queued);button.classList.toggle('vg-queue-next',queued&&queue[0]===cell);
   button.classList.toggle('vg-bonus-opening',selected&&!!flight.automatic);
   const arrival=bonus.links.find(link=>link.cell===cell);
   button.style.setProperty('--vg-chain-arrival',String(arrival?.arrival??0));
   button.style.setProperty('--vg-cell-glow',String(selected?bonus.cellGlow:0));
   button.disabled=!!shot||!!active||finished||!!queue.length||Number(round.remaining)<=0;
   button.setAttribute('aria-label',shot?'Opened present: '+reward(shot).title:'Open present, row '+(row+1)+', column '+(col+1));
   const copy=shot?reward(shot):null;
   button.dataset.kind=shot?.prize.kind??'';button.style.setProperty('--vg-reward',copy?.color??'#ffe6ba');
   button.querySelector('.vg-prize strong').textContent=copy?.cell??'';button.querySelector('.vg-prize small').textContent=copy?.small??'';
   const font=Math.min(37,Math.max(12,(width-8)/(Math.max(2,copy?.cell.length??2)*.59)),height*.4);
   button.style.setProperty('--vg-prize-size',font+'px');button.style.setProperty('--vg-detail-size',Math.max(10,Math.min(14,height*.19))+'px');
   applyGiftUnwrap(button,giftUnwrapMotion(selected?flight:null,now,{opened:!!shot,reduced:reduced.matches}));
   const coal=selected&&bonus.kind==='coal'?bonus.coal:{y:0,squash:0,puffs:[]};
   button.style.setProperty('--vg-coal-y',coal.y+'px');button.style.setProperty('--vg-coal-squash',String(coal.squash));
   [...button.querySelectorAll('.vg-coal i')].forEach((puff,i)=>{
    const p=coal.puffs[i];puff.style.opacity=String(p?.opacity??0);
    puff.style.transform=`translate(${p?.x??0}px,${p?.y??0}px) scale(${p?.scale??1})`;
   });
   const revealProgress=selected?clamp((now-flight.revealAt)/260):1;
   button.style.setProperty('--vg-spark',String(selected&&!reduced.matches&&!varietyBonusKind(flight)&&revealProgress>0?Math.sin(revealProgress*Math.PI):0));
   button.style.setProperty('--vg-spark-distance',(8+24*revealProgress)+'px');
  }
  for(const [cell,button] of buttons){const [r,c]=cell.split(':').map(Number);button.hidden=r>=rows||c>=cols;}
  board.classList.toggle('vg-board-busy',!!active);stage.classList.toggle('vg-finished',finished);
  let bank=unrevealed?(flight.totalBefore??cashTotal(shown)):cashTotal(round);
  if(!unrevealed&&active&&flight.totalAfter!=null)bank=flight.totalAfter;
  const multiplier=unrevealed?(flight.multiplierBefore??shown.multiplier):round.multiplier;
  const pending=unrevealed?(flight.nextCashMultiplierBefore??shown.nextCashMultiplier??1):(round.nextCashMultiplier??1);
  const remaining=Number(shown.remaining??0);
  const last=(round.opened??[]).at(-1),announcement=active&&!unrevealed?flight:!active&&!finished&&last&&now-Number(last.revealAt??last.openedAt??0)<1700?last:null;
  const copy=announcement?reward(announcement):null;
  $('.vg-bar-label').textContent=copy?varietyBonusLabel(announcement):active&&flight.automatic?varietyBonusLabel(flight):finished?'ROUND COMPLETE':round.viewer?'PLAYING FOR':'FAITH’S PRESENTS';
  $('.vg-bar-title').textContent=copy?.title??(active?(flight.automatic?'A bonus surprise…':'Unwrapping…'):(round.viewer||'Pick a little magic'));
  $('.vg-bar-title').title=$('.vg-bar-title').textContent;
  const longName=!copy&&!active&&!!round.viewer&&round.viewer.length>20;
  bar.classList.toggle('vg-long-name',longName);
  $('.vg-bar-title').style.fontSize=longName?'17px':Math.min(22,218/(Math.max(1,$('.vg-bar-title').textContent.length)*.55))+'px';
  $('.vg-bar-detail').textContent=copy?.detail??(finished?'A little magic, all yours.':active?(flight.automatic?'The chain keeps going':'Let’s see what’s inside'):queue.length?'More bonus presents on the way':'Choose any wrapped present');
  $('.vg-bar-detail').style.fontSize=Math.min(12,218/(Math.max(1,$('.vg-bar-detail').textContent.length)*.51))+'px';
  $('.vg-picks').textContent=finished?'All unwrapped':remaining+' '+(remaining===1?'pick':'picks')+' left';
  $('.vg-total-multiplier').hidden=finished||cents(multiplier)<=1n;$('.vg-total-multiplier').textContent='×'+String(multiplier??1)+' total';
  const badge=$('.vg-double-pending'),release=bonus.kind==='boostedCash'&&bonus.age<VARIETY_BONUS_BEATS.boostedCash.end;
  badge.hidden=finished||(cents(pending)<=1n&&!release);badge.textContent=release?'×2 applied':'Next cash ×2';
  badge.classList.toggle('vg-double-used',release);
  bar.classList.toggle('vg-has-double',!badge.hidden);bar.classList.toggle('vg-announcing',!!copy);
  // Measure the stationary badge in logical stage coordinates. The same flight
  // resumes at its actual age after every snapshot, resize, or restored tab.
  if(!badge.hidden&&bonus.kind==='double'){
   const stageRect=stage.getBoundingClientRect(),badgeRect=badge.getBoundingClientRect(),scale=stageRect.width/420;
   if(scale>0)bonus=varietyBonusMotion(flight,now,{rows,cols,reduced:reduced.matches,badge:{x:(badgeRect.left+badgeRect.width/2-stageRect.left)/scale,y:(badgeRect.top+badgeRect.height/2-stageRect.top)/scale}});
  }
  badge.style.setProperty('--vg-badge-glow',String(bonus.badgeGlow));badge.style.setProperty('--vg-badge-charge',String(bonus.badgeCharge));
  badge.style.setProperty('--vg-badge-release',String(bonus.release));
  stage.dataset.bonus=bonus.kind??'';
  chainPaths.forEach((path,i)=>{const link=bonus.links[i];path.setAttribute('d',link?.path??'');path.setAttribute('opacity',String(link?.opacity??0));});
  const glints=bonus.kind==='chain'?bonus.links.filter(link=>link.opacity>0).map(link=>({...link.head,opacity:link.opacity,size:3,color:'#b9ffe5'})):bonus.glints;
  travelGlints.forEach((glint,i)=>{const p=glints[i];glint.setAttribute('opacity',String(p?.opacity??0));if(p){glint.setAttribute('transform',`translate(${p.x} ${p.y}) scale(${p.size/4})`);glint.setAttribute('fill',p.color);}});
  bar.style.setProperty('--vg-reward',copy?.color??'#ffb8db');
  $('.vg-bank strong').textContent=money(bank);$('.vg-bank strong').style.fontSize=Math.min(34,112/(money(bank).length*.6))+'px';
  finale.hidden=!finished;
  if(finished){
   if(lastFinalId!==round.id){lastFinalId=round.id;finalAt=now;}
   const p=reduced.matches?1:ease((now-finalAt)/500);
   finale.style.opacity=String(p);finale.style.transform=`translateY(${(1-p)*8}px)`;
   $('.vg-final-viewer').textContent=round.viewer?round.viewer+'’s total':'Your round total';
   $('.vg-finale>strong').textContent=money(bank);$('.vg-finale>strong').style.fontSize=Math.min(66,350/(money(bank).length*.61))+'px';
   $('.vg-finale>p').textContent=money(round.cashCents)+' collected'+(cents(round.multiplier)>1n?' × '+round.multiplier:'')+' · '+round.opened.length+' presents';
  }
  root.dataset.phase=finished?'total':active?'unwrapping':queue.length?'chain':'ready';
  root.dataset.displayedTotal=String(bank);root.dataset.rows=String(rows);root.dataset.cols=String(cols);
  if(active||(finished&&!reduced.matches&&now-finalAt<550))raf=requestAnimationFrame(render);
 }
 function update({round=null,flight=null,reset=null}={}){
  if(disposed)return;
  const nextFlight=flight?{...(flight.shot??{}),...flight}:null;
  if(nextFlight){nextFlight.finishAt??=nextFlight.startAt+2000;nextFlight.revealAt??=nextFlight.startAt+850;}
  const flightId=nextFlight?.id??(nextFlight?nextFlight.cell+':'+nextFlight.startAt:null);
  if(flightId!==lastFlightId&&nextFlight){
   before=copyRound(nextFlight.beforeRound??(state.round?.id===round?.id?state.round:null));
   if(!before&&round){before=copyRound(round);before.opened=before.opened.filter(shot=>shot.id!==nextFlight.id);before.cashCents=nextFlight.cashCentsBefore;before.multiplier=nextFlight.multiplierBefore;before.nextCashMultiplier=nextFlight.nextCashMultiplierBefore;before.rows=nextFlight.rowsBefore??before.rows;before.cols=nextFlight.colsBefore??before.cols;before.remaining=nextFlight.remainingBefore??before.remaining;before.chainQueue=[...(nextFlight.chainQueueBefore??[])];before.completedAt=null;}
   lastFlightId=flightId;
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
