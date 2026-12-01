import {randomInt,randomUUID} from './random.js';

// Every gift, including future edge gifts and the final gift, is sealed once.
// The whole-pool bound protects every order/subset. Encore grants access only;
// it never changes a gift or adds a hidden cash adjustment.
export const CHOICE_RANGES=Object.freeze([
 {id:'range1',name:'Game 1',min:10,max:100},
 {id:'range2',name:'Game 2',min:100,max:1000},
 {id:'range3',name:'Game 3',min:1000,max:2500},
 {id:'range4',name:'Game 4',min:2500,max:10000},
 {id:'fixed90-150',name:'$90–$150',min:90,max:150},
].map(Object.freeze));
const FINAL_CELL='4:4',GRANTS=new Set(['chain','extra','row','column']);
const clone=value=>JSON.parse(JSON.stringify(value));
const int=Number.isSafeInteger;
const stamp=now=>{if(!int(now)||now<0)throw Error('Use a valid round time.');return now;};
const total=r=>r.cashCents*r.multiplier;
function hash(text){let n=2166136261;for(const c of String(text)){n^=c.codePointAt(0);n=Math.imul(n,16777619);}return n>>>0;}
function seeded(text){let v=hash(text);return n=>{let t=v+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return Math.floor(((t^t>>>14)>>>0)/4294967296*n);};}
function shuffle(items,draw){items=[...items];for(let i=items.length-1;i>0;i--){const j=draw(i+1);[items[i],items[j]]=[items[j],items[i]];}return items;}
function weighted(items,draw,weight){let slot=draw(items.reduce((s,v)=>s+weight(v),0));for(const item of items){slot-=weight(item);if(slot<0)return item;}return items.at(-1);}
const cells=(rows,cols)=>Array.from({length:rows*cols},(_,i)=>`${Math.floor(i/cols)}:${i%cols}`);
const factors=[{values:[],product:1}];
function factorLists(values=[],first=0){if(values.length)factors.push({values,product:values.reduce((a,b)=>a*b,1)});if(values.length===4)return;for(let i=first;i<3;i++)factorLists([...values,[2,4,6][i]],i);}
factorLists();

