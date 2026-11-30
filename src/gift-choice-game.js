import {randomInt,randomUUID} from './random.js';

// A sealed choice belongs to one explicitly dealt pile. The selected cell fixes
// both its reward and the deterministic continuation. Unchosen gifts leave only
// when the presentation visibly deals the next pile; they are never rerolled in
// place. Every offered edge carries a constructive safe-ending certificate.
export const CHOICE_RANGES=Object.freeze([
 {id:'range1',name:'Game 1',min:10,max:100},
 {id:'range2',name:'Game 2',min:100,max:1000},
 {id:'range3',name:'Game 3',min:1000,max:2500},
 {id:'range4',name:'Game 4',min:2500,max:10000},
 {id:'fixed90-150',name:'$90–$150',min:90,max:150},
].map(Object.freeze));
const GRANTS=new Set(['chain','extra','row','column']);
const KINDS=new Set(['cash','multiply','double','chain','coal','extra','row','column']);
const clone=value=>JSON.parse(JSON.stringify(value));
const int=value=>Number.isSafeInteger(value);
const financial=p=>p.kind==='cash'||p.kind==='multiply';
const prizeKey=p=>p?p.kind+':'+(p.kind==='cash'?p.baseCents:p.value):'';
const stamp=now=>{if(!int(now)||now<0)throw Error('Use a valid round time.');return now;};
function hash(text){let n=2166136261;for(const char of String(text)){n^=char.codePointAt(0);n=Math.imul(n,16777619);}return n>>>0;}
function seeded(text){let value=hash(text);return max=>{let t=value+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return Math.floor(((t^t>>>14)>>>0)/4294967296*max);};}
function shuffle(items,draw){items=[...items];for(let i=items.length-1;i>0;i--){const j=draw(i+1);[items[i],items[j]]=[items[j],items[i]];}return items;}
function total(s){return s.cashCents*s.multiplier;}
function stateOf(r){return {cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier,remaining:r.remaining,depth:r.opened.length,bonusSeen:r.bonusSeen,coalCount:r.coalCount,lastKind:r.opened.at(-1)?.prize.kind??''};}
function keyOf(s,r){return [r.band.min,r.band.max,r.minReveals,r.maxReveals,s.cashCents,s.multiplier,s.nextCashMultiplier,s.remaining,s.depth,Number(s.bonusSeen),s.coalCount??0,s.lastKind??''].join(':');}
const certificateCache=new Map();
const factors=[];
function enumerateFactors(product=1,values=[],first=0){factors.push({product,values});for(let i=first;i<3;i++){const value=[2,4,6][i];if(product*value<=10000&&values.length<13)enumerateFactors(product*value,[...values,value],i);}}
enumerateFactors();factors.sort((a,b)=>a.values.length-b.values.length||a.product-b.product);

function advance(s,p){
 if(!s.remaining||!KINDS.has(p.kind))return null;
 const next={...s,depth:s.depth+1,remaining:s.remaining-1,lastKind:p.kind,coalCount:s.coalCount??0};
 if(p.kind==='cash'){
  if(!int(p.baseCents)||p.baseCents<100||p.baseCents>2500||p.baseCents%100)return null;
  next.cashCents+=p.baseCents*s.nextCashMultiplier;next.nextCashMultiplier=1;
 }else if(p.kind==='multiply'){
  if(![2,4,6].includes(p.value)||s.cashCents===0)return null;
  next.multiplier*=p.value;
 }else if(p.kind==='double'){
  if(s.nextCashMultiplier!==1||p.value!==2)return null;
  next.nextCashMultiplier=2;
 }else if(p.kind==='coal'){
  if(p.value!==0||next.coalCount>=2||s.lastKind==='coal')return null;
  next.coalCount++;
 }
 if(GRANTS.has(p.kind)){
  const amount=p.kind==='chain'?2:['row','column'].includes(p.kind)?1:p.value;
  if(!int(amount)||amount<1||amount>3||p.granted!==amount)return null;
  next.remaining+=amount;
 }
 if(!['cash','coal'].includes(p.kind))next.bonusSeen=true;
 return int(total(next))&&total(next)>=total(s)?next:null;
}

