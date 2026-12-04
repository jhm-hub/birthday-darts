import {createGiftView} from './gift-view.js';
import {createHuntView} from './gift-hunt-view.js';

export const isHuntPresentation=round=>round?.kind==='bonus-hunt';
export function liveGiftTotal(round){return isHuntPresentation(round)?String(Number(round.bankCents)+Number(round.cashCents)*Number(round.multiplier)):String(BigInt(round?.cashCents??0)*BigInt(round?.multiplier??1));}

export function createGiftAudioLifecycle(audio){
 let roundId=null,shown=true;
 return ({round,reset},show=true)=>{
  const nextId=round?.id??null;
  // Reset owns its own quiet dismissal. Other identity changes immediately
  // cancel scheduled sounds, even when both rounds use the same engine.
  if(nextId!==roundId&&!(nextId===null&&reset)||shown&&!show)audio?.reset();
  roundId=nextId;shown=show;
 };
}

// Keep the permanent OBS page and private editor on the same presentation path.
export function createLiveGiftView(root,{interactive=false,onPick=()=>{},onReady=()=>{},onError=()=>{},audio=null}={}){
 const classicRoot=document.createElement('div'),huntRoot=document.createElement('div');
 classicRoot.className='gift-live-mount gift-screen';huntRoot.className='gift-live-mount vg-screen';
 root.replaceChildren(classicRoot,huntRoot);
 let current=null,options={},mode='classic',disposed=false;
 const soundLifecycle=createGiftAudioLifecycle(audio);
 const classic=createGiftView(classicRoot,{interactive,onPick,onReady,onError,audio:audio?.legacy??audio});
 const hunt=createHuntView(huntRoot,{interactive,onPick,onFrame:(state,time)=>audio?.syncHunt(state,time)});
 huntRoot.hidden=true;
 function update(snapshot,nextOptions={}){
  if(disposed)return;current=snapshot;options=nextOptions;
  soundLifecycle(snapshot,nextOptions.show??true);
  const round=snapshot.round,reset=snapshot.reset,source=round??reset?.round;
  const next=isHuntPresentation(source)||(!source&&snapshot.widget?.holidayTheme&&snapshot.widget.holidayTheme!=='candy')?'hunt':'classic';
  if(next!==mode){audio?.reset();mode=next;}
  audio?.setMode(mode);classicRoot.hidden=mode!=='classic';huntRoot.hidden=mode!=='hunt';
  root.dataset.gameEngine=mode;
  if(mode==='hunt'){
   classic.update({widget:snapshot.widget,round:null,reset:null,serverNow:snapshot.serverNow},{show:false});
   hunt.update({round,flight:round?.flight,reset,themeId:source?.live?.themeId??snapshot.widget?.holidayTheme??'candy',serverNow:snapshot.serverNow},nextOptions);
  }else{
   hunt.hide();classic.update(snapshot,nextOptions);
  }
 }
 return {get ready(){return classic.ready;},update,
  setInteractive(value){interactive=!!value;classic.setInteractive(interactive);hunt.setInteractive(interactive);},
  hide(){if(current)update(current,{...options,show:false});},
  dispose(){disposed=true;classic.dispose();hunt.dispose();root.replaceChildren();}
 };
}
