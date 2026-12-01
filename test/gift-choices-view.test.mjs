import test from 'node:test';
import assert from 'node:assert/strict';
import {choicesBoardPresentation,choicesEncoreAt,choicesBonusLabel,choicesGiftArt,choicesReward,choicesContinuationCopy} from '../src/gift-choices-view.js';
import {varietyBoardCell,VARIETY_BOARD_EXPANSION_MS} from '../src/gift-variety-board-motion.js';
import {varietyBonusMotion} from '../src/gift-variety-bonus-motion.js';
import {varietySuspenseMotion,varietyPayoffMotion} from '../src/gift-variety-reveal-motion.js';
import {varietyTotalFlow,varietyFinalePresentation} from '../src/gift-variety-presentation.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
function fixture({rows=4,cols=3,encore=false,capacity=false,kind='row'}={}){
 const old={id:'old',cell:'0:0',startAt:0,revealAt:100,finishAt:500,rowsBefore:3,colsBefore:3,rowsAfter:3,colsAfter:3,prize:{kind:'cash',baseCents:100,awardedCents:100}};
 const before={id:'round',pileId:'stable-board',colorSeed:'wrapping',rows:3,cols:3,startedAt:-1000,completedAt:null,
  opened:[old],cashCents:100,multiplier:1,nextCashMultiplier:1,remaining:encore?1:3,chainQueue:[],chainRemaining:0,finalCell:'2:2',finalPending:false};
 const shot={id:'shot',cell:'2:1',rowsBefore:3,colsBefore:3,rowsAfter:rows,colsAfter:cols,
  startAt:1000,revealAt:2300,finishAt:3740,beforeRound:before,prize:{kind,value:1,baseCents:500,awardedCents:500},
  remainingBefore:before.remaining,remainingAfter:encore?3:2,nextCashMultiplierBefore:1,nextCashMultiplierAfter:1,
  cashCentsBefore:100,cashCentsAfter:600,totalBefore:100,totalAfter:600,multiplierBefore:1,multiplierAfter:1,
  chainQueueBefore:[],chainQueueAfter:[],chainRemainingBefore:0,chainRemainingAfter:0,encoreGranted:encore?3:0,
  growthReason:encore?'encore':capacity?'capacity':kind};
 if(encore||capacity){shot.encoreAt=3480;shot.finishAt=shot.encoreAt+1000;}
 const round={...before,rows,cols,opened:[old,shot],cashCents:600,remaining:shot.remainingAfter};
 return {before,shot,round,old};
}
const sample=(fixture,time,options)=>choicesBoardPresentation(fixture.round,fixture.shot,time,options);
const pose=(presentation,row,col)=>varietyBoardCell(row,col,presentation.rows,presentation.cols,presentation.layout);

test('one board identity and all opened gifts survive each pick and flight completion',()=>{
 const f=fixture({rows:3});
 for(const time of [1000,2299,2300,3500,3740,9000]){
  const view=sample(f,time);
  assert.equal(view.identity,'round');assert.equal(view.rows,3);assert.equal(view.cols,3);
  assert.equal(view.opened.get('0:0').id,'old');
  assert.equal(view.opened.has('2:1'),time>=2300);
  assert.equal(view.layout.intro,null);assert.equal(view.layout.expansion,null);
  assert.equal(pose(view,1,1).opacity,1);
 }
 const next={...f.shot,id:'next',cell:'1:1',startAt:5000,revealAt:6100,finishAt:7300,rowsBefore:3,rowsAfter:3};
 const round={...f.round,opened:[...f.round.opened,next]};
 const view=choicesBoardPresentation(round,next,5600);
 assert.deepEqual([...view.opened.keys()],['0:0','2:1']);assert.equal(view.identity,'round');
});

test('ordinary edge growth is concealed before reveal and continuous at its exact beat',()=>{
 const f=fixture({rows:5,cols:5}),prior=sample(f,2299),start=sample(f,2300);
 assert.equal(prior.rows,3);assert.equal(prior.cols,3);assert.equal(prior.remaining,3);
 assert.equal(start.rows,5);assert.equal(start.cols,5);assert.equal(start.remaining,2);
 for(let row=0;row<3;row++)for(let col=0;col<3;col++){
  const a=pose(prior,row,col),b=pose(start,row,col);
  for(const key of ['left','top','width','height','x','y','sx','sy','opacity'])close(a[key],b[key]);
 }
 assert.equal(pose(start,4,4).opacity,0);
 const finished=sample(f,2300+VARIETY_BOARD_EXPANSION_MS);
 assert.equal(finished.layout.expansion,null);
 for(let row=0;row<5;row++)for(let col=0;col<5;col++){
  const p=pose(finished,row,col);assert.equal(p.left,col*396/5);assert.equal(p.top,row*326/5);
  assert.equal(p.opacity,1);assert.equal(p.sx,1);assert.equal(p.sy,1);
 }
});

