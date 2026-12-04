import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveGiftAudio} from '../src/gift-live-audio.js';
import {liveGiftTotal,createGiftAudioLifecycle} from '../src/gift-live-view.js';
import {createHuntPresentationClock} from '../src/gift-hunt-view.js';

function audioFixture(){
 const calls=[];
 const methods=names=>Object.fromEntries(names.map(name=>[name,(...args)=>calls.push([name,...args])]));
 const legacy=methods(['setVolume','setEnabled','unlock','reset','dispose']);
 const hunt=methods(['setVolume','unlock','stop','intro','unwrap','reveal','finale','reset','dispose']);
 const audio=createLiveGiftAudio({legacy,hunt});return {audio,calls};
}
const round={id:'round',startedAt:1000,completedAt:2000,opened:[{finishAt:4500}],bankCents:10000,cashCents:500,multiplier:4};
const flight={id:'shot',startAt:2000,revealAt:3100,finishAt:4500,prize:{kind:'multiply',value:4}};

test('OBS and controls share server time without repeated snapshots rewinding animation',()=>{
 let local=900000;const clock=createHuntPresentationClock(()=>local);
 clock.sync(1000);assert.equal(clock.now(),1000);
 local+=1200;clock.sync(1000);assert.equal(clock.now(),2200);
 clock.sync(2300);assert.equal(clock.now(),2300);
 local+=200;clock.sync(undefined);assert.equal(clock.now(),2500);
});

test('classic totals stay exact and Hunt totals preserve the secured bank',()=>{
 assert.equal(liveGiftTotal({cashCents:'10000000000000000',multiplier:6}),'60000000000000000');
 assert.equal(liveGiftTotal({...round,kind:'bonus-hunt'}),'12000');
});

test('Hunt finale waits for the last reveal, plays once and stays silent on a late join',()=>{
 const {audio,calls}=audioFixture();audio.setEnabled(true);audio.setMode('hunt');calls.length=0;
 audio.syncHunt({round,flight},4499);assert.equal(calls.filter(c=>c[0]==='finale').length,0);
 audio.syncHunt({round,flight},4500);audio.syncHunt({round},4550);
 assert.equal(calls.filter(c=>c[0]==='finale').length,1);
 const late=audioFixture();late.audio.setEnabled(true);late.audio.syncHunt({round},7000);
 assert.equal(late.calls.filter(c=>c[0]==='finale').length,0);
});

test('unwrap uses frozen theme and elapsed time; Reset cancels tails without replaying its sound',()=>{
 const {audio,calls}=audioFixture();audio.setEnabled(true);audio.setMode('hunt');calls.length=0;
 audio.syncHunt({round:{...round,completedAt:null},flight,themeId:'stockings'},2350);
 assert.deepEqual(calls.find(c=>c[0]==='unwrap'),['unwrap',flight,{elapsedMs:350,themeId:'stockings'}]);
 audio.syncHunt({round:null,reset:{id:'round',at:2500}},2501);
 const resetCount=calls.filter(c=>c[0]==='reset').length;
 assert.ok(calls.some(c=>c[0]==='stop'));
 audio.syncHunt({round:null,reset:{id:'round',at:2500}},2550);
 assert.equal(calls.filter(c=>c[0]==='reset').length,resetCount);
});

test('preview defaults muted and engine changes stop the old bus without losing saved volume',()=>{
 const {audio,calls}=audioFixture();assert.equal(audio.enabled,false);
 audio.setVolume(28);audio.setEnabled(true);audio.setMode('hunt');
 assert.equal(audio.volume,28);assert.equal(audio.enabled,true);
 assert.deepEqual(calls.filter(c=>c[0]==='setEnabled').at(-1),['setEnabled',false]);
 audio.setEnabled(false);audio.syncHunt({round},4500);audio.setEnabled(true);audio.syncHunt({round},4550);
 assert.equal(calls.filter(c=>c[0]==='finale').length,0);
 audio.setMode('classic');assert.deepEqual(calls.filter(c=>c[0]==='setEnabled').at(-1),['setEnabled',true]);
});

test('a new Hunt before the old release cancels audio; heartbeats do not cancel the new intro',()=>{
 const calls=[],sync=createGiftAudioLifecycle({reset:()=>calls.push('stop')});
 sync({round:{id:'old',startedAt:1000}},true);
 sync({round:{id:'old',startedAt:1000},serverNow:1200},true);
 assert.equal(calls.length,1);
 sync({round:{id:'new',startedAt:1300}},true);
 assert.equal(calls.length,2,'restart before the first 520ms release stops scheduled sounds');
 sync({round:{id:'new',startedAt:1300},serverNow:1450},true);
 assert.equal(calls.length,2);
 sync({round:{id:'new'}},false);assert.equal(calls.length,3);
 sync({round:{id:'new'}},false);assert.equal(calls.length,3);
 sync({round:null},true);assert.equal(calls.length,4);
 sync({round:{id:'last'}},true);sync({round:null,reset:{id:'last',at:2000}},true);
 assert.equal(calls.length,5,'explicit Reset owns its dismissal cue');
});
