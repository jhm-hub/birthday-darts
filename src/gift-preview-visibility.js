const EVENT='faith-gift-desk-visibility';
const FLAG='__faithGiftDeskVisible';

/** Desk frames stay mounted so OBS control can continue. Only the private
 * sound preview follows panel visibility; no game or connection is paused. */
export function announceGiftDeskVisibility(frame,visible){
 if(frame?.dataset?.game!=='gifts')return;
 try{
  const browser=frame.contentWindow;if(!browser)return;
  browser[FLAG]=!!visible;
  browser.dispatchEvent(new browser.CustomEvent(EVENT,{detail:{visible:!!visible}}));
 }catch{/* The new same-origin document receives its current state on load. */}
}

export function bindGiftPreviewVisibility({audio,button,offLabel,browser=window}){
 function changed(event){
  if((event?.detail?.visible??browser[FLAG])!==false)return;
  audio.setEnabled(false);audio.reset();
  button.textContent=offLabel;button.setAttribute('aria-pressed','false');
 }
 browser.addEventListener(EVENT,changed);
 // A quickly hidden frame can finish loading after the desk has changed tabs.
 changed();
 return ()=>browser.removeEventListener(EVENT,changed);
}
