import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VARIETY_RANGES, startVarietyRound, openVariety, availableVarietyCells,
  publicVarietyRound, validateVarietyRound,
} from '../src/gift-variety-game.js';

function rng(seed) {
  return n => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n);
  };
}
const copy = value => JSON.parse(JSON.stringify(value));
const cents = value => Math.round(value * 100);

function finish(input, {restore = false, lastCell = false, inspect = () => {}} = {}) {
  let round = input;
  while (round.remaining) {
    const before = copy(round);
    const cells = availableVarietyCells(round);
    const cell = round.chainQueue[0] ?? (lastCell ? cells.at(-1) : cells[0]);
    const shot = openVariety(round, cell, round.startedAt + round.opened.length + 1);
    assert.equal(shot.cashCentsBefore, before.cashCents);
    assert.equal(shot.cashCentsAfter, round.cashCents);
    assert.equal(shot.totalBefore, before.cashCents * before.multiplier);
    assert.equal(shot.totalAfter, round.cashCents * round.multiplier);
    assert.ok(Number.isSafeInteger(shot.totalAfter));
    assert.ok(shot.totalAfter >= shot.totalBefore);
    assert.ok(round.cashCents >= before.cashCents);
    assert.equal(shot.nextCashMultiplierBefore, before.nextCashMultiplier);
    assert.equal(shot.nextCashMultiplierAfter, round.nextCashMultiplier);
    assert.equal(shot.automatic, before.chainQueue.length > 0);
    assert.deepEqual(shot.chainQueueBefore, before.chainQueue);
    assert.deepEqual(shot.chainQueueAfter, round.chainQueue);
    for (const key of ['rows', 'cols', 'remaining', 'allocated']) {
      assert.equal(shot[key + 'Before'], before[key]);
      assert.equal(shot[key + 'After'], round[key]);
    }
    assert.equal(round.opened.length + round.remaining, round.allocated);
    assert.ok(round.rows >= 3 && round.rows <= 5 && round.cols >= 3 && round.cols <= 5);
    assert.ok(round.rows * round.cols >= round.allocated);
    assert.equal(new Set(round.opened.map(s => s.cell)).size, round.opened.length);
    assert.equal(new Set(round.chainQueue).size, round.chainQueue.length);
    assert.ok(round.chainQueue.every(c => availableVarietyCells(round).includes(c)));
    assert.ok(round.chainQueue.length <= round.remaining);
    if (shot.prize.kind === 'cash') {
      assert.ok(Number.isSafeInteger(shot.prize.baseCents));
      assert.ok(shot.prize.baseCents >= 1 && shot.prize.baseCents <= 2500);
      assert.equal(shot.prize.awardedCents, shot.prize.baseCents * before.nextCashMultiplier);
      assert.equal(shot.prize.value, shot.prize.awardedCents / 100);
      assert.equal(round.cashCents, before.cashCents + shot.prize.awardedCents);
      assert.equal(round.nextCashMultiplier, 1);
    } else {
      assert.equal(round.cashCents, before.cashCents);
      assert.equal(round.nextCashMultiplier, shot.prize.kind === 'double' ? 2 : before.nextCashMultiplier);
    }
    if (shot.prize.kind === 'coal') {
      assert.equal(shot.prize.value, 0);
      assert.equal(shot.totalAfter, shot.totalBefore);
    }
    if (shot.prize.kind === 'multiply') assert.equal(round.multiplier, before.multiplier * shot.prize.value);
    else assert.equal(round.multiplier, before.multiplier);
    if (['chain', 'extra', 'row', 'column'].includes(shot.prize.kind)) {
      assert.equal(round.remaining, before.remaining - 1 + shot.prize.granted);
      assert.equal(round.allocated, before.allocated + shot.prize.granted);
    } else {
      assert.equal(round.remaining, before.remaining - 1);
      assert.equal(round.allocated, before.allocated);
    }
    if (shot.prize.kind === 'chain') {
      assert.equal(shot.prize.granted, 2);
      assert.equal(round.chainQueue.length, before.chainQueue.length - Number(shot.automatic) + 2);
    }
    inspect(round, shot, before);
    if (restore) round = copy(round);
  }
  assert.equal(round.opened.length, round.plan.length);
  assert.equal(round.nextCashMultiplier, 1);
  assert.deepEqual(round.chainQueue, []);
  assert.equal(round.completedAt, round.opened.at(-1).openedAt);
  assert.ok(round.opened.slice(0, 3).some(s => !['cash', 'coal'].includes(s.prize.kind)));
  const total = round.cashCents * round.multiplier;
  assert.ok(total >= cents(round.range.min) && total <= cents(round.range.max));
  assert.equal(validateVarietyRound(round), total);
  return round;
}