test('Encore waits for the prize to clear, then grants picks and grows on its committed clock',()=>{
 const f=fixture({rows:5,cols:5,encore:true,kind:'cash'});
 for(const time of [1000,2299,2300,2920,3479]){
  const view=sample(f,time);
  assert.equal(view.rows,3);assert.equal(view.cols,3);assert.equal(view.encore.active,false);
  assert.equal(view.remaining,time<2300?1:0);
 }
 assert.equal(varietyTotalFlow(f.round,f.shot,2919).total,100);
 assert.equal(varietyTotalFlow(f.round,f.shot,2920).total,600);
 const before=sample(f,3479),start=sample(f,3480);
 assert.equal(start.encore.active,true);assert.equal(start.remaining,3);assert.equal(start.rows,5);
 for(const key of ['left','top','width','height'])close(pose(before,2,1)[key],pose(start,2,1)[key]);
 assert.equal(pose(start,4,4).opacity,0);
 const settled=sample(f,f.shot.finishAt);
 assert.equal(settled.encore.active,false);assert.equal(settled.layout.active,false);
 for(let row=0;row<5;row++)for(let col=0;col<5;col++){
  const p=pose(settled,row,col);assert.equal(p.opacity,1);assert.equal(p.sx,1);assert.equal(p.sy,1);assert.equal(p.spark,0);
 }
});

test('Encore without growth adds only real picks; capacity growth never invents a pick grant',()=>{
 const encore=fixture({rows:3,encore:true,kind:'cash'});encore.shot.growthReason='';
 assert.equal(sample(encore,3479).remaining,0);assert.equal(sample(encore,3480).remaining,3);
 assert.equal(sample(encore,3480).layout.expansion,null);assert.equal(sample(encore,3480).encore.active,true);
 const capacity=fixture({capacity:true,kind:'cash'});
 assert.equal(sample(capacity,3479).rows,3);assert.equal(sample(capacity,3480).rows,4);
 assert.equal(sample(capacity,3479).remaining,2);assert.equal(sample(capacity,3480).remaining,2);
 assert.equal(sample(capacity,3480).encore.granted,0);
 const legacy={...encore.shot};delete legacy.encoreAt;
 assert.equal(choicesEncoreAt(legacy),legacy.revealAt+1180);
 assert.equal(choicesEncoreAt(fixture().shot),null);
});

test('saved history alone resumes the exact pose, counters and Encore beat without mutation',()=>{
 const f=fixture({rows:5,cols:5,encore:true,kind:'cash'}),saved=JSON.stringify(f);
 for(const time of [1500,2300,3479,3480,3610,3900,4479,4480,9000]){
  const restored=JSON.parse(saved);
  const live=sample(f,time),reload=choicesBoardPresentation(restored.round,null,time);
  assert.deepEqual(reload,live);
  assert.deepEqual(pose(reload,2,1),pose(live,2,1));
 }
 assert.equal(JSON.stringify(f),saved);
 const historyOnly=JSON.parse(saved);delete historyOnly.round.opened.at(-1).beforeRound;
 const early=choicesBoardPresentation(historyOnly.round,null,2200);
 assert.equal(early.remaining,1);assert.equal(early.rows,3);assert.equal(early.finalPending,false);
});

test('reduced motion preserves reveal boundaries and exact bank values with quiet growth',()=>{
 const f=fixture({rows:5,cols:5,encore:true,kind:'cash'});
 for(const time of [1000,2299,2300,3479,3480,4000,4480]){
  const view=sample(f,time,{reduced:true});
  assert.equal(view.rows,time<3480?3:5);assert.equal(view.layout.active,false);
  assert.equal(view.layout.intro,null);assert.equal(view.layout.expansion,null);
  assert.equal(varietyTotalFlow(f.round,f.shot,time,{reduced:true}).total,varietyTotalFlow(f.round,f.shot,time).total);
 }
 const reset=choicesBoardPresentation(null,f.shot,3400);
 assert.equal(reset.identity,'');assert.equal(reset.active,false);assert.equal(reset.opened.size,0);assert.equal(reset.encore.active,false);
});

