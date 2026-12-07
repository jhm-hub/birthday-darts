import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createGiftStore,GIFT_STORE_KEY} from '../src/gift-store.js';
import {createSharedSettings} from '../src/shared-settings.js';
import {sharedStorageKey} from '../src/shared-settings-connection.js';

const connection={workspace:'delayed-save-regression',key:'A'.repeat(43)};
const NOW=Date.now()+100000;
const ranges=[{id:'range1',name:'Regular',min:30,max:150},{id:'range2',name:'Medium',min:100,max:1000},{id:'range3',name:'High',min:1000,max:2500},{id:'range4',name:'Extreme',min:2500,max:10000}];
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
function memory(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}
function serialLocks(){const tails=new Map();return {request(name,fn){const run=(tails.get(name)??Promise.resolve()).then(fn);tails.set(name,run.catch(()=>{}));return run;}};}
function service(){
 let record={revision:0,settings:null};const holds=[],reads=[];
 return {
  get record(){return structuredClone(record);},
  hold({afterCommit=false,fail=false}={}){const entered=deferred(),released=deferred(),h={entered:entered.promise,release:released.resolve,afterCommit,fail,enter:entered.resolve,wait:released.promise};holds.push(h);return h;},
  holdRead(){const entered=deferred(),released=deferred(),h={entered:entered.promise,release:released.resolve,enter:entered.resolve,wait:released.promise};reads.push(h);return h;},
  remoteChange(fn){const settings=structuredClone(record.settings);fn(settings);record={settings,revision:record.revision+1};},
  async fetcher(url,options){
   if(options.method==='GET'){const captured=structuredClone(record),h=reads.shift();if(h){h.enter();await h.wait;}return Response.json(captured);}
   const h=holds.shift();
   if(h&&!h.afterCommit){h.enter();await h.wait;if(h.fail)throw Error('Network unavailable');}
   if(Number(options.headers['If-Match'])!==record.revision)return Response.json({error:'Newer settings exist.'},{status:409});
   record={settings:JSON.parse(options.body),revision:record.revision+1};const reply={revision:record.revision};
   if(h?.afterCommit){h.enter();await h.wait;if(h.fail)throw Error('Reply lost');}
   return Response.json(reply);
  }
 };
}
async function responsive(promise,label){let timeout;try{return await Promise.race([promise,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error(label+' waited for the remote settings save')),400);})]);}finally{clearTimeout(timeout);}}
async function gifts(){
 const storage=memory(),locks=serialLocks(),api=service(),options={connection,fetcher:api.fetcher,browser:null},store=createGiftStore(storage,locks,options);
 await store.init();const id=store.list()[0].id;await store.save({...store.list()[0],holidayTheme:'ornaments',gameRanges:ranges});
 const actual=sharedStorageKey(GIFT_STORE_KEY,connection),state=()=>JSON.parse(storage.getItem(actual));
 return {storage,locks,api,options,store,id,actual,state};
}

test('delayed theme save releases Reset and advance, conceals the draft, and preserves OBS/local volume',async()=>{
 const f=await gifts(),s=f.store,otherId=crypto.randomUUID();await s.save({...s.list()[0],id:otherId,name:'Other saved game'});await s.restartRange(f.id,'range1','Viewer',NOW);await s.unwrap(f.id,'Viewer','4:4',NOW+1);
 const flight=s.snapshot(f.id).round.flight,room=s.displayKey(),alias=s.roomKey(f.id),hold=f.api.hold(),observed=[];s.subscribe(()=>observed.push(s.snapshot(f.id)));
 const saving=s.setTheme(f.id,'globes');try{
  await hold.entered;assert.equal(observed.length,0);assert.equal(s.list()[0].holidayTheme,'ornaments');
  await responsive(s.advance(flight.finishAt),'Automatic reveal');assert.equal(s.snapshot(f.id).round.flight,null);
  await responsive(s.setVolume(f.id,0.23),'Volume');
  const reset=await responsive(s.endRound(f.id,flight.finishAt+1),'Reset');assert.equal(reset.round,null);
  await responsive(s.selectVersion(otherId),'Saved version selection');
  assert.equal(reset.reset.round.live.themeId,'ornaments');assert.ok(observed.every(x=>x.widget.holidayTheme==='ornaments'));
  const liveBefore=f.state();hold.release();await saving;
  const after=f.state();assert.equal(after.widgets[0].holidayTheme,'globes');
  for(const key of ['round','reset','lastResult','audioVolume','room'])assert.deepEqual(after.widgets[0][key],liveBefore.widgets[0][key],key);
  assert.deepEqual(after.stream,liveBefore.stream);assert.equal(after.stream.activeId,otherId);assert.equal(s.displayKey(),room);assert.equal(s.roomKey(f.id),alias);assert.equal(s.snapshot(f.id).round,null);
 }finally{hold.release();await saving.catch(()=>{});}
});

