import {startHuntRound,openHunt,availableHuntCells,publicHuntRound,totalHunt,validateHuntRound} from './gift-hunt-game.js';
import {validateGiftRanges,GIFT_90_150} from './gift-ranges.js';
import {HUNT_THEMES} from './gift-hunt-holiday-art.js';
import {randomInt} from './random.js';

const clockKeys=['startAt','revealAt','finishAt','opening'];
const prizeKeys=['kind','value','baseCents','awardedCents','appliedMultiplier','granted','originalKind','fallback','chargeCashoutFactor','chargeCashoutBaseCents','chargeCashoutCents','finishMultiplier'];
// The standalone lab retains historical compatibility flags. They are never
// meaningful to this live renderer; omit them so a 36-cell board plus its frozen
// pre-reveal copy stays comfortably below the room's 100 kB message limit.
const unusedShotKeys=['bankCents','pileId','pileIndex','pileIdAfter','pileIndexAfter','finalGift','finalPendingBefore','finalPendingAfter','finalQueued','chainStopped','encoreGranted','earlyBonusGranted','earlyBonusReason'];
const clone=value=>structuredClone(value);
const stamp=now=>{if(!Number.isSafeInteger(now)||now<0)throw Error('Use a valid live round time.');return now;};
const liveTheme=value=>HUNT_THEMES.some(theme=>theme.id===value&&value!=='candy');
export const isLiveHunt=round=>round?.kind==='bonus-hunt';
export const totalLiveHunt=round=>round?totalHunt(round):0;

function withClocks(source){
 const result=publicHuntRound(source);
 result.opened.forEach((shot,index)=>{for(const key of unusedShotKeys)delete shot[key];shot.prize=Object.fromEntries(prizeKeys.filter(key=>shot.prize[key]!==undefined).map(key=>[key,shot.prize[key]]));for(const key of clockKeys)if(source.opened[index][key]!==undefined)shot[key]=source.opened[index][key];});
 return {...result,holdFinal:true,hideAt:null,live:{version:1,themeId:source.live.themeId,nextAt:source.live.nextAt}};
}
// Reconstruct the pre-reveal projection from audited accounting fields. Never
// forward a stored beforeRound object wholesale, even if it was once public.
function beforeLastShot(round){
 const before=clone(round),shot=before.opened.pop();delete before.flight;
 Object.assign(before,{completedAt:null,cashCents:shot.cashCentsBefore,multiplier:shot.multiplierBefore,
  nextCashMultiplier:shot.nextCashMultiplierBefore,remaining:shot.remainingBefore,allocated:shot.allocatedBefore,
  rows:shot.rowsBefore,cols:shot.colsBefore,chainRemaining:shot.chainRemainingBefore,
  chainQueue:[...shot.chainQueueBefore],chainCount:shot.chainCountBefore,
  manualOpened:before.manualOpened-(shot.automatic?0:1),automaticOpened:before.automaticOpened-(shot.automatic?1:0)});
 before.chainIndex=0;for(const prior of before.opened){if(prior.automatic)before.chainIndex=prior.chainIndex;else if(prior.prize.kind==='chain'||prior.prize.originalKind==='chain')before.chainIndex=0;}
 before.live={...before.live,nextAt:before.opened.length?before.opened.at(-1).finishAt+300:before.startedAt+620};
 return before;
}

/** OBS projection: no private range, pool, seed, commitment, token or raw flight. */
export function publicLiveHuntRound(round){
 if(!round)return null;
 const result=withClocks(round);
 result.flight=round.flight?{...clone(result.opened.at(-1)),beforeRound:beforeLastShot(result)}:null;
 return result;
}

/** Start with exactly the saved limits. Generation funding is checked before a
 * caller replaces any existing round; no range widening or random retry exists. */
