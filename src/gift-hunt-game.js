import {randomInt,randomUUID} from './random.js';
import {validateHuntRound as validateLegacyHunt,publicHuntRound as publicLegacyHunt} from './gift-hunt-legacy.js';

export const HUNT_RANGES=Object.freeze([
 {id:'range1',name:'Game 1',min:10,max:100},
 {id:'range2',name:'Game 2',min:100,max:1000},
 {id:'range3',name:'Game 3',min:1000,max:2500},
 {id:'range4',name:'Game 4',min:2500,max:10000},
 {id:'fixed90-150',name:'$90–$150',min:90,max:150},
].map(Object.freeze));
const clone=value=>JSON.parse(JSON.stringify(value));
const int=Number.isSafeInteger,GRANTS=new Set(['extra','row','column']);
const stamp=now=>{if(!int(now)||now<0)throw Error('Use a valid round time.');return now;};
export const totalHunt=r=>r.bankCents+r.cashCents*r.multiplier;
function hash(text){let n=2166136261;for(const c of String(text)){n^=c.codePointAt(0);n=Math.imul(n,16777619);}return n>>>0;}
function seeded(text){let v=hash(text);return n=>{let t=v+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return Math.floor(((t^t>>>14)>>>0)/4294967296*n);};}
function shuffle(items,draw){items=[...items];for(let i=items.length-1;i>0;i--){const j=draw(i+1);[items[i],items[j]]=[items[j],items[i]];}return items;}
function weighted(items,draw,weight){let slot=draw(items.reduce((s,v)=>s+weight(v),0));for(const item of items){slot-=weight(item);if(slot<0)return item;}return items.at(-1);}
const cells=(rows,cols)=>Array.from({length:rows*cols},(_,i)=>Math.floor(i/cols)+':'+i%cols);
const factorSets=[[]],factorValues=[2,4,6,8,16,32,64];
function factors(values=[],first=0){if(values.length)factorSets.push(values);if(values.length===3)return;for(let i=first;i<factorValues.length;i++)factors([...values,factorValues[i]],i);}
factors();

/**
 * Each bonus commits a $1 cash alternative when its normal effect cannot help.
 * Count selected boost/Double effects separately: their cash alternatives cannot
 * also score. Unselected bonus cards may supply fallback cash instead. The
 * productive-slot bound overstates any grant converted to cash, so stays safe.
 * The Double allowance also covers a final cashout of an unused charge, even
 * when no ordinary cash slot is left. No prize is clamped after selection.
 */
