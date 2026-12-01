import test from 'node:test';
import assert from 'node:assert/strict';
import {varietyBoardMotion,varietyBoardCell,varietyExpansionContactTimes,VARIETY_INTRO_CONTACTS,VARIETY_BOARD_EXPANSION_MS} from '../src/gift-variety-board-motion.js';

const revealAt=10000;
const round=(rows=3,cols=3)=>({startedAt:1000,completedAt:null,rows,cols,opened:[]});
const flight=(fromRows,fromCols,rows,cols,kind='row')=>({cell:'0:0',startAt:revealAt-1000,revealAt,
 rowsBefore:fromRows,colsBefore:fromCols,rowsAfter:rows,colsAfter:cols,prize:{kind}});
const close=(actual,expected,epsilon=1e-8)=>assert.ok(Math.abs(actual-expected)<=epsilon,`${actual} ≠ ${expected}`);
const resting=(row,col,rows,cols)=>({left:col*396/cols,top:row*326/rows,width:396/cols,height:326/rows,
 x:0,y:0,sx:1,sy:1,opacity:1,spark:0,radius:0,newCell:false});

test('growth remains concealed until reveal; existing geometry is continuous at reveal',()=>{
 const event=flight(3,3,5,5),r=round(5,5);
 const before=varietyBoardMotion(r,event,revealAt-1),revealed=varietyBoardMotion(r,event,revealAt);
 assert.equal(before.unrevealed,true);assert.equal(before.expansion,null);assert.equal(before.rows,3);assert.equal(before.cols,3);
 assert.equal(revealed.rows,5);assert.equal(revealed.cols,5);
 for(let row=0;row<3;row++)for(let col=0;col<3;col++){
  const old=varietyBoardCell(row,col,5,5,before),start=varietyBoardCell(row,col,5,5,revealed);
  assert.deepEqual(old,resting(row,col,3,3));
  for(const key of ['left','top','width','height','sx','sy','x','y','opacity'])close(start[key],old[key]);
 }
 assert.equal(varietyBoardCell(4,4,5,5,before).opacity,0);
 assert.equal(varietyBoardCell(4,4,5,5,revealed).opacity,0);
});

test('every monotonic 3×3 through 5×5 growth has bounded poses and exact final positions',()=>{
 for(let fromRows=3;fromRows<=5;fromRows++)for(let fromCols=3;fromCols<=5;fromCols++){
  for(let rows=fromRows;rows<=5;rows++)for(let cols=fromCols;cols<=5;cols++){
   if(rows===fromRows&&cols===fromCols)continue;
   const r=round(rows,cols),event=flight(fromRows,fromCols,rows,cols,'extra');
   for(let age=0;age<=1000;age+=20){
    const motion=varietyBoardMotion(r,event,revealAt+age);
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
     const cell=varietyBoardCell(row,col,rows,cols,motion);
     assert.ok(Object.values(cell).every(value=>typeof value!=='number'||Number.isFinite(value)));
     assert.ok(cell.left>=0&&cell.top>=0);assert.ok(cell.left+cell.width<=396.000001&&cell.top+cell.height<=326.000001);
     assert.ok(cell.opacity>=0&&cell.opacity<=1);assert.ok(cell.spark>=0&&cell.spark<=1);
     assert.ok(cell.sx>=.7&&cell.sx<=1.0351);assert.ok(cell.sy>=.66&&cell.sy<=1.0651);
     assert.ok(Math.abs(cell.y)<=13);assert.ok(Math.abs(cell.x)<=12);
    }
   }
   const finished=varietyBoardMotion(r,event,revealAt+VARIETY_BOARD_EXPANSION_MS);
   assert.equal(finished.active,false);assert.equal(finished.expansion,null);
   for(let row=0;row<rows;row++)for(let col=0;col<cols;col++)assert.deepEqual(varietyBoardCell(row,col,rows,cols,finished),resting(row,col,rows,cols));
  }
 }
});

