import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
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

test('opening-object polish preserves the approved Candy and three present skins byte for byte',()=>{
 // Five-colour SVG fingerprints from the approved playable holiday demo, e48fcd3.
 const before={
  candy:'1eda42154d4c29b7e0b6cd6b85466652d9c1f102c6591d715a753324329082d0',
  peppermint:'db85dd16eda040afe6b9b294b6d9ca68a77be582f21bfa2badbd118418872a8c',
  royale:'177dd635e315b61a7cb903d9a52b68ac89976dd559aa064e0b147ab3fa336868',
  snowqueen:'cd1b144e353c35c566108f39f97b80d88f76581239aabd65093e15c67189b2be'
 };
 for(const [theme,hash]of Object.entries(before)){
  const art=JSON.stringify(Array.from({length:5},(_,i)=>holidayGiftSVG(theme,i)));
  assert.equal(createHash('sha256').update(art).digest('hex'),hash,theme);
 }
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
    if(key.endsWith('Opacity')||key==='progress'||key==='phase')assert.ok(value>=0&&value<=1,key+' remains normalized');
   }
   assert.ok(Math.abs(pose.shake)<=3.8);assert.ok(Math.abs(pose.bodyY)<=3);
   assert.ok(Math.abs(pose.upperY)<=6&&Math.abs(pose.lowerY)<=6);
   assert.ok(Math.abs(pose.upperTurn)<=6&&Math.abs(pose.lowerTurn)<=6);
   for(const key of ['bodySX','bodySY','cuffSX','cuffSY'])assert.ok(pose[key]>=.9&&pose[key]<=1.1);
   assert.ok(pose.surpriseScale>=.8&&pose.surpriseScale<=1);assert.ok(Math.abs(pose.surpriseY)<=10);
   assert.ok(Math.abs(pose.latchY)<=1.3&&Math.abs(pose.latchTurn)<=6);
   assert.ok(Math.abs(pose.toeY)<=.6&&Math.abs(pose.toeTurn)<=1.2);
   assert.ok(Math.abs(pose.reflectionX)<=1.7);
   if(theme==='globes'){
    assert.equal(pose.shake,0);assert.equal(pose.bodyY,0);assert.equal(pose.baseOpacity,1,'The globe stand stays solid and stationary');
   }
   assert.equal(pose.snow.length,HOLIDAY_SNOW_COUNT);assert.ok(HOLIDAY_SNOW_COUNT<=12);
   for(const particle of pose.snow){assert.ok(Math.abs(particle.x)<=4);assert.ok(Math.abs(particle.y)<=2.8);assert.ok(particle.opacity>=0&&particle.opacity<=1);}
  }
 }
 assert.notDeepEqual(poses.ornaments,poses.stockings);assert.notDeepEqual(poses.stockings,poses.globes);
 assert.ok(Math.abs(poses.ornaments.shake)>0);assert.ok(poses.stockings.bodySY<1);assert.ok(poses.globes.snow.some(p=>p.opacity>0));
});

function visibleScalars(pose){
 const out={};
 for(const [key,value]of Object.entries(pose))if(typeof value==='number'&&!['age','progress','phase'].includes(key)){
  // A concealed decorative star/clasp can reset without a visible discontinuity.
  const opacity=key.startsWith('surprise')&&!key.endsWith('Opacity')?pose.surpriseOpacity:
   key.startsWith('latch')&&!key.endsWith('Opacity')?pose.latchOpacity:1;
  out[key]=value*opacity;
 }
 pose.snow.forEach((p,i)=>{out['snow-'+i+'-x']=p.x*p.opacity;out['snow-'+i+'-y']=p.y*p.opacity;out['snow-'+i+'-opacity']=p.opacity;});
 return out;
}

