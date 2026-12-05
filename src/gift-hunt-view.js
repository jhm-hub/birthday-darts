import {normalizeHuntTheme,holidayTheme,holidayGiftSVG} from './gift-hunt-holiday-art.js';
import {holidayUnwrapMotion,applyHolidayUnwrap} from './gift-hunt-holiday-motion.js';
import {giftUnwrapMotion,applyGiftUnwrap} from './gift-unwrap-motion.js';
import {giftFinalBow} from './gift-finale-art.js';
import {varietyBonusMotion} from './gift-variety-bonus-motion.js';
import {VARIETY_BONUS_BEATS,varietyBonusKind} from './gift-variety-bonus-timing.js';
import {varietyBoardMotion,varietyBoardCell} from './gift-variety-board-motion.js';
import {varietyPresentationShot,varietyTotalFlow,varietyFinalePresentation} from './gift-variety-presentation.js';
import {giftPrizeMotion,applyGiftPrize,giftPrizeSpark} from './gift-prize-motion.js';
import {giftBarReveal} from './gift-bar-reveal.js';
import {giftTotalFlowArt,applyGiftTotalFlow} from './gift-total-flow.js';
import {GIFT_INTRO_LIGHTS,giftIntroLight} from './gift-intro-motion.js';
import {giftConfetti,pixelConfettiPath} from './gift-finale-motion.js';
import {varietySuspenseMotion,varietyPayoffMotion} from './gift-variety-reveal-motion.js';
import {huntBonusCue} from './gift-hunt-bonus-cues.js';
import {huntFinishMultiplier,huntFinalBoostShot} from './gift-hunt-final-boost.js';
import {huntBonusMotion} from './gift-hunt-bonus-motion.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
/** Public-only projection; committed effects remain hidden until their reveal. */
export function huntBoardPresentation(round,flight,time,{reduced=false}={}){
 const history=(round?.opened??[]).map(shot=>varietyPresentationShot(shot)??shot);
 const current=round?varietyPresentationShot(flight):null,last=history.at(-1);
 const shot=current??(Number.isFinite(last?.finishAt)?last:null);
 const active=!!shot&&time<shot.finishAt,unrevealed=active&&time<shot.revealAt,prior=shot?.beforeRound;
 const layout=varietyBoardMotion(round,shot,time,{reduced,maxDimension:6});
 const opened=new Map(history.filter(item=>item.cell&&(!Number.isFinite(item.revealAt)||time>=item.revealAt)).map(item=>[item.cell,item]));
 if(shot&&time>=shot.revealAt)opened.set(shot.cell,shot);
 if(unrevealed)opened.delete(shot.cell);
 const remaining=Number(unrevealed?(prior?.remaining??shot.remainingBefore??round?.remaining??0):(round?.remaining??0));
 const queue=[...(unrevealed?(prior?.chainQueue??shot.chainQueueBefore??[]):round?.chainQueue??[])].filter(cell=>!opened.has(cell));
 const pending=unrevealed?(prior?.nextCashMultiplier??shot.nextCashMultiplierBefore??1):(round?.nextCashMultiplier??1);
 return {identity:String(round?.boardId??round?.id??''),rows:layout.rows,cols:layout.cols,layout,opened,
  flight:shot,active,unrevealed,remaining,queue,chainRemaining:queue.length,pending};
}

/** Existing collection motion receives whole totals, including the protected bank. */
export function huntTotalFlow(round,flight,time,options={}){
 const secured=Number(round?.bankCents??0),base=Number(round?.cashCents??0),multiplier=Number(round?.multiplier??1);
 const total=secured+base*multiplier;
 if(![secured,base,multiplier,total].every(Number.isSafeInteger))throw RangeError('Hunt amounts must be exact safe integers.');
 const shot=varietyPresentationShot(flight??round?.opened?.at(-1));
 // The shared helper's idle arithmetic is cash × multiplier. Supplying the
 // complete bank as its idle cash preserves that value without ever multiplying it.
 const effectFlight=huntFinalBoostShot(flight??round?.opened?.at(-1));
 const result=varietyTotalFlow({...round,cashCents:total,multiplier:1},effectFlight,time,options);
 if(!shot||!Number.isFinite(time))result.multiplier=multiplier;
 return {...result,secured,earned:result.total-secured};
}