function preparePool(range,seed,band){
 const draw=seeded(seed+'|sealed-pool-v4'),shapes=[[6,6],[5,6],[6,5],[5,5]];
 const options=[];
 for(const [rows,cols]of shapes)for(const f of factors)for(let extras=0;extras<=2;extras++)for(let coal=0;coal<=1;coal++){
  const bonusCount=Math.round(rows*cols*.35)+extras-1,cashCount=rows*cols-bonusCount-coal;if(cashCount<3)continue;
  const low=Math.max(cashCount,Math.ceil(band.min/f.product));
  // With one Double, extra cash is at most the largest fixed cash gift.
  // Balanced cards fit iff S + ceil(S/cashCount) <= floor(ceiling/product).
  const allowance=Math.floor(band.max/f.product),high=Math.min(cashCount*25,Math.floor(allowance*cashCount/(cashCount+1)));
  if(low<=high)options.push({rows,cols,f,bonusCount,coal,cashCount,low,high,allowance});
 }
 if(!options.length)throw Error('This range cannot fund a safe persistent board.');
 const spacious=options.some(o=>o.rows===6&&o.cols===6)?options.filter(o=>o.rows===6&&o.cols===6):options;
 const mean=o=>(o.low+o.high)/(2*o.cashCount),floor=Math.min(4,Math.max(...spacious.map(mean))*.7);
 const chosen=weighted(spacious.filter(o=>mean(o)>=floor),draw,o=>Math.max(1,Math.round(100/(1+(mean(o)-9)**2))));
 const {rows,cols,f,bonusCount,coal,cashCount,low,high,allowance}=chosen;
 // Leave headroom for different selections while letting a round finish before
 // the complete pool is opened. The selected half owns the lower-half bias.
 const span=high-low,sum=low+Math.floor(span*(.55+.45*draw(10001)/10000));
 const cap=Math.min(25,allowance-sum),cash=Array(cashCount).fill(Math.floor(sum/cashCount));
 for(let i=0;i<sum%cashCount;i++)cash[i]++;
 for(let i=0;i<cashCount*3;i++){const a=draw(cashCount),b=draw(cashCount);if(a!==b&&cash[a]>1&&cash[b]<cap){cash[a]--;cash[b]++;}}
 const finalValue=Math.max(...cash);cash.splice(cash.indexOf(finalValue),1);
 const cashPrize=value=>({kind:'cash',value,baseCents:value*100});
 const bonuses=[...shuffle(f.values,draw).map(value=>({kind:'multiply',value})),{kind:'double',value:2},{kind:'chain',value:2}];
 const growthKinds=[];for(let i=0;i<rows-5;i++)growthKinds.push('row');for(let i=0;i<cols-5;i++)growthKinds.push('column');
 function bonus(){const kind=growthKinds.length?growthKinds.splice(draw(growthKinds.length),1)[0]:draw(100)<18?'chain':'extra';return {kind,value:kind==='chain'?2:kind==='extra'?(draw(100)<10?3:1):1};}
 while(bonuses.length<bonusCount)bonuses.push(bonus());if(coal)bonuses.push({kind:'coal',value:0});
 // Every regular position has the same placement rules. There is no hidden
 // concentration of bonuses in the old 3×3 area.
 const regularPrizes=shuffle([...cash.map(cashPrize),...bonuses],draw),pool={};
 for(const cell of cells(rows,cols)){
  const prize=cell===FINAL_CELL?cashPrize(finalValue):regularPrizes.shift();
  if(!prize)throw Error('The sealed pool does not match its dimensions.');
  pool[cell]={prize,token:hash(seed+'|fixed-gift-v4|'+cell).toString(16)};
 }
 const maxCash=Math.max(...Object.values(pool).filter(a=>a.prize.kind==='cash').map(a=>a.prize.baseCents));
 const proof={cashBaseCents:sum*100,multiplier:f.product,doubleAllowanceCents:maxCash,lowerCents:sum*100*f.product,upperCents:(sum*100+maxCash)*f.product};
 if(proof.lowerCents<band.min*100||proof.upperCents>band.max*100)throw Error('The sealed pool has invalid funding.');
 return {pool,poolRows:rows,poolCols:cols,proof};
}

export function startChoiceRound({rangeId='range1',viewer='',now=Date.now(),seed,visualSeed=randomUUID(),draw=randomInt}={}){
 const range=CHOICE_RANGES.find(r=>r.id===rangeId);if(!range)throw Error('Choose a valid Presents range.');
 if(typeof viewer!=='string'||viewer.trim().length>32)throw Error('Keep viewer names to 32 characters.');stamp(now);
 if(seed===undefined){const n=draw(4294967296);if(!int(n)||n<0||n>=4294967296)throw Error('The random source returned an invalid result.');seed=randomUUID()+'-'+n;}
 for(const value of [seed,visualSeed])if(typeof value!=='string'||!value.length||value.length>100)throw Error('Use a valid round identity.');
 const random=seeded(seed+'|rules-v4'),mid=Math.floor((range.min+range.max)/2);
 // A 75/25 split preserves the requested lower-half bias without forcing a
 // larger gift board into an unnecessarily narrow payout quarter.
 const band=random(16)<12?{min:range.min,max:mid}:{min:mid+1,max:range.max};
 const prepared=preparePool(range,seed,band);
 return {version:4,id:randomUUID(),viewer:viewer.trim(),range:{...range},seed,visualSeed,band,...prepared,assignments:clone(prepared.pool),startedAt:now,completedAt:null,
  rows:5,cols:5,remaining:3,allocated:3,cashCents:0,multiplier:1,nextCashMultiplier:1,bonusSeen:false,coalCount:0,encoreCount:0,earlyBonusCount:0,
  chainRemaining:0,chainIndex:0,chainCount:0,chainQueue:[],opened:[],route:[],pileIndex:0,pileId:'board-'+hash(visualSeed+'|board').toString(16),colorSeed:'colors-'+hash(visualSeed+'|colors').toString(16),finalCell:FINAL_CELL,finalPending:false};
}
function visibleRegular(r){return Object.keys(r.assignments).filter(cell=>{const [row,col]=cell.split(':').map(Number);return cell!==r.finalCell&&row<r.rows&&col<r.cols;}).sort();}
function unopenedRegular(r){return Object.keys(r.assignments).filter(cell=>cell!==r.finalCell);}
export function availableChoiceCells(r){if(!r||r.completedAt!==null)return [];return r.finalPending?[r.finalCell]:visibleRegular(r);}
function growOnce(r,preferred){
 if(preferred==='row'&&r.rows<r.poolRows){r.rows++;return true;}
 if(preferred==='column'&&r.cols<r.poolCols){r.cols++;return true;}
 if(r.rows<r.poolRows&&(r.rows<=r.cols||r.cols>=r.poolCols)){r.rows++;return true;}
 if(r.cols<r.poolCols){r.cols++;return true;}
 if(r.rows<r.poolRows){r.rows++;return true;}return false;
}
function ensureAccess(r,needed){let changed=false;while(visibleRegular(r).length<needed&&growOnce(r))changed=true;return changed;}
function finalPotential(r){const base=r.pool[r.finalCell].prize.baseCents;return (r.cashCents+base*r.nextCashMultiplier)*r.multiplier;}