test('private assignments and the reserved final amount are never read by board projection',()=>{
 const f=fixture({rows:3});
 for(const object of [f.round,f.before])for(const key of ['assignments','pool','certificate'])Object.defineProperty(object,key,{get(){throw Error('Read hidden '+key);}});
 f.round.finalPending=true;f.shot.finalPendingAfter=true;
 const before=sample(f,2299),revealed=sample(f,2300);
 assert.equal(before.finalCell,'2:2');assert.equal(before.finalPending,false);
 assert.equal(before.opened.has('2:2'),false);assert.equal(revealed.finalPending,true);
 const final={...f.shot,id:'final',cell:'2:2',finalGift:true,automatic:true,chainCount:4,chainIndex:0,
  beforeRound:{...f.before,finalPending:true},startAt:5000,revealAt:5880,finishAt:7060,prize:{kind:'cash',baseCents:1200,awardedCents:1200}};
 const complete={id:f.round.id,startedAt:-1000,rows:3,cols:3,finalCell:'2:2',finalPending:false,completedAt:5000,remaining:0,chainQueue:[],opened:[f.old,f.shot,final]};
 assert.equal(choicesBoardPresentation(complete,final,5879).opened.has('2:2'),false);
 assert.equal(choicesBoardPresentation(complete,final,5880).opened.get('2:2').id,'final');
 assert.equal(choicesBonusLabel(final,{unrevealed:true}),'FINAL GIFT');
 assert.equal(varietyFinalePresentation(complete,final,7059).visible,false);
 assert.equal(varietyFinalePresentation(complete,final,7060).visible,true);
});

test('wrapping is stable by seed and cell, with distinct gold art of the same geometry',()=>{
 const art=choicesGiftArt('wrapping','1:1');
 assert.equal(choicesGiftArt('wrapping','1:1'),art);
 const gold=choicesGiftArt('wrapping','2:2',{final:true});
 assert.equal(choicesGiftArt('another palette','2:2',{final:true}),gold);
 assert.ok(gold.includes('#f4cd78'));assert.ok(gold.includes('candy-bow-frame'));
 assert.equal(gold.match(/viewBox="[^"]+"/)[0],art.match(/viewBox="[^"]+"/)[0]);
 assert.equal(gold.match(/<path/g).length,art.match(/<path/g).length);
 assert.ok(!gold.includes('$'));assert.ok(!gold.includes('1200'));
});

test('Chain targets stay on this board and cascade extension counts appear only after reveal',()=>{
 const f=fixture({rows:4,kind:'chain'});
 Object.assign(f.shot,{automatic:true,chainIndex:2,chainCount:4,chainQueueBefore:['2:1'],chainQueueAfter:['3:0','1:2'],chainRemainingBefore:1,chainRemainingAfter:2});
 Object.assign(f.before,{chainQueue:['2:1'],chainRemaining:1,chainCount:2});
 Object.assign(f.round,{chainQueue:['3:0','1:2'],chainRemaining:2,chainCount:4});
 assert.equal(choicesBonusLabel(f.shot,{unrevealed:true}),'CHAIN · 2 OF 2');
 assert.equal(choicesBonusLabel(f.shot),'CHAIN · 2 OF 4');
 assert.deepEqual(sample(f,2299).queue,['2:1']);assert.deepEqual(sample(f,2300).queue,['3:0','1:2']);
 const view=sample(f,2500),cellPoint=cell=>{const [row,col]=cell.split(':').map(Number),p=pose(view,row,col);return {x:12+p.left+p.width/2+p.x,y:16+p.top+p.height*.46+p.y};};
 const bonus=varietyBonusMotion(f.shot,2500,{rows:view.rows,cols:view.cols,cellPoint});
 assert.deepEqual(bonus.links.map(link=>link.cell),['3:0','1:2']);
 assert.deepEqual(bonus.links[0].to,cellPoint('3:0'));assert.equal(bonus.links[0].opacity,1);
});

test('announcements use actual edge growth and actual granted picks',()=>{
 const capped={prize:{kind:'row',value:1,granted:1},rowsBefore:5,rowsAfter:5,colsBefore:5,colsAfter:5};
 assert.equal(choicesReward(capped).title,'+1 extra pick');assert.equal(choicesReward(capped).small,'pick');
 assert.equal(choicesReward({...capped,rowsBefore:4}).title,'A new row!');
 assert.equal(choicesReward({prize:{kind:'extra',value:3,granted:1}}).cell,'+1');
 const chain=choicesReward({prize:{kind:'chain',value:2,granted:1},chainQueueAfter:['0:1']});
 assert.equal(chain.cell,'+1');assert.equal(chain.detail,'1 bonus present opens for you');
 for(const kind of ['chain','row','column','extra']){
  const copy=choicesReward({...capped,prize:{kind,value:kind==='row'||kind==='column'?1:2,granted:0}});
  assert.equal(copy.cell,'Ready');assert.equal(copy.title,'Every pick is yours');
  assert.equal(copy.detail,'All remaining picks are already yours');assert.ok(!JSON.stringify(copy).includes('+0'));
 }
 const growthOnly=choicesReward({...capped,rowsBefore:4,prize:{kind:'row',value:1,granted:0}});
 assert.equal(growthOnly.cell,'+1');assert.equal(growthOnly.small,'row');assert.equal(growthOnly.detail,'Your remaining picks carry on');
});

