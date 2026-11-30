import {VARIETY_BONUS_BEATS,varietyBonusKind} from './gift-variety-bonus-timing.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const mix=(a,b,p)=>a+(b-a)*p;
const pulse=(age,at,duration)=>age<at||age>=at+duration?0:Math.sin(Math.PI*(age-at)/duration);
const contact=(age,at,duration)=>age<at?0:1-ease((age-at)/duration);
const board={left:12,top:16,width:396,height:326};

/** Logical 420 × 460 coordinates remain stable when the overlay is resized. */
export function varietyCellPoint(cell,rows=3,cols=3){
 const [row,col]=String(cell??'').split(':').map(Number);
 if(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||cols<1||
  !/^\d+:\d+$/.test(String(cell))||!Number.isInteger(row)||!Number.isInteger(col)||row<0||col<0||row>=rows||col>=cols)return null;
 return {x:board.left+(col+.5)*board.width/cols,y:board.top+(row+.46)*board.height/rows};
}

export function varietyBonusLabel(shot){
 if(!shot?.automatic)return 'JUST UNWRAPPED';
 const left=shot.chainQueueBefore?.length;
 return left===2||left===1?'BONUS PRESENT '+(3-left)+' OF 2':'BONUS PRESENT';
}

function routeBetween(from,to){
 const middle=(from.x+to.x)/2;
 return [from,{x:middle,y:from.y},{x:middle,y:to.y},to]
  .filter((p,i,all)=>!i||p.x!==all[i-1].x||p.y!==all[i-1].y);
}
const distance=(a,b)=>Math.abs(b.x-a.x)+Math.abs(b.y-a.y);
function routePoint(route,at){
 for(let i=1;i<route.length;i++){
  const length=distance(route[i-1],route[i]);
  if(at<=length)return {x:mix(route[i-1].x,route[i].x,clamp(at/length)),y:mix(route[i-1].y,route[i].y,clamp(at/length))};
  at-=length;
 }
 return route.at(-1);
}
function routeSlice(route,from,to){
 const result=[routePoint(route,from)];let walked=0;
 for(let i=1;i<route.length;i++){walked+=distance(route[i-1],route[i]);if(walked>from&&walked<to)result.push(route[i]);}
 result.push(routePoint(route,to));
 return result.map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join(' ');
}

/** A short pair of segmented trails; no future prize information is consumed. */
export function varietyChainLinks(shot,age,{rows=3,cols=3,reduced=false,cellPoint=null}={}){
 if(reduced||age<0||age>=VARIETY_BONUS_BEATS.chain.end)return [];
 const point=cell=>cellPoint?cellPoint(cell):varietyCellPoint(cell,rows,cols);
 const from=point(shot?.cell),before=new Set(shot?.chainQueueBefore??[]);
 if(!from)return [];
 const targets=[...new Set(shot?.chainQueueAfter??[])].filter(cell=>cell!==shot.cell&&!before.has(cell)).slice(0,2);
 return targets.flatMap((cell,index)=>{
  const to=point(cell);if(!to)return [];
  const arrival=index?VARIETY_BONUS_BEATS.chain.second:VARIETY_BONUS_BEATS.chain.first;
  const travelMs=VARIETY_BONUS_BEATS.chain.first-VARIETY_BONUS_BEATS.chain.start;
  const start=arrival-travelMs,progress=clamp((age-start)/travelMs);
  const route=routeBetween(from,to),length=route.slice(1).reduce((sum,p,i)=>sum+distance(route[i],p),0);
  const head=progress===1?to:routePoint(route,length*progress),travel=age>=start&&age<arrival;
  return [{cell,index,from,to,head,progress,
   path:travel?routeSlice(route,Math.max(0,length*progress-54),length*progress):'',
   opacity:travel?Math.min(1,(age-start)/35):0,
   arrival:contact(age,arrival,270),
   // Once reached, the static mint outline remains until this gift opens.
   reached:age>=arrival}];
 });
}