function applyChoice(r,cell,now,id){
 if(r.completedAt!==null||!r.remaining)throw Error('This round is complete.');
 if(!availableChoiceCells(r).includes(cell))throw Error('Choose a wrapped present that is available on this board.');
 const finalGift=r.finalPending&&cell===r.finalCell;
 if(!finalGift&&r.chainQueue.length&&cell!==r.chainQueue[0])throw Error('Wait for the current Chain Reaction.');
 const assignment=r.assignments[cell],committedPrize=clone(assignment.prize),p=clone(committedPrize),automatic=finalGift||r.chainQueue.length>0;
 const before={cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier,remaining:r.remaining,allocated:r.allocated,rows:r.rows,cols:r.cols,chainRemaining:r.chainRemaining,chainQueue:[...r.chainQueue],finalPending:r.finalPending};
 const pileBefore={id:r.pileId,index:0,rows:r.rows,cols:r.cols,assignments:Object.fromEntries(cells(r.rows,r.cols).filter(c=>r.assignments[c]).map(c=>[c,clone(r.assignments[c])]))};
 if(!finalGift&&r.chainQueue.length){r.chainQueue.shift();r.chainIndex++;}
 r.remaining--;delete r.assignments[cell];r.route.push(cell);
 if(p.kind==='cash'){p.awardedCents=p.baseCents*r.nextCashMultiplier;r.cashCents+=p.awardedCents;r.nextCashMultiplier=1;}
 else if(p.kind==='multiply')r.multiplier*=p.value;
 else if(p.kind==='double'){if(r.nextCashMultiplier!==1)throw Error('A Double is already charged.');r.nextCashMultiplier=2;}
 else if(p.kind==='coal')r.coalCount++;
 if(!['cash','coal'].includes(p.kind))r.bonusSeen=true;
 let granted=0,encoreGranted=0,earlyBonusGranted=0,earlyBonusReason='',growthReason='';const unused=unopenedRegular(r).length;
 if(GRANTS.has(p.kind)&&!finalGift){
  granted=Math.min(p.value,Math.max(0,unused-r.remaining));p.granted=granted;r.remaining+=granted;r.allocated+=granted;
  if(p.kind==='row'&&r.rows<r.poolRows){r.rows++;growthReason='row';}
  else if(p.kind==='column'&&r.cols<r.poolCols){r.cols++;growthReason='column';}
  else if(p.kind==='extra'&&p.value===3){const old=r.rows+r.cols;r.rows=Math.min(r.poolRows,r.rows+1);r.cols=Math.min(r.poolCols,r.cols+1);if(old!==r.rows+r.cols)growthReason='extra';}
  if(ensureAccess(r,Math.min(r.remaining,unused)))growthReason||=(p.kind==='chain'?'chain':'access');
  if(p.kind==='chain'&&granted){
   if(!automatic){r.chainIndex=0;r.chainCount=0;}
   const draw=seeded(r.seed+'|chain|'+r.route.join('|'));let choices=visibleRegular(r).filter(c=>!r.chainQueue.includes(c));
   for(let i=0;i<granted;i++){
    const paying=choices.filter(c=>r.assignments[c].prize.kind==='cash'||r.cashCents>0&&r.assignments[c].prize.kind==='multiply');
    const pool=paying.length&&draw(100)<72?paying:choices;if(!pool.length)throw Error('The chain exceeds its remaining gifts.');
    const target=pool[draw(pool.length)];r.chainQueue.push(target);choices=choices.filter(c=>c!==target);
   }
   r.chainCount+=granted;
  }
 }
 // A separate, visible third-pick reward keeps the early-bonus promise without
 // swapping the contents of the third gift or flooding the board with bonuses.
 if(!finalGift&&r.opened.length===2&&!r.bonusSeen){
  earlyBonusGranted=Math.min(1,Math.max(0,unused-r.remaining));
  if(earlyBonusGranted){r.remaining+=earlyBonusGranted;r.allocated+=earlyBonusGranted;r.bonusSeen=true;r.earlyBonusCount++;earlyBonusReason='third-pick';}
 }
 if(finalGift){
  r.finalPending=false;r.remaining=0;r.chainQueue=[];r.completedAt=now;
  if(r.nextCashMultiplier!==1||total(r)<r.band.min*100||total(r)>r.band.max*100)throw Error('The final gift is outside its funded range.');
 }else{
  if(unused===0&&r.remaining){r.allocated-=r.remaining;r.remaining=0;}
  if(r.remaining===0){
   if(finalPotential(r)>=r.band.min*100||unused===0){
    r.finalPending=true;r.chainQueue=[];r.remaining=1;r.allocated++;
   }else{
    encoreGranted=Math.min(unused,1+seeded(r.seed+'|encore|'+r.route.join('|'))(3));
    if(!encoreGranted)throw Error('The committed pool cannot reach its floor.');
    r.remaining+=encoreGranted;r.allocated+=encoreGranted;r.encoreCount++;
    if(ensureAccess(r,Math.min(r.remaining,unused)))growthReason='encore';
   }
  }else if(ensureAccess(r,Math.min(r.remaining,unused)))growthReason||='capacity';
 }
 r.chainRemaining=r.chainQueue.length;
 if(r.chainRemaining>r.remaining||total(r)<before.cashCents*before.multiplier||total(r)>r.band.max*100)throw Error('The committed gifts exceeded their accounting bounds.');
 const shot={id,cell,pileId:r.pileId,pileIndex:0,pileBefore,choiceToken:assignment.token,index:r.opened.length,prize:p,committedPrize,openedAt:now,automatic,finalGift,
  finalPendingBefore:before.finalPending,finalPendingAfter:r.finalPending,finalQueued:!before.finalPending&&r.finalPending,
  granted,encoreGranted,earlyBonusGranted,earlyBonusReason,growthReason,chainIndex:automatic&&!finalGift?r.chainIndex:0,chainCount:r.chainCount,chainRemainingBefore:before.chainRemaining,chainRemainingAfter:r.chainRemaining,
  cashCentsBefore:before.cashCents,cashCentsAfter:r.cashCents,totalBefore:before.cashCents*before.multiplier,totalAfter:total(r),multiplierBefore:before.multiplier,multiplierAfter:r.multiplier,nextCashMultiplierBefore:before.nextCashMultiplier,nextCashMultiplierAfter:r.nextCashMultiplier,
  rowsBefore:before.rows,rowsAfter:r.rows,colsBefore:before.cols,colsAfter:r.cols,remainingBefore:before.remaining,remainingAfter:r.remaining,allocatedBefore:before.allocated,allocatedAfter:r.allocated,
  chainQueueBefore:before.chainQueue,chainQueueAfter:[...r.chainQueue],pileIdAfter:r.pileId,pileIndexAfter:0};
 r.opened.push(shot);return shot;
}

