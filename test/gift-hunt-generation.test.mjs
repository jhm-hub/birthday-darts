import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {HUNT_RANGES,startHuntRound,openHunt,availableHuntCells,validateHuntRound,replayHuntRound,publicHuntRound,upgradeHuntRound,totalHunt} from '../src/gift-hunt-game.js';
import {startHuntRound as startLegacy} from '../src/gift-hunt-legacy.js';
const clone=x=>JSON.parse(JSON.stringify(x));
function fingerprint(r){return createHash('sha256').update(JSON.stringify({range:r.range,seed:r.seed,visualSeed:r.visualSeed,pool:r.pool,proof:r.proof,poolRows:r.poolRows,poolCols:r.poolCols,colorSeed:r.colorSeed,startedAt:r.startedAt,completedAt:r.completedAt,bankCents:r.bankCents,cashCents:r.cashCents,multiplier:r.multiplier,nextCashMultiplier:r.nextCashMultiplier,remaining:r.remaining,allocated:r.allocated,rows:r.rows,cols:r.cols,manualOpened:r.manualOpened,automaticOpened:r.automaticOpened,chainQueue:r.chainQueue,route:r.route,opened:r.opened.map(({id,...s})=>s)})).digest('hex');}

// Captured from the shipped untagged-v2 engine at commit 3dc858c, before tuning.
// UUIDs are omitted; sealed rewards, histories, clocks and accounting are exact.
const V2_SAVES=[
 {
  "name": "initial",
  "rangeId": "range1",
  "seed": "cascade-baseline-initial",
  "visualSeed": "cascade-baseline-art",
  "viewer": "Faith saved",
  "now": 1796090400000,
  "path": [],
  "fingerprint": "2ad9e52fb3e3ae3ba028d7e7bf4be4120159439fc12e04c5f7c3dec4618217c3"
 },
 {
  "name": "active-chain",
  "rangeId": "range4",
  "seed": "no-duds-browser-9",
  "visualSeed": "no-duds-art",
  "viewer": "Faith’s Bonus Hunter",
  "now": 1796090400000,
  "path": [
   {
    "cell": "2:0",
    "at": 1796090401000
   },
   {
    "cell": "2:2",
    "at": 1796090402000
   },
   {
    "cell": "3:0",
    "at": 1796090403000
   },
   {
    "cell": "3:1",
    "at": 1796090404000
   },
   {
    "cell": "4:1",
    "at": 1796090405000
   },
   {
    "cell": "4:2",
    "at": 1796090406000
   },
   {
    "cell": "5:0",
    "at": 1796090407000
   },
   {
    "cell": "4:0",
    "at": 1796090408000
   }
  ],
  "fingerprint": "1ff0a7278d75397133d7fbb51aeebb479e518afccebd30a3278d10104f4b987c"
 },
 {
  "name": "charged",
  "rangeId": "range4",
  "seed": "no-duds-browser-28",
  "visualSeed": "no-duds-art",
  "viewer": "Faith’s Bonus Hunter",
  "now": 1796090400000,
  "path": [
   {
    "cell": "0:2",
    "at": 1796090401000
   },
   {
    "cell": "0:3",
    "at": 1796090402000
   },
   {
    "cell": "1:1",
    "at": 1796090403000
   },
   {
    "cell": "0:1",
    "at": 1796090404000
   }
  ],
  "fingerprint": "c9734d16c845722a34ac7de84d7cb04f701a05b3b8890729c08745a88b93456f"
 },
 {
  "name": "finished",
  "rangeId": "range4",
  "seed": "no-duds-browser-0",
  "visualSeed": "no-duds-art",
  "viewer": "Faith’s Bonus Hunter",
  "now": 1796090400000,
  "path": [
   {
    "cell": "0:0",
    "at": 1796090401000
   },
   {
    "cell": "0:2",
    "at": 1796090402000
   },
   {
    "cell": "0:3",
    "at": 1796090403000
   },
   {
    "cell": "2:2",
    "at": 1796090404000
   },
   {
    "cell": "1:0",
    "at": 1796090405000
   }
  ],
  "fingerprint": "00e8d2972bb339440d2f51435d489415d56bd886146c0e4deec49f2d5da7c617"
 },
 {
  "name": "range1",
  "rangeId": "range1",
  "seed": "v2-compat-range1",
  "visualSeed": "saved-wrapping",
  "viewer": "Saved",
  "now": 1000,
  "path": [],
  "fingerprint": "b5a139e251809211337a8fe326f8e646d126243b6253f9317cc622625d938719"
 },
 {
  "name": "range2",
  "rangeId": "range2",
  "seed": "v2-compat-range2",
  "visualSeed": "saved-wrapping",
  "viewer": "Saved",
  "now": 1000,
  "path": [],
  "fingerprint": "dfc55bd7fc0ebaf5ed76f56c21097a2d2ded175ce122dcda3561175aa9bebf0e"
 },
 {
  "name": "range3",
  "rangeId": "range3",
  "seed": "v2-compat-range3",
  "visualSeed": "saved-wrapping",
  "viewer": "Saved",
  "now": 1000,
  "path": [],
  "fingerprint": "39f17c38683ed448088ad9064b92c5e3de616786369e0a9966438dc5bf7042cd"
 },
 {
  "name": "range4",
  "rangeId": "range4",
  "seed": "v2-compat-range4",
  "visualSeed": "saved-wrapping",
  "viewer": "Saved",
  "now": 1000,
  "path": [],
  "fingerprint": "f29c5eee93170aa34235c9f6a21e85d2875d5ec2a61382704b281cfb666797d9"
 },
 {
  "name": "fixed90-150",
  "rangeId": "fixed90-150",
  "seed": "v2-compat-fixed90-150",
  "visualSeed": "saved-wrapping",
  "viewer": "Saved",
  "now": 1000,
  "path": [],
  "fingerprint": "edcfcc62d33edf4ad090c3aba7ddbbbe6316272c87294d709032b7febadd8a96"
 }
];