test('a second control tab can Reset during PUT and the accepted settings do not resurrect its round',async()=>{
 const f=await gifts(),a=f.store,b=createGiftStore(f.storage,f.locks,f.options);await b.init();
 await a.restartRange(f.id,'range1','Viewer',NOW);const hold=f.api.hold(),saving=a.setTheme(f.id,'stockings');
 try{await hold.entered;await responsive(b.endRound(f.id,NOW+1),'Other-tab Reset');const reset=b.snapshot(f.id).reset;hold.release();await saving;assert.equal(a.snapshot(f.id).round,null);assert.deepEqual(a.snapshot(f.id).reset,reset);assert.equal(b.list()[0].holidayTheme,'stockings');}
 finally{hold.release();await saving.catch(()=>{});}
});

test('a failed delayed save leaves the current winnings and later picks intact without committing draft settings',async()=>{
 const f=await gifts(),s=f.store;await s.restartRange(f.id,'range1','Viewer',NOW);const hold=f.api.hold({fail:true}),saving=s.setTheme(f.id,'globes');
 const rejected=assert.rejects(saving,/Network unavailable/);
 try{await hold.entered;await responsive(s.unwrap(f.id,'Viewer','4:4',NOW+1),'New pick');const finish=s.snapshot(f.id).round.flight.finishAt;await responsive(s.advance(finish),'Reveal settlement');const live=f.state();hold.release();await rejected;assert.deepEqual(f.state(),live);assert.equal(s.list()[0].holidayTheme,'ornaments');assert.equal(s.snapshot(f.id).round.opened.length,1);}
 finally{hold.release();await rejected;}
});

test('overlapping settings saves retain their original CAS revision and cannot silently overwrite the winner',async()=>{
 const f=await gifts(),s=f.store,first=f.api.hold(),second=f.api.hold(),a=s.setTheme(f.id,'globes');await first.entered;
 const b=s.setTheme(f.id,'stockings'),failed=assert.rejects(a,e=>e.status===409);
 try{await responsive(second.entered,'Second settings staging');second.release();await b;assert.equal(s.list()[0].holidayTheme,'stockings');first.release();await failed;assert.equal(s.list()[0].holidayTheme,'stockings');assert.equal(f.api.record.settings.widgets[0].config.holidayTheme,'stockings');}
 finally{first.release();second.release();await Promise.allSettled([a,b]);}
});

function helperFixture(){
 const storage=memory(),locks=serialLocks(),api=service(),key='helper-runtime',base={schema:1,widgets:[{id:'gift',name:'Original',room:'local-room',round:{pick:0},lastResult:null,audioVolume:.4}],stream:{room:'permanent',activeId:'gift'}};
 storage.setItem(key,JSON.stringify(base));const browser=new EventTarget();browser.document=new EventTarget();browser.setInterval=()=>1;browser.clearInterval=()=>{};
 const helper=createSharedSettings({storage,locks,key,game:'gifts',validate:({id,name})=>({id,name}),connection,fetcher:api.fetcher,browser});
 const edit=fn=>helper.locks.request('live-store',()=>{const state=JSON.parse(helper.storage.getItem(key));fn(state);helper.storage.setItem(key,JSON.stringify(state));helper.notify(()=>{});});
 return {storage,api,key,helper,browser,edit,read:()=>JSON.parse(helper.storage.getItem(key)),actual:sharedStorageKey(key,connection)};
}

