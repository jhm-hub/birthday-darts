import test from 'node:test';
import assert from 'node:assert/strict';
import {activeGiftSVG} from '../src/gift-concept-art.js';
import {HUNT_THEMES,normalizeHuntTheme,holidayTheme,holidayGiftSVG} from '../src/gift-hunt-holiday-art.js';

const ids=['candy','peppermint','royale','snowqueen','ornaments','stockings','globes'];

test('holiday selectors accept only known theme ids and cannot turn URL or saved input into artwork',()=>{
 assert.deepEqual(HUNT_THEMES.map(x=>x.id),ids);assert.equal(new Set(ids).size,HUNT_THEMES.length);
 assert.ok(Object.isFrozen(HUNT_THEMES));assert.ok(HUNT_THEMES.every(Object.isFrozen));
 for(const id of ids){assert.equal(normalizeHuntTheme(id),id);assert.equal(holidayTheme(id).id,id);}
 for(const invalid of [undefined,null,'','Candy','../ornaments','__proto__','constructor','<img src=x onerror=alert(1)>',['ornaments'],{id:'ornaments'},42]){
  assert.equal(normalizeHuntTheme(invalid),'candy');assert.equal(holidayTheme(invalid).id,'candy');
  assert.equal(holidayGiftSVG(invalid,0),activeGiftSVG(0));
 }
});

test('the original Candy art remains exact and all seven skins are deterministic across replay',()=>{
 const original=Array.from({length:5},(_,i)=>activeGiftSVG(i));
 for(const id of ids){
  const colors=[];
  for(let i=0;i<5;i++){
   const first=holidayGiftSVG(id,i);assert.equal(holidayGiftSVG(id,i),first);colors.push(first);
   if(id==='candy')assert.equal(first,original[i]);
  }
  assert.equal(new Set(colors).size,5,id+' has five stable colour variants');
 }
 assert.deepEqual(Array.from({length:5},(_,i)=>activeGiftSVG(i)),original,'Previewing holiday skins cannot replace the default game art');
});

test('each skin supplies local transparent SVG art without executable or shared-global references',()=>{
 const hooks={peppermint:['parcel-body','parcel-lid'],royale:['parcel-body','parcel-lid'],snowqueen:['parcel-body','parcel-lid'],
  ornaments:['holiday-upper','holiday-lower','holiday-seam','holiday-glint'],
  stockings:['holiday-body','holiday-cuff','holiday-surprise'],globes:['holiday-glass','holiday-miniature','holiday-snow','holiday-base']};
 for(const id of ids)for(let i=0;i<5;i++){
  const art=holidayGiftSVG(id,i);assert.match(art,/^<svg\b/);assert.match(art,/<\/svg>$/);assert.match(art,/aria-hidden="true"/);
  assert.doesNotMatch(art.replaceAll('http://www.w3.org/2000/svg',''),/<(?:script|foreignObject|image|text)\b|\bon\w+\s*=|\bhref\s*=|https?:|javascript:|\sid\s*=/i);
  assert.doesNotMatch(art,/NaN|Infinity|undefined/);
  for(const hook of hooks[id]??[])assert.ok(art.includes(hook),id+' is missing motion hook '+hook);
  const box=art.match(/viewBox="([^"]+)"/);assert.ok(box);const coords=box[1].split(/[ ,]+/).map(Number);
  assert.equal(coords.length,4);assert.ok(coords.every(Number.isFinite));assert.ok(coords[2]>0&&coords[2]<=100&&coords[3]>0&&coords[3]<=100);
 }
});

test('invalid palette inputs resolve safely to an existing colour without changing theme or injecting markup',()=>{
 for(const id of ids){
  const allowed=new Set(Array.from({length:5},(_,i)=>holidayGiftSVG(id,i)));
  for(const index of [-100,-1,5,100,1.5,NaN,Infinity,-Infinity,undefined,null,'<svg onload=alert(1)>']){
   assert.ok(allowed.has(holidayGiftSVG(id,index)),id+' safely normalizes '+String(index));
  }
 }
});

// These motions decorate the existing reveal clock; they never read the prize.
const {holidayUnwrapMotion,applyHolidayUnwrap,HOLIDAY_SNOW_COUNT}=await import('../src/gift-hunt-holiday-motion.js');
const objectThemes=['ornaments','stockings','globes'];
const flight={id:'saved-pick',startAt:1000,revealAt:2100,finishAt:3540};