export function huntPoolBound(prizes){
 const actual=prizes.filter(p=>p.kind==='cash').map(p=>p.baseCents);
 const boosts=prizes.filter(p=>p.kind==='multiply').map(p=>p.value).sort((a,b)=>b-a);
 const doubles=prizes.filter(p=>p.kind==='double').length;
 const fallback=prizes.filter(p=>p.kind!=='cash').map(p=>p.fallbackCents??100).sort((a,b)=>a-b);
 const capacity=5+prizes.filter(p=>GRANTS.has(p.kind)||p.kind==='chain').reduce((n,p)=>n+Math.max(0,p.value-1),0);
 let upper=0,product=1;
 for(let t=0;t<=boosts.length;t++){
  if(t)product*=boosts[t-1];
  for(let d=0;d<=doubles;d++){
   const slots=capacity-t-d;if(slots<0)continue;
   const cash=[...actual,...fallback.slice(t+d)].sort((a,b)=>b-a);
   const k=Math.min(cash.length,slots),largest=Math.max(100,cash[0]??0);
   upper=Math.max(upper,product*(cash.slice(0,k).reduce((n,c)=>n+c,0)+largest*(2**d-1)));
  }
 }
 return {productiveCapacity:capacity,maxBonusCents:upper,cashCount:actual.length,multiplierCount:boosts.length,doubleCount:doubles,fallbackCount:fallback.length,
  maxOpenings:Math.min(prizes.length,5+prizes.filter(p=>GRANTS.has(p.kind)||p.kind==='chain').reduce((n,p)=>n+p.value,0))};
}
function preparePoolV2(range,seed){
 const lowRange=range.max-range.min<=100;
 const draw=seeded(seed+'|hunt-pool-v2'),heat=draw(100),rows=draw(100)<60?6:5,cols=draw(100)<60?6:5,size=rows*cols;
 const chainCount=heat<70?draw(3):heat<92?2+draw(3):5+draw(4);
 const extraCount=heat<92?(lowRange?2:3)+draw(4):3+draw(4);
 const doubleCount=draw(100)<35?0:draw(100)<92?1:2;
 const specials=[];
 if(rows===6)specials.push({kind:'row',value:1});
 if(cols===6)specials.push({kind:'column',value:1});
 for(let i=0;i<chainCount;i++)specials.push({kind:'chain',value:heat>=92&&draw(100)<20?3:2});
 for(let i=0;i<extraCount;i++)specials.push({kind:'extra',value:draw(100)<(heat>=92?25:0)?3:1});
 for(let i=0;i<doubleCount;i++)specials.push({kind:'double',value:2});
 const budget=(range.max-range.min)*100,options=[];
 for(const values of factorSets){
  const cashCount=size-specials.length-values.length;if(cashCount<5)continue;
  const trial=[...specials,...values.map(value=>({kind:'multiply',value})),...Array.from({length:cashCount},()=>({kind:'cash',value:1,baseCents:100}))];
  const coefficient=huntPoolBound(trial).maxBonusCents;
  const cap=Math.min(25,Math.floor(budget/coefficient));
  if(cap>=1)options.push({values,cashCount,cap,utilization:Math.min(1,coefficient*25/budget)});
 }
 const roll=draw(100),count=roll<(lowRange?8:5)?0:roll<(lowRange?88:95)?1:roll<(lowRange?98:99)?2:3;
 const desired=options.filter(o=>o.values.length===count),choices=desired.length?desired:options;
 if(!choices.length)throw Error('This range cannot fund a bonus board.');
 const choice=weighted(choices,draw,o=>Math.max(1,Math.round(10000*o.utilization**(lowRange?4:8)*(o.cap/25)**(lowRange?.5:2))));
 const prizes=[...specials,...choice.values.map(value=>({kind:'multiply',value}))];
 for(let i=0;i<choice.cashCount;i++){
  const value=Math.max(1,Math.round(choice.cap*(.90+.10*draw(10001)/10000)));
  prizes.push({kind:'cash',value,baseCents:value*100});
 }
 for(const prize of prizes)if(prize.kind!=='cash')prize.fallbackCents=100;
 const positions=cells(rows,cols),dealt=shuffle(prizes,draw);
 // Growth and boost opportunities belong to the starting hunt. Their positions
 // are sealed before play; later edges add committed gifts, never rescue draws.
 const inside=positions.map((cell,i)=>({cell,i})).filter(({cell})=>cell.split(':').every(n=>Number(n)<5)).map(({i})=>i);
 for(let i=0;i<dealt.length;i++)if(['row','column','multiply'].includes(dealt[i].kind)&&!inside.includes(i)){
  const candidates=inside.filter(j=>!['row','column','multiply'].includes(dealt[j].kind)),j=candidates[draw(candidates.length)];
  [dealt[i],dealt[j]]=[dealt[j],dealt[i]];
 }
 const pool={};positions.forEach((cell,i)=>{pool[cell]={prize:dealt[i],token:hash(seed+'|hunt-gift|'+cell).toString(16)};});
 const proof={...huntPoolBound(dealt),budgetCents:budget};
 if(proof.maxBonusCents>budget)throw Error('The sealed bonus board exceeds its range.');
 return {pool,poolRows:rows,poolCols:cols,proof};
}
// New rounds use a distinct generation; archived v2 draws stay byte-for-byte reproducible.
function preparePoolV3(range,seed){
 const lowRange=range.max-range.min<=100;
 const draw=seeded(seed+'|hunt-pool-v3'),heat=draw(100),rows=draw(100)<60?6:5,cols=draw(100)<60?6:5,size=rows*cols;
 const chainCount=heat<30?draw(2):heat<90?2+draw(4):5+draw(4);
 const extraCount=heat<30?draw(3):2+draw(3);
 const doubleRoll=draw(100),doubleCount=doubleRoll<20?0:doubleRoll<75?1:2;
 const specials=[];
 if(rows===6)specials.push({kind:'row',value:1});
 if(cols===6)specials.push({kind:'column',value:1});
 for(let i=0;i<chainCount;i++)specials.push({kind:'chain',value:draw(100)<(heat>=90?55:35)?3:2});
 for(let i=0;i<extraCount;i++)specials.push({kind:'extra',value:draw(100)<(heat>=90?20:0)?3:1});
 for(let i=0;i<doubleCount;i++)specials.push({kind:'double',value:2});
 const budget=(range.max-range.min)*100,options=[];
 for(const values of factorSets){
  const cashCount=size-specials.length-values.length;if(cashCount<5)continue;
  const trial=[...specials,...values.map(value=>({kind:'multiply',value})),...Array.from({length:cashCount},()=>({kind:'cash',value:1,baseCents:100}))];
  const coefficient=huntPoolBound(trial).maxBonusCents;
  const cap=Math.min(25,Math.floor(budget/coefficient));
  if(cap>=1)options.push({values,cashCount,cap,utilization:Math.min(1,coefficient*25/budget)});
 }
 const roll=draw(100),count=roll<3?0:roll<50?1:roll<88?2:3;
 const nearest=Math.min(...options.map(o=>Math.abs(o.values.length-count)));
 const choices=options.filter(o=>Math.abs(o.values.length-count)===nearest);
 if(!choices.length)throw Error('This range cannot fund a bonus board.');
 const choice=weighted(choices,draw,o=>Math.max(1,Math.round(10000*o.utilization**(lowRange?4:8)*(o.cap/25)**(lowRange?.5:2))));
 const prizes=[...specials,...choice.values.map(value=>({kind:'multiply',value}))];
 for(let i=0;i<choice.cashCount;i++){
  const value=Math.max(1,Math.round(choice.cap*(.90+.10*draw(10001)/10000)));
  prizes.push({kind:'cash',value,baseCents:value*100});
 }
 for(const prize of prizes)if(prize.kind!=='cash')prize.fallbackCents=100;
 const positions=cells(rows,cols),dealt=shuffle(prizes,draw);
 // Growth, boost and Chain opportunities belong to the starting hunt. Their positions
 // are sealed before play; later edges add committed gifts, never rescue draws.
 const inside=positions.map((cell,i)=>({cell,i})).filter(({cell})=>cell.split(':').every(n=>Number(n)<5)).map(({i})=>i);
 for(let i=0;i<dealt.length;i++)if(['row','column','multiply','chain'].includes(dealt[i].kind)&&!inside.includes(i)){
  const candidates=inside.filter(j=>!['row','column','multiply','chain'].includes(dealt[j].kind)),j=candidates[draw(candidates.length)];
  [dealt[i],dealt[j]]=[dealt[j],dealt[i]];
 }
 const pool={};positions.forEach((cell,i)=>{pool[cell]={prize:dealt[i],token:hash(seed+'|hunt-gift-v3|'+cell).toString(16)};});
 const proof={...huntPoolBound(dealt),budgetCents:budget};
 if(proof.maxBonusCents>budget)throw Error('The sealed bonus board exceeds its range.');
 return {pool,poolRows:rows,poolCols:cols,proof};
}
// Custom live ranges keep an explicit version, while historical canonical rounds
// retain their exact shape and generation. Generation3's unboosted $1 candidate
// costs at most $30; a $40 spread therefore funds every seed without rerolling.
export const HUNT_MIN_CUSTOM_SPREAD=40;
export function validateHuntRange(range){
 if(!range||typeof range.id!=='string'||!/^[-\w]{1,80}$/.test(range.id)||typeof range.name!=='string'||!range.name.trim()||range.name.trim().length>24)throw Error('Choose a named, saved Christmas game range.');
 if(!int(range.min)||!int(range.max)||range.min<1||range.max<range.min||range.max>1000000)throw Error('Use whole-dollar Christmas limits from $1 to $1,000,000.');
 if(range.max-range.min<HUNT_MIN_CUSTOM_SPREAD)throw Error('Christmas Bonus Hunt needs at least $40 between its minimum and maximum. Your settings and current round are unchanged; Birthday mode can still use this range.');
 return {id:range.id,name:range.name.trim(),min:range.min,max:range.max};
}
export function startHuntRound({rangeId='range1',range:customRange,viewer='',now=Date.now(),seed,visualSeed=randomUUID(),draw=randomInt,poolVersion=3,zeroStart=false}={}){
 const range=customRange===undefined?HUNT_RANGES.find(r=>r.id===rangeId):validateHuntRange(customRange);if(!range)throw Error('Choose a valid bonus-hunt range.');
 if(customRange!==undefined&&poolVersion!==3)throw Error('Custom ranges use the current bonus-board generation.');
 if(typeof zeroStart!=='boolean'||zeroStart&&poolVersion!==3)throw Error('Zero-start rounds use the current bonus-board generation.');
 if(typeof viewer!=='string'||viewer.trim().length>32)throw Error('Keep viewer names to 32 characters.');stamp(now);
 if(seed===undefined){const n=draw(4294967296);if(!int(n)||n<0||n>=4294967296)throw Error('The random source returned an invalid result.');seed=randomUUID()+'-'+n;}
 for(const value of [seed,visualSeed])if(typeof value!=='string'||!value.length||value.length>100)throw Error('Use a valid round identity.');
 if(![2,3].includes(poolVersion))throw Error('This bonus-board generation is not supported.');
 const prepared=(poolVersion===2?preparePoolV2:preparePoolV3)(range,seed);
 return {...(customRange===undefined?{}:{rangeVersion:1}),...(zeroStart?{payoutVersion:1}:{}),version:2,poolVersion,kind:'bonus-hunt',id:randomUUID(),viewer:viewer.trim(),range:{...range},seed,visualSeed,...prepared,
  assignments:clone(prepared.pool),startedAt:now,completedAt:null,rows:5,cols:5,remaining:5,allocated:5,manualOpened:0,automaticOpened:0,
  bankCents:zeroStart?0:range.min*100,cashCents:0,multiplier:1,nextCashMultiplier:1,coalCount:0,
  chainRemaining:0,chainIndex:0,chainCount:0,chainQueue:[],opened:[],route:[],pileIndex:0,
  pileId:'hunt-'+hash(visualSeed+'|board').toString(16),colorSeed:'hunt-colors-'+hash(visualSeed+'|colors').toString(16),
  finalCell:null,finalPending:false,encoreCount:0,earlyBonusCount:0};
}
function visible(r){return Object.keys(r.assignments).filter(cell=>{const [row,col]=cell.split(':').map(Number);return row<r.rows&&col<r.cols;}).sort();}
export function availableHuntCells(r){return !r||r.completedAt!==null?[]:visible(r);}
function distance(a,b){const [ar,ac]=a.split(':').map(Number),[br,bc]=b.split(':').map(Number);return Math.abs(ar-br)+Math.abs(ac-bc);}
function applyHunt(r,cell,now,id){
 if(r.completedAt!==null||!r.remaining&&!r.chainQueue.length)throw Error('This bonus hunt is complete.');
 if(!availableHuntCells(r).includes(cell))throw Error('Choose a wrapped present on this board.');
 if(r.chainQueue.length&&cell!==r.chainQueue[0])throw Error('Wait for the current Chain Reaction.');
 const automatic=r.chainQueue.length>0,assignment=r.assignments[cell],committedPrize=clone(assignment.prize);let p=clone(committedPrize);
 const before={cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier,total:totalHunt(r),remaining:r.remaining,allocated:r.allocated,
  rows:r.rows,cols:r.cols,chainRemaining:r.chainQueue.length,chainCount:r.chainCount,chainQueue:[...r.chainQueue]};
 const pileBefore={id:r.pileId,index:0,rows:r.rows,cols:r.cols,assignments:Object.fromEntries(visible(r).map(c=>[c,clone(r.assignments[c])]))};
 if(automatic){r.chainQueue.shift();r.chainIndex++;r.automaticOpened++;}else{r.remaining--;r.manualOpened++;}
 delete r.assignments[cell];r.route.push(cell);
 let granted=0,chainGranted=0,chainStopped=0,growthReason='';
 const cashFallback=()=>{const originalKind=p.kind,baseCents=p.fallbackCents??100,appliedMultiplier=r.nextCashMultiplier;
  p={kind:'cash',value:baseCents/100,baseCents,awardedCents:baseCents*appliedMultiplier,appliedMultiplier,originalKind,fallback:true};
  r.cashCents+=p.awardedCents;r.nextCashMultiplier=1;};
 if((p.kind==='double'||p.kind==='multiply'&&r.cashCents===0)&&!r.remaining&&!r.chainQueue.length)cashFallback();
 else if(p.kind==='cash'){p.appliedMultiplier=r.nextCashMultiplier;p.awardedCents=p.baseCents*r.nextCashMultiplier;r.cashCents+=p.awardedCents;r.nextCashMultiplier=1;}
 else if(p.kind==='multiply')r.multiplier*=p.value;
 else if(p.kind==='double')r.nextCashMultiplier*=2;

 if(GRANTS.has(p.kind)){
  if(p.kind==='row'&&r.rows<r.poolRows){r.rows++;growthReason='row';}
  else if(p.kind==='column'&&r.cols<r.poolCols){r.cols++;growthReason='column';}
  granted=Math.min(p.value,Math.max(0,visible(r).length-r.chainQueue.length-r.remaining));
  p.granted=granted;r.remaining+=granted;r.allocated+=granted;
  if(!granted)cashFallback();
 }
 if(p.kind==='chain'){
  if(!automatic){r.chainIndex=0;r.chainCount=0;}
  const draw=seeded(r.seed+'|hunt-chain|'+r.route.join('|'));
  let choices=visible(r).filter(c=>!r.chainQueue.includes(c)),from=r.chainQueue.at(-1)??cell;
  chainGranted=Math.min(p.value,Math.max(0,choices.length-r.remaining));
  for(let i=0;i<chainGranted;i++){
   const nearest=Math.min(...choices.map(c=>distance(from,c))),ties=choices.filter(c=>distance(from,c)===nearest);
   const target=ties[draw(ties.length)];r.chainQueue.push(target);choices=choices.filter(c=>c!==target);from=target;
  }
  r.chainCount+=chainGranted;p.granted=chainGranted;
  if(!chainGranted)cashFallback();
 }
 r.chainRemaining=r.chainQueue.length;
 if(!r.remaining&&!r.chainRemaining){
  if(r.nextCashMultiplier>1){
   p.chargeCashoutFactor=r.nextCashMultiplier;p.chargeCashoutBaseCents=100*(r.nextCashMultiplier-1);
   p.chargeCashoutCents=p.chargeCashoutBaseCents*r.multiplier;r.cashCents+=p.chargeCashoutBaseCents;r.nextCashMultiplier=1;
  }
  if(r.payoutVersion===1){
   // A zero-start round earns every dollar through its actual choices. When
   // needed, the last reveal explicitly awards an integer final multiplier.
   // The sealed pool proves 0 < B <= max-min before this award. For B < min,
   // K=ceil(min/B) gives min <= K*B < min+B <= max. No cash top-up, clamp,
   // prize replacement, hidden starting balance or extra pick is introduced.
   const subtotal=totalHunt(r),minimum=r.range.min*100;
   if(!int(subtotal)||subtotal<=0)throw Error('The final prize must have a positive earned total.');
   if(subtotal<minimum){p.finishMultiplier=Math.ceil(minimum/subtotal);r.multiplier*=p.finishMultiplier;}
  }
  r.completedAt=now;
 }
 if(r.bankCents!==(r.payoutVersion===1?0:r.range.min*100)||r.remaining<0||r.remaining+r.chainRemaining>visible(r).length||totalHunt(r)<before.total||totalHunt(r)>r.range.max*100||r.completedAt!==null&&totalHunt(r)<r.range.min*100)throw Error('The sealed bonus board exceeded its accounting bounds.');
 const shot={id,cell,pileId:r.pileId,pileIndex:0,pileBefore,choiceToken:assignment.token,index:r.opened.length,prize:p,committedPrize,openedAt:now,automatic,
  bankCents:r.bankCents,finalGift:false,finalPendingBefore:false,finalPendingAfter:false,finalQueued:false,
  granted,chainGranted,chainStopped,encoreGranted:0,earlyBonusGranted:0,earlyBonusReason:'',growthReason,
  chainIndex:automatic?r.chainIndex:0,chainCountBefore:before.chainCount,chainCount:r.chainCount,chainRemainingBefore:before.chainRemaining,chainRemainingAfter:r.chainRemaining,
  cashCentsBefore:before.cashCents,cashCentsAfter:r.cashCents,totalBefore:before.total,totalAfter:totalHunt(r),
  multiplierBefore:before.multiplier,multiplierAfter:r.multiplier,nextCashMultiplierBefore:before.nextCashMultiplier,nextCashMultiplierAfter:r.nextCashMultiplier,
  rowsBefore:before.rows,rowsAfter:r.rows,colsBefore:before.cols,colsAfter:r.cols,remainingBefore:before.remaining,remainingAfter:r.remaining,
  allocatedBefore:before.allocated,allocatedAfter:r.allocated,chainQueueBefore:before.chainQueue,chainQueueAfter:[...r.chainQueue],pileIdAfter:r.pileId,pileIndexAfter:0};
 r.opened.push(shot);return shot;
}
const STATE_FIELDS=['bankCents','cashCents','multiplier','nextCashMultiplier','remaining','allocated','manualOpened','automaticOpened','coalCount','chainRemaining','chainIndex','chainCount','rows','cols','completedAt','pileId','pileIndex','finalCell','finalPending','encoreCount','earlyBonusCount'];
const SHOT_FIELDS=['id','cell','pileId','pileIndex','choiceToken','index','openedAt','automatic','bankCents','finalGift','finalPendingBefore','finalPendingAfter','finalQueued','granted','chainGranted','chainStopped','encoreGranted','earlyBonusGranted','earlyBonusReason','growthReason','chainIndex','chainCountBefore','chainCount','chainRemainingBefore','chainRemainingAfter','cashCentsBefore','cashCentsAfter','totalBefore','totalAfter','multiplierBefore','multiplierAfter','nextCashMultiplierBefore','nextCashMultiplierAfter','rowsBefore','rowsAfter','colsBefore','colsAfter','remainingBefore','remainingAfter','allocatedBefore','allocatedAfter','pileIdAfter','pileIndexAfter'];
export function upgradeHuntRound(source){
 if(source?.version===2){validateHuntRound(source);return clone(source);}
 validateLegacyHunt(source);
 const r=clone(source),checkpoint=clone(source),opens=r.remaining+r.chainQueue.length;
 r.version=2;
 const headroom=r.range.max*100-totalHunt(r);
 const base=Math.min(2500,Math.floor(headroom/(r.multiplier*Math.max(1,opens+r.nextCashMultiplier-1))));
 let status=r.completedAt!==null?'complete':base<1?'held':'continued';
 if(status!=='continued'){
  r.remaining=0;r.allocated=r.manualOpened;r.chainQueue=[];r.chainRemaining=0;r.nextCashMultiplier=1;
  r.completedAt??=r.opened.at(-1)?.openedAt??r.startedAt;
 }else{
  for(const [cell,entry]of Object.entries(r.assignments)){
   const replacement={...entry,prize:{kind:'cash',value:base/100,baseCents:base}};
   r.assignments[cell]=replacement;r.pool[cell]=clone(replacement);
  }
 }
 r.proof={migration:true,budgetCents:headroom,maxFutureBaseCents:status==='continued'?base*(opens+checkpoint.nextCashMultiplier-1):0,
  maxTotalCents:status==='continued'?totalHunt(checkpoint)+base*(opens+checkpoint.nextCashMultiplier-1)*checkpoint.multiplier:totalHunt(checkpoint)};
 r.migration={fromVersion:1,status,checkpoint,historyLength:checkpoint.opened.length,notice:status==='continued'?
  'Your saved total and board are preserved. Remaining presents now award positive cash; new rounds use the updated bonuses.':
  'Your previous round is preserved at its saved total. Start a new round to use the updated gifts.'};
 return r;
}
export function validateHuntRound(r){
 if(r?.version===1)return validateLegacyHunt(r);
 if(!r||r.version!==2||r.kind!=='bonus-hunt'||typeof r.id!=='string'||!r.id||!Array.isArray(r.opened)||r.opened.length>36||!Array.isArray(r.route))throw Error('This saved bonus hunt is invalid.');
 if(r.rangeVersion!==undefined&&r.rangeVersion!==1)throw Error('This saved custom range version is invalid.');
 if(r.payoutVersion!==undefined&&r.payoutVersion!==1)throw Error('This saved payout version is invalid.');
 const migrated=!!r.migration;
 if(migrated&&(r.rangeVersion!==undefined||r.payoutVersion!==undefined))throw Error('This saved upgrade range changed.');
 const simulation=migrated?upgradeHuntRound(r.migration.checkpoint):startHuntRound({rangeId:r.range?.id,...(r.rangeVersion===1?{range:r.range}:{}),zeroStart:r.payoutVersion===1,viewer:r.viewer,seed:r.seed,visualSeed:r.visualSeed,now:r.startedAt,poolVersion:r.poolVersion??2});
 for(const field of ['range','pool','poolRows','poolCols','proof','colorSeed'])if(JSON.stringify(r[field])!==JSON.stringify(simulation[field]))throw Error('The saved bonus board changed.');
 if(migrated&&(r.migration.fromVersion!==1||r.migration.status!==simulation.migration.status||r.migration.historyLength!==simulation.migration.historyLength))throw Error('The saved upgrade checkpoint changed.');
 let previous=r.startedAt;
 const prefix=simulation.opened.length;
 for(let i=0;i<r.opened.length;i++){
  const saved=r.opened[i];stamp(saved.openedAt);if(saved.openedAt<previous||typeof saved.id!=='string'||!saved.id)throw Error('The saved bonus history is invalid.');
  const shot=i<prefix?simulation.opened[i]:applyHunt(simulation,saved.cell,saved.openedAt,saved.id);
  for(const field of SHOT_FIELDS)if(saved[field]!==shot[field])throw Error('The saved bonus reveal changed.');
  for(const field of ['prize','committedPrize','chainQueueBefore','chainQueueAfter','pileBefore'])if(JSON.stringify(saved[field])!==JSON.stringify(shot[field]))throw Error('The saved gift contents changed.');
  previous=saved.openedAt;
 }
 if(r.opened.length<prefix)throw Error('The saved upgrade history was removed.');
 for(const field of STATE_FIELDS)if(r[field]!==simulation[field])throw Error('The saved '+field+' changed.');
 for(const field of ['route','assignments','chainQueue'])if(JSON.stringify(r[field])!==JSON.stringify(simulation[field]))throw Error('The saved board choices changed.');
 if(r.remaining+r.manualOpened!==r.allocated||r.manualOpened+r.automaticOpened!==r.opened.length||r.chainRemaining!==r.chainQueue.length)throw Error('The saved bonus picks are invalid.');
 return totalHunt(r);
}
export function openHunt(r,cell,now=Date.now()){
 validateHuntRound(r);stamp(now);if(now<(r.opened.at(-1)?.openedAt??r.startedAt))throw Error('Reveal times must move forward.');
 const draft=r.version===1?upgradeHuntRound(r):clone(r);applyHunt(draft,cell,now,randomUUID());Object.assign(r,draft);return r.opened.at(-1);
}
export function replayHuntRound(r,{now=Date.now()}={}){validateHuntRound(r);return startHuntRound({rangeId:r.range.id,...(r.rangeVersion===1?{range:r.range}:{}),zeroStart:r.payoutVersion===1,viewer:r.viewer,seed:r.seed,visualSeed:r.visualSeed,now,poolVersion:r.migration||r.version===1?3:r.poolVersion??2});}
export function publicHuntRound(r){
 if(!r)return null;
 if(r.version===1)return publicLegacyHunt(r);
 const opened=r.opened.map(shot=>{const clean={};for(const key of SHOT_FIELDS)if(key!=='choiceToken')clean[key]=shot[key];clean.prize=clone(shot.prize);clean.chainQueueBefore=[...shot.chainQueueBefore];clean.chainQueueAfter=[...shot.chainQueueAfter];return clean;});
 return {...(r.payoutVersion===1?{payoutVersion:1}:{}),version:2,kind:'bonus-hunt',id:r.id,viewer:r.viewer,startedAt:r.startedAt,completedAt:r.completedAt,rows:r.rows,cols:r.cols,remaining:r.remaining,allocated:r.allocated,
  bankCents:r.bankCents,cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier,manualOpened:r.manualOpened,automaticOpened:r.automaticOpened,
  chainRemaining:r.chainRemaining,chainIndex:r.chainIndex,chainCount:r.chainCount,chainQueue:[...r.chainQueue],pileId:r.pileId,pileIndex:0,colorSeed:r.colorSeed,finalCell:null,finalPending:false,encoreCount:0,earlyBonusCount:0,opened};
}