test('newer remote refresh wins over an earlier successful PUT whose response was delayed',async()=>{
 const f=helperFixture();await f.edit(()=>{});const hold=f.api.hold({afterCommit:true}),saving=f.edit(s=>{s.widgets[0].name='Earlier accepted';}),failed=assert.rejects(saving,e=>e.status===409);
 try{await hold.entered;f.api.remoteChange(s=>{s.widgets[0].config.name='Newer remote';});await f.helper.refresh(true);await responsive(f.edit(s=>{s.widgets[0].round={pick:2};s.widgets[0].audioVolume=.2;}),'Runtime after refresh');const latest=f.read(),revision=f.storage.getItem(f.actual+':revision');hold.release();await failed;assert.deepEqual(f.read(),latest);assert.equal(f.read().widgets[0].name,'Newer remote');assert.equal(f.storage.getItem(f.actual+':revision'),revision);}
 finally{hold.release();await saving.catch(()=>{});}
});

test('refresh may observe the accepted PUT first without replaying stale runtime when its response arrives',async()=>{
 const f=helperFixture();await f.edit(()=>{});const hold=f.api.hold({afterCommit:true}),saving=f.edit(s=>{s.widgets[0].name='Saved';});
 try{await hold.entered;await f.helper.refresh();await responsive(f.edit(s=>{s.widgets[0].round=null;s.widgets[0].reset={at:123};}),'Reset after refresh');const reset=f.read();hold.release();await saving;assert.deepEqual(f.read(),reset);assert.equal(f.read().widgets[0].name,'Saved');}
 finally{hold.release();await saving.catch(()=>{});}
});

test('a refresh response captured before a successful save cannot roll back its newer configuration',async()=>{
 const f=helperFixture();await f.edit(()=>{});const hold=f.api.holdRead(),refresh=f.helper.refresh(true);
 try{await hold.entered;await f.edit(s=>{s.widgets[0].name='Newer accepted';});await f.edit(s=>{s.widgets[0].round={pick:3};});const latest=f.read(),revision=f.storage.getItem(f.actual+':revision');hold.release();await refresh;assert.deepEqual(f.read(),latest);assert.equal(f.storage.getItem(f.actual+':revision'),revision);}
 finally{hold.release();await refresh;}
});

test('new edits made during a pending save stay dirty after its acceptance',async()=>{
 const f=helperFixture();await f.edit(()=>{});f.browser.dispatchEvent(new Event('shared-settings-dirty'));const hold=f.api.hold(),saving=f.edit(s=>{s.widgets[0].name='Saved older draft';});
 try{await hold.entered;f.browser.dispatchEvent(new Event('shared-settings-dirty'));hold.release();await saving;assert.equal(f.browser.__faithSharedSettingsStatus.state,'dirty');assert.match(f.browser.__faithSharedSettingsStatus.message,/latest edits are not saved/);f.api.remoteChange(s=>{s.widgets[0].config.name='Remote newer';});await f.helper.refresh();assert.equal(f.read().widgets[0].name,'Saved older draft');assert.equal(f.browser.__faithSharedSettingsStatus.state,'conflict');}
 finally{hold.release();await saving.catch(()=>{});}
});

test('mixed settings/runtime mutations remain atomic instead of dropping their intended runtime change',async()=>{
 const f=helperFixture();await f.edit(()=>{});const hold=f.api.hold(),saving=f.edit(s=>{s.widgets[0].name='New';s.widgets[0].round={pick:8};});
 try{await hold.entered;assert.equal(JSON.parse(f.storage.getItem(f.actual)).widgets[0].round.pick,0);hold.release();await saving;assert.equal(f.read().widgets[0].name,'New');assert.equal(f.read().widgets[0].round.pick,8);}
 finally{hold.release();await saving.catch(()=>{});}
});

test('theme session returns the latest round after delayed save, rather than its staged snapshot',async()=>{
 const f=await gifts(),s=f.store,source=(await readFile(new URL('../src/gift-session.js',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replaceAll('export ','');
 const connect=new Function('giftStore','connectRoom','validKey','navigator','window','location',source+'\nreturn connectGiftControl;')(s,()=>({}),()=>true,{locks:f.locks},{addEventListener(){}},{href:'https://example.test/gift-play.html'});
 const session=await connect(f.id,()=>{},()=>{});await s.restartRange(f.id,'range1','Viewer',NOW);const hold=f.api.hold(),saving=session.setTheme('globes');
 try{await hold.entered;await responsive(session.endRound(),'Session Reset');hold.release();const response=await saving;assert.equal(response.round,null);assert.equal(response.controls.holidayTheme,'globes');assert.equal(response.reset.round.live.themeId,'ornaments');assert.deepEqual(response.round,s.snapshot(f.id).round);}
 finally{hold.release();await saving.catch(()=>{});session.dispose();}
});
