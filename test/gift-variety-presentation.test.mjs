import test from 'node:test';
import assert from 'node:assert/strict';
import {
 VARIETY_REVEAL_MS,VARIETY_MANUAL_PICK_MS,VARIETY_AUTO_PICK_MS,
 VARIETY_CASH_BANK_MS,VARIETY_MULTIPLIER_BANK_MS,
 varietyPresentationShot,varietyTotalFlow,varietyFinalePresentation,
} from '../src/gift-variety-presentation.js';

const cash={id:'cash',cell:'2:1',openedAt:10000,automatic:false,prize:{kind:'cash',value:26,baseCents:1300,awardedCents:2600},
 totalBefore:10200,totalAfter:15400,multiplierBefore:2,multiplierAfter:2,rowsAfter:3,colsAfter:3};
const multiply={...cash,id:'multiply',prize:{kind:'multiply',value:4},totalBefore:15400,totalAfter:61600,multiplierBefore:2,multiplierAfter:8};
const roundFor=shot=>({id:'round',cashCents:shot.totalAfter/shot.multiplierAfter,multiplier:shot.multiplierAfter,
 rows:3,cols:3,opened:[shot],completedAt:null});
const atAge=(shot,age)=>varietyPresentationShot(shot).revealAt+age;
const currentShot=(shot,automatic=shot.automatic)=>({...shot,automatic,startAt:shot.openedAt,
 revealAt:shot.openedAt+VARIETY_REVEAL_MS,finishAt:shot.openedAt+(automatic?VARIETY_AUTO_PICK_MS:VARIETY_MANUAL_PICK_MS)});

test('new openings add a 300 ms opening hold while keeping manual and automatic reading time',()=>{
 assert.equal(VARIETY_REVEAL_MS,1300);assert.equal(VARIETY_MANUAL_PICK_MS,2800);assert.equal(VARIETY_AUTO_PICK_MS,2600);
 assert.equal(VARIETY_MANUAL_PICK_MS-VARIETY_REVEAL_MS,1500);
 assert.equal(VARIETY_AUTO_PICK_MS-VARIETY_REVEAL_MS,1300);
});

test('old manual and automatic shots recover their distinct stable presentation clocks',()=>{
 const manual=varietyPresentationShot(cash),automatic=varietyPresentationShot({...cash,automatic:true});
 assert.equal(manual.startAt,10000);assert.equal(manual.revealAt,11000);assert.equal(manual.finishAt,12500);
 assert.equal(automatic.revealAt,11000);assert.equal(automatic.finishAt,12300);
 assert.equal(varietyPresentationShot({...cash,startAt:0,openedAt:50}).startAt,0);
 assert.equal(varietyPresentationShot(null),null);assert.equal(varietyPresentationShot({}),null);
 assert.equal(varietyPresentationShot({openedAt:NaN}),null);
});

test('explicit flight clocks take precedence without mutating the input',()=>{
 const flight={...cash,startAt:200,revealAt:1300,finishAt:2900},saved=structuredClone(flight);
 const shown=varietyPresentationShot(flight);
 assert.notEqual(shown,flight);assert.deepEqual(shown,flight);assert.deepEqual(flight,saved);
});

test('cash and multiplier show only exact known totals, changing at their own bank contact',()=>{
 assert.equal(VARIETY_CASH_BANK_MS,620);assert.equal(VARIETY_MULTIPLIER_BANK_MS,720);
 for(const shot of [cash,multiply,currentShot(cash),currentShot(cash,true),currentShot(multiply),currentShot(multiply,true)]){
  const land=shot.prize.kind==='cash'?620:720;
  const round=roundFor(shot),saved=structuredClone(round);let prior=shot.totalBefore;
  for(let age=-1300;age<=1200;age++){
   const flow=varietyTotalFlow(round,shot,atAge(shot,age));
   assert.equal(flow.total,age<land?shot.totalBefore:shot.totalAfter);
   assert.equal(flow.multiplier,age<land?shot.multiplierBefore:shot.multiplierAfter);
   assert.ok(Number.isSafeInteger(flow.total));assert.ok(flow.total>=prior);prior=flow.total;
   assert.equal(flow.fitTotal,age<0?shot.totalBefore:shot.totalAfter);
   if(age<0){assert.equal(flow.pending,false);assert.equal(flow.active,false);assert.deepEqual(flow.tokens,[]);}
  }
  assert.deepEqual(round,saved);
 }
});