test('material poses stay continuous through release, every sub-beat, and the saved reveal/end boundaries',()=>{
 for(const theme of objectThemes)for(const revealMs of [880,1100,1280])for(const opening of [false,true]){
  const saved={...flight,revealAt:flight.startAt+revealMs,finishAt:flight.startAt+revealMs+1440};
  const sample=time=>holidayUnwrapMotion(theme,saved,time,{opening});
  assert.ok(Math.abs(sample(saved.startAt+520).phase-.52)<1e-12,'Opening remains aligned to the existing pop sound');
  const times=[saved.startAt,saved.startAt+520,saved.revealAt,saved.revealAt+180,saved.finishAt];
  // Invert the material clock and probe all hundredth-phase boundaries. This
  // includes every authored keyframe without depending on the private curves.
  for(let i=1;i<100;i++){
   let low=saved.startAt,high=saved.revealAt;
   for(let j=0;j<35;j++){const mid=(low+high)/2;if(sample(mid).phase<i/100)low=mid;else high=mid;}
   times.push((low+high)/2);
  }
  for(const time of times){
   const left=visibleScalars(sample(time-.001)),right=visibleScalars(sample(time+.001));
   for(const key of Object.keys(left))assert.ok(Math.abs(right[key]-left[key])<.001,
    `${theme}/${revealMs}/${opening}: ${key} jumps at ${time-saved.startAt}ms`);
  }
  // The time warp itself cannot introduce a new speed kink at the pop cue.
  const t=saved.startAt+520,step=.02;
  const left=(sample(t).phase-sample(t-step).phase)/step,right=(sample(t+step).phase-sample(t).phase)/step;
  assert.ok(Math.abs(left-right)<1e-7,'Material release keeps a continuous velocity');
 }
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

function svgGroups(art){
 const stack=[],groups=[];
 for(const match of art.matchAll(/<\/?g\b[^>]*>/g)){
  if(match[0].startsWith('</')){stack.pop();continue;}
  const classes=(match[0].match(/class="([^"]+)"/)?.[1]??'').split(' ');
  groups.push({tag:match[0],classes,parents:stack.flat()});stack.push(classes);
 }
 return groups;
}

test('preview cards stay sealed while live layers keep rims, fabric and glass physically attached',async()=>{
 const css=await readFile(new URL('../public/gift-hunt-holiday.css',import.meta.url),'utf8');
 const hidden={ornaments:['holiday-interior','holiday-inner-rim'],stockings:['holiday-mouth','holiday-surprise'],globes:['holiday-reveal-glow']};
 for(const theme of objectThemes)for(let color=0;color<5;color++){
  const groups=svgGroups(holidayGiftSVG(theme,color));
  for(const name of hidden[theme]){
   const found=groups.filter(g=>g.classes.includes(name));assert.ok(found.length>0,name);
   for(const g of found)assert.match(g.tag,/opacity="0"/,name+' must stay hidden outside a live cell');
  }
  if(theme==='ornaments'){
   const rims=groups.filter(g=>g.classes.includes('holiday-inner-rim'));assert.equal(rims.length,2);
   assert.ok(rims.some(g=>g.parents.includes('holiday-upper')));assert.ok(rims.some(g=>g.parents.includes('holiday-lower')));
  }
  if(theme==='stockings')for(const name of ['holiday-body','holiday-neck','holiday-cuff','holiday-mouth','holiday-surprise','holiday-toe']){
   const g=groups.find(g=>g.classes.includes(name));assert.ok(g,name);assert.ok(g.parents.includes('holiday-fabric'),name+' follows the common fabric transform');
  }
 }
 // These are integration checks: the pose API must animate the actual material
 // group, rather than scaling the body separately from its cuff a second time.
 assert.match(css,/\.holiday-fabric\{[^}]*--holiday-body-y[^}]*--holiday-body-sx[^}]*--holiday-body-sy/);
 assert.doesNotMatch(css,/\.holiday-body\{[^}]*transform:/);
 for(const [hook,property]of [['interior','interior-opacity'],['inner-rim','rim-opacity'],['latch','latch-y'],['mouth','mouth-opacity'],['toe','toe-y'],['reflection','reflection-x'],['reveal-glow','globe-glow-opacity']]){
  assert.match(css,new RegExp('\\.holiday-'+hook+'\\{[^}]*--holiday-'+property),hook+' receives its saved-clock pose');
 }
});

// The glass outline is a single orthogonal pixel-art polygon. Sample actual
// snow rectangles against it, rather than treating their offsets as positions.
function pixelPolygon(d){
 const tokens=d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g),points=[];let x=0,y=0,index=0,cmd;
 while(index<tokens.length){
  if(/[A-Za-z]/.test(tokens[index]))cmd=tokens[index++];
  if(cmd==='Z'||cmd==='z')break;
  const relative=cmd===cmd.toLowerCase(),kind=cmd.toUpperCase();
  if(kind==='M'||kind==='L'){
   const a=Number(tokens[index++]),b=Number(tokens[index++]);x=(relative?x:0)+a;y=(relative?y:0)+b;
   if(kind==='M')cmd=relative?'l':'L';
  }else if(kind==='H')x=(relative?x:0)+Number(tokens[index++]);
  else if(kind==='V')y=(relative?y:0)+Number(tokens[index++]);
  else throw Error('Glass silhouette needs a polygon-aware containment check: '+cmd);
  points.push([x,y]);
 }
 return points;
}
function insidePolygon([x,y],points){
 let inside=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [a,b]=points[i],[c,d]=points[j];
  if(((b>y)!==(d>y))&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
 }
 return inside;
}

test('every animated snow pixel remains inside the glass and all ten particles receive their own pose',async()=>{
 const css=await readFile(new URL('../public/gift-hunt-holiday.css',import.meta.url),'utf8');
 for(let color=0;color<5;color++){
  const art=holidayGiftSVG('globes',color),glass=art.match(/<g class="holiday-glass"[^>]*><path d="([^"]+)"/);
  assert.ok(glass);const polygon=pixelPolygon(glass[1]);
  const snow=[...art.matchAll(/<path\b[^>]*class="holiday-snow"[^>]*>/g)].map(([tag])=>{
   const id=Number(tag.match(/data-snow-index="(\d+)"/)[1]),shape=tag.match(/d="M([\d.]+) ([\d.]+)h([\d.]+)v([\d.]+)/);
   assert.ok(shape);return {id,x:Number(shape[1]),y:Number(shape[2]),w:Number(shape[3]),h:Number(shape[4])};
  });
  assert.deepEqual(snow.map(p=>p.id),Array.from({length:HOLIDAY_SNOW_COUNT},(_,i)=>i));
  for(const p of snow)assert.match(css,new RegExp('data-snow-index="'+p.id+'"[^}]*--holiday-snow-'+p.id+'-x[^}]*--holiday-snow-'+p.id+'-y[^}]*--holiday-snow-'+p.id+'-opacity'));
  for(const revealMs of [880,1100,1280])for(let elapsed=0;elapsed<=revealMs;elapsed+=11){
   const saved={...flight,revealAt:flight.startAt+revealMs},pose=holidayUnwrapMotion('globes',saved,saved.startAt+elapsed);
   for(const p of snow){
    const offset=pose.snow[p.id];if(offset.opacity===0)continue;
    for(const [dx,dy]of [[0,0],[p.w,0],[0,p.h],[p.w,p.h]]){
     assert.ok(insidePolygon([p.x+offset.x+dx,p.y+offset.y+dy],polygon),`Snow ${p.id} escapes the glass at ${elapsed}ms`);
    }
   }
  }
 }
});
