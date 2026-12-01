// One public-shot clock for Bonus Hunt's visual accents and short casino cues.
// Nothing here draws prizes, reads the sealed board, or changes the result.
export const HUNT_CHAIN_CONTACTS=Object.freeze([360,580,800]);
const positive=(value,fallback=1)=>Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):fallback;
export function huntBonusCue(shot){
 const prize=shot?.prize??{},base=Number(prize.baseCents),awarded=Number(prize.awardedCents);
 const kind=prize.kind==='cash'&&base>0&&awarded>base?'boostedCash':prize.kind??null;
 let beforeFactor=1,afterFactor=1,stacked=false,tier=1,targets=[],contacts=[],collectAt=null;
 if(kind==='chain'){
  const before=new Set(shot.chainQueueBefore??[]);
  targets=[...new Set(shot.chainQueueAfter??[])].filter(cell=>cell!==shot.cell&&!before.has(cell)).slice(0,3);
  // A standalone prize can still provide its score; real shots always supply
  // the queue, and zero granted presents must never produce phantom contacts.
  const count=shot.chainQueueAfter?targets.length:Math.min(3,Math.max(0,Number(shot.chainGranted??prize.granted??prize.value??2)));
  contacts=HUNT_CHAIN_CONTACTS.slice(0,count);
  stacked=!!shot.automatic||[...before].some(cell=>cell!==shot.cell);
  tier=stacked?(Number(shot.chainCount)>=5?3:2):count>=3?2:1;
 }else if(kind==='multiply'){
  beforeFactor=positive(shot.multiplierBefore);afterFactor=positive(shot.multiplierAfter,beforeFactor*positive(prize.value));
  stacked=beforeFactor>1;tier=positive(prize.value)>=32||afterFactor>=64?3:positive(prize.value)>=8||stacked?2:1;collectAt=720;
 }else if(kind==='double'){
  beforeFactor=positive(shot.nextCashMultiplierBefore);afterFactor=positive(shot.nextCashMultiplierAfter,beforeFactor*2);
  stacked=beforeFactor>1;tier=afterFactor>=8?3:stacked?2:1;collectAt=280;
 }else if(kind==='boostedCash'){
  beforeFactor=positive(prize.appliedMultiplier,positive(awarded/base));afterFactor=positive(shot.multiplierAfter??shot.multiplierBefore);
  stacked=beforeFactor>2||afterFactor>1;tier=beforeFactor*afterFactor>=64?3:stacked?2:1;collectAt=620;
 }
 return {kind,tier,stacked,beforeFactor,afterFactor,targets,contacts,impactAt:140,collectAt,endAt:1180};
}