test('old untagged v2 saves retain exact boards, histories, balances and replay contents',()=>{
 for(const saved of V2_SAVES){
  const r=startHuntRound({...saved,poolVersion:2});delete r.poolVersion;
  for(const step of saved.path)openHunt(r,step.cell,step.at);
  assert.equal(fingerprint(r),saved.fingerprint,saved.name);
  const restored=clone(r);assert.equal(validateHuntRound(restored),totalHunt(r));assert.deepEqual(restored,r);
  const replay=replayHuntRound(restored,{now:saved.now+100000});
  assert.equal(replay.poolVersion??2,2);assert.deepEqual(replay.pool,r.pool);assert.deepEqual(replay.proof,r.proof);assert.equal(replay.colorSeed,r.colorSeed);
  if(restored.completedAt===null){
   const cell=restored.chainQueue[0]??availableHuntCells(restored)[0],next=openHunt(restored,cell,saved.now+100001);
   assert.ok(next.totalAfter>=next.totalBefore);assert.equal(validateHuntRound(restored),totalHunt(restored));
  }
 }
});

test('new generation is explicit, reproducible and private; a changed version cannot reinterpret a save',()=>{
 for(const range of HUNT_RANGES){
  const r=startHuntRound({rangeId:range.id,seed:'generation-version',visualSeed:'wrap-a',now:100});
  assert.equal(r.poolVersion,3);assert.equal(validateHuntRound(r),range.min*100);
  const same=startHuntRound({rangeId:range.id,seed:r.seed,visualSeed:'wrap-b',now:100});assert.deepEqual(same.pool,r.pool);
  const replay=replayHuntRound(r,{now:200});assert.equal(replay.poolVersion,3);assert.deepEqual(replay.pool,r.pool);assert.equal(replay.colorSeed,r.colorSeed);
  const publicState=publicHuntRound(r);for(const key of ['poolVersion','pool','seed','assignments','proof'])assert.ok(!(key in publicState));
  const bad=clone(r);bad.poolVersion=2;assert.throws(()=>validateHuntRound(bad));
 }
 assert.throws(()=>startHuntRound({poolVersion:4,seed:'bad-version',now:0}));
});

test('v1 migration checkpoint survives new generation and fresh replay uses current positive rules',()=>{
 const old=startLegacy({rangeId:'range4',seed:'browser-coal-8',visualSeed:'legacy-wrap',now:10});
 const upgraded=upgradeHuntRound(old),snapshot=JSON.stringify(upgraded);
 assert.equal(validateHuntRound(clone(upgraded)),totalHunt(old));assert.equal(JSON.stringify(upgraded),snapshot);
 const replay=replayHuntRound(upgraded,{now:100});assert.equal(replay.poolVersion,3);assert.equal(replay.migration,undefined);assert.equal(replay.opened.length,0);
 assert.ok(Object.values(replay.pool).every(x=>x.prize.kind!=='coal'));
});

test('current sealed boards offer quiet, cascading and multiple-boost hunts without a mandatory recipe',()=>{
 const chainCounts=new Set(),boostCounts=new Set(),doubleCounts=new Set();let variedCash=0;
 for(const range of HUNT_RANGES){
  let multiBoostBoards=0,longChainBoards=0;
  for(let seed=0;seed<48;seed++){
   const r=startHuntRound({rangeId:range.id,seed:'opportunity-variety-'+seed,visualSeed:'art',now:0});
   const prizes=Object.values(r.pool).map(x=>x.prize),chains=prizes.filter(x=>x.kind==='chain').length,boosts=prizes.filter(x=>x.kind==='multiply').length;
   chainCounts.add(chains);boostCounts.add(boosts);doubleCounts.add(prizes.filter(x=>x.kind==='double').length);
   multiBoostBoards+=Number(boosts>=2);longChainBoards+=Number(chains>=5);
   variedCash+=Number(new Set(prizes.filter(x=>x.kind==='cash').map(x=>x.baseCents)).size>1);
   assert.equal(r.remaining,5);assert.deepEqual(r.chainQueue,[]);assert.equal(availableHuntCells(r).length,25);
   assert.ok(prizes.every(x=>x.kind!=='coal'));assert.ok(r.proof.maxBonusCents<=r.proof.budgetCents);
   assert.ok(prizes.filter(x=>x.kind==='cash').every(x=>x.baseCents>=100&&x.baseCents<=2500));
  }
  assert.ok(multiBoostBoards>0,range.id+' can contain more than one real multiplier');
  assert.ok(longChainBoards>0,range.id+' can contain a longer cascade opportunity');
 }
 assert.ok(chainCounts.has(0)&&chainCounts.has(1)&&Math.max(...chainCounts)>=5);
 assert.ok(boostCounts.has(0)&&boostCounts.has(1)&&boostCounts.has(2)&&boostCounts.has(3));
 assert.deepEqual([...doubleCounts].sort(),[0,1,2]);assert.ok(variedCash>0);
});
