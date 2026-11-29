import {startVarietyRound,openVariety,availableVarietyCells} from './gift-variety-game.js';

// Explicit private auditions: replay a valid sample up to the requested bonus.
// The money and remaining plan still use the normal engine and chosen range.
export function createVarietyBonusPreview({kind,rangeId,viewer='',now=Date.now(),draw}={}){
 if(!['double','chain','coal','row','column','multiply'].includes(kind))throw Error('Choose a bonus to preview.');
 const preparedAt=Math.max(0,now-5000);
 for(let attempt=0;attempt<100;attempt++){
  const round=startVarietyRound({rangeId,viewer:viewer||'Bonus preview',now:preparedAt,...(draw?{draw}:{})});
  const index=round.plan.findIndex(p=>p.kind===kind);
  if(index<0)continue;
  while(round.opened.length<index)openVariety(round,round.chainQueue[0]??availableVarietyCells(round)[0],preparedAt);
  return round;
 }
 throw Error('Could not prepare that sample. Try the preview again.');
}
