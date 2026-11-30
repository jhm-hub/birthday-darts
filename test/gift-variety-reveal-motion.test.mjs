import test from 'node:test';
import assert from 'node:assert/strict';
import {varietySuspenseMotion,varietyPayoffMotion,VARIETY_SUSPENSE_START_MS,VARIETY_SUSPENSE_HOLD_MS,VARIETY_PAYOFF_END_MS} from '../src/gift-variety-reveal-motion.js';
import {VARIETY_BONUS_BEATS} from '../src/gift-variety-bonus-timing.js';

const startAt=10000,revealAt=startAt+1300;
const shot=(kind='cash')=>({startAt,revealAt,finishAt:revealAt+1500,prize:{kind,value:6},totalAfter:999999,rowsAfter:5,colsAfter:5});
const calm={active:false,glow:0,glints:[]},resting={...calm,scale:1};
const kinds=['cash','multiply','chain','double','coal','row','column','extra'];

test('suspense is outcome-agnostic and never inspects hidden outcome fields',()=>{
 for(const age of [0,520,839,840,900,1050,1219,1220,1299,1300]){
  const expected=varietySuspenseMotion(shot(),startAt+age);
  for(const kind of kinds)assert.deepEqual(varietySuspenseMotion(shot(kind),startAt+age),expected);
  const guarded={startAt,revealAt};
  for(const field of ['prize','totalBefore','totalAfter','rowsBefore','rowsAfter','colsAfter','chainQueueAfter'])Object.defineProperty(guarded,field,{get(){throw Error('Read hidden '+field);}});
  assert.deepEqual(varietySuspenseMotion(guarded,startAt+age),expected);
 }
});

test('suspense begins after the lid, builds smoothly, then holds a still final breath',()=>{
 assert.equal(VARIETY_SUSPENSE_START_MS,840);assert.equal(VARIETY_SUSPENSE_HOLD_MS,80);
 assert.deepEqual(varietySuspenseMotion(shot(),startAt+839.999),calm);
 const beginning=varietySuspenseMotion(shot(),startAt+840);assert.equal(beginning.active,true);assert.equal(beginning.glow,0);assert.deepEqual(beginning.glints,[]);
 let previous=0;
 for(let age=840;age<1220;age++){
  const motion=varietySuspenseMotion(shot(),startAt+age);
  assert.ok(motion.glow>=previous);assert.ok(motion.glow-previous<.003);previous=motion.glow;
 }
 const held=varietySuspenseMotion(shot(),revealAt-80);
 assert.equal(held.glow,.64);assert.deepEqual(held.glints,[]);
 for(const before of [60,40,20,.001])assert.deepEqual(varietySuspenseMotion(shot(),revealAt-before),held);
 assert.deepEqual(varietySuspenseMotion(shot(),revealAt),calm);
});

test('payoff is silent before reveal and exclusive to visible multiplier or chain prizes',()=>{
 const hidden={revealAt,get prize(){throw Error('Outcome queried too early');}};
 for(const time of [startAt,startAt+900,revealAt-.001])assert.deepEqual(varietyPayoffMotion(hidden,time),resting);
 for(const kind of kinds){
  const motion=varietyPayoffMotion(shot(kind),revealAt+140);
  if(['multiply','chain'].includes(kind))assert.equal(motion.active,true);
  else assert.deepEqual(motion,resting);
 }
});

test('payoff contacts match shared audio beats and settle before prize clearing',()=>{
 for(const kind of ['multiply','chain']){
  const {impact,burstEcho}=VARIETY_BONUS_BEATS[kind];
  assert.equal(impact,140);assert.equal(burstEcho,330);
  const first=varietyPayoffMotion(shot(kind),revealAt+impact),echo=varietyPayoffMotion(shot(kind),revealAt+burstEcho);
  assert.equal(first.scale,1.08);assert.equal(first.glow,.88);assert.equal(first.glints.length,4);
  assert.ok(first.glints.every(glint=>glint.opacity===1));
  assert.equal(echo.scale,1.035);assert.equal(echo.glints.length,8);
  assert.ok(echo.glints.slice(4).every(glint=>glint.opacity===.8));
  assert.ok(VARIETY_PAYOFF_END_MS<1050);
  assert.deepEqual(varietyPayoffMotion(shot(kind),revealAt+VARIETY_PAYOFF_END_MS),resting);
 }
});