/** Pure wall-clock state. Repeated snapshots and reloads never restart an effect. */
export function varietyBonusMotion(shot,time,{rows=3,cols=3,reduced=false,badge={x:208,y:429},cellPoint=null}={}){
 const kind=varietyBonusKind(shot),reveal=Number(shot?.revealAt),age=time-reveal;
 const empty={kind:null,active:false,revealed:false,age:0,glints:[],links:[],cellGlow:0,badgeGlow:0,badgeCharge:1,release:0,coal:{y:0,squash:0,puffs:[]}};
 if(!kind||!Number.isFinite(reveal)||!Number.isFinite(time)||age<0)return empty;
 const end=VARIETY_BONUS_BEATS[kind].end;
 const result={...empty,kind,revealed:true,age,active:!reduced&&age<end};
 if(reduced||age>=end)return result;
 const source=cellPoint?cellPoint(shot.cell):varietyCellPoint(shot.cell,rows,cols);if(!source)return {...result,active:false};
 if(kind==='double'){
  const latch=VARIETY_BONUS_BEATS.double.latch;
  result.badgeCharge=.35+.65*ease(age/latch);
  result.badgeGlow=contact(age,latch,300);
  result.cellGlow=pulse(age,0,390);
  if(age<latch)result.glints=[-1,1].map((side,index)=>{
   const charge=ease(age/90),travel=ease((age-90)/(latch-90));
   const x=source.x+side*mix(25,3,charge),y=source.y-mix(13,0,charge);
   return {x:mix(x,badge.x,travel)+side*4*Math.sin(Math.PI*travel),y:mix(y,badge.y,travel)-22*Math.sin(Math.PI*travel),opacity:1,size:4,color:index?'#ffc0de':'#ffe29a'};
  });
 }else if(kind==='chain'){
  result.links=varietyChainLinks(shot,age,{rows,cols,cellPoint});
  result.cellGlow=pulse(age,0,390);
 }else if(kind==='coal'){
  const {impact,bounce,end}=VARIETY_BONUS_BEATS.coal;
  // Fall, one little rebound, then settle. The amount and footer never move.
  const drop=Math.min(14,board.height/rows*.16);
  const y=age<impact?-drop*(1-(age/impact)**2):age<bounce?-6*Math.sin(Math.PI*(age-impact)/(bounce-impact)):0;
  result.coal={y:y||0,squash:pulse(age,impact,80)*.15,puffs:age<impact?[]:[-1,1].map(side=>{
   const p=clamp((age-impact)/(end-impact));
   return {x:side*(9+11*ease(p)),y:-3-8*p,opacity:.65*Math.sin(Math.PI*p)*(1-p),scale:1+.5*p};
  })};
 }else if(kind==='boostedCash'){
  const {first,second}=VARIETY_BONUS_BEATS.boostedCash;
  const firstPulse=contact(age,first,150),secondPulse=contact(age,second,230);
  result.release=Math.max(firstPulse,secondPulse);
  result.cellGlow=result.release;
  result.glints=[first,second].flatMap((at,index)=>{
   const p=(age-at)/200;if(p<0||p>=1)return [];
   return [-1,1].map(side=>({x:source.x+side*(17+17*ease(p)),y:source.y+(index?12:-11)-6*p,opacity:Math.sin(Math.PI*p),size:index?4:3,color:index?'#ffc0de':'#ffe29a'}));
  });
 }
 return result;
}

export function varietyCoalArt(){
 return '<span class="vg-coal" aria-hidden="true"><svg viewBox="0 0 28 22"><path d="M8 1h11v3h5v4h3v10h-4v3H5v-3H1V9h3V4h4Z" fill="#211b32"/><path d="M8 3h10v3h5v11h-4v2H6v-3H3v-6h3V6h2Z" fill="#555366"/><path d="M8 4h10v3h-6v4H6V8h2Z" fill="#858497"/><path d="M12 11h7V7h4v10h-4v2H7v-3h5Z" fill="#38364d"/><path d="M8 4h5v2H8Zm-2 6h3v2H6Z" fill="#b6b0c3"/><path d="M18 12h3v3h-3Z" fill="#626174"/></svg><i></i><i></i></span>';
}