test('existing cells move smoothly once and stop exactly at the new grid',()=>{
 const event=flight(3,3,5,4),r=round(5,4);
 const cell=age=>varietyBoardCell(2,2,5,4,varietyBoardMotion(r,event,revealAt+age));
 for(const age of [0,30,100,180,259.999,260,999.999,1000]){
  const a=cell(age),b=cell(age+.001);
  for(const key of ['left','top','width','height'])assert.ok(Math.abs(a[key]-b[key])<.001);
 }
 assert.ok(cell(130).width>396/4&&cell(130).width<396/3);
 assert.ok(cell(130).height>326/5&&cell(130).height<326/3);
 for(const key of ['left','top','width','height'])assert.equal(cell(260)[key],resting(2,2,5,4)[key]);
});

test('actual dimensions drive row, column, extra and chain expansions',()=>{
 for(const kind of ['row','column','extra','chain']){
  const event=flight(3,4,4,5,kind),motion=varietyBoardMotion(round(4,5),event,revealAt+200);
  assert.equal(motion.expansion.kind,'extra');assert.equal(motion.expansion.arrivals.length,8);
  const identities=motion.expansion.arrivals.map(({row,col})=>row+':'+col);
  assert.equal(new Set(identities).size,identities.length);
  assert.equal(varietyBoardCell(3,4,4,5,motion).newCell,true);
 }
 const unchanged=flight(3,3,3,3,'row');assert.equal(varietyBoardMotion(round(),unchanged,revealAt).expansion,null);
 assert.equal(varietyExpansionContactTimes(unchanged),null);
});

test('new arrivals follow distinct edge waves; shared corners arrive once and last',()=>{
 const motion=varietyBoardMotion(round(5,5),flight(3,3,5,5),revealAt),arrivals=motion.expansion.arrivals;
 assert.equal(arrivals.length,16);
 const first=arrivals.filter(cell=>cell.delay===Math.min(...arrivals.map(c=>c.delay)));
 assert.deepEqual(first.map(c=>[c.row,c.col]),[[0,3],[3,0]]);
 const corner=arrivals.find(c=>c.row===4&&c.col===4);
 assert.equal(corner.delay,Math.max(...arrivals.map(c=>c.delay)));
 assert.ok(corner.delay+430<1500);assert.ok(corner.delay+520<VARIETY_BOARD_EXPANSION_MS);
 const event=flight(3,3,5,5);
 for(const arrival of arrivals){
  const at=age=>varietyBoardCell(arrival.row,arrival.col,5,5,varietyBoardMotion(round(5,5),event,revealAt+age));
  assert.equal(at(arrival.delay-.01).opacity,0);assert.ok(at(arrival.delay+30).opacity>0);
  const landing=at(arrival.delay+430);
  assert.equal(landing.opacity,1);assert.equal(landing.sx,1);assert.equal(landing.sy,1);assert.equal(landing.x,0);assert.equal(landing.y,0);
 }
});

test('welcome wave preserves the actively unwrapping gift at full size',()=>{
 const r={...round(),startedAt:1000},event={...flight(3,3,3,3),cell:'2:2'};
 const motion=varietyBoardMotion(r,event,1050);
 assert.equal(motion.active,true);assert.equal(motion.intro.selected,'2:2');
 assert.deepEqual(varietyBoardCell(2,2,3,3,motion),resting(2,2,3,3));
 const waiting=varietyBoardCell(2,1,3,3,motion);assert.equal(waiting.opacity,0);assert.ok(waiting.sx<1);
 const ended=varietyBoardMotion(r,null,1000+VARIETY_INTRO_CONTACTS.end);
 assert.equal(ended.intro,null);assert.equal(ended.active,false);
 for(let row=0;row<3;row++)for(let col=0;col<3;col++)assert.deepEqual(varietyBoardCell(row,col,3,3,ended),resting(row,col,3,3));
 assert.deepEqual(VARIETY_INTRO_CONTACTS,{first:126,last:358,end:620});
});

test('reduced motion is a quiet committed reveal with no premature growth',()=>{
 const event=flight(3,3,5,5),r={...round(5,5),startedAt:revealAt-200};
 const before=varietyBoardMotion(r,event,revealAt-1,{reduced:true});assert.equal(before.rows,3);assert.equal(before.cols,3);assert.equal(before.active,false);
 for(const age of [0,160,400,1000]){
  const motion=varietyBoardMotion(r,event,revealAt+age,{reduced:true});assert.equal(motion.intro,null);assert.equal(motion.expansion,null);assert.equal(motion.active,false);
  for(let row=0;row<5;row++)for(let col=0;col<5;col++)assert.deepEqual(varietyBoardCell(row,col,5,5,motion),resting(row,col,5,5));
 }
});

