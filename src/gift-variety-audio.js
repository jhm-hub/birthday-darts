// A small, isolated sound bus for the gameplay prototype. No live-game settings.
export function createVarietyAudio(){
 let context=null,master=null,volume=.35;const active=new Set();
 function unlock(){
  try{
   const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
   if(!Audio)return;
   if(!context){context=new Audio();master=context.createGain();master.gain.value=volume*.65;const limit=context.createDynamicsCompressor();limit.threshold.value=-18;limit.ratio.value=5;master.connect(limit).connect(context.destination);}
   if(context.state==='suspended')void context.resume().catch(()=>{});
  }catch{}
 }
 function tone(frequency,delay,duration,gain=.06,type='triangle'){
  if(!context||context.state!=='running'||!volume)return;
  const osc=context.createOscillator(),env=context.createGain(),at=context.currentTime+delay;
  osc.type=type;osc.frequency.value=frequency;env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(gain,at+.006);env.gain.exponentialRampToValueAtTime(.0001,at+duration);
  osc.connect(env).connect(master);active.add(osc);osc.onended=()=>{active.delete(osc);osc.disconnect();env.disconnect();};osc.start(at);osc.stop(at+duration+.02);
 }
 function reveal(shot){
  const kind=shot.prize.kind;
  if(kind==='coal'){tone(145,0,.13,.05,'triangle');return;}
  if(kind==='double'){tone(660,0,.13,.06);tone(1320,.14,.19,.05);return;}
  if(kind==='chain'){[660,880,1100].forEach((n,i)=>tone(n,i*.12,.09,.045));return;}
  if(kind==='multiply'){tone(784,0,.15,.055);tone(1568,.19,.2,.04);return;}
  if(['extra','row','column'].includes(kind)){tone(660,0,.11,.04);tone(990,.16,.18,.05);return;}
  tone(1175,0,.11,.045,'sine');tone(1568,.14,.15,.04,'sine');
 }
 return {unlock,reveal,setVolume(value){volume=Math.max(0,Math.min(1,Number(value)/100||0));if(master)master.gain.setTargetAtTime(volume*.65,context.currentTime,.03);},
  stop(){for(const node of active)try{node.stop();}catch{}active.clear();},
  reset(){tone(784,0,.12,.025,'sine');tone(587,.12,.18,.02,'sine');},
  finale(){tone(784,0,.18,.04);tone(988,.15,.18,.04);tone(1175,.3,.25,.045);tone(1568,.3,.24,.025,'sine');},
  dispose(){this.stop();void context?.close().catch(()=>{});}
 };
}