const STATE_FIELDS=['cashCents','multiplier','nextCashMultiplier','remaining','allocated','bonusSeen','coalCount','encoreCount','earlyBonusCount','chainRemaining','chainIndex','chainCount','rows','cols','completedAt','pileId','pileIndex','finalCell','finalPending'];
const SHOT_FIELDS=['id','cell','pileId','pileIndex','choiceToken','index','openedAt','automatic','finalGift','finalPendingBefore','finalPendingAfter','finalQueued','granted','encoreGranted','earlyBonusGranted','earlyBonusReason','growthReason','chainIndex','chainCount','chainRemainingBefore','chainRemainingAfter','cashCentsBefore','cashCentsAfter','totalBefore','totalAfter','multiplierBefore','multiplierAfter','nextCashMultiplierBefore','nextCashMultiplierAfter','rowsBefore','rowsAfter','colsBefore','colsAfter','remainingBefore','remainingAfter','allocatedBefore','allocatedAfter','pileIdAfter','pileIndexAfter'];
export function validateChoiceRound(r){
 if(!r||r.version!==4||typeof r.id!=='string'||!r.id||!Array.isArray(r.opened)||r.opened.length>36||!Array.isArray(r.route))throw Error('This saved persistent board is invalid.');
 const simulation=startChoiceRound({rangeId:r.range?.id,viewer:r.viewer,seed:r.seed,visualSeed:r.visualSeed,now:r.startedAt});
 for(const field of ['range','band','pool','poolRows','poolCols','proof','colorSeed'])if(JSON.stringify(r[field])!==JSON.stringify(simulation[field]))throw Error('The saved sealed pool changed.');
 let previous=r.startedAt;
 for(const saved of r.opened){stamp(saved.openedAt);if(saved.openedAt<previous||typeof saved.id!=='string'||!saved.id)throw Error('The saved reveal time is invalid.');
  const shot=applyChoice(simulation,saved.cell,saved.openedAt,saved.id);
  for(const field of SHOT_FIELDS)if(saved[field]!==shot[field])throw Error('The saved reveal history changed.');
  for(const field of ['prize','committedPrize','chainQueueBefore','chainQueueAfter','pileBefore'])if(JSON.stringify(saved[field])!==JSON.stringify(shot[field]))throw Error('The saved sealed gift changed.');
  previous=saved.openedAt;
 }
 for(const field of STATE_FIELDS)if(r[field]!==simulation[field])throw Error('The saved '+field+' changed.');
 for(const field of ['route','assignments','chainQueue'])if(JSON.stringify(r[field])!==JSON.stringify(simulation[field]))throw Error('The saved '+field+' changed.');
 if(r.opened.length+r.remaining!==r.allocated||r.rows>r.poolRows||r.cols>r.poolCols||r.chainRemaining>r.remaining||r.chainQueue.includes(r.finalCell))throw Error('The saved gift budget is invalid.');
 return total(r);
}
export function openChoice(r,cell,now=Date.now()){
 validateChoiceRound(r);stamp(now);if(now<(r.opened.at(-1)?.openedAt??r.startedAt))throw Error('Reveal times must move forward.');
 const draft=clone(r);applyChoice(draft,cell,now,randomUUID());Object.assign(r,draft);return r.opened.at(-1);
}
export function replayChoiceRound(r,{now=Date.now()}={}){validateChoiceRound(r);return startChoiceRound({rangeId:r.range.id,viewer:r.viewer,seed:r.seed,visualSeed:r.visualSeed,now});}
export function publicChoiceRound(r){
 if(!r)return null;
 const opened=r.opened.map(shot=>{const clean={};for(const key of SHOT_FIELDS)if(key!=='choiceToken')clean[key]=shot[key];clean.prize=clone(shot.prize);clean.chainQueueBefore=[...shot.chainQueueBefore];clean.chainQueueAfter=[...shot.chainQueueAfter];return clean;});
 return {version:4,id:r.id,viewer:r.viewer,startedAt:r.startedAt,completedAt:r.completedAt,rows:r.rows,cols:r.cols,remaining:r.remaining,allocated:r.allocated,cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier,
  chainRemaining:r.chainRemaining,chainIndex:r.chainIndex,chainCount:r.chainCount,chainQueue:[...r.chainQueue],pileId:r.pileId,pileIndex:0,colorSeed:r.colorSeed,finalCell:r.finalCell,finalPending:r.finalPending,encoreCount:r.encoreCount,earlyBonusCount:r.earlyBonusCount,opened};
}