test('3,500 seeded complete rounds preserve exact visible arithmetic, budgets, ranges and lower bias', t => {
  const stats = [];
  for (const [rangeIndex, range] of VARIETY_RANGES.entries()) {
    const draw = rng(0xCAFE017 + rangeIndex * 7919), count = 700;
    let lower = 0, upperQuarter = 0, doubleRounds = 0, chainRounds = 0, coalRounds = 0, totalLength = 0;
    const lengths = new Set(), signatures = new Set(), kinds = new Set(), multipliers = new Set(), endings = new Set();
    const eventPositions = new Map();
    for (let sample = 0; sample < count; sample++) {
      const round = finish(startVarietyRound({rangeId: range.id, viewer: 'QA', now: 0, draw}), {lastCell: sample % 2 === 0});
      const total = round.cashCents * round.multiplier;
      lower += total <= (range.min + range.max) * 50;
      upperQuarter += total >= (range.min + .75 * (range.max - range.min)) * 100;
      doubleRounds += round.opened.some(s => s.prize.kind === 'double');
      chainRounds += round.opened.some(s => s.prize.kind === 'chain');
      coalRounds += round.opened.some(s => s.prize.kind === 'coal');
      totalLength += round.opened.length;
      lengths.add(round.opened.length);
      signatures.add(round.opened.map(s => s.prize.kind).join(','));
      endings.add(round.opened.at(-1).prize.kind);
      for (const shot of round.opened) {
        kinds.add(shot.prize.kind);
        if (shot.prize.kind === 'cash') assert.equal(shot.prize.baseCents % 100, 0, 'Preset games retain whole-dollar cash cards');
        if (shot.prize.kind === 'multiply') multipliers.add(shot.prize.value);
        if (!eventPositions.has(shot.prize.kind)) eventPositions.set(shot.prize.kind, new Set());
        eventPositions.get(shot.prize.kind).add(shot.index);
      }
    }
    const summary = {range: range.id, lowerHalf: lower / count, upperQuarter: upperQuarter / count,
      doubleRounds, chainRounds, coalRounds, meanLength: totalLength / count, lengths: [...lengths].sort((a, b) => a - b), signatures: signatures.size};
    t.diagnostic(JSON.stringify(summary));
    stats.push(summary);
    assert.ok(lower / count >= .69 && lower / count <= .81, JSON.stringify(summary));
    assert.ok(upperQuarter / count > .025 && upperQuarter / count < .11, JSON.stringify(summary));
    assert.ok(doubleRounds > count * .2 && doubleRounds < count * .8);
    assert.ok(chainRounds > count * .2 && chainRounds < count * .7);
    assert.ok(coalRounds > count * .1 && coalRounds < count * .5);
    assert.ok(lengths.size >= 4);
    assert.ok(signatures.size >= count * .65);
    assert.deepEqual([...kinds].sort(), ['cash', 'chain', 'coal', 'column', 'double', 'extra', 'multiply', 'row']);
    assert.deepEqual([...multipliers].sort(), [2, 4, 6]);
    assert.deepEqual([...endings].sort(), ['cash', 'multiply']);
    for (const kind of ['multiply', 'double', 'chain', 'coal', 'extra']) assert.ok(eventPositions.get(kind).size >= 4, kind);
  }
  assert.ok(stats[1].meanLength > stats[0].meanLength + 2);
  assert.ok(stats[2].meanLength > stats[1].meanLength + 1);
  assert.ok(stats[3].meanLength > stats[2].meanLength + 2);
  assert.ok(Math.abs(stats[4].meanLength - stats[0].meanLength) < .4);
});

test('plain JSON restore survives every reveal, including a reserved automatic queue', () => {
  let chains = 0, boostedCoals = 0, boostedBonuses = 0;
  for (let seed = 1; seed <= 240; seed++) {
    finish(startVarietyRound({rangeId: VARIETY_RANGES[seed % 5].id, now: 10, draw: rng(seed)}), {
      restore: true,
      inspect(round, shot, before) {
        if (shot.prize.kind === 'chain') chains++;
        if (before.nextCashMultiplier === 2 && shot.prize.kind === 'coal') boostedCoals++;
        if (before.nextCashMultiplier === 2 && !['cash', 'double', 'coal'].includes(shot.prize.kind)) boostedBonuses++;
        if (round.chainQueue.length) {
          const invalid = availableVarietyCells(round).find(c => c !== round.chainQueue[0]);
          const snapshot = JSON.stringify(round);
          assert.throws(() => openVariety(round, invalid, shot.openedAt + 1), invalid === undefined ? /wrapped present/ : /chain reaction/);
          assert.equal(JSON.stringify(round), snapshot);
        }
      },
    });
  }
  assert.ok(chains > 50);
  assert.ok(boostedCoals > 3, 'Double persists through coal until actual cash arrives');
  assert.ok(boostedBonuses > 20, 'Double persists through normal bonuses');
});

