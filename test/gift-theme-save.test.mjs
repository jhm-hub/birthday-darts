import test from 'node:test';
import assert from 'node:assert/strict';
import {createGiftThemeSaveQueue} from '../src/gift-theme-save.js';
const tick=()=>new Promise(setImmediate);
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};

test('failed theme remains visible for Retry, and Retry can save and unblock new games',async()=>{
 let attempts=0;const queue=createGiftThemeSaveQueue(async theme=>{if(!attempts++)throw Object.assign(Error('Conflict'),{status:409});return theme;});
 const first=queue.select('ornaments');await assert.rejects(first.promise,{status:409});
 assert.equal(queue.target,'ornaments');await assert.rejects(queue.wait(),{status:409});
 const retry=queue.select('ornaments');assert.equal(await retry.promise,'ornaments');queue.finish(retry.id);await queue.wait();assert.equal(queue.target,null);
});

test('Load latest clears a rejected choice and lets game actions proceed',async()=>{
 const queue=createGiftThemeSaveQueue(async()=>{throw Error('Conflict');});
 const choice=queue.select('stockings');await assert.rejects(choice.promise);
 queue.discard();assert.equal(queue.target,null);assert.equal(queue.isCurrent(choice.id),false);await queue.wait();
});

test('Load latest invalidates late success and skips a still-queued theme write',async()=>{
 const gate=deferred(),calls=[];
 const queue=createGiftThemeSaveQueue(theme=>{calls.push(theme);return gate.promise;});
 const first=queue.select('ornaments');await tick();
 const queued=queue.select('globes');queue.discard();await queue.wait();
 assert.equal(queue.target,null);gate.resolve({saved:'ornaments'});await first.promise;assert.equal(await queued.promise,null);
 assert.deepEqual(calls,['ornaments']);assert.equal(queue.isCurrent(first.id),false);assert.equal(queue.isCurrent(queued.id),false);
 queue.finish(first.id);assert.equal(queue.target,null);
});

test('an obsolete request failing after Load latest cannot block later game actions',async()=>{
 const gate=deferred(),queue=createGiftThemeSaveQueue(()=>gate.promise),first=queue.select('royale');await tick();
 const oldWait=queue.wait();queue.discard();await queue.wait();gate.reject(Error('Late failed request'));
 await assert.rejects(first.promise);await oldWait;assert.equal(queue.target,null);
});

test('quick selections skip superseded work and wait for the newest accepted save',async()=>{
 const calls=[],gate=deferred(),queue=createGiftThemeSaveQueue(theme=>{calls.push(theme);return gate.promise;});
 const first=queue.select('peppermint'),second=queue.select('snowqueen');await first.promise;await Promise.resolve();
 assert.deepEqual(calls,['snowqueen']);let ready=false;const waiting=queue.wait().then(()=>{ready=true;});await Promise.resolve();assert.equal(ready,false);
 gate.resolve('saved');await second.promise;await waiting;assert.equal(ready,true);assert.equal(queue.isCurrent(second.id),true);
});
