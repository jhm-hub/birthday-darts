import test from 'node:test';
import assert from 'node:assert/strict';
import {CHOICE_RANGES,startChoiceRound,availableChoiceCells,openChoice,validateChoiceRound,publicChoiceRound,replayChoiceRound,choiceCompletionCertificate} from '../src/gift-choice-game.js';

const copy=value=>JSON.parse(JSON.stringify(value));
const initialState=r=>({cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier,
 remaining:r.remaining,depth:r.opened.length,bonusSeen:r.bonusSeen,coalCount:r.coalCount,lastKind:r.opened.at(-1)?.prize.kind??''});
const money=s=>s.cashCents*s.multiplier;

// Independent accounting, deliberately not the engine's transition function.
function account(s,p){
 assert.ok(s.remaining>0);
 const n={...s,depth:s.depth+1,remaining:s.remaining-1,lastKind:p.kind,coalCount:s.coalCount??0};
 if(p.kind==='cash'){
  assert.ok(Number.isSafeInteger(p.baseCents)&&p.baseCents>=100&&p.baseCents<=2500&&p.baseCents%100===0);
  const paid=p.baseCents*s.nextCashMultiplier;
  assert.equal(p.awardedCents,paid);assert.equal(p.value,paid/100);
  n.cashCents+=paid;n.nextCashMultiplier=1;
 }else if(p.kind==='multiply'){
  assert.ok(s.cashCents>0,'a multiplier must visibly affect an existing bank');assert.ok([2,4,6].includes(p.value));n.multiplier*=p.value;
 }else if(p.kind==='double'){
  assert.equal(s.nextCashMultiplier,1);assert.equal(p.value,2);n.nextCashMultiplier=2;
 }else if(p.kind==='coal'){
  assert.equal(p.value,0);assert.notEqual(s.lastKind,'coal');assert.ok(n.coalCount<2);n.coalCount++;
 }
 else assert.ok(['chain','extra','row','column'].includes(p.kind));
 if(['chain','extra','row','column'].includes(p.kind)){
  const granted=p.kind==='chain'?2:['row','column'].includes(p.kind)?1:p.value;
  assert.ok(Number.isSafeInteger(granted)&&granted>=1&&granted<=3);assert.equal(p.granted,granted);n.remaining+=granted;
 }
 if(!['cash','coal'].includes(p.kind))n.bonusSeen=true;
 assert.ok(Number.isSafeInteger(money(n)));assert.ok(money(n)>=money(s));
 return n;
}
function certify(state,prizes,r,certificate){
 let s={...state};
 for(const p of prizes){s=account(s,p);assert.ok(s.depth<=r.maxReveals);assert.ok(s.remaining<=r.maxReveals-s.depth);assert.ok(money(s)<=r.band.max*100);}
 assert.equal(s.remaining,0);assert.equal(s.nextCashMultiplier,1);assert.equal(s.bonusSeen,true);
 assert.ok(s.depth>=r.minReveals&&s.depth<=r.maxReveals);assert.ok(['cash','multiply'].includes(prizes.at(-1).kind));
 assert.ok(money(s)>=r.band.min*100&&money(s)<=r.band.max*100);assert.equal(money(s),certificate.totalCents);
 return s;
}

test('constructive witness remains feasible after its first cash, including a final pure multiplier',()=>{
 const rules={band:{min:100,max:325},minReveals:6,maxReveals:20};
 let state={cashCents:0,multiplier:1,nextCashMultiplier:1,remaining:2,depth:18,bonusSeen:true};
 const proof=choiceCompletionCertificate(state,rules);assert.ok(proof);
 certify(state,proof.steps,rules,proof);
 for(const prize of proof.steps){
  state=account(state,prize);
  if(state.remaining)assert.ok(choiceCompletionCertificate(state,rules),'a certified nonterminal witness prefix must still admit its remaining suffix');
 }
});

const priority=(p,mode)=>mode==='grants'?(p.granted??0)*100+(p.kind==='chain'?20:0):
 mode==='boosts'?(p.kind==='multiply'?p.value*100:p.kind==='double'?90:p.kind==='cash'?p.baseCents/100:0):
 p.kind==='coal'?100:p.kind==='double'?90:p.kind==='cash'?50-p.baseCents/100:0;