test('cell choices relocate the same prepared sequence; automatic openings reserve distinct cells', () => {
  for (let seed = 1; seed <= 80; seed++) {
    const initial = startVarietyRound({rangeId: 'range4', now: 0, draw: rng(seed)});
    const first = finish(copy(initial)), last = finish(copy(initial), {lastCell: true});
    assert.deepEqual(first.opened.map(s => s.prize), last.opened.map(s => s.prize));
    assert.equal(first.cashCents * first.multiplier, last.cashCents * last.multiplier);
    assert.notEqual(first.opened[0].cell, last.opened[0].cell);
  }
});

test('extreme valid draws, exact totals and custom ranges either fit completely or reject before play', () => {
  for (const range of VARIETY_RANGES) {
    for (const draw of [() => 0, n => n - 1]) finish(startVarietyRound({rangeId: range.id, now: 0, draw}));
  }
  for (const [min, max] of [[1, 5], [90, 150], [100, 100], [1000, 1000], [10000, 10000], [99.99, 99.99], [12.34, 123.45], [200, 1500]]) {
    for (let seed = 1; seed <= 30; seed++) {
      const round = finish(startVarietyRound({min, max, now: 0, draw: rng(seed * 137)}));
      if (min === max) assert.equal(round.cashCents * round.multiplier, cents(min));
    }
  }
  assert.throws(() => startVarietyRound({min: .01, max: .01, now: 0, draw: rng(8)}), /cannot fit/);
  assert.throws(() => startVarietyRound({min: 999999.99, max: 999999.99, now: 0, draw: rng(8)}), /cannot fit/);
});

test('public state reveals only actual openings, current accounting and queued locations', () => {
  const round = startVarietyRound({rangeId: 'range4', now: 0, draw: rng(40)});
  round.privateMemo = 'future-secret';
  round.privateTargetCents = 123456;
  let clean = publicVarietyRound(round);
  assert.equal(clean.opened.length, 0);
  assert.equal(clean.nextCashMultiplier, 1);
  assert.ok(!('range' in clean) && !('plan' in clean) && !('privateMemo' in clean));
  openVariety(round, availableVarietyCells(round)[0], 1);
  round.opened[0].privateMemo = 'future-secret';
  round.opened[0].prize.privateMemo = 'future-secret';
  clean = publicVarietyRound(round);
  assert.ok(!JSON.stringify(clean).includes('future-secret'));
  assert.deepEqual(clean.chainQueue, round.chainQueue);
  clean.opened[0].prize.value = -10;
  assert.notEqual(round.opened[0].prize.value, -10);
  assert.equal(publicVarietyRound(null), null);
});

test('invalid inputs and altered saved money/queues/plans fail without partially changing state', () => {
  for (const options of [
    {rangeId: 'missing'}, {min: 10}, {max: 100}, {min: 100, max: 10},
    {min: 0, max: 100}, {min: -1, max: 10}, {min: .001, max: 100},
    {min: NaN, max: 100}, {min: 1, max: Infinity}, {min: '10', max: 100},
    {viewer: null}, {viewer: 'a'.repeat(33)}, {now: NaN}, {now: -1},
    {draw: null}, {draw: () => -1}, {draw: n => n}, {draw: () => .5},
  ]) assert.throws(() => startVarietyRound(options));
  const initial = startVarietyRound({now: 0, viewer: ' Viewer ', draw: rng(1)});
  assert.equal(initial.viewer, 'Viewer');
  for (const cell of ['wrong', '3:0', '0:3', null, undefined]) {
    const snapshot = JSON.stringify(initial);
    assert.throws(() => openVariety(initial, cell, 1), /wrapped present/);
    assert.equal(JSON.stringify(initial), snapshot);
  }
  for (const mutate of [
    r => { r.cashCents = 100; },
    r => { r.multiplier = 6; },
    r => { r.nextCashMultiplier = 2; },
    r => { r.remaining++; },
    r => { r.chainQueue = ['0:0', '0:0']; },
    r => { r.plan.find(p => p.kind === 'cash').awardedCents++; },
    r => { r.plan.find(p => p.kind === 'multiply').value = 10; },
    r => { r.plan.find(p => p.granted).nextRows = 6; },
    r => { r.plan.pop(); },
  ]) {
    const round = copy(initial);
    mutate(round);
    const snapshot = JSON.stringify(round);
    assert.throws(() => openVariety(round, '0:0', 1));
    assert.equal(JSON.stringify(round), snapshot);
  }
  const complete = finish(copy(initial));
  const snapshot = JSON.stringify(complete);
  assert.throws(() => openVariety(complete, availableVarietyCells(complete)[0], 100), /complete/);
  assert.equal(JSON.stringify(complete), snapshot);
});