function ending(s,r,last){return s.remaining===0&&s.depth>=r.minReveals&&s.depth<=r.maxReveals&&s.nextCashMultiplier===1&&s.bonusSeen&&financial(last)&&total(s)>=r.band.min*100&&total(s)<=r.band.max*100;}
function cashCards(count,pending,amount){
 const weights=Array.from({length:count},(_,i)=>i===0?pending:1),out=[];let left=weights.reduce((a,b)=>a+b,0);
 for(const weight of weights){left-=weight;const low=Math.max(1,Math.ceil((amount-left*25)/weight)),high=Math.min(25,Math.floor((amount-left)/weight));if(low>high)return null;out.push({kind:'cash',baseCents:low*100,value:low*weight,awardedCents:low*weight*100});amount-=low*weight;}
 return amount===0?out:null;
}

/** A finite, actual reveal sequence witnesses a legal ending for this state. */
export function choiceCompletionCertificate(s,r){
 const key=keyOf(s,r);if(certificateCache.has(key))return certificateCache.get(key);
 const save=value=>{if(certificateCache.size>30000)certificateCache.clear();certificateCache.set(key,value);return value;};
 const room=r.maxReveals-s.depth;
 if(!int(s.remaining)||s.remaining<1||s.remaining>room||room<1||s.depth>=3&&!s.bonusSeen||total(s)>r.band.max*100)return save(null);
 const cash=s.cashCents/100,minSteps=Math.max(1,r.minReveals-s.depth),maxFactor=Math.floor(r.band.max/(s.multiplier*Math.max(1,cash)));
 for(const f of factors){
  const m=f.values.length;if(m>room||f.product>maxFactor)continue;
  const minAdd=Math.max(0,Math.ceil(r.band.min/(s.multiplier*f.product))-cash),maxAdd=Math.floor(r.band.max/(s.multiplier*f.product))-cash;
  if(maxAdd<0)continue;
  for(let n=0;n<=room-m;n++){
   if(n===0&&(s.nextCashMultiplier!==1||cash===0||m===0))continue;
   const weight=n+(n&&s.nextCashMultiplier===2?1:0);let amount=Math.max(minAdd,weight);
   if(n===0&&amount!==0||amount>Math.min(maxAdd,25*weight))continue;
   if(n===1&&s.nextCashMultiplier===2&&amount%2)amount++;
   if(amount>maxAdd||amount>25*weight)continue;
   const cashPrizes=cashCards(n,s.nextCashMultiplier,amount);if(!cashPrizes)continue;
   const k=Math.max(0,s.remaining-n-m),base=n+m+k;
   if(k>1||k+(s.coalCount??0)>2)continue;
   let g=Math.max(0,Math.ceil((base-s.remaining)/2),minSteps-base);
   if(!s.bonusSeen&&(m===0||s.depth===2&&cash===0))g=Math.max(g,1);
   if(base+g>room)continue;
   let grantLeft=base+g-s.remaining;const grants=[];
   for(let i=0;i<g;i++){const value=Math.min(3,grantLeft-(g-i-1));if(value<1){grantLeft=-1;break;}grants.push({kind:'extra',value,granted:value});grantLeft-=value;}
   if(grantLeft!==0)continue;
   const boosts=f.values.map(value=>({kind:'multiply',value}));
   // Cash precedes the first boost; an early boost is useful, never ×0.
   const rewards=[...cashPrizes,...boosts];
   if(!s.bonusSeen&&!grants.length&&boosts.length){
    const boost=rewards.splice(cashPrizes.length,1)[0];rewards.splice(cash===0?1:0,0,boost);
   }
   const last=rewards.pop();if(!last)continue;
   const steps=[...grants,...rewards,...Array.from({length:k},()=>({kind:'coal',value:0})),last];
   let next={...s},valid=true;
   for(const p of steps){next=advance(next,p);if(!next||next.depth>=3&&!next.bonusSeen||total(next)>r.band.max*100){valid=false;break;}}
   if(valid&&ending(next,r,last))return save({steps,totalCents:total(next),remainingReveals:steps.length});
  }
 }
 return save(null);
}