test('adversarial choices preserve every offered certificate, fixed rewards, bank and finite Chain accounting',()=>{
 let rounds=0,choices=0,chains=0,doubles=0,boosts=0;
 for(const range of CHOICE_RANGES)for(let seed=0;seed<6;seed++)for(const mode of ['small','grants','boosts','edges']){
  const r=startChoiceRound({rangeId:range.id,seed:'independent-audit-'+seed,now:1000});
  while(r.completedAt===null){
   assert.ok(r.opened.length<r.maxReveals&&r.maxReveals<=25);assert.ok(r.chainRemaining<=r.remaining);
   const cells=availableChoiceCells(r);assert.ok(cells.length>0);
   const sealed=copy(r.assignments),before=initialState(r),beforeChain=r.chainRemaining;
   for(const a of Object.values(sealed))certify(before,[a.prize,...a.certificate.steps],r,a.certificate);
   const cell=r.chainQueue[0]??(mode==='edges'?cells[r.opened.length%2?cells.length-1:0]:
    [...cells].sort((a,b)=>priority(sealed[b].prize,mode)-priority(sealed[a].prize,mode)||a.localeCompare(b))[0]);
   const expected=account(before,sealed[cell].prize),shot=openChoice(r,cell,1001+r.opened.length);
   assert.deepEqual(shot.prize,sealed[cell].prize);assert.equal(shot.choiceToken,sealed[cell].token);
   for(const key of ['cashCents','multiplier','nextCashMultiplier','remaining','bonusSeen'])assert.equal(r[key],expected[key]);
   assert.equal(shot.totalBefore,money(before));assert.equal(shot.totalAfter,money(expected));
   assert.equal(shot.automatic,beforeChain>0);
   assert.equal(r.chainRemaining,beforeChain-Number(shot.automatic)+(shot.prize.kind==='chain'?2:0));
   assert.equal(r.opened.length+r.remaining,r.allocated);assert.ok(r.opened.length+r.remaining<=r.maxReveals);
   assert.ok(r.rows>=3&&r.rows<=5&&r.cols>=3&&r.cols<=5);
   if(r.chainRemaining){assert.equal(r.chainQueue.length,1);assert.ok(availableChoiceCells(r).includes(r.chainQueue[0]));}
   else assert.deepEqual(r.chainQueue,[]);
   chains+=shot.prize.kind==='chain';doubles+=shot.prize.kind==='double';boosts+=shot.prize.kind==='multiply';choices++;
  }
  assert.ok(money(r)>=range.min*100&&money(r)<=range.max*100);assert.equal(r.nextCashMultiplier,1);assert.equal(r.chainRemaining,0);
  assert.equal(validateChoiceRound(r),money(r));rounds++;
 }
 assert.equal(rounds,120);assert.ok(choices>500);assert.ok(chains>0&&doubles>0&&boosts>0);
});

test('same seeded pile has committed distinct outcomes and replay does not change them',()=>{
 const r=startChoiceRound({rangeId:'range2',seed:'counterfactual-audit',now:100});
 const entries=Object.entries(r.assignments),first=entries[0],different=entries.find(([,a])=>JSON.stringify(a.prize)!==JSON.stringify(first[1].prize));
 assert.ok(different,'genuine alternatives must exist before the first choice');
 const a=copy(r),b=copy(r),sa=openChoice(a,first[0],101),sb=openChoice(b,different[0],101);
 assert.notDeepEqual(sa.prize,sb.prize);assert.deepEqual(sa.prize,first[1].prize);assert.deepEqual(sb.prize,different[1].prize);
 assert.notEqual(a.pileId,r.pileId);assert.notEqual(b.pileId,r.pileId);
 const replay=replayChoiceRound(a,{now:500});assert.deepEqual(replay.assignments,r.assignments);
 const again=openChoice(replay,first[0],501);assert.deepEqual(again.prize,sa.prize);assert.deepEqual(replay.assignments,a.assignments);
});

test('public snapshots contain no unopened rewards, certificates, seeds or choice tokens',()=>{
 const r=startChoiceRound({rangeId:'range4',seed:'private-audit-seed',now:100});
 openChoice(r,availableChoiceCells(r)[0],101);
 const publicState=publicChoiceRound(r),json=JSON.stringify(publicState);
 for(const key of ['seed','band','assignments','certificate','choiceToken','pileBefore','route'])assert.ok(!json.includes('"'+key+'"'),key);
 assert.ok(!json.includes(r.seed));assert.equal(publicState.opened.length,r.opened.length);
 // The outcome generator starts from this FNV state. Publishing the state in
 // a cosmetic ID would reveal the sealed menu even when `seed` is removed.
 const hash=text=>{let n=2166136261;for(const c of text)n=Math.imul(n^c.codePointAt(0),16777619);return (n>>>0).toString(16);};
 for(const suffix of ['|','|'+r.route.join('|'),'|colors'])assert.ok(!json.includes(hash(r.seed+suffix)),'public cosmetic IDs must not expose private RNG state');
 publicState.opened[0].prize.value=-1;assert.notEqual(r.opened[0].prize.value,-1);
 assert.equal(publicChoiceRound(null),null);
});

test('changing a sealed reward, proof, bank or replay route is rejected before an opening mutates it',()=>{
 const initial=startChoiceRound({rangeId:'range3',seed:'tamper-audit',now:100});
 const cell=availableChoiceCells(initial)[0];
 for(const alter of [
  r=>{r.assignments[cell].prize={kind:'cash',baseCents:2500,value:25,awardedCents:2500};},
  r=>{r.assignments[cell].certificate.totalCents++;},
  r=>{r.cashCents++;},
  r=>{r.band.max++;},
  r=>{r.route.push('0:0');},
 ]){
  const r=copy(initial);alter(r);const changed=copy(r);
  assert.throws(()=>openChoice(r,cell,101));assert.deepEqual(r,changed);
 }
});
