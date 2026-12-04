import test from 'node:test';
import assert from 'node:assert/strict';
import {announceGiftDeskVisibility,bindGiftPreviewVisibility} from '../src/gift-preview-visibility.js';

function fixture(game='gifts'){
 const browser=new EventTarget();browser.CustomEvent=CustomEvent;
 const calls=[],audio={enabled:true,setEnabled(value){this.enabled=value;calls.push(['enabled',value]);},reset(){calls.push(['reset']);}};
 const button={textContent:'Sound on',attributes:{},setAttribute(name,value){this.attributes[name]=value;}};
 const frame={dataset:{game},contentWindow:browser};return {browser,audio,button,frame,calls};
}
test('hiding a private Gifts panel mutes and cancels preview sound; returning never unmutes it',()=>{
 const f=fixture(),dispose=bindGiftPreviewVisibility({...f,offLabel:'Preview sound off'});
 assert.equal(f.calls.length,0);
 announceGiftDeskVisibility(f.frame,false);assert.equal(f.audio.enabled,false);assert.deepEqual(f.calls,[['enabled',false],['reset']]);assert.equal(f.button.textContent,'Preview sound off');assert.equal(f.button.attributes['aria-pressed'],'false');
 announceGiftDeskVisibility(f.frame,true);assert.equal(f.calls.length,2);assert.equal(f.audio.enabled,false);
 dispose();announceGiftDeskVisibility(f.frame,false);assert.equal(f.calls.length,2);
});
test('a preview loaded after switching away reads the stored hidden state immediately',()=>{
 const f=fixture();announceGiftDeskVisibility(f.frame,false);assert.equal(f.calls.length,0);
 const dispose=bindGiftPreviewVisibility({...f,offLabel:'Sound off'});assert.equal(f.audio.enabled,false);assert.equal(f.button.textContent,'Sound off');assert.equal(f.calls.filter(call=>call[0]==='reset').length,1);dispose();
});
test('the desk event is Gifts-only and cannot affect an unbound OBS audio bus',()=>{
 const f=fixture('vault');bindGiftPreviewVisibility({...f,offLabel:'Sound off'});announceGiftDeskVisibility(f.frame,false);assert.equal(f.audio.enabled,true);assert.equal(f.calls.length,0);
 const obs=fixture();announceGiftDeskVisibility(obs.frame,false);assert.equal(obs.audio.enabled,true);assert.equal(obs.calls.length,0);
});
test('a frame whose document is changing is retried safely on its load event',()=>{
 const f=fixture(),frame={dataset:{game:'gifts'},get contentWindow(){throw Error('Not ready');}};
 assert.doesNotThrow(()=>announceGiftDeskVisibility(frame,false));
 // desk.onload supplies current visibility again once the document is ready.
 announceGiftDeskVisibility(f.frame,false);bindGiftPreviewVisibility({...f,offLabel:'Sound off'});assert.equal(f.audio.enabled,false);
});