test('reloaded snapshots resume the same absolute time without mutation or a restart',()=>{
 const r=round(5,5),event=flight(3,3,5,5),input=JSON.stringify({r,event});
 const motion=varietyBoardMotion(r,event,revealAt+380);
 for(let i=0;i<8;i++){
  const restored=JSON.parse(input),same=varietyBoardMotion(restored.r,restored.event,revealAt+380);
  assert.deepEqual(same,motion);assert.deepEqual(varietyBoardCell(3,2,5,5,same),varietyBoardCell(3,2,5,5,motion));
 }
 assert.equal(JSON.stringify({r,event}),input);
 const later=varietyBoardMotion(r,event,revealAt+700);assert.equal(later.expansion.age,700);
 assert.deepEqual(varietyExpansionContactTimes(event),{first:349,last:629});
 assert.deepEqual(varietyExpansionContactTimes(flight(3,3,4,3)),{first:349,last:469});
});


test('a sixth edge is opt-in and leaves the original five-cell defaults unchanged',()=>{
 const r=round(6,6),event=flight(5,5,6,6);
 const priorDefault=varietyBoardMotion(r,event,revealAt-1);
 assert.equal(priorDefault.rows,5);assert.equal(priorDefault.cols,5);
 const afterDefault=varietyBoardMotion(r,event,revealAt);
 assert.equal(afterDefault.rows,5);assert.equal(afterDefault.cols,5);assert.equal(afterDefault.expansion,null);
 assert.equal(varietyExpansionContactTimes(event),null);
 const optional=varietyBoardMotion(r,event,revealAt,{maxDimension:6});
 assert.equal(optional.rows,6);assert.equal(optional.cols,6);assert.equal(optional.expansion.arrivals.length,11);
 assert.deepEqual(varietyExpansionContactTimes(event,{maxDimension:6}),{first:349,last:629});
 assert.equal(varietyBoardMotion(r,event,revealAt,{maxDimension:7}).expansion,null);
});

test('five-to-six edge growth stays continuous, bounded and fully settled within its hold',()=>{
 const options={maxDimension:6};
 for(const [fromRows,fromCols,rows,cols]of [[5,5,6,5],[5,5,5,6],[5,5,6,6],[5,6,6,6],[6,5,6,6]]){
  const r=round(rows,cols),event=flight(fromRows,fromCols,rows,cols),saved=JSON.stringify({r,event});
  const before=varietyBoardMotion(r,event,revealAt-1,options),start=varietyBoardMotion(r,event,revealAt,options);
  for(let row=0;row<fromRows;row++)for(let col=0;col<fromCols;col++){
   const a=varietyBoardCell(row,col,rows,cols,before),b=varietyBoardCell(row,col,rows,cols,start);
   for(const key of ['left','top','width','height','sx','sy','x','y','opacity'])close(a[key],b[key]);
  }
  for(let age=0;age<=1000;age+=10){
   const motion=varietyBoardMotion(r,event,revealAt+age,options);
   const restored=JSON.parse(saved);
   assert.deepEqual(varietyBoardMotion(restored.r,restored.event,revealAt+age,options),motion);
   for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const p=varietyBoardCell(row,col,rows,cols,motion),scale=315/420;
    assert.ok(p.opacity>=0&&p.opacity<=1);assert.ok(p.sx>=.7&&p.sx<=1.036);assert.ok(p.sy>=.66&&p.sy<=1.066);
    const left=(12+p.left+p.x+p.width*.5*(1-p.sx))*scale,top=(16+p.top+p.y+p.height*.7*(1-p.sy))*scale;
    assert.ok(left>=0&&left+p.width*p.sx*scale<=315);
    assert.ok(top>=0&&top+p.height*p.sy*scale<(460-12-91)*scale);
   }
  }
  const ended=varietyBoardMotion(r,event,revealAt+1000,options);
  assert.equal(ended.active,false);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++)assert.deepEqual(varietyBoardCell(row,col,rows,cols,ended),resting(row,col,rows,cols));
  const reduced=varietyBoardMotion(r,event,revealAt,{...options,reduced:true});
  assert.equal(reduced.rows,rows);assert.equal(reduced.cols,cols);assert.equal(reduced.expansion,null);
 }
});