test('welcome runs once and an immediate first selection stays at full size',()=>{
 const f=fixture({rows:3});Object.assign(f.before,{startedAt:0,opened:[]});
 Object.assign(f.shot,{startAt:20,revealAt:1120,finishAt:2300});Object.assign(f.round,{startedAt:0,opened:[f.shot]});
 const early=sample(f,90),p=pose(early,2,1);
 assert.ok(early.layout.intro);assert.equal(p.opacity,1);assert.equal(p.sx,1);assert.equal(p.sy,1);assert.equal(p.y,0);
 for(const time of [620,2300,3000])assert.equal(sample(f,time).layout.intro,null);
});


function birthdayFixture(){
 const f=fixture({rows:5,cols:5,kind:'cash'});
 Object.assign(f.before,{rows:5,cols:5,finalCell:'4:4',remaining:1});
 Object.assign(f.shot,{rowsBefore:5,colsBefore:5,rowsAfter:5,colsAfter:5,remainingBefore:1,remainingAfter:1,
  earlyBonusGranted:1,encoreGranted:0,growthReason:'',encoreAt:3480,finishAt:4480});
 Object.assign(f.round,{rows:5,cols:5,finalCell:'4:4',remaining:1});
 return f;
}

test('Birthday Bonus adds its pick only after collection and keeps the selected cash prize',()=>{
 const f=birthdayFixture(),prize=JSON.stringify(f.shot.prize);
 assert.equal(choicesEncoreAt(f.shot),3480);
 for(const time of [1000,2299,2300,2920,3479]){
  const view=sample(f,time);
  assert.equal(view.remaining,time<2300?1:0);
  assert.equal(view.encore.active,false);assert.equal(choicesContinuationCopy(view.encore),null);
  assert.equal(view.rows,5);assert.equal(view.cols,5);assert.equal(view.layout.expansion,null);
 }
 assert.equal(varietyTotalFlow(f.round,f.shot,2919).total,100);
 assert.equal(varietyTotalFlow(f.round,f.shot,2920).total,600);
 for(const time of [3480,3600,4479]){
  const view=sample(f,time),copy=choicesContinuationCopy(view.encore);
  assert.equal(view.remaining,1);assert.equal(view.encore.birthdayGranted,1);assert.equal(view.encore.granted,0);
  assert.equal(copy.label,'BIRTHDAY BONUS');assert.equal(copy.title,'+1 extra pick');
  assert.equal(view.opened.get(f.shot.cell).prize.kind,'cash');assert.equal(view.layout.expansion,null);
 }
 assert.equal(JSON.stringify(f.shot.prize),prize);
 assert.equal(choicesContinuationCopy(sample(f,4480).encore),null);
 const encore=fixture({encore:true});
 assert.equal(choicesContinuationCopy(sample(encore,3480).encore).label,'ENCORE');
});

test('Birthday Bonus reload and reduced motion preserve the same hidden-before and shown-after boundary',()=>{
 const f=birthdayFixture(),saved=JSON.stringify(f);
 for(const reduced of [false,true])for(const time of [2299,2300,3479,3480,3750,4480,7000]){
  const restored=JSON.parse(saved),live=sample(f,time,{reduced});
  const resume=choicesBoardPresentation(restored.round,null,time,{reduced});
  assert.deepEqual(resume,live);
  assert.equal(choicesContinuationCopy(resume.encore)?.label??null,time>=3480&&time<4480?'BIRTHDAY BONUS':null);
 }
 const fallback={...f.shot};delete fallback.encoreAt;
 assert.equal(choicesEncoreAt(fallback),fallback.revealAt+1180);
 assert.equal(JSON.stringify(f),saved);
});