test('collection tokens stay in the original footer coordinates and settle at zero motion',()=>{
 for(const [shot,land]of [[cash,620],[multiply,720]]){
  const round=roundFor(shot);let maxTokens=0;
  for(let age=0;age<=land+180;age+=5){
   const flow=varietyTotalFlow(round,shot,atAge(shot,age));maxTokens=Math.max(maxTokens,flow.tokens.length);
   for(const token of flow.tokens){
    assert.ok(token.x>=60&&token.x<=326);assert.ok(token.y>=5&&token.y<=18);
    assert.ok(token.opacity>=0&&token.opacity<=1);assert.equal(token.trail.length,2);
    for(const trail of token.trail){assert.ok(trail.x>=60&&trail.x<=326);assert.ok(trail.opacity>=0&&trail.opacity<=1);}
   }
  }
  assert.equal(maxTokens,shot.prize.kind==='cash'?2:1);
  const impact=varietyTotalFlow(round,shot,atAge(shot,land));assert.equal(impact.impact,1);assert.equal(impact.pending,false);
  const settled=varietyTotalFlow(round,shot,atAge(shot,land+180));
  assert.equal(settled.active,false);assert.equal(settled.impact,0);assert.equal(settled.spark,0);assert.deepEqual(settled.tokens,[]);
 }
});

test('coal, charge and opening bonuses never move the bank or replay cash effects',()=>{
 for(const kind of ['coal','double','chain','extra','row','column']){
  const shot={...cash,prize:{kind},totalAfter:cash.totalBefore};
  for(const age of [-1,0,300,620,900,5000]){
   const flow=varietyTotalFlow(roundFor(shot),shot,atAge(shot,age));
   assert.equal(flow.total,cash.totalBefore);assert.equal(flow.multiplier,2);assert.equal(flow.pending,false);
   assert.equal(flow.active,false);assert.equal(flow.impact,0);assert.equal(flow.spark,0);assert.deepEqual(flow.tokens,[]);
  }
 }
});

test('reduced motion preserves the same collection clock with no visual travel or flashes',()=>{
 for(const shot of [cash,multiply,currentShot(cash),currentShot(multiply,true)])for(const age of [-301,-1,0,300,619,620,719,720,950]){
  const round=roundFor(shot),normal=varietyTotalFlow(round,shot,atAge(shot,age)),quiet=varietyTotalFlow(round,shot,atAge(shot,age),{reduced:true});
  for(const key of ['total','multiplier','pending','fitTotal'])assert.equal(quiet[key],normal[key]);
  assert.equal(quiet.impact,0);assert.equal(quiet.spark,0);assert.deepEqual(quiet.tokens,[]);
 }
});

test('restored shots and active flights join the same collection beat without awarding twice',()=>{
 for(const shot of [multiply,currentShot(multiply),currentShot(multiply,true)]){
  const round=roundFor(shot),flight=varietyPresentationShot(shot);
  for(const age of [-301,-1,0,500,720,900,5000]){
   const time=atAge(shot,age);
   assert.deepEqual(varietyTotalFlow(round,flight,time),varietyTotalFlow(structuredClone(round),null,time));
  }
  assert.equal(varietyTotalFlow(round,null,atAge(shot,5000)).total,61600);
 }
 assert.deepEqual(varietyTotalFlow(null,null,0),{total:0,multiplier:1,fitTotal:0,before:0,after:0,kind:'',pending:false,active:false,impact:0,spark:0,tokens:[]});
});

test('finale waits for the actual last manual or chain opening to finish, then persists',()=>{
 for(const automatic of [false,true])for(const explicit of [false,true]){
  const last=explicit?currentShot(cash,automatic):{...cash,automatic},round={...roundFor(last),completedAt:last.openedAt},finish=last.finishAt??last.openedAt+(automatic?2300:2500);
  assert.equal(varietyFinalePresentation(round,null,finish-1).visible,false);
  const start=varietyFinalePresentation(round,null,finish);assert.equal(start.at,finish);assert.equal(start.age,0);assert.equal(start.visible,true);
  const held=varietyFinalePresentation(round,null,finish+100000);
  assert.equal(held.visible,true);assert.equal(held.active,false);assert.equal(held.contentOpacity,1);assert.equal(held.contentY,0);
  assert.equal(held.crestY,0);assert.equal(held.crestScale,1);assert.ok(Math.abs(held.boardOpacity-.11)<1e-12);assert.deepEqual(held.glints,[]);
 }
 assert.equal(varietyFinalePresentation(roundFor(cash),cash,20000).visible,false);
});