function allCells(rows,cols){return Array.from({length:rows*cols},(_,i)=>`${Math.floor(i/cols)}:${i%cols}`);}
function candidates(r){
 const s=stateOf(r),raw=[];
 for(let value=1;value<=25;value++)raw.push({kind:'cash',value:value*s.nextCashMultiplier,baseCents:value*100,awardedCents:value*s.nextCashMultiplier*100});
 for(const value of [2,4,6])raw.push({kind:'multiply',value});
 raw.push({kind:'double',value:2},{kind:'coal',value:0},{kind:'chain',value:2,granted:2});
 for(const value of [1,2,3])raw.push({kind:'extra',value,granted:value});
 if(r.rows<5)raw.push({kind:'row',value:1,granted:1});
 if(r.cols<5)raw.push({kind:'column',value:1,granted:1});
 return raw.flatMap(prize=>{
  const next=advance(s,prize);if(!next||next.depth>r.maxReveals||next.depth>=3&&!next.bonusSeen||total(next)>r.band.max*100)return [];
  if(next.remaining===0)return ending(next,r,prize)?[{prize,certificate:{steps:[],totalCents:total(next),remainingReveals:0}}]:[];
  let certificate=choiceCompletionCertificate(next,r);
  // The already committed witness is an unconditional fallback. Truncating a
  // valid certificate remains valid even if a search heuristic changes later.
  const witness=r.completion;
  if(!certificate&&prizeKey(prize)===prizeKey(witness?.steps?.[0]))certificate={...witness,steps:witness.steps.slice(1),remainingReveals:witness.steps.length-1};
  return certificate?[{prize,certificate}]:[];
 });
}
function weightOf(p,r){
 if(r.remaining===1&&financial(p)&&total(r)>=r.band.min*100)return 90;
 if(p.kind==='cash')return [5,10,15,20,25].includes(p.baseCents/100)?10:2;
 if(p.kind==='multiply')return r.cashCents>0?[22,16,35][r.flavor]:0;
 if(p.kind==='chain')return [10,32,13][r.flavor];
 if(p.kind==='double')return [10,12,23][r.flavor];
 if(p.kind==='coal')return 4;
 if(p.kind==='row'||p.kind==='column')return 10;
 return p.value===3?9:5;
}
function weighted(items,draw,weight){const sum=items.reduce((n,item)=>n+weight(item),0);let slot=draw(sum);for(const item of items){slot-=weight(item);if(slot<0)return item;}return items.at(-1);}
function deal(r){
 if(r.completedAt!==null){r.assignments={};r.chainQueue=[];return;}
 const choices=candidates(r);if(!choices.length)throw Error('This pile has no certified continuation.');
 const draw=seeded(r.seed+'|'+r.route.join('|')),cells=shuffle(allCells(r.rows,r.cols),draw);
 r.pileIndex=r.route.length;r.pileId='pile-'+hash(r.visualSeed+'|'+r.route.join('|')).toString(16)+'-'+r.pileIndex;
 const diverse=shuffle(choices,draw),selected=[];
 // Every feasible menu includes genuinely different choices, not a duplicated
 // next result. Remaining cells repeat entries with the configured mix.
 for(let i=0;i<cells.length;i++)selected.push(i<Math.min(3,diverse.length)?diverse[i]:weighted(choices,draw,c=>weightOf(c.prize,r)));
 r.assignments={};
 for(let i=0;i<cells.length;i++){const c=selected[i],cell=cells[i];r.assignments[cell]={prize:clone(c.prize),token:hash(r.seed+'|'+[...r.route,cell].join('|')).toString(16),certificate:clone(c.certificate)};}
 r.chainQueue=[];
 if(r.chainRemaining){
  const entries=Object.entries(r.assignments),paying=entries.filter(([,c])=>financial(c.prize)),chains=entries.filter(([,c])=>c.prize.kind==='chain');
  const pool=chains.length&&draw(100)<14?chains:paying.length?paying:entries;
  r.chainQueue=[pool[draw(pool.length)][0]];
 }
}
function initial({rangeId='range1',viewer='',now=Date.now(),seed,visualSeed=randomUUID(),draw=randomInt}={}){
 const range=CHOICE_RANGES.find(r=>r.id===rangeId);if(!range)throw Error('Choose a valid Presents range.');
 if(typeof viewer!=='string'||viewer.trim().length>32)throw Error('Keep viewer names to 32 characters.');stamp(now);
 if(seed===undefined){const value=draw(4294967296);if(!int(value)||value<0||value>=4294967296)throw Error('The random source returned an invalid result.');seed=randomUUID()+'-'+value;}
 if(typeof seed!=='string'||!seed.length||seed.length>100)throw Error('Use a valid replay seed.');
 if(typeof visualSeed!=='string'||!visualSeed.length||visualSeed.length>100)throw Error('Use a valid display identity.');
 const random=seeded(seed+'|rules'),slot=random(16),quarter=slot<7?0:slot<12?1:slot<15?2:3,span=(range.max-range.min)/4;
 const band={min:quarter?Math.floor(range.min+span*quarter)+1:range.min,max:Math.floor(range.min+span*(quarter+1))};
 const tier=range.max<=150?0:range.max<=1000?1:range.max<=2500?2:3,flavor=random(3);
 return {version:2,id:randomUUID(),viewer:viewer.trim(),range:{...range},seed,visualSeed,band,flavor,minReveals:[4,6,8,9][tier],maxReveals:[16,20,23,25][tier],startedAt:now,completedAt:null,rows:3,cols:3,remaining:3,allocated:3,cashCents:0,multiplier:1,nextCashMultiplier:1,bonusSeen:false,coalCount:0,chainRemaining:0,chainIndex:0,chainCount:0,chainQueue:[],opened:[],route:[],pileIndex:0,pileId:'',assignments:{},colorSeed:'colors-'+hash(visualSeed+'|colors').toString(16)};
}
export function startChoiceRound(options={}){const r=initial(options);const completion=choiceCompletionCertificate(stateOf(r),r);if(!completion)throw Error('This range cannot fund a complete choice round.');r.completion=clone(completion);deal(r);return r;}
export function availableChoiceCells(r){return r&&r.completedAt===null?Object.keys(r.assignments??{}).sort():[];}

