import test from 'node:test';
import assert from 'node:assert/strict';
import {pinataTheme,PINATA_THEMES} from '../src/pinata-theme.js';
import {DEFAULT_PINATA,validatePinata,startPinata,cleanPinata} from '../src/pinata-game.js';
import {createPinataStore,PINATA_KEY} from '../src/pinata-store.js';
import {sharedStorageKey} from '../src/shared-settings-connection.js';

function memory(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}
function locks(){let tail=Promise.resolve();return {request:(_name,fn)=>{const next=tail.then(fn);tail=next.catch(()=>{});return next;}};}
function fixture(){const storage=memory(),lock=locks();return {storage,locks:lock,store:createPinataStore(storage,lock)};}

test('old and unknown themes retain Birthday Royalty, while Christmas keeps independent presentation metadata',()=>{
 for(const value of [undefined,null,'birthday','unknown','CHRISTMAS',{},'__proto__'])assert.equal(pinataTheme(value),'birthday');
 assert.equal(pinataTheme('christmas'),'christmas');
 const old={...DEFAULT_PINATA};delete old.theme;
 assert.equal(validatePinata(old).theme,'birthday');assert.equal(DEFAULT_PINATA.theme,'birthday');
 const christmas=validatePinata({...old,theme:'christmas'});assert.equal(christmas.theme,'christmas');
 assert.deepEqual({...christmas,theme:'birthday'},validatePinata(old),'selecting art must not alter prize or pacing settings');
 assert.equal(PINATA_THEMES.birthday.crown,'./assets/pinata/birthday-royalty-v4.png');
 assert.deepEqual(PINATA_THEMES.birthday.winTitles,['BIRTHDAY WIN!','A ROYAL WIN!','GRAND ROYAL!']);
 assert.equal(PINATA_THEMES.christmas.winTitles.length,3);assert.notEqual(PINATA_THEMES.christmas.crown,PINATA_THEMES.birthday.crown);
 const round=startPinata(christmas);christmas.theme='birthday';assert.equal(round.preset.theme,'christmas');assert.equal(cleanPinata(round).preset.theme,'christmas');
});

test('Christmas save and copy persist, inherit fixed pacing and ranges, and preserve an already-running Birthday game',async()=>{
 const f=fixture(),id=DEFAULT_PINATA.id;await f.store.init();
 const original=f.store.list()[0];await f.store.save({...original,swings:5,maxSwings:5});
 await f.store.setViewerRange(id,{username:'vip',min:100,max:140});
 const before=f.store.list()[0],ranges=structuredClone(before.gameRanges),display=f.store.displayKey();
 const now=Date.now()+10000;await f.store.startGameRange(id,'range-1','Current viewer',now);
 const active=JSON.parse(f.storage.getItem(PINATA_KEY)).widgets[0].round;
 const saved=await f.store.save({...before,theme:'christmas',name:'Christmas Piñata Party'});
 assert.equal(f.store.snapshot(id).widget.theme,'christmas');assert.equal(f.store.snapshot(id).round.preset.theme,'birthday');
 assert.deepEqual(JSON.parse(f.storage.getItem(PINATA_KEY)).widgets[0].round,active);
 const copy=await f.store.saveCopy(saved),copyConfig=f.store.list().find(w=>w.id===copy.id);
 assert.equal(copyConfig.theme,'christmas');assert.equal(copyConfig.swings,5);assert.equal(copyConfig.maxSwings,5);
 assert.deepEqual(copyConfig.gameRanges,ranges);assert.deepEqual(copyConfig.viewerRanges,before.viewerRanges);assert.deepEqual(copyConfig.outcomes,before.outcomes);assert.equal(f.store.displayKey(),display);
 const reopened=createPinataStore(f.storage,f.locks);await reopened.init();
 assert.equal(reopened.list().find(w=>w.id===copy.id).theme,'christmas');assert.deepEqual(reopened.snapshot(id).round,cleanPinata(active));
 await reopened.startGameRange(copy.id,'range-1','Christmas viewer',now);assert.equal(reopened.snapshot(copy.id).round.preset.theme,'christmas');
});

test('shared settings transfer theme and theme edits cannot repaint an active game in another browser',async()=>{
 const connection={workspace:'pinata-theme-shared-1234',key:'C'.repeat(43)};let record={settings:null,revision:0};
 const fetcher=async(_url,options)=>{
  if(options.method==='GET')return Response.json(record);
  if(Number(options.headers['If-Match'])!==record.revision)return Response.json({error:'Newer settings exist.'},{status:409});
  record={settings:JSON.parse(options.body),revision:record.revision+1};return Response.json({revision:record.revision});
 };
 const options={connection,fetcher,browser:null},storageA=memory(),storageB=memory(),lockA=locks(),a=createPinataStore(storageA,lockA,options),id=DEFAULT_PINATA.id;
 await a.init();await a.save({...a.list()[0],theme:'christmas',swings:5,maxSwings:5});
 const b=createPinataStore(storageB,locks(),options);await b.init();assert.equal(b.list()[0].theme,'christmas');
 const now=Date.now()+10000;await a.startGameRange(id,'range-1','Private Christmas viewer',now);
 const key=sharedStorageKey(PINATA_KEY,connection),active=JSON.parse(storageA.getItem(key)).widgets[0].round,display=a.displayKey();
 await b.save({...b.list()[0],theme:'birthday'});
 const resumed=createPinataStore(storageA,lockA,options);await resumed.init();
 assert.equal(resumed.list()[0].theme,'birthday');assert.deepEqual(JSON.parse(storageA.getItem(key)).widgets[0].round,active);assert.equal(resumed.snapshot(id).round.preset.theme,'christmas');assert.equal(resumed.displayKey(),display);
 assert.equal(record.settings.widgets[0].config.theme,'birthday');
 const remote=JSON.stringify(record.settings);for(const forbidden of ['Private Christmas viewer','prizePlan','privateTotalRange','"round"'])assert.ok(!remote.includes(forbidden));
});
