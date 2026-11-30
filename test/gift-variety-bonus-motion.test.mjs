import test from 'node:test';
import assert from 'node:assert/strict';
import {VARIETY_BONUS_BEATS} from '../src/gift-variety-bonus-timing.js';
import {varietyBonusMotion,varietyChainLinks,varietyCellPoint,varietyBonusLabel} from '../src/gift-variety-bonus-motion.js';
import {varietyBoardMotion,varietyBoardCell} from '../src/gift-variety-board-motion.js';

const revealAt=10000,C=VARIETY_BONUS_BEATS.chain;
const shot=(kind,extra={})=>({cell:'1:1',revealAt,prize:kind==='boostedCash'?{kind:'cash',baseCents:100,awardedCents:200}:{kind},...extra});
const state=(kind,age,options={})=>varietyBonusMotion(shot(kind),revealAt+age,options);

test('bonus effects reveal nothing early and are finite at both time boundaries',()=>{
 for(const kind of Object.keys(VARIETY_BONUS_BEATS)){
  for(const age of [-2000,-1]){
   const m=state(kind,age);assert.equal(m.kind,null);assert.equal(m.revealed,false);assert.equal(m.active,false);assert.deepEqual(m.glints,[]);assert.deepEqual(m.links,[]);
  }
  assert.equal(state(kind,0).kind,kind);assert.equal(state(kind,0).revealed,true);
  const after=state(kind,VARIETY_BONUS_BEATS[kind].end);
  assert.equal(after.active,false);assert.deepEqual(after.glints,[]);assert.deepEqual(after.links,[]);
  assert.equal(after.cellGlow,0);assert.equal(after.badgeGlow,0);assert.equal(after.release,0);
 }
 for(const time of [NaN,Infinity])assert.equal(varietyBonusMotion(shot('double'),time).active,false);
 assert.equal(varietyBonusMotion({prize:{kind:'double'}},revealAt).revealed,false);
});

test('double converges into ×2 then reaches a stationary badge on its latch beat',()=>{
 const badge={x:199,y:428},source=varietyCellPoint('1:1');
 const first=state('double',0,{badge}),charged=state('double',90,{badge});
 assert.equal(first.glints.length,2);assert.ok(Math.abs(charged.glints[0].x-source.x)<Math.abs(first.glints[0].x-source.x));
 assert.equal(charged.glints[0].y,source.y);
 const landing=state('double',279.99,{badge});
 for(const glint of landing.glints){assert.ok(Math.abs(glint.x-badge.x)<.01);assert.ok(Math.abs(glint.y-badge.y)<.01);}
 const latched=state('double',280,{badge});
 assert.equal(latched.badgeGlow,1);assert.equal(latched.badgeCharge,1);assert.equal(latched.glints.length,0);
 assert.equal(state('double',10000,{badge}).badgeCharge,1);
});

test('chain connects only its two new queued cells, sequentially and inside every board size',()=>{
 for(let rows=3;rows<=5;rows++)for(let cols=3;cols<=5;cols++){
  const source=`${rows-1}:${cols-1}`,event=shot('chain',{cell:source,chainQueueBefore:['1:0'],chainQueueAfter:['1:0','0:0','0:1','0:1']});
  for(let age=0;age<C.end;age+=13){
   const links=varietyChainLinks(event,age,{rows,cols});assert.equal(links.length,2);
   assert.deepEqual(links.map(l=>l.cell),['0:0','0:1']);
   for(const link of links){
    for(const p of [link.from,link.to,link.head]){assert.ok(p.x>=12&&p.x<=408);assert.ok(p.y>=16&&p.y<=342);}
    if(age<C.second-(C.first-C.start)&&link.index===1){assert.equal(link.progress,0);assert.equal(link.opacity,0);assert.equal(link.path,'');}
   }
  }
  const first=varietyChainLinks(event,C.first,{rows,cols});assert.equal(first[0].reached,true);assert.equal(first[0].arrival,1);assert.deepEqual(first[0].head,first[0].to);
  const second=varietyChainLinks(event,C.second,{rows,cols});assert.equal(second[1].reached,true);assert.equal(second[1].arrival,1);assert.deepEqual(second[1].head,second[1].to);
 }
 const malformed=shot('chain',{chainQueueAfter:['99:99','bad']});assert.deepEqual(varietyChainLinks(malformed,100),[]);
 assert.deepEqual(varietyChainLinks(shot('chain',{chainQueueAfter:['0:0','0:1']}),-1),[]);
 assert.deepEqual(varietyChainLinks(shot('chain',{chainQueueAfter:['0:0','0:1']}),C.end),[]);
 assert.equal(varietyCellPoint('5:0',5,5),null);assert.equal(varietyCellPoint('0:5',5,5),null);assert.equal(varietyCellPoint('-1:0'),null);
});

test('coal has one small rebound and exactly two contained puffs without moving money',()=>{
 for(let rows=3;rows<=5;rows++){
  const options={rows,cols:5},height=326/rows;
  assert.ok(state('coal',0,options).coal.y<0);
  assert.equal(state('coal',110,options).coal.y,0);
  assert.ok(state('coal',197,options).coal.y<0);
  assert.equal(state('coal',285,options).coal.y,0);
  for(let age=0;age<720;age+=5){
   const motion=state('coal',age,options),coal=motion.coal;
   assert.ok(coal.y>=-height*.19);assert.ok(coal.y<=0);
   assert.ok(coal.puffs.length<=2);assert.equal(motion.cellGlow,0);assert.equal(motion.release,0);
   for(const p of coal.puffs){assert.ok(Math.abs(p.x)<22);assert.ok(p.y>=-11&&p.y<=0);assert.ok(p.opacity>=0&&p.opacity<=.65);}
  }
 }
});