/** Reuse the charged-cash accent for every real stacked Double factor. */
export function huntEffectShot(shot){
 if(huntFinishMultiplier(shot)>1)return huntFinalBoostShot(shot);
 const p=shot?.prize;
 return p?.kind==='cash'&&Number(p.awardedCents)>Number(p.baseCents)&&Number(p.baseCents)>0?{...shot,prize:{...p,awardedCents:Number(p.baseCents)*2}}:shot;
}

/** The route always follows the real remaining queue, without a losing state. */
export function huntChainRoute(presentation,time,{cellPoint,reduced=false}={}){
 const queue=presentation.queue,source=[...presentation.opened.keys()].at(-1);
 if(!queue.length)return {path:'',opacity:0};
 const cells=[...(source?[source]:[]),...queue],points=cells.map(cellPoint).filter(Boolean);
 if(points.length<2)return {path:'',opacity:0};
 const segments=points.map((p,i)=>i?'H'+p.x.toFixed(2)+' V'+p.y.toFixed(2):'M'+p.x.toFixed(2)+' '+p.y.toFixed(2));
 return {path:segments.join(' '),opacity:.38};
}

export function huntBonusLabel(shot,{unrevealed=false}={}){
 if(!shot?.automatic)return 'JUST UNWRAPPED';
 const index=Number(shot.chainIndex);
 if(!Number.isInteger(index)||index<1)return 'CHAIN REACTION';
 // A newly extended cascade is part of the reward; do not advertise its new
 // length before that reward has appeared.
 const count=Number(unrevealed?shot.chainCountBefore??shot.beforeRound?.chainCount:shot.chainCount);
 return Number.isInteger(count)&&count>=index?'CHAIN · '+index+' OF '+count:'CHAIN · BONUS '+index;
}
/** Award headlines keep actual cascade progress in the same small header. */
export function huntRevealLabel(shot,{unrevealed=false}={}){
 if(unrevealed)return huntBonusLabel(shot,{unrevealed:true});
 if(huntFinishMultiplier(shot)>1)return 'FINAL BOOST'+(shot.automatic?' · CHAIN '+shot.chainIndex:'');
 const kind=shot?.prize?.kind;
 if(kind!=='multiply'&&kind!=='chain')return huntBonusLabel(shot);
 const cue=huntBonusCue(shot),index=Number(shot.chainIndex),count=Number(shot.chainCount);
 const progress=shot.automatic&&Number.isInteger(index)&&index>0&&Number.isInteger(count)&&count>=index?index+'/'+count:'';
 if(kind==='chain')return (cue.stacked?'CHAIN EXTENDED':'CHAIN REACTION')+(progress?' · '+progress:'');
 return (cue.tier===3?'MEGA BONUS BOOST':cue.stacked?'BONUS STACKED':'BONUS BOOST')+(progress?' · CHAIN '+progress:'');
}