test('holiday opening poses use the saved clock, stay concealed until reveal and cannot read or mutate rewards',()=>{
 for(const theme of objectThemes)for(const revealMs of [880,1100,1280]){
  const saved={...flight,revealAt:flight.startAt+revealMs,finishAt:flight.startAt+revealMs+1440};
  for(const key of ['prize','pool','seed','totalAfter'])Object.defineProperty(saved,key,{get(){throw Error('Motion read game data: '+key);}});
  Object.freeze(saved);
  for(const time of [999,1000,1260,saved.revealAt-1,saved.revealAt,saved.revealAt+180,saved.finishAt-1,saved.finishAt,10000]){
   const pose=holidayUnwrapMotion(theme,saved,time);
   assert.equal(pose.revealed,time>=saved.revealAt);
   assert.deepEqual(pose,holidayUnwrapMotion(theme,JSON.parse(JSON.stringify(saved)),time));
   assert.deepEqual(pose,holidayUnwrapMotion(theme,saved,time));
  }
  assert.deepEqual(holidayUnwrapMotion(theme,saved,saved.finishAt),holidayUnwrapMotion(theme,null,10000,{opened:true}));
  assert.deepEqual(holidayUnwrapMotion(theme,saved,100000),holidayUnwrapMotion(theme,null,10000,{opened:true}));
 }
});

test('object choreography stays compact and snow remains a small offset around its own artwork',()=>{
 const poses={};
 for(const theme of objectThemes){
  poses[theme]=holidayUnwrapMotion(theme,flight,1450);
  for(let time=900;time<=flight.finishAt+100;time+=17){
   const pose=holidayUnwrapMotion(theme,flight,time);
   for(const [key,value]of Object.entries(pose))if(typeof value==='number'){
    assert.ok(Number.isFinite(value),theme+' '+key+' is finite');
    if(key.endsWith('Opacity')||key==='progress')assert.ok(value>=0&&value<=1,key+' remains normalized');
   }
   assert.ok(Math.abs(pose.shake)<=3.8);assert.ok(Math.abs(pose.bodyY)<=3);
   assert.ok(Math.abs(pose.upperY)<=6&&Math.abs(pose.lowerY)<=6);
   assert.ok(Math.abs(pose.upperTurn)<=6&&Math.abs(pose.lowerTurn)<=6);
   for(const key of ['bodySX','bodySY','cuffSX','cuffSY'])assert.ok(pose[key]>=.9&&pose[key]<=1.1);
   assert.ok(pose.surpriseScale>=.8&&pose.surpriseScale<=1);assert.ok(Math.abs(pose.surpriseY)<=10);
   assert.equal(pose.snow.length,HOLIDAY_SNOW_COUNT);assert.ok(HOLIDAY_SNOW_COUNT<=12);
   for(const particle of pose.snow){assert.ok(Math.abs(particle.x)<=4);assert.ok(Math.abs(particle.y)<=2.8);assert.ok(particle.opacity>=0&&particle.opacity<=1);}
  }
 }
 assert.notDeepEqual(poses.ornaments,poses.stockings);assert.notDeepEqual(poses.stockings,poses.globes);
 assert.ok(Math.abs(poses.ornaments.shake)>0);assert.ok(poses.stockings.bodySY<1);assert.ok(poses.globes.snow.some(p=>p.opacity>0));
});

test('reduced motion changes once at the same reveal and gift skins keep the original unwrap path',()=>{
 for(const theme of objectThemes){
  const idle=holidayUnwrapMotion(theme,null,0),settled=holidayUnwrapMotion(theme,null,0,{opened:true});
  for(const time of [1000,1350,2099])assert.deepEqual(holidayUnwrapMotion(theme,flight,time,{reduced:true}),idle);
  for(const time of [2100,2300,3540,9000]){
   const p=holidayUnwrapMotion(theme,flight,time,{reduced:true});assert.deepEqual(p,settled);
   assert.equal(p.shake,0);assert.ok(p.snow.every(s=>s.x===0&&s.y===0&&s.opacity===0));
  }
 }
 for(const theme of ['candy','peppermint','royale','snowqueen']){
  const idle=holidayUnwrapMotion(theme,null,0);assert.equal(idle.object,'gift');
  for(const time of [999,1450,2100,9000])assert.deepEqual(holidayUnwrapMotion(theme,flight,time),idle);
 }
});

test('applying a new object pose overwrites all art motion variables without touching controls or prize text',()=>{
 const properties=new Map(),cell={style:{setProperty:(key,value)=>properties.set(key,value)}};
 applyHolidayUnwrap(cell,holidayUnwrapMotion('globes',flight,1450));assert.ok([...properties.values()].every(x=>typeof x==='string'&&!/NaN|Infinity|undefined/.test(x)));
 applyHolidayUnwrap(cell,holidayUnwrapMotion('stockings',null,0));
 assert.equal(properties.get('--shake'),'0deg');assert.equal(properties.get('--holiday-body-sx'),'1');
 for(let i=0;i<HOLIDAY_SNOW_COUNT;i++){assert.equal(properties.get('--holiday-snow-'+i+'-x'),'0px');assert.equal(properties.get('--holiday-snow-'+i+'-opacity'),'0');}
 assert.ok([...properties.keys()].every(k=>k.startsWith('--holiday-')||['--shake','--parcel-opacity'].includes(k)));
});