test('fixed 5×5 welcome fits a 315 px overlay and every cell settles within the 620 ms intro',()=>{
 const round={id:'full-board',startedAt:1000,completedAt:null,rows:5,cols:5,opened:[],remaining:3,chainQueue:[],finalCell:'4:4'};
 const scale=315/420,footerTop=(460-12-91)*scale;
 for(let age=0;age<=620;age+=5){
  const view=choicesBoardPresentation(round,null,1000+age);
  assert.equal(view.rows,5);assert.equal(view.cols,5);assert.equal(view.finalCell,'4:4');
  assert.equal(view.layout.expansion,null);
  for(let row=0;row<5;row++)for(let col=0;col<5;col++){
   const p=pose(view,row,col);
   // Match the renderer's 50% 70% transform origin and logical stage inset.
   const left=(12+p.left+p.x+p.width*.5*(1-p.sx))*scale;
   const top=(16+p.top+p.y+p.height*.7*(1-p.sy))*scale;
   const right=left+p.width*p.sx*scale,bottom=top+p.height*p.sy*scale;
   assert.ok(left>=0&&right<=315,`horizontal clipping at ${row}:${col}/${age}`);
   assert.ok(top>=0&&bottom<footerTop,`footer overlap at ${row}:${col}/${age}`);
   if(age>=540){assert.equal(p.opacity,1);assert.equal(p.sx,1);assert.equal(p.sy,1);assert.equal(p.y,0);}
  }
 }
 const ready=choicesBoardPresentation(round,null,1620);
 assert.equal(ready.layout.intro,null);assert.equal(ready.layout.active,false);
 close(pose(ready,4,4).width*scale,59.4);close(pose(ready,4,4).height*scale,48.9);
 const selected={id:'first',cell:'0:4',startAt:1020,revealAt:2120,finishAt:3300,rowsBefore:5,colsBefore:5,rowsAfter:5,colsAfter:5,prize:{kind:'cash',baseCents:500}};
 const opening=choicesBoardPresentation({...round,opened:[selected]},selected,1090);
 assert.equal(pose(opening,0,4).opacity,1);assert.equal(pose(opening,0,4).sx,1);assert.equal(pose(opening,0,4).sy,1);
 const late=choicesBoardPresentation({...round,opened:[selected]},null,4000);
 assert.equal(late.layout.intro,null);assert.equal(late.layout.expansion,null);assert.equal(late.opened.has('0:4'),true);
});


test('Choice Lab accepts a sixth edge while keeping the final gift at 4:4',()=>{
 const f=birthdayFixture();
 Object.assign(f.shot,{earlyBonusGranted:0,encoreAt:undefined,finishAt:3740,growthReason:'row',rowsAfter:6,colsAfter:6,prize:{kind:'row',value:1,granted:1}});
 Object.assign(f.round,{rows:6,cols:6});
 const before=sample(f,2299),reveal=sample(f,2300),settled=sample(f,3300);
 assert.equal(before.rows,5);assert.equal(before.cols,5);
 assert.equal(reveal.rows,6);assert.equal(reveal.cols,6);assert.equal(reveal.finalCell,'4:4');
 assert.equal(pose(reveal,5,5).opacity,0);
 assert.equal(settled.rows,6);assert.equal(settled.cols,6);assert.equal(settled.layout.expansion,null);
 assert.equal(pose(settled,5,5).opacity,1);
 close(pose(settled,5,5).width*315/420,49.5);
 close(pose(settled,5,5).height*315/420,40.75);
 assert.equal(settled.opened.get('0:0').id,'old');assert.equal(settled.opened.get('2:1').id,'shot');
 assert.equal(choicesGiftArt(f.round.colorSeed,'4:4',{final:true}),choicesGiftArt(f.before.colorSeed,'4:4',{final:true}));
});


test('small Choice Lab particles stay inside six-cell boards and clear the prize text lane',()=>{
 for(const [rows,cols]of [[6,5],[5,6],[6,6]]){
  const width=396/cols,height=326/rows,options={rows:Math.min(rows,5),cols:Math.min(cols,5)};
  for(const kind of ['multiply','chain']){
   const shot={startAt:1000,revealAt:2300,finishAt:3740,prize:{kind,value:2}};
   for(let time=1840;time<=3140;time+=3){
    for(const [name,motion]of [['suspense',varietySuspenseMotion],['payoff',varietyPayoffMotion]]){
     for(const p of motion(shot,time,options).glints){
      assert.ok(p.size<=3);
      assert.ok(p.x*width/100-p.size/2>0&&p.x*width/100+p.size/2<width);
      assert.ok(p.y*height/100-p.size/2>0&&p.y*height/100+p.size/2<height);
      if(name==='payoff'){assert.ok(p.x<=24||p.x>=76);assert.ok(p.y<22||p.y>70);}
     }
    }
   }
  }
 }
});
