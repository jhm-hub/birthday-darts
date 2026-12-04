import {createGiftAudio} from './gift-audio.js';
import {createHuntAudio} from './gift-hunt-audio.js';
import {giftVolume,DEFAULT_GIFT_VOLUME} from './gift-volume.js';

// Both engines use the saved stream level. A muted private preview still
// consumes events, so switching sound on never repeats an earlier reward.
export function createLiveGiftAudio({legacy=createGiftAudio(),hunt=createHuntAudio()}={}){
 let enabled=false,volume=DEFAULT_GIFT_VOLUME,mode='classic',disposed=false;
 const seen=new Set();
 hunt.setVolume(0);
 const once=(kind,id)=>{const key=kind+':'+id;if(seen.has(key))return false;seen.add(key);if(seen.size>512)seen.delete(seen.values().next().value);return true;};
 function stop(){legacy.reset();hunt.stop();}
 function setMode(value){if(value===mode)return;stop();mode=value;legacy.setEnabled(enabled&&mode==='classic');}
 return {
  legacy,get enabled(){return enabled;},get volume(){return volume;},
  setMode,
  setVolume(value){volume=giftVolume(value);legacy.setVolume(volume);hunt.setVolume(enabled?volume:0);},
  setEnabled(value){if(disposed)return;enabled=!!value;legacy.setEnabled(enabled&&mode==='classic');hunt.setVolume(enabled?volume:0);if(enabled)hunt.unlock();else hunt.stop();},
  unlock(){if(disposed||!enabled)return;legacy.unlock();hunt.unlock();},
  reset(){stop();},
  syncHunt({round,flight=round?.flight,reset=null,themeId='candy'},now){
   if(disposed)return;
   if(reset&&!round){
    if(once('reset',reset.id+':'+reset.at)){stop();if(enabled&&now>=reset.at&&now-reset.at<180)hunt.reset();}
    return;
   }
   if(!round)return;
   const age=now-round.startedAt;
   if(age>=0&&age<620)hunt.intro(round,{elapsedMs:age});
   if(flight){
    if(now>=flight.startAt&&now<flight.revealAt)hunt.unwrap(flight,{elapsedMs:now-flight.startAt,themeId});
    if(now>=flight.revealAt&&now<flight.finishAt)hunt.reveal(flight,{elapsedMs:now-flight.revealAt});
   }
   // The engine commits a pick before its animation ends. The finale begins
   // only after the last reveal has finished, including a noncash last pick.
   const finish=Math.max(round.completedAt??Infinity,round.opened?.at(-1)?.finishAt??0,flight?.finishAt??0);
   if(now>=finish&&once('finale',round.id)&&enabled&&now-finish<180)hunt.finale();
  },
  dispose(){if(disposed)return;disposed=true;legacy.dispose();hunt.dispose();}
 };
}