test('new hold conceals collection and finale while old saved rounds keep their earlier beats',()=>{
 for(const automatic of [false,true])for(const source of [cash,multiply]){
  const old={...source,automatic},next=currentShot(source,automatic),legacyRound=roundFor(old),newRound=roundFor(next);
  for(let offset=1000;offset<1300;offset++){
   const time=source.openedAt+offset,legacy=varietyTotalFlow(legacyRound,null,time),current=varietyTotalFlow(newRound,null,time);
   assert.equal(current.total,source.totalBefore);assert.equal(current.multiplier,source.multiplierBefore);
   assert.equal(current.fitTotal,source.totalBefore);assert.equal(current.pending,false);assert.equal(current.active,false);assert.deepEqual(current.tokens,[]);
   assert.equal(legacy.pending,true);
  }
  legacyRound.completedAt=old.openedAt;newRound.completedAt=next.openedAt;
  const oldFinish=old.openedAt+(automatic?2300:2500);
  assert.equal(varietyFinalePresentation(legacyRound,null,oldFinish).visible,true);
  assert.equal(varietyFinalePresentation(newRound,null,oldFinish).visible,false);
  assert.equal(varietyFinalePresentation(newRound,null,oldFinish+299).visible,false);
  assert.equal(varietyFinalePresentation(newRound,null,oldFinish+300).visible,true);
 }
});

test('saved explicit current and legacy flight clocks survive completion and reload unchanged',()=>{
 for(const automatic of [false,true])for(const explicit of [false,true]){
  const source={...cash,automatic},flight=explicit?currentShot(source):varietyPresentationShot(source);
  // The app copies an active flight's exact clocks into its saved opened shot.
  const savedShot={...source,startAt:flight.startAt,revealAt:flight.revealAt,finishAt:flight.finishAt};
  const round={...roundFor(savedShot),completedAt:source.openedAt},saved=structuredClone(round);
  for(const offset of [-280,-1,0,180,2800,100000]){
   const time=flight.finishAt+offset;
   assert.deepEqual(varietyFinalePresentation(round,flight,time),varietyFinalePresentation(JSON.parse(JSON.stringify(round)),null,time));
  }
  assert.deepEqual(round,saved);
 }
});

test('finale fade is continuous, bounded and clock-stable through the reveal',()=>{
 const round={...roundFor(cash),completedAt:cash.openedAt},flight=varietyPresentationShot(cash),at=flight.finishAt;
 let previous=1;
 for(let age=-300;age<=2800;age++){
  const shown=varietyFinalePresentation(round,flight,at+age);
  assert.ok(shown.boardOpacity>=.11-1e-12&&shown.boardOpacity<=1);assert.ok(shown.boardOpacity<=previous);previous=shown.boardOpacity;
  assert.ok(shown.contentOpacity>=0&&shown.contentOpacity<=1);assert.ok(shown.contentY>=0&&shown.contentY<=8);
  if(age<0)assert.equal(shown.contentOpacity,0);
 }
 for(const age of [-180,0,180,220,520,2800]){
  const left=varietyFinalePresentation(round,flight,at+age-.001),right=varietyFinalePresentation(round,flight,at+age+.001);
  for(const key of ['boardOpacity','contentOpacity','contentY','crestY','crestScale'])assert.ok(Math.abs(left[key]-right[key])<.001,key);
  assert.deepEqual(varietyFinalePresentation(round,flight,at+age),varietyFinalePresentation(structuredClone(round),null,at+age));
 }
});

test('up to three finish glints originate at the actual final cell and stay inside the footprint',()=>{
 let maximum=0;
 for(const [rows,cols]of [[3,3],[4,5],[5,5]]){
  const last={...cash,cell:`${rows-1}:${cols-1}`,rowsAfter:rows,colsAfter:cols},round={...roundFor(last),rows,cols,completedAt:last.openedAt},at=last.openedAt+2500;
  for(let age=-280;age<=1;age++){
   const {glints}=varietyFinalePresentation(round,null,at+age);maximum=Math.max(maximum,glints.length);
   assert.ok(glints.length<=3);
   for(const p of glints){assert.ok(p.x>=0&&p.x<=420);assert.ok(p.y>=0&&p.y<=460);assert.ok(p.opacity>=0&&p.opacity<=1);}
   if(age>=0)assert.deepEqual(glints,[]);
  }
  const first=varietyFinalePresentation(round,null,at-279.999).glints[0];
  assert.ok(Math.abs(first.x-(12+(cols-.5)*396/cols))<.001);
  assert.ok(Math.abs(first.y-(16+(rows-.54)*326/rows))<.001);
 }
 assert.equal(maximum,3);
});

test('reduced-motion finale changes quietly at finish and stale flights cannot replace its clock',()=>{
 const round={...roundFor(cash),completedAt:cash.openedAt},at=cash.openedAt+2500,saved=structuredClone(round);
 for(const age of [-200,-1,0,100,3000]){
  const state=varietyFinalePresentation(round,{...cash,id:'stale',finishAt:500000},at+age,{reduced:true});
  assert.equal(state.at,at);assert.equal(state.visible,age>=0);assert.equal(state.active,false);
  assert.equal(state.boardOpacity,age>=0?.11:1);assert.equal(state.contentOpacity,age>=0?1:0);
  assert.equal(state.contentY,0);assert.equal(state.crestY,0);assert.equal(state.crestScale,1);assert.deepEqual(state.glints,[]);
 }
 assert.deepEqual(round,saved);
});