export function startLiveHunt(widget,rangeId,viewer='',now=Date.now()){
 if(!liveTheme(widget?.holidayTheme))throw Error('Choose a Christmas theme before starting a Christmas hunt.');
 const range=rangeId===GIFT_90_150.id?GIFT_90_150:validateGiftRanges(widget.gameRanges).find(item=>item.id===rangeId);
 if(!range||range.min===null)throw Error('Set and save this game’s minimum and maximum first.');
 const round=startHuntRound({range,viewer,now,zeroStart:true});
 round.live={version:1,themeId:widget.holidayTheme,nextAt:now+620};
 round.flight=null;round.holdFinal=true;round.hideAt=null;
 return round;
}

export function validateLiveHuntRound(round){
 validateHuntRound(round);
 if(round.live?.version!==1||!liveTheme(round.live.themeId)||!Number.isSafeInteger(round.live.nextAt)||round.live.nextAt<0)throw Error('The saved Christmas controls could not be read. Your round has not been reset.');
 for(const shot of round.opened){
  const revealMs=shot.automatic?880:1100+(shot.index%3)*90,readMs=shot.prize.finishMultiplier>1?1800:shot.prize.kind==='cash'?1180:1440;
  if(shot.startAt!==shot.openedAt||shot.revealAt!==shot.startAt+revealMs||shot.finishAt!==shot.revealAt+readMs||shot.opening!==(shot.index===0&&shot.startAt-round.startedAt<620))throw Error('The saved Christmas animation clock changed. Your round has not been reset.');
 }
 const last=round.opened.at(-1);
 if(round.flight&&(!last||round.flight.id!==last.id||clockKeys.some(key=>round.flight[key]!==last[key])))throw Error('The saved Christmas reveal could not be read. Your round has not been reset.');
 const nextAt=last?round.completedAt!==null&&!round.flight?0:last.finishAt+300:round.startedAt+620;
 if(round.live.nextAt!==nextAt)throw Error('The saved Christmas continuation clock changed. Your round has not been reset.');
 return totalHunt(round);
}

/** Commit one actual chosen gift. The engine owns rewards; this adapter owns
 * only the presentation clock and serialized automatic continuation. */
export function beginLiveHunt(round,cell=null,now=Date.now()){
 if(!isLiveHunt(round))throw Error('Start a Christmas hunt first.');
 stamp(now);
 if(round.flight)throw Error('Opening this surprise. New game and Reset are still available.');
 if(round.completedAt!==null)throw Error('Choose a game button to start the next viewer.');
 if(round.chainQueue.length&&now<round.live.nextAt)throw Error('Chain Reaction is continuing. New game and Reset are still available.');
 if(round.chainQueue.length&&cell!==null&&cell!==round.chainQueue[0])throw Error('Wait for the linked Chain Reaction gifts to finish.');
 const choices=availableHuntCells(round),chosen=round.chainQueue[0]??cell??choices[randomInt(choices.length)];
 const beforeRound=publicLiveHuntRound(round),shot=openHunt(round,chosen,now);
 const revealMs=shot.automatic?880:1100+(shot.index%3)*90,readMs=shot.prize.finishMultiplier>1?1800:shot.prize.kind==='cash'?1180:1440;
 Object.assign(shot,{startAt:now,revealAt:now+revealMs,finishAt:now+revealMs+readMs,opening:shot.index===0&&now-round.startedAt<620});
 round.live.nextAt=shot.finishAt+300;
 round.flight={...clone(withClocks(round).opened.at(-1)),beforeRound};
 return round.flight;
}

/** At most one fresh Chain opening per leader tick. A reconnect resumes the
 * current deadline, then starts a queued gift now, never a backdated burst. */
export function advanceLiveHunt(round,now=Date.now()){
 if(!isLiveHunt(round))return false;
 stamp(now);let changed=false;
 if(round.flight){
  if(now<round.flight.finishAt)return false;
  validateLiveHuntRound(round);round.flight=null;changed=true;
  if(round.completedAt!==null){round.live.nextAt=0;return true;}
 }
 if(round.completedAt===null&&round.chainQueue.length&&now>=round.live.nextAt){
  beginLiveHunt(round,round.chainQueue[0],now);changed=true;
 }
 return changed;
}