const cents=value=>{try{return BigInt(value??0);}catch{return 0n;}};
function money(value){
 const n=cents(value),sign=n<0n?'-':'',amount=n<0n?-n:n;
 return sign+'$'+(amount/100n).toLocaleString('en-US')+(amount%100n?'.'+String(amount%100n).padStart(2,'0'):'');
}
function copyRound(round){return round?{...round,chainQueue:[...(round.chainQueue??[])],opened:(round.opened??[]).map(shot=>({...shot,prize:{...shot.prize}}))}:null;}
function colorIndex(seed,cell){let h=2166136261;for(const c of seed+':'+cell)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)%5;}
/** Wrapping is independent of rewards and stable throughout this board. */
export function huntGiftArt(seed,cell,themeId='candy'){return holidayGiftSVG(themeId,colorIndex(String(seed),cell));}
export function huntReward(shot,{zeroStart=false}={}){
 const p=shot?.prize??{},kind=p.kind,base=cents(p.baseCents??p.value),awarded=cents(p.awardedCents??p.value);
 const finish=huntFinishMultiplier(shot);
 if(finish>1){
  const original=huntReward({...shot,prize:{...p,finishMultiplier:1}},{zeroStart}),after=cents(shot.totalAfter),factor=BigInt(finish);
  return {...original,title:kind==='cash'?money(awarded)+' + Final ×'+finish:'Total ×'+shot.multiplierBefore+' → ×'+shot.multiplierAfter,
   detail:money(after/factor)+' ×'+finish+' = '+money(after),small:'Final ×'+finish,color:'#ffe3ac'};
 }
 if(kind==='cash'){
  const applied=cents(p.appliedMultiplier??(base>0n?awarded/base:1n)),rate=cents(shot.multiplierAfter??shot.multiplierBefore??1);
  const contribution=shot.totalBefore!==undefined&&shot.totalAfter!==undefined?cents(shot.totalAfter)-cents(shot.totalBefore):awarded*rate;
  const detail=applied>1n?money(base)+' ×'+applied+(rate>1n?(zeroStart?' · total ×':' · bonus ×')+rate:' next-cash boost'):rate>1n?money(awarded)+' ×'+rate+(zeroStart?' total boost':' bonus rate'):zeroStart?'Added to your total':'Added to your bonus winnings';
  return {title:'+'+money(contribution),detail,cell:money(awarded),small:applied>1n?money(base)+' ×'+applied:'',color:'#fff0b2'};
 }
 if(kind==='multiply'){
  const cue=huntBonusCue(shot),chargePaid=cents(p.chargeCashoutCents);
  return {title:cue.stacked?(zeroStart?'Total ×':'Bonus ×')+cue.beforeFactor+' → ×'+cue.afterFactor:'×'+p.value+(zeroStart?' total boost':' bonus boost'),
   detail:chargePaid>0n?'Double paid +'+money(chargePaid):cue.stacked?(zeroStart?'Multipliers stacked · all collected cash':'Multipliers stacked · bank stays safe'):(zeroStart?'Total ×':'Bonus ×')+cue.beforeFactor+' → ×'+cue.afterFactor+(zeroStart?' · all collected cash':' · bank stays safe'),cell:'×'+p.value,small:cue.stacked?'stacked':zeroStart?'total':'bonus',color:cue.tier===3?'#ffe3ac':'#e6c3ff'};
 }
 if(kind==='double'){
  const charged=Number(shot.nextCashMultiplierAfter??2),stacked=Number(shot.nextCashMultiplierBefore??1)>1;
  return {title:'Next cash ×'+charged,detail:stacked?'Double stacked · next cash gets ×'+charged:'Your next cash present gets ×'+charged,cell:'×'+charged,small:'next cash',color:'#ffd1a1'};
 }
 if(kind==='chain'){
  const before=new Set(shot.chainQueueBefore??[]),targets=shot.chainQueueAfter?.filter(cell=>cell!==shot.cell&&!before.has(cell));
  const count=Math.max(0,Number(shot.chainGranted??p.granted??targets?.length??p.value??2));
  const cue=huntBonusCue(shot),queued=shot.chainQueueAfter?.length??count;
  return {title:count?(cue.stacked?'Chain extended!':'Chain reaction!'):'Every pick is yours',detail:count?'+'+count+' '+(count===1?'present':'presents')+' · '+queued+' linked next':'All remaining picks are already yours',cell:count?'+'+count:'Ready',small:count?(count===1?'open':'opens'):'',color:'#aff2d9'};
 }
 // Only retained historical records use this neutral label. New rounds never
 // generate this kind; do not invent an award while preserving saved totals.
 if(kind==='coal')return {title:'Earlier pick',detail:'Saved before the update',cell:'Opened',small:'',color:'#e8cddd'};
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
export function createHuntPresentationClock(read=()=>Date.now()){
 let offset=0,lastServerNow=null;
 return {now:()=>read()+offset,sync(serverNow){if(Number.isFinite(serverNow)&&serverNow!==lastServerNow){offset=serverNow-read();lastServerNow=serverNow;}}};
}

export function createHuntView(root,{onPick=()=>{},interactive=true,onFrame=()=>{},clock=()=>Date.now()}={}){
 root.classList.add('vg-screen');
 root.innerHTML=`<section class="vg-stage" aria-label="Presents round" aria-hidden="true">
  <svg class="vg-bonus-links" viewBox="0 0 420 460" aria-hidden="true"><path class="gh-chain-route"/><g class="vg-chain-links"><path/><path/><path/></g><g class="vg-travel-glints">${'<path d="M-1 -4h2v3h3v2H1v3h-2V1h-3v-2h3Z"/>'.repeat(4)}</g></svg>
  <div class="vg-board" aria-label="Presents"></div>
  <svg class="gh-bonus-accent" viewBox="0 0 420 460" aria-hidden="true"><path class="gh-bonus-ring"/><g class="gh-bonus-particles">${'<path/>'.repeat(16)}</g></svg>
  <svg class="vg-intro-lights" viewBox="0 0 396 314" aria-hidden="true">${GIFT_INTRO_LIGHTS.map(([x,y],i)=>`<g opacity="0"><path d="M${x} ${y}h4v4h-4Z" fill="${i%3?'#f6cf86':'#ffb8d7'}"/><path d="M${x} ${y}h2v1h-2Z" fill="#fff3d5"/></g>`).join('')}</svg>
  <svg class="vg-finish-trail" viewBox="0 0 420 460" aria-hidden="true">${'<path d="M-1 -4h2v3h3v2H1v3h-2V1h-3v-2h3Z"/>'.repeat(3)}</svg>
  <svg class="vg-confetti" viewBox="0 0 420 460" aria-hidden="true">${'<path/>'.repeat(108)}</svg>
  <div class="vg-finale" hidden><i class="vg-final-bow" aria-hidden="true">${giftFinalBow()}</i><small>ROUND COMPLETE</small><span class="vg-final-viewer"></span><strong></strong><p></p></div>
  <div class="vg-bar"><div class="vg-bar-copy"><small class="vg-bar-label"></small><strong class="vg-bar-title"></strong><span class="vg-bar-detail"></span><div class="vg-meta"><span class="vg-picks"></span><span class="vg-total-multiplier" hidden></span><span class="vg-double-pending" hidden>Next cash ×2</span></div></div><div class="vg-bank"><small>TOTAL</small><strong>$0</strong><span class="gh-secured"></span></div></div>
 </section>`;
 const $=selector=>root.querySelector(selector),stage=$('.vg-stage'),board=$('.vg-board'),bar=$('.vg-bar'),finale=$('.vg-finale');
 const chainPaths=[...root.querySelectorAll('.vg-chain-links path')],travelGlints=[...root.querySelectorAll('.vg-travel-glints path')];
 const bonusRing=$('.gh-bonus-ring'),bonusParticles=[...root.querySelectorAll('.gh-bonus-particles path')];
 const introLights=[...root.querySelectorAll('.vg-intro-lights g')],finishGlints=[...root.querySelectorAll('.vg-finish-trail path')],confetti=[...root.querySelectorAll('.vg-confetti path')];
 bar.insertAdjacentHTML('beforeend',giftTotalFlowArt());const bankArt=$('.gift-total-flow');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),buttons=new Map();
 let state={round:null,flight:null,reset:null,themeId:'candy'},before=null,identity=null,raf=0,disposed=false,lastFlightId=null,renderedTheme=null;
 let frozen=null,canPick=true,show=true,captureAt=null;
 const timeline=createHuntPresentationClock(clock);
 const resize=()=>{const width=root.clientWidth||420,height=root.clientHeight||width*460/420;stage.style.transform=`translate(-50%,-50%) scale(${Math.min(width/420,height/460)})`;if(frozen)frozen.style.transform=stage.style.transform;};
 const observer=new ResizeObserver(resize);observer.observe(root);resize();
 const motionChange=()=>render();reduced.addEventListener?.('change',motionChange);
 function render(){
  cancelAnimationFrame(raf);if(disposed)return;
  const now=captureAt??timeline.now(),reset=state.round?null:state.reset,fadeAge=reset?now-reset.at:0;
  if(!show){stage.hidden=true;if(frozen)frozen.hidden=true;return;}
  if(frozen)frozen.hidden=false;
  if(captureAt===null)onFrame(state,now);
  if(reset&&frozen){
   frozen.style.opacity=String(reduced.matches?0:1-ease(fadeAge/600));
   stage.hidden=true;stage.setAttribute('aria-hidden','true');root.dataset.phase='resetting';
   if(!reduced.matches&&fadeAge<600){raf=requestAnimationFrame(render);return;}
   frozen.remove();frozen=null;
  }
  const theme=holidayTheme(state.themeId),noun=theme.object==='gift'?'present':theme.object==='globe'?'snow globe':theme.object;
  const themeText=text=>String(text).replace(/\bpresents\b/g,noun+'s').replace(/\bpresent\b/g,noun);
  if(renderedTheme!==theme.id){
   stage.dataset.theme=theme.id;
   stage.dataset.holidayObject=theme.object;
   stage.setAttribute('aria-label',theme.id==='candy'?'Presents round':theme.name+' round');
   board.setAttribute('aria-label',noun[0].toUpperCase()+noun.slice(1)+'s');
   // A reset snapshot is a separate cloned stage: switching the live skin never
   // repaints the previous viewer's fading result.
   $('.vg-final-bow').innerHTML=theme.id==='candy'?giftFinalBow():holidayGiftSVG(theme.id,2);
   renderedTheme=theme.id;
  }
  const round=state.round,zeroStart=round?.payoutVersion===1;
  if(!round){stage.hidden=true;stage.setAttribute('aria-hidden','true');root.dataset.phase='idle';return;}
  stage.hidden=false;stage.setAttribute('aria-hidden','false');
  const presentation=huntBoardPresentation(round,state.flight,now,{reduced:reduced.matches});
  const {flight,active,unrevealed,rows,cols,layout,opened,queue,chainRemaining}=presentation;
  const finished=round.completedAt!=null&&!active;
  const ending=varietyFinalePresentation(round,flight,now,{reduced:reduced.matches});
  const collection=huntTotalFlow(round,flight,now,{reduced:reduced.matches});
  if(identity!==presentation.identity){board.replaceChildren();buttons.clear();identity=presentation.identity;}
  const cellPoint=cell=>{const [r,c]=String(cell).split(':').map(Number);if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||c<0||r>=rows||c>=cols)return null;const p=varietyBoardCell(r,c,rows,cols,layout);return {x:12+p.left+p.width/2+p.x,y:16+p.top+p.height*.7-p.height*.24*p.sy+p.y};};
  const bonusFlight=active?huntEffectShot(flight):null;
  let bonus=varietyBonusMotion(bonusFlight,now,{rows,cols,reduced:reduced.matches,cellPoint});
  const accent=huntBonusMotion(active?huntFinalBoostShot(flight):null,now,{rows,cols,reduced:reduced.matches,cellPoint});
  if(bonus.kind==='chain')bonus={...bonus,links:accent.links,cellGlow:accent.glow};
  root.dataset.bonusTier=String(accent.revealed?accent.cue.tier:0);root.dataset.bonusStacked=String(accent.revealed&&accent.cue.stacked);
  stage.dataset.bonusTier=root.dataset.bonusTier;
  bonusRing.setAttribute('d',accent.ring.path);bonusRing.setAttribute('opacity',String(accent.ring.opacity));
  bonusRing.setAttribute('stroke',accent.cue.kind==='chain'?'#b9ffe5':accent.cue.tier===3?'#ffe9a7':'#efc9ff');
  bonusParticles.forEach((path,i)=>{const p=accent.particles[i];path.setAttribute('d',p?`M${Math.round(p.x)} ${Math.round(p.y)}h${p.size}v${p.size}h-${p.size}Z`:'');path.setAttribute('opacity',String(p?.opacity??0));if(p)path.setAttribute('fill',p.color);});
  // Six-cell boards retain the smallest shared particles without changing the
  // original preview's supported dimensions or motion defaults.
  const glintOptions={rows:Math.min(rows,5),cols:Math.min(cols,5),reduced:reduced.matches};
  const suspense=varietySuspenseMotion(active?flight:null,now,glintOptions);
  const payoff=accent.revealed&&['chain','multiply','double','boostedCash'].includes(accent.cue.kind)?{...accent,glints:[]}:varietyPayoffMotion(bonusFlight,now,glintOptions);
  stage.dataset.suspense=String(suspense.active);
  board.style.setProperty('--vg-cols',cols);board.style.setProperty('--vg-rows',rows);
  board.style.opacity=String(ending.boardOpacity);
  introLights.forEach((g,i)=>g.setAttribute('opacity',String(giftIntroLight(i,layout.intro))));
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
   const cell=row+':'+col,shot=opened.get(cell),selected=active&&flight.cell===cell,queued=!shot&&queue.includes(cell);
   let button=buttons.get(cell);
   if(!button){
    button=document.createElement('button');button.type='button';button.className='vg-cell';button.dataset.cell=cell;
    button.innerHTML=huntGiftArt(round.colorSeed??round.id,cell,theme.id)+'<span class="vg-selection" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="vg-bonus-glow" aria-hidden="true"></span><span class="vg-suspense-glow" aria-hidden="true"></span><span class="vg-reveal-glints" aria-hidden="true">'+'<i></i>'.repeat(10)+'</span><span class="gh-next-cue" aria-hidden="true">NEXT</span><span class="vg-prize"><strong></strong><small></small></span><span class="vg-sparks" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="vg-spawn-glints" aria-hidden="true">'+Array.from({length:6},(_,i)=>`<i style="--angle:${i*60}deg"></i>`).join('')+'</span><span class="vg-prize-glints" aria-hidden="true">'+'<i></i>'.repeat(8)+'</span>';
    button.dataset.theme=theme.id;
    button.addEventListener('click',()=>{if(interactive&&canPick&&!button.disabled)onPick(cell);});board.append(button);buttons.set(cell,button);
   }
   if(button.dataset.theme!==theme.id){
    // Keep the button itself, focus, event handler, prize labels, and committed
    // timing. Both unwrap appliers use inherited variables, not stale SVG refs.
    const template=document.createElement('template');
    template.innerHTML=huntGiftArt(round.colorSeed??round.id,cell,theme.id);
    button.querySelector(':scope > svg').replaceWith(template.content.firstElementChild);
    button.dataset.theme=theme.id;
   }
   const arrival=varietyBoardCell(row,col,rows,cols,layout);
   Object.assign(button.style,{left:arrival.left+'px',top:arrival.top+'px',width:arrival.width+'px',height:arrival.height+'px',transform:`translate(${arrival.x}px,${arrival.y}px) scale(${arrival.sx},${arrival.sy})`});
   button.style.setProperty('--vg-arrival-opacity',String(arrival.opacity));button.style.setProperty('--vg-spawn-opacity',String(arrival.spark));button.style.setProperty('--vg-spawn-radius',arrival.radius+'px');button.classList.toggle('vg-new',arrival.newCell);
   button.classList.toggle('vg-selected',selected);button.classList.toggle('vg-opening',selected);button.classList.toggle('vg-opened',!!shot);button.classList.toggle('vg-queued',queued);button.classList.toggle('vg-queue-next',queued&&queue[0]===cell);
   button.classList.toggle('vg-bonus-opening',selected&&!!flight.automatic);
   button.classList.toggle('gh-next-target',queued&&queue[0]===cell&&!selected);
   button.style.setProperty('--gh-bonus-tier',String(accent.revealed?accent.cue.tier:1));
   const chainArrival=bonus.links.find(link=>link.cell===cell);
   button.style.setProperty('--vg-chain-arrival',String(chainArrival?.arrival??0));
   button.style.setProperty('--vg-cell-glow',String(selected?Math.max(bonus.cellGlow,payoff.glow):0));
   button.style.setProperty('--vg-suspense-glow',String(selected?suspense.glow:0));
   const revealGlints=selected?(unrevealed?suspense.glints:payoff.glints):[];
   [...button.querySelectorAll('.vg-reveal-glints i')].forEach((star,i)=>{const p=revealGlints[i];star.style.opacity=String(p?.opacity??0);if(p){star.style.left=p.x+'%';star.style.top=p.y+'%';star.style.width=p.size+'px';star.style.height=p.size+'px';star.style.background=p.color;}});
   button.disabled=!interactive||!canPick||!!shot||!!active||finished||chainRemaining>0||Number(round.remaining)<=0;
   button.tabIndex=interactive&&canPick&&!button.disabled?0:-1;
   button.dataset.boardId=presentation.identity;
   button.setAttribute('aria-label',shot?'Opened '+noun+': '+huntReward(shot,{zeroStart}).title:'Open '+noun+', row '+(row+1)+', column '+(col+1));
   const copy=shot?huntReward(shot,{zeroStart}):null;
   button.dataset.kind=shot?.prize.kind??'';button.style.setProperty('--vg-reward',copy?.color??'#ffe6ba');
   button.querySelector('.vg-prize strong').textContent=copy?.cell??'';button.querySelector('.vg-prize small').textContent=copy?.small??'';
   const font=Math.min(37,Math.max(12,(arrival.width-8)/(Math.max(2,copy?.cell.length??2)*.59)),arrival.height*.4);
   button.style.setProperty('--vg-prize-size',font+'px');button.style.setProperty('--vg-detail-size',Math.max(10,Math.min(14,arrival.height*.19))+'px');
   const unwrapOptions={opened:!!shot,reduced:reduced.matches,opening:selected&&!!flight.opening};
   if(theme.object==='gift')applyGiftUnwrap(button,giftUnwrapMotion(selected?flight:null,now,unwrapOptions));
   else applyHolidayUnwrap(button,holidayUnwrapMotion(theme.id,selected?flight:null,now,unwrapOptions));
   const prize=giftPrizeMotion(selected?flight:shot??null,now,{reduced:reduced.matches});applyGiftPrize(button,prize);
   if(selected&&payoff.active)button.style.setProperty('--prize-scale',String(payoff.scale));
   button.dataset.prizeVisible=String(!!shot&&prize.visible);
   [...button.querySelectorAll('.vg-prize-glints i')].forEach((star,i)=>{const p=giftPrizeSpark(i,prize.age,{reduced:reduced.matches});star.style.left=p.x+'%';star.style.top=p.y+'%';star.style.opacity=String(selected&&prize.visible&&!varietyBonusKind(flight)?p.opacity:0);});
   button.style.setProperty('--vg-spark','0');
  }
  for(const [cell,button] of buttons){const [r,c]=cell.split(':').map(Number);button.hidden=r>=rows||c>=cols;}
  board.classList.toggle('vg-board-busy',!!active);stage.classList.toggle('vg-finished',finished);
  const bank=collection.total,multiplier=collection.multiplier;
  const {pending,remaining}=presentation;
  const last=varietyPresentationShot((round.opened??[]).at(-1));
  const announcement=active&&!unrevealed?flight:!active&&!finished&&last&&now<last.finishAt+200?last:null;
  const copy=announcement?huntReward(announcement,{zeroStart}):null;
  $('.vg-bar-label').textContent=copy?huntRevealLabel(announcement).replace('JUST UNWRAPPED',theme.object==='gift'?'JUST UNWRAPPED':'JUST OPENED'):active&&flight.automatic?huntRevealLabel(flight,{unrevealed:true}):finished?'ROUND COMPLETE':round.viewer?'PLAYING FOR':'BONUS HUNT';
  $('.vg-bar-title').textContent=copy?.title??(active?(flight.automatic?'A bonus surprise…':theme.object==='gift'?'Unwrapping…':'Opening…'):(round.viewer||(finished?'All yours!':'Pick a little magic')));
  $('.vg-bar-title').title=$('.vg-bar-title').textContent;
  const longName=!copy&&!active&&!!round.viewer&&round.viewer.length>20;
  bar.classList.toggle('vg-long-name',longName);
  $('.vg-bar-title').style.fontSize=longName?'17px':Math.min(22,218/(Math.max(1,$('.vg-bar-title').textContent.length)*.55))+'px';
  $('.vg-bar-detail').textContent=themeText(copy?.detail??(finished?(zeroStart?'Every surprise counted.':'Your total is secured.'):active?(flight.automatic?'Follow the linked presents':'Let’s see what’s inside'):chainRemaining>0?'More linked presents on the way':(zeroStart?'Choose ':'Bonus '+money(collection.earned)+' · choose ')+(noun==='ornament'?'an ':'a ')+noun));
  if(announcement&&collection.pending&&collection.kind==='cash'&&huntBonusCue(announcement).kind!=='boostedCash')$('.vg-bar-detail').textContent=zeroStart?'Into your total…':'Into your bonus winnings…';
  $('.vg-bar-detail').style.fontSize=Math.min(12,218/(Math.max(1,$('.vg-bar-detail').textContent.length)*.51))+'px';
  $('.vg-picks').textContent=finished?'Round complete':remaining===0&&chainRemaining>0?'Chain running':remaining+' '+(remaining===1?'pick':'picks');
  $('.vg-total-multiplier').hidden=finished||cents(multiplier)<=1n;$('.vg-total-multiplier').textContent=(zeroStart?'Total ×':'Bonus ×')+String(multiplier??1);
  const badge=$('.vg-double-pending'),release=bonus.kind==='boostedCash'&&bonus.age<VARIETY_BONUS_BEATS.boostedCash.end;
  badge.hidden=finished||(cents(pending)<=1n&&!release);badge.textContent=release?'×'+String(flight.prize.appliedMultiplier??flight.nextCashMultiplierBefore??2)+' applied':'Next ×'+String(pending??2);badge.title='Next cash multiplier: ×'+String(pending??1);
  badge.classList.toggle('vg-double-used',release);
  bar.classList.toggle('vg-has-double',!badge.hidden);bar.classList.toggle('vg-announcing',!!copy);
  const barAnnouncement=announcement?{shot:announcement,until:announcement.finishAt+200}:null;
  const barMotion=giftBarReveal(barAnnouncement,now,{reduced:reduced.matches});
  bar.style.setProperty('--vg-title-opacity',String(copy?barMotion.opacity:1));bar.style.setProperty('--vg-detail-opacity',String(copy?barMotion.detail:1));bar.style.setProperty('--vg-title-y',(copy?barMotion.titleY:0)+'px');
  bar.style.setProperty('--gh-bonus-glow',String(accent.barGlow));
  bar.classList.toggle('gh-stacked',accent.revealed&&accent.cue.stacked);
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
  const route=huntChainRoute(presentation,now,{cellPoint,reduced:reduced.matches}),routePath=$('.gh-chain-route');
  routePath.setAttribute('d',route.path);routePath.setAttribute('opacity',String(route.opacity));
  $('.gh-secured').hidden=zeroStart;$('.gh-secured').textContent=zeroStart?'':money(collection.secured)+' secured';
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
   $('.vg-finale>p').textContent=zeroStart?money(round.cashCents)+' ×'+round.multiplier+' = '+money(bank):money(round.bankCents)+' secured + '+money(collection.earned)+' bonus';
  }
  root.dataset.phase=finished?'total':active?'unwrapping':chainRemaining>0?'chain':'ready';
  root.dataset.boardId=presentation.identity;root.dataset.chainRemaining=String(chainRemaining);root.dataset.secured=String(collection.secured);
  root.dataset.displayedTotal=String(bank);root.dataset.rows=String(rows);root.dataset.cols=String(cols);
  if(active||layout.active||ending.active||announcement)raf=requestAnimationFrame(render);
 }
 function update({round=null,flight=null,reset=null,themeId='candy',serverNow}={},options={}){
  if(disposed)return;
  timeline.sync(serverNow);
  canPick=options.canPick??true;show=options.show??true;
  const nextFlight=varietyPresentationShot(flight?{...(flight.shot??{}),...flight}:null);
  const flightId=nextFlight?.id??(nextFlight?nextFlight.cell+':'+nextFlight.startAt:null);
  if(flightId!==lastFlightId&&nextFlight){
   before=copyRound(nextFlight.beforeRound??(state.round?.id===round?.id?state.round:null));
   if(!before&&round){before=copyRound(round);before.opened=before.opened.filter(shot=>shot.id!==nextFlight.id);before.cashCents=nextFlight.cashCentsBefore;before.multiplier=nextFlight.multiplierBefore;before.nextCashMultiplier=nextFlight.nextCashMultiplierBefore;before.rows=nextFlight.rowsBefore??before.rows;before.cols=nextFlight.colsBefore??before.cols;before.remaining=nextFlight.remainingBefore??before.remaining;before.chainQueue=[...(nextFlight.chainQueueBefore??[])];before.completedAt=null;before.chainRemaining=nextFlight.chainRemainingBefore??before.chainRemaining;}
   lastFlightId=flightId;
   if(before)nextFlight.beforeRound=copyRound(before);
  }
  if(!nextFlight)lastFlightId=null;
  if(!round&&reset&&!frozen&&(state.round||reset.round)){
   // A display joining during Reset reconstructs the fading result from the
   // public reset snapshot, without replaying its audio or awards.
   const previous=state;captureAt=reset.at;
   state={round:copyRound(reset.round??state.round),flight:reset.round?.flight??state.flight,reset:null,themeId:reset.round?.live?.themeId??state.themeId};
   render();frozen=stage.cloneNode(true);state=previous;captureAt=null;frozen.classList.add('vg-reset-snapshot');frozen.setAttribute('aria-hidden','true');
   for(const button of frozen.querySelectorAll('button')){button.disabled=true;button.tabIndex=-1;}
   root.append(frozen);
  }
  if(round&&frozen){frozen.remove();frozen=null;}
  state={round:copyRound(round),flight:nextFlight,reset,themeId:normalizeHuntTheme(themeId)};render();
 }
 return {update,setInteractive(value){interactive=!!value;render();},hide(){show=false;render();},dispose(){disposed=true;cancelAnimationFrame(raf);observer.disconnect();reduced.removeEventListener?.('change',motionChange);root.replaceChildren();}};
}
