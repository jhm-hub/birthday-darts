import test from 'node:test';
import assert from 'node:assert/strict';
import {choicesPilePresentation,CHOICES_DEAL_MS} from '../src/gift-choices-view.js';
import {varietyBoardCell} from '../src/gift-variety-board-motion.js';

function fixture({rows=4,cols=3}={}){
 const before={id:'round',pileId:'pile-a',pileIndex:0,rows:3,cols:3,startedAt:0,completedAt:null,
  opened:[],cashCents:0,multiplier:1,nextCashMultiplier:1,remaining:3,chainQueue:[],chainRemaining:0};
 const shot={id:'shot',pileId:'pile-a',pileIdAfter:'pile-b',cell:'2:1',rowsBefore:3,colsBefore:3,rowsAfter:rows,colsAfter:cols,
  startAt:1000,revealAt:2300,finishAt:3800,beforeRound:before,prize:{kind:'row',value:1}};
 const round={...before,pileId:'pile-b',pileIndex:1,rows,cols,opened:[shot],cashCents:100,remaining:3};
 return {before,shot,round,deal:{at:shot.finishAt,previousRound:before,previousFlight:shot}};
}

test('the chosen pile stays intact for the entire flight, even after engine advancement',()=>{
 const {round,shot}=fixture({rows:5,cols:5});
 for(const time of [1000,2299,2300,3000,3799]){
  const pile=choicesPilePresentation(round,shot,null,time);
  assert.equal(pile.id,'pile-a');assert.equal(pile.rows,3);assert.equal(pile.cols,3);
  assert.equal(pile.old,true);assert.equal(pile.dealing,false);assert.equal(pile.shot.id,shot.id);
  assert.equal(pile.layout.expansion,null);
  assert.equal(pile.layout.unrevealed,time<shot.revealAt);
 }
});

test('an expired flight holds the old pile until the app explicitly starts the deal',()=>{
 const {round,shot}=fixture();
 for(const time of [shot.finishAt,shot.finishAt+16,shot.finishAt+39,shot.finishAt+100]){
  const pile=choicesPilePresentation(round,shot,null,time);
  assert.equal(pile.id,'pile-a');assert.equal(pile.rows,3);assert.equal(pile.old,true);assert.equal(pile.shot.id,'shot');
 }
});

test('the deal visibly clears, changes pile identity once, then settles by its advertised duration',()=>{
 assert.equal(CHOICES_DEAL_MS,650);
 const {round,deal}=fixture({rows:5,cols:5});
 let opacity=1;
 for(let age=0;age<160;age++){
  const pile=choicesPilePresentation(round,null,deal,deal.at+age);
  assert.equal(pile.id,'pile-a');assert.equal(pile.dealing,true);assert.equal(pile.shot.id,'shot');
  assert.ok(pile.opacity<=opacity);opacity=pile.opacity;
  if(age>=140)assert.equal(pile.opacity,0);
 }
 for(const age of [160,200,400,649]){
  const pile=choicesPilePresentation(round,null,deal,deal.at+age);
  assert.equal(pile.id,'pile-b');assert.equal(pile.rows,5);assert.equal(pile.cols,5);
  assert.equal(pile.old,false);assert.equal(pile.dealing,true);assert.equal(pile.shot,null);
  assert.ok(pile.layout.intro);
 }
 const first=choicesPilePresentation(round,null,deal,deal.at+160);
 assert.equal(varietyBoardCell(0,0,5,5,first.layout).opacity,0);
 const settled=choicesPilePresentation(round,null,deal,deal.at+CHOICES_DEAL_MS);
 assert.equal(settled.id,'pile-b');assert.equal(settled.dealing,false);assert.equal(settled.layout.intro,null);
 for(let row=0;row<5;row++)for(let col=0;col<5;col++){
  const p=varietyBoardCell(row,col,5,5,settled.layout);
  assert.equal(p.opacity,1);assert.equal(p.sx,1);assert.equal(p.sy,1);assert.equal(p.x,0);assert.equal(p.y,0);
  assert.equal(p.width,396/5);assert.equal(p.height,326/5);
 }
});

test('global history never opens matching coordinates in a fresh pile',()=>{
 const {round,deal}=fixture();
 round.opened.unshift({id:'older',cell:'2:1',pileId:'older-pile',startAt:0,revealAt:500,finishAt:900,prize:{kind:'coal'}});
 for(const age of [160,400,650,3000]){
  const pile=choicesPilePresentation(round,null,deal,deal.at+age);
  assert.equal(pile.id,'pile-b');assert.equal(pile.shot,null);
 }
 const idle=choicesPilePresentation(round,null,null,10000);
 assert.equal(idle.shot,null);assert.equal(idle.layout.intro,null);
});

test('a completed round retains its last chosen pile using public history alone',()=>{
 const {round,shot}=fixture({rows:5,cols:5});
 const publicShot={...shot};delete publicShot.beforeRound;
 const completed={...round,completedAt:shot.startAt,opened:[publicShot]};
 for(const time of [3800,7000,40000]){
  const pile=choicesPilePresentation(completed,null,null,time);
  assert.equal(pile.id,'pile-a');assert.equal(pile.rows,3);assert.equal(pile.cols,3);
  assert.equal(pile.old,true);assert.equal(pile.dealing,false);assert.equal(pile.shot.id,'shot');assert.equal(pile.layout.intro,null);
 }
});

test('reduced motion and reset leave no outgoing transform or intro',()=>{
 const {round,deal}=fixture();
 for(const age of [0,90,140,160,300,650]){
  const pile=choicesPilePresentation(round,null,deal,deal.at+age,{reduced:true});
  assert.equal(pile.opacity,1);assert.equal(pile.y,0);assert.equal(pile.layout.intro,null);
  assert.equal(pile.id,age<160?'pile-a':'pile-b');
 }
 const idle=choicesPilePresentation(null,null,null,5000);
 assert.equal(idle.id,'');assert.equal(idle.shot,null);assert.equal(idle.dealing,false);assert.equal(idle.layout.intro,null);
});

test('restored deal snapshots resume the same pose without reading private assignments',()=>{
 const {round,deal,shot}=fixture();
 const saved=JSON.stringify({round,deal});
 for(const age of [0,70,159,160,350,649,650]){
  const restored=JSON.parse(saved);
  assert.deepEqual(choicesPilePresentation(restored.round,null,restored.deal,deal.at+age),choicesPilePresentation(round,null,deal,deal.at+age));
 }
 const guarded={...round};Object.defineProperty(guarded,'assignments',{get(){throw Error('Read private assignments');}});
 assert.equal(choicesPilePresentation(guarded,shot,null,2500).id,'pile-a');
 assert.equal(choicesPilePresentation(guarded,null,deal,4100).id,'pile-b');
 assert.equal(JSON.stringify({round,deal}),saved);
});

test('a selected gift stays full size if the first click overlaps the welcome wave',()=>{
 const {before,shot,round}=fixture();
 const first={...shot,startAt:20,revealAt:1120,finishAt:2300,beforeRound:before};
 const pile=choicesPilePresentation(round,first,null,90);
 assert.ok(pile.layout.intro);assert.equal(pile.layout.intro.selected,first.cell);
 const [row,col]=first.cell.split(':').map(Number),cell=varietyBoardCell(row,col,pile.rows,pile.cols,pile.layout);
 assert.equal(cell.sx,1);assert.equal(cell.sy,1);assert.equal(cell.opacity,1);assert.equal(cell.y,0);
});
