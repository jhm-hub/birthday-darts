import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_GIFTS,validateGiftWidget} from '../src/gift-game.js';
import {GIFT_HOLIDAY_THEME_IDS} from '../src/gift-holiday-settings.js';
import {createGiftStore,exportGiftSettings,importGiftSettings} from '../src/gift-store.js';
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
function locks(){let tail=Promise.resolve();return {request(name,fn){const next=tail.then(fn);tail=next.catch(()=>{});return next;}};}
const connection={workspace:'holiday-test-workspace-20261204',key:'A'.repeat(43)};
function backend(){let data={settings:null,revision:0},fail=false;return {get data(){return data;},set fail(value){fail=value;},async fetcher(url,options){if(fail)throw Error('Network unavailable');if(options.method==='GET')return Response.json(data);if(Number(options.headers['If-Match'])!==data.revision)return Response.json({error:'Newer settings were saved.'},{status:409});data={settings:JSON.parse(options.body),revision:data.revision+1};return Response.json({revision:data.revision});}};}
function computer(server){const storage=memory(),locking=locks();return {storage,locks:locking,store:createGiftStore(storage,locking,{connection,fetcher:server.fetcher.bind(server),browser:null})};}
test('all Christmas choices and explicit original survive validation, settings backup and import',()=>{
 assert.equal(Object.hasOwn(validateGiftWidget(DEFAULT_GIFTS),'holidayTheme'),false,'Old default config shape remains unchanged');
 for(const holidayTheme of GIFT_HOLIDAY_THEME_IDS){const widget=validateGiftWidget({...DEFAULT_GIFTS,holidayTheme});assert.equal(widget.holidayTheme,holidayTheme);const restored=importGiftSettings(exportGiftSettings([widget]))[0];assert.equal(restored.holidayTheme,holidayTheme);assert.deepEqual(restored.outcomes,widget.outcomes);assert.equal(restored.name,widget.name);}
 for(const holidayTheme of [null,'unknown','<img src=x>',{},7])assert.throws(()=>validateGiftWidget({...DEFAULT_GIFTS,holidayTheme}),/Christmas/);
});
test('shared theme saves reuse the same setup and preserve both computers’ OBS rooms and all ranges',async()=>{
 const service=backend(),a=computer(service);await a.store.init();const original=a.store.list()[0],roomA=a.store.displayKey();
 const ranges=[{id:'range1',name:'Faith’s regular',min:30,max:150},{id:'range2',name:'Game 2',min:100,max:1000},{id:'range3',name:'Game 3',min:1000,max:2500},{id:'range4',name:'Game 4',min:2500,max:10000}];
 await a.store.save({...original,gameRanges:ranges});await a.store.setTheme(original.id,'ornaments');
 const b=computer(service);await b.store.init();const roomB=b.store.displayKey();assert.notEqual(roomA,roomB);assert.equal(b.store.list()[0].holidayTheme,'ornaments');assert.deepEqual(b.store.list()[0].gameRanges,ranges);
 await b.store.setTheme(original.id,'globes');assert.equal(b.store.displayKey(),roomB);assert.equal(b.store.list().length,1);assert.equal(b.store.list()[0].id,original.id);
 const reload=createGiftStore(a.storage,a.locks,{connection,fetcher:service.fetcher.bind(service),browser:null});await reload.init();assert.equal(reload.displayKey(),roomA);assert.equal(reload.list()[0].holidayTheme,'globes');assert.deepEqual(reload.list()[0].gameRanges,ranges);
 for(const forbidden of ['"round"','"room"','"stream"','"lastResult"','"pool"','"assignments"','"seed"'])assert.ok(!JSON.stringify(service.data.settings).includes(forbidden),forbidden);
});
test('failed or stale shared theme saves do not replace active rounds or report a different saved choice',async()=>{
 const service=backend(),a=computer(service);await a.store.init();const id=a.store.list()[0].id;await a.store.setTheme(id,'stockings');await a.store.restartRange(id,'range1','Saved viewer',1000);const before=a.store.snapshot(id,1100),room=a.store.displayKey();
 service.fail=true;await assert.rejects(a.store.setTheme(id,'globes'),/Network/);assert.equal(a.store.list()[0].holidayTheme,'stockings');assert.deepEqual(a.store.snapshot(id,1100),before);assert.equal(a.store.displayKey(),room);
 service.fail=false;const b=computer(service);await b.store.init();await b.store.setTheme(id,'ornaments');await assert.rejects(a.store.setTheme(id,'globes'),/Newer/);assert.equal(a.store.list()[0].holidayTheme,'stockings');assert.equal(a.store.snapshot(id,1100).round.id,before.round.id);
});
test('ordinary settings saves keep a selected theme; explicit birthday can revert it',async()=>{
 const service=backend(),a=computer(service);await a.store.init();const original=a.store.list()[0];await a.store.setTheme(original.id,'globes');
 await a.store.save({...original,name:'Same game, renamed'});assert.equal(a.store.list()[0].holidayTheme,'globes');
 await a.store.save({...a.store.list()[0],holidayTheme:'candy'});assert.equal(a.store.list()[0].holidayTheme,'candy');assert.equal(service.data.settings.widgets[0].config.holidayTheme,'candy');assert.equal(a.store.list().length,1);
});