test('doubled cash releases in two separated contacts then settles completely',()=>{
 assert.equal(state('boostedCash',0).release,1);
 assert.equal(state('boostedCash',150).release,0);
 assert.equal(state('boostedCash',160).release,1);
 assert.equal(state('boostedCash',640).release,0);
 for(let age=0;age<640;age++)assert.ok(state('boostedCash',age).glints.length<=4);
});

test('reduced motion retains revealed meaning but has no travel, bounce or flashes',()=>{
 for(const kind of Object.keys(VARIETY_BONUS_BEATS))for(const age of [0,80,180,280,500,1000]){
  const m=state(kind,age,{reduced:true});
  assert.equal(m.kind,kind);assert.equal(m.revealed,true);assert.equal(m.active,false);
  assert.deepEqual(m.glints,[]);assert.deepEqual(m.links,[]);assert.deepEqual(m.coal,{y:0,squash:0,puffs:[]});
  assert.equal(m.cellGlow,0);assert.equal(m.badgeGlow,0);assert.equal(m.release,0);assert.equal(m.badgeCharge,1);
 }
});

test('late snapshots and restored flights resume exact wall-clock state',()=>{
 for(const kind of Object.keys(VARIETY_BONUS_BEATS)){
  const event=shot(kind,{chainQueueAfter:['0:0','2:2']});
  const expected=varietyBonusMotion(event,revealAt+350);
  for(let i=0;i<10;i++)assert.deepEqual(varietyBonusMotion(structuredClone(event),revealAt+350),expected);
  const later=varietyBonusMotion(event,revealAt+750);assert.equal(later.age,750);
  assert.deepEqual(varietyBonusMotion({...event,revealAt:revealAt+1000},revealAt+1350),expected);
 }
});

test('automatic chain labels describe opening order without numbering the gift board',()=>{
 assert.equal(varietyBonusLabel({automatic:true,chainQueueBefore:['0:0','0:1']}),'BONUS PRESENT 1 OF 2');
 assert.equal(varietyBonusLabel({automatic:true,chainQueueBefore:['0:1']}),'BONUS PRESENT 2 OF 2');
 assert.equal(varietyBonusLabel({automatic:true}),'BONUS PRESENT');
 assert.equal(varietyBonusLabel({automatic:false,chainQueueBefore:['0:0']}),'JUST UNWRAPPED');
});

test('chain and double use the supplied moving-cell positions rather than the settled grid',()=>{
 const event=shot('chain',{cell:'2:2',rowsBefore:3,colsBefore:3,rowsAfter:4,colsAfter:3,chainQueueAfter:['3:0','3:1']});
 const round={startedAt:0,completedAt:null,rows:4,cols:3,opened:[]};
 const pointAt=age=>{
  const layout=varietyBoardMotion(round,event,revealAt+age);
  return cell=>{
   const [row,col]=cell.split(':').map(Number),p=varietyBoardCell(row,col,4,3,layout);
   return {x:12+p.left+p.width/2+p.x,y:16+p.top+p.height*.7+(p.height*.46-p.height*.7)*p.sy+p.y};
  };
 };
 for(const age of [0,90,C.first,500,C.second]){
  const cellPoint=pointAt(age),motion=varietyBonusMotion(event,revealAt+age,{rows:4,cols:3,cellPoint});
  assert.deepEqual(motion.links.map(link=>link.from),[cellPoint('2:2'),cellPoint('2:2')]);
  assert.deepEqual(motion.links.map(link=>link.to),[cellPoint('3:0'),cellPoint('3:1')]);
  assert.deepEqual(motion.links,varietyChainLinks(event,age,{rows:4,cols:3,cellPoint}));
  if(age===C.first)assert.deepEqual(motion.links[0].head,cellPoint('3:0'));
  if(age===C.second)assert.deepEqual(motion.links[1].head,cellPoint('3:1'));
 }
 assert.notDeepEqual(pointAt(90)('2:2'),varietyCellPoint('2:2',4,3));
 assert.notDeepEqual(pointAt(180)('3:0'),varietyCellPoint('3:0',4,3));
 const cellPoint=()=>({x:82,y:215}),charge=state('double',90,{cellPoint});
 assert.equal((charge.glints[0].x+charge.glints[1].x)/2,82);
 assert.equal(charge.glints[0].y,215);assert.equal(charge.glints[1].y,215);
});

test('moving-cell callbacks are never sampled before the reveal and tolerate unavailable cells',()=>{
 const event=shot('chain',{chainQueueAfter:['0:0','0:1']});
 const earlyPoint=()=>{throw Error('Future geometry must not be queried before reveal');};
 assert.equal(varietyBonusMotion(event,revealAt-1,{cellPoint:earlyPoint}).revealed,false);
 assert.deepEqual(varietyChainLinks(event,-1,{cellPoint:earlyPoint}),[]);
 assert.deepEqual(varietyChainLinks(event,200,{cellPoint:()=>null}),[]);
 assert.equal(varietyBonusMotion(event,revealAt+200,{cellPoint:()=>null}).active,false);
});