function applyChoice(r,cell,now,id){
 const assignment=r.assignments[cell];if(!assignment)throw Error('Choose a wrapped present in this pile.');
 if(r.chainRemaining&&cell!==r.chainQueue[0])throw Error('Wait for the current Chain Reaction.');
 if(r.completedAt!==null||!r.remaining)throw Error('This round is complete.');
 const p=clone(assignment.prize),s=stateOf(r),next=advance(s,p);if(!next)throw Error('This present is invalid.');
 const automatic=r.chainRemaining>0,before={...s,rows:r.rows,cols:r.cols,allocated:r.allocated,chainRemaining:r.chainRemaining,chainQueue:[...r.chainQueue]};
 const pileBefore={id:r.pileId,index:r.pileIndex,rows:r.rows,cols:r.cols,assignments:Object.fromEntries(Object.entries(r.assignments).map(([key,a])=>[key,{prize:clone(a.prize),token:a.token}]))};
 if(automatic){r.chainRemaining--;r.chainIndex++;}
 if(p.kind==='chain'){
  if(!automatic){r.chainIndex=0;r.chainCount=0;}
  r.chainRemaining+=2;r.chainCount+=2;
 }
 if(GRANTS.has(p.kind))r.allocated+=p.granted;
 if(p.kind==='row')r.rows++;
 if(p.kind==='column')r.cols++;
 if(p.kind==='extra'&&p.value===3){r.rows=Math.min(5,r.rows+1);r.cols=Math.min(5,r.cols+1);}
 Object.assign(r,{cashCents:next.cashCents,multiplier:next.multiplier,nextCashMultiplier:next.nextCashMultiplier,remaining:next.remaining,bonusSeen:next.bonusSeen,coalCount:next.coalCount});
 const shot={id,cell,pileId:r.pileId,pileIndex:r.pileIndex,pileBefore,choiceToken:assignment.token,index:r.opened.length,prize:p,openedAt:now,automatic,chainIndex:automatic?r.chainIndex:0,chainCount:r.chainCount,chainRemainingBefore:before.chainRemaining,chainRemainingAfter:r.chainRemaining,
 cashCentsBefore:before.cashCents,cashCentsAfter:r.cashCents,totalBefore:total(before),totalAfter:total(r),multiplierBefore:before.multiplier,multiplierAfter:r.multiplier,nextCashMultiplierBefore:before.nextCashMultiplier,nextCashMultiplierAfter:r.nextCashMultiplier,
 rowsBefore:before.rows,rowsAfter:r.rows,colsBefore:before.cols,colsAfter:r.cols,remainingBefore:before.remaining,remainingAfter:r.remaining,allocatedBefore:before.allocated,allocatedAfter:r.allocated,chainQueueBefore:before.chainQueue};
 r.opened.push(shot);r.route.push(cell);r.completion=clone(assignment.certificate);
 if(r.remaining===0){if(!ending(next,r,p)||r.chainRemaining)throw Error('The final choice is outside its certified range.');r.completedAt=now;}
 deal(r);shot.chainQueueAfter=[...r.chainQueue];shot.pileIdAfter=r.pileId;shot.pileIndexAfter=r.pileIndex;
 return shot;
}
const STATE_FIELDS=['cashCents','multiplier','nextCashMultiplier','remaining','allocated','bonusSeen','coalCount','chainRemaining','chainIndex','chainCount','rows','cols','completedAt','pileId','pileIndex'];
const SHOT_FIELDS=['id','cell','pileId','pileIndex','choiceToken','index','openedAt','automatic','chainIndex','chainCount','chainRemainingBefore','chainRemainingAfter','cashCentsBefore','cashCentsAfter','totalBefore','totalAfter','multiplierBefore','multiplierAfter','nextCashMultiplierBefore','nextCashMultiplierAfter','rowsBefore','rowsAfter','colsBefore','colsAfter','remainingBefore','remainingAfter','allocatedBefore','allocatedAfter','pileIdAfter','pileIndexAfter'];

