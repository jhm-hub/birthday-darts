// An explicit final multiplier uses the existing multiplier choreography and
// sound. This projection is cosmetic; the original gift and amounts stay intact.
export function huntFinishMultiplier(shot){
 const factor=Number(shot?.prize?.finishMultiplier??1);
 return Number.isSafeInteger(factor)&&factor>1?factor:1;
}
export function huntFinalBoostShot(shot){
 const factor=huntFinishMultiplier(shot);if(factor===1)return shot;
 return {...shot,prize:{...shot.prize,kind:'multiply',value:factor*(shot.prize.kind==='multiply'?Number(shot.prize.value):1)}};
}