test('all particle extents remain inside the cell and outside the main text lane',()=>{
 for(let rows=3;rows<=5;rows++)for(let cols=3;cols<=5;cols++){
  const width=396/cols,height=326/rows,options={rows,cols};
  for(let age=0;age<=2200;age+=3){
   for(const kind of ['multiply','chain']){
    const suspense=varietySuspenseMotion(shot(kind),startAt+age,options),payoff=varietyPayoffMotion(shot(kind),startAt+age,options);
    assert.ok(suspense.glints.length<=4);assert.ok(payoff.glints.length<=8);
    assert.ok(payoff.scale>=1&&payoff.scale<=1.08);
    for(const [effect,glints] of [['suspense',suspense.glints],['payoff',payoff.glints]])for(const glint of glints){
     assert.ok(Object.values(glint).every(value=>typeof value!=='number'||Number.isFinite(value)));
     assert.ok(glint.opacity>=0&&glint.opacity<=1);assert.ok(glint.size>=2&&glint.size<=4);
     assert.ok(glint.x*width/100-glint.size/2>0);assert.ok(glint.x*width/100+glint.size/2<width);
     assert.ok(glint.y*height/100-glint.size/2>0);assert.ok(glint.y*height/100+glint.size/2<height);
     if(effect==='payoff'){assert.ok(glint.x<=24||glint.x>=76);assert.ok(glint.y<22||glint.y>70);}
    }
   }
  }
 }
});

test('reduced motion, null reset and invalid clocks leave no leftover effects',()=>{
 for(const kind of kinds)for(const age of [900,1150,1250,1300,1440,1630,1900]){
  assert.deepEqual(varietySuspenseMotion(shot(kind),startAt+age,{reduced:true}),calm);
  assert.deepEqual(varietyPayoffMotion(shot(kind),startAt+age,{reduced:true}),resting);
 }
 assert.deepEqual(varietySuspenseMotion(null,revealAt-100),calm);
 assert.deepEqual(varietyPayoffMotion(null,revealAt+140),resting);
 for(const invalid of [NaN,Infinity,undefined]){
  assert.deepEqual(varietySuspenseMotion(shot(),invalid),calm);assert.deepEqual(varietyPayoffMotion(shot('multiply'),invalid),resting);
  assert.deepEqual(varietySuspenseMotion({...shot(),startAt:invalid},revealAt-100),calm);
  assert.deepEqual(varietyPayoffMotion({...shot('chain'),revealAt:invalid},revealAt+140),resting);
 }
});

test('restored and shifted clocks resume exactly without replaying entrances',()=>{
 for(const kind of ['multiply','chain']){
  const event=shot(kind),before=JSON.stringify(event);
  for(const age of [900,1100,1260,1400,1500,1700,1900,2200]){
   for(const motion of [varietySuspenseMotion,varietyPayoffMotion]){
    const expected=motion(event,startAt+age);
    assert.deepEqual(motion(JSON.parse(before),startAt+age),expected);
    assert.deepEqual(motion({...event,startAt:startAt+5000,revealAt:revealAt+5000},startAt+age+5000),expected);
   }
  }
  assert.equal(JSON.stringify(event),before);
 }
});

test('legacy shorter reveals preserve their exact clock and never show suspense after reveal',()=>{
 for(const duration of [500,850,1000,1300]){
  const event={...shot(),revealAt:startAt+duration};
  for(let age=0;age<840;age+=20)assert.deepEqual(varietySuspenseMotion(event,startAt+age),calm);
  assert.deepEqual(varietySuspenseMotion(event,event.revealAt),calm);
  assert.deepEqual(varietySuspenseMotion(event,event.revealAt+10),calm);
 }
 const short={...shot(),revealAt:startAt+850};
 assert.deepEqual(varietySuspenseMotion(short,startAt+845),calm);
});