/** Replay exact chosen edges, then validate every currently offered certificate. */
export function validateChoiceRound(r){
 if(!r||r.version!==2||typeof r.id!=='string'||!r.id||!Array.isArray(r.opened)||r.opened.length>25||!Array.isArray(r.route))throw Error('This saved choice round is invalid.');
 const simulation=startChoiceRound({rangeId:r.range?.id,viewer:r.viewer,seed:r.seed,visualSeed:r.visualSeed,now:r.startedAt});
 for(const field of ['range','band','minReveals','maxReveals','flavor','colorSeed'])if(JSON.stringify(simulation[field])!==JSON.stringify(r[field]))throw Error('The saved choice rules changed.');
 let prior=r.startedAt;
 for(const saved of r.opened){stamp(saved.openedAt);if(saved.openedAt<prior||typeof saved.id!=='string'||!saved.id)throw Error('The saved choice history is invalid.');
  const shot=applyChoice(simulation,saved.cell,saved.openedAt,saved.id);
  for(const field of SHOT_FIELDS)if(saved[field]!==shot[field])throw Error('The saved choice history changed.');
  for(const field of ['prize','chainQueueBefore','chainQueueAfter','pileBefore'])if(JSON.stringify(saved[field])!==JSON.stringify(shot[field]))throw Error('The saved sealed present changed.');
  prior=saved.openedAt;
 }
 for(const field of STATE_FIELDS)if(r[field]!==simulation[field])throw Error('The saved '+field+' changed.');
 for(const field of ['route','assignments','chainQueue','completion'])if(JSON.stringify(r[field])!==JSON.stringify(simulation[field]))throw Error('The saved '+field+' changed.');
 if(r.rows>5||r.cols>5||r.chainRemaining>r.remaining||r.opened.length+r.remaining!==r.allocated)throw Error('The saved choice budget is invalid.');
 for(const assignment of Object.values(r.assignments)){
  let s=advance(stateOf(r),assignment.prize);if(!s)throw Error('A sealed choice is invalid.');
  for(const p of assignment.certificate.steps){s=advance(s,p);if(!s||total(s)>r.band.max*100||s.depth>=3&&!s.bonusSeen)throw Error('A sealed choice has no safe continuation.');}
  const last=assignment.certificate.steps.at(-1)??assignment.prize;
  if(!ending(s,r,last)||total(s)!==assignment.certificate.totalCents)throw Error('A sealed choice has no safe ending.');
 }
 return total(r);
}
export function openChoice(r,cell,now=Date.now()){
 validateChoiceRound(r);stamp(now);if(now<(r.opened.at(-1)?.openedAt??r.startedAt))throw Error('Reveal times must move forward.');
 const draft=clone(r);applyChoice(draft,cell,now,randomUUID());Object.assign(r,draft);return r.opened.at(-1);
}
export function replayChoiceRound(r,{now=Date.now()}={}){validateChoiceRound(r);return startChoiceRound({rangeId:r.range.id,viewer:r.viewer,seed:r.seed,visualSeed:r.visualSeed,now});}
export function publicChoiceRound(r){
 if(!r)return null;
 const opened=r.opened.map(shot=>{const clean={};for(const key of SHOT_FIELDS)if(!['choiceToken'].includes(key))clean[key]=shot[key];clean.prize=clone(shot.prize);clean.chainQueueBefore=[...shot.chainQueueBefore];clean.chainQueueAfter=[...shot.chainQueueAfter];return clean;});
 return {version:2,id:r.id,viewer:r.viewer,startedAt:r.startedAt,completedAt:r.completedAt,rows:r.rows,cols:r.cols,remaining:r.remaining,allocated:r.allocated,cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier,chainRemaining:r.chainRemaining,chainIndex:r.chainIndex,chainCount:r.chainCount,chainQueue:[...r.chainQueue],pileId:r.pileId,pileIndex:r.pileIndex,colorSeed:r.colorSeed,opened};
}
