import {randomInt, randomUUID} from './random.js';

// This prototype prepares a feasible reveal sequence. A chosen cell determines
// where the next reveal happens; it does not secretly change the prize or range.
export const VARIETY_RANGES = Object.freeze([
  {id: 'range1', name: 'Game 1', min: 10, max: 100},
  {id: 'range2', name: 'Game 2', min: 100, max: 1000},
  {id: 'range3', name: 'Game 3', min: 1000, max: 2500},
  {id: 'range4', name: 'Game 4', min: 2500, max: 10000},
  {id: 'fixed90-150', name: '$90–$150', min: 90, max: 150},
].map(Object.freeze));

const MAX_CASH_CENTS = 2500;
const INITIAL_PICKS = 3;
const KINDS = new Set(['cash', 'multiply', 'double', 'chain', 'coal', 'extra', 'row', 'column']);
const GRANTS = new Set(['chain', 'extra', 'row', 'column']);
const STATE_KEYS = ['rows', 'cols', 'remaining', 'allocated', 'cashCents', 'multiplier', 'nextCashMultiplier', 'completedAt'];
const SHOT_KEYS = ['cell', 'index', 'cashCentsBefore', 'cashCentsAfter', 'totalBefore', 'totalAfter',
  'multiplierBefore', 'multiplierAfter', 'nextCashMultiplierBefore', 'nextCashMultiplierAfter',
  'rowsBefore', 'rowsAfter', 'colsBefore', 'colsAfter', 'remainingBefore', 'remainingAfter',
  'allocatedBefore', 'allocatedAfter', 'automatic'];

function cents(value) {
  const result = Math.round(value * 100);
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1000000 ||
      !Number.isSafeInteger(result) || Math.abs(value * 100 - result) > .000001) {
    throw Error('Use positive amounts up to $1,000,000, with at most two decimal places.');
  }
  return result;
}

function rangeFor(rangeId, min, max) {
  const preset = VARIETY_RANGES.find(r => r.id === rangeId);
  if ((min === undefined) !== (max === undefined)) throw Error('Enter both ends of the custom range.');
  if (min === undefined) {
    if (!preset) throw Error('Choose a valid Presents range.');
    return {...preset};
  }
  if (cents(min) > cents(max)) throw Error('The minimum must not exceed the maximum.');
  return {id: 'custom', name: 'Custom range', min, max};
}

function timeValue(now) {
  if (!Number.isSafeInteger(now) || now < 0) throw Error('Use a valid round time.');
  return now;
}

function checkedDraw(draw) {
  if (typeof draw !== 'function') throw Error('The random source must be a function.');
  return max => {
    const value = draw(max);
    if (!Number.isSafeInteger(value) || value < 0 || value >= max) throw Error('The random source returned an invalid result.');
    return value;
  };
}

function shuffle(values, draw) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = draw(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function compactDimensions(rows, cols, required) {
  while (rows * cols < required) {
    if (rows <= cols && rows < 5) rows++;
    else if (cols < 5) cols++;
    else if (rows < 5) rows++;
    else throw Error('The prepared round does not fit on the board.');
  }
  return {rows, cols};
}

function skeleton(range, draw, allowNoMultiplier) {
  // The special $90–$150 button uses exactly the Game 1 pacing family.
  const tier = range.max <= 150 ? 0 : range.max <= 1000 ? 1 : range.max <= 2500 ? 2 : 3;
  const spans = [[6, 10], [10, 14], [12, 17], [15, 21]];
  const [low, high] = spans[tier], length = low + draw(high - low + 1);
  const events = [];
  let grantBudget = length - INITIAL_PICKS;
  if (draw(100) < 45) {
    events.push({kind: 'chain', value: 2, granted: 2});
    grantBudget -= 2;
  }
  const minGroups = Math.ceil(grantBudget / 3);
  const groups = Math.min(grantBudget, minGroups + draw(2));
  for (let i = 0; i < groups; i++) {
    const left = groups - i - 1;
    const min = Math.max(1, grantBudget - left * 3), max = Math.min(3, grantBudget - left);
    const granted = min + draw(max - min + 1);
    const kind = granted === 1 ? ['extra', 'row', 'column'][draw(3)] : 'extra';
    events.push({kind, value: kind === 'extra' ? granted : 1, granted});
    grantBudget -= granted;
  }
  const counts = [[1, 2], [2, 3], [2, 3], [3, 4]][tier];
  const multiplierCount = allowNoMultiplier ? 0 : Math.min(counts[0] + draw(counts[1] - counts[0] + 1), length - events.length - 2);
  for (let i = 0; i < multiplierCount; i++) events.push({kind: 'multiply', value: 2});
  if (draw(100) < 55 && events.length < length - 2) events.push({kind: 'double', value: 2});
  if (draw(100) < 35 && events.length < length - 2) events.push({kind: 'coal', value: 0});
  while (events.length < length - 1) events.push({kind: 'cash'});

  // Pick a fresh order under the pick budget, leaving a real cash reveal last.
  // Grants must arrive before the initial/earned picks run out. No fixed bonus
  // index is used, and coal never satisfies the useful-bonus requirement.
  const plan = [];
  let remaining = INITIAL_PICKS, allocated = INITIAL_PICKS, rows = 3, cols = 3;
  while (events.length) {
    let eligible = events.map((_, i) => i);
    if (remaining === 1) eligible = eligible.filter(i => GRANTS.has(events[i].kind));
    if (!eligible.length) return null;
    const [event] = events.splice(eligible[draw(eligible.length)], 1);
    remaining--;
    if (GRANTS.has(event.kind)) {
      // If earlier compact growth already filled that direction, use ordinary
      // extra picks instead of claiming that an impossible row was added.
      if ((event.kind === 'row' && rows === 5) || (event.kind === 'column' && cols === 5)) {
        event.kind = 'extra';
        event.value = event.granted;
      }
      if (event.kind === 'row') rows++;
      if (event.kind === 'column') cols++;
      allocated += event.granted;
      remaining += event.granted;
      ({rows, cols} = compactDimensions(rows, cols, allocated));
      event.nextRows = rows;
      event.nextCols = cols;
    }
    plan.push(event);
  }
  plan.push({kind: 'cash'});
  const lastDouble = plan.findLastIndex(p => p.kind === 'double');
  const finishes = plan.map((p, i) => p.kind === 'multiply' && i > lastDouble ? i : -1).filter(i => i >= 0);
  if (finishes.length && draw(2) === 1) {
    const index = finishes[draw(finishes.length)];
    [plan[index], plan[plan.length - 1]] = [plan.at(-1), plan[index]];
  }
  return plan;
}

function multiplierOptions(count) {
  let options = [{product: 1, factors: []}];
  for (let i = 0; i < count; i++) options = options.flatMap(o => [2, 4, 6].map(value => ({
    product: o.product * value, factors: [...o.factors, value],
  })));
  return options;
}

function fundPlan(plan, range, draw) {
  let pending = 1;
  const slots = [];
  for (let i = 0; i < plan.length; i++) {
    if (plan[i].kind === 'double') pending = 2;
    if (plan[i].kind === 'cash') {
      slots.push({index: i, weight: pending});
      pending = 1;
    }
  }
  const weightedSlots = slots.reduce((sum, s) => sum + s.weight, 0), maxCash = weightedSlots * MAX_CASH_CENTS;
  const min = cents(range.min), max = cents(range.max);
  const multiplierCount = plan.filter(p => p.kind === 'multiply').length;
  const options = multiplierOptions(multiplierCount);
  const fits = unit => options.filter(({product}) => {
    const low = Math.max(weightedSlots, Math.ceil(min / (product * unit)));
    const high = Math.min(weightedSlots * MAX_CASH_CENTS / unit, Math.floor(max / (product * unit)));
    return low <= high && low * product * unit <= min + (max - min) / 4 && maxCash * product >= max;
  });
  // Ordinary games retain simple whole-dollar cash cards. Cents are available
  // only when a narrow/custom range cannot support those denominations.
  let unit = 100, candidates = fits(unit);
  if (!candidates.length) { unit = 1; candidates = fits(unit); }
  if (!candidates.length) return false;
  const smallest = Math.min(...candidates.map(c => c.product));
  const nearby = candidates.filter(c => c.product <= smallest * 3);
  const chosen = nearby[draw(nearby.length)];
  const factors = shuffle(chosen.factors, draw);
  for (const event of plan) if (event.kind === 'multiply') event.value = factors.shift();

  const step = chosen.product * unit;
  const low = Math.max(weightedSlots, Math.ceil(min / step));
  const high = Math.min(weightedSlots * MAX_CASH_CENTS / unit, Math.floor(max / step));
  // These are the four quarter masses of the established lower-biased curve:
  // 7/16, 5/16, 3/16, 1/16. Drawing the quarter first preserves 75% lower-half
  // outcomes even when a narrow range has only a few whole-dollar results.
  const weight = draw(16), quarter = weight < 7 ? 0 : weight < 12 ? 1 : weight < 15 ? 2 : 3;
  const lowerEdge = min + (max - min) * quarter / 4;
  const upperEdge = min + (max - min) * (quarter + 1) / 4;
  const quarterLow = Math.max(low, quarter === 0 ? Math.ceil(lowerEdge / step) : Math.floor(lowerEdge / step) + 1);
  const quarterHigh = Math.min(high, Math.floor(upperEdge / step));
  let cashLeft = quarterLow <= quarterHigh ? quarterLow + draw(quarterHigh - quarterLow + 1) :
    Math.max(low, Math.min(high, Math.round((lowerEdge + upperEdge) / (2 * step))));
  // Assign the only doubled slot first. Every remaining slot then has weight
  // one, so every remaining cent can be represented without a final correction.
  const ordered = shuffle(slots, draw).sort((a, b) => b.weight - a.weight);
  let weightLeft = weightedSlots;
  const maxBase = MAX_CASH_CENTS / unit;
  for (const slot of ordered) {
    weightLeft -= slot.weight;
    const from = Math.max(1, Math.ceil((cashLeft - weightLeft * maxBase) / slot.weight));
    const to = Math.min(maxBase, Math.floor((cashLeft - weightLeft) / slot.weight));
    if (from > to) return false;
    const base = from + draw(to - from + 1), baseCents = base * unit, awardedCents = baseCents * slot.weight;
    Object.assign(plan[slot.index], {value: awardedCents / 100, baseCents, awardedCents});
    cashLeft -= base * slot.weight;
  }
  return cashLeft === 0;
}

function emptyRound({id, viewer, range, startedAt, plan}) {
  return {version: 1, id, viewer, range, startedAt, completedAt: null, rows: 3, cols: 3,
    remaining: INITIAL_PICKS, allocated: INITIAL_PICKS, cashCents: 0, multiplier: 1,
    nextCashMultiplier: 1, chainQueue: [], opened: [], plan};
}

export function startVarietyRound({rangeId = 'range1', min, max, viewer = '', now = Date.now(), draw = randomInt} = {}) {
  if (typeof viewer !== 'string' || viewer.trim().length > 32) throw Error('Keep viewer names to 32 characters.');
  const range = rangeFor(rangeId, min, max), random = checkedDraw(draw);
  timeValue(now);
  for (let attempt = 0; attempt < 80; attempt++) {
    // An exact custom amount with odd cents may not admit any total multiplier.
    // Try a straightforward cash-and-bonus plan before rejecting it as infeasible.
    const plan = skeleton(range, random, range.id === 'custom' && attempt >= 40);
    if (!plan || !fundPlan(plan, range, random)) continue;
    const round = emptyRound({id: randomUUID(), viewer: viewer.trim(), range, startedAt: now, plan});
    validateVarietyRound(round);
    return round;
  }
  throw Error('This range cannot fit a complete round with $25 base prizes and the available bonuses.');
}

// Includes reserved cells; while a chain is active, only chainQueue[0] may open.
export function availableVarietyCells(round) {
  if (!round || !Number.isInteger(round.rows) || !Number.isInteger(round.cols) ||
      round.rows < 3 || round.rows > 5 || round.cols < 3 || round.cols > 5 || !Array.isArray(round.opened)) {
    throw Error('This Presents board is invalid.');
  }
  const opened = new Set(round.opened.map(s => s.cell));
  return Array.from({length: round.rows * round.cols}, (_, i) => `${Math.floor(i / round.cols)}:${i % round.cols}`)
    .filter(cell => !opened.has(cell));
}

function applyReveal(round, cell, now, id) {
  if (round.remaining < 1 || round.completedAt !== null) throw Error('This round is complete.');
  if (!availableVarietyCells(round).includes(cell)) throw Error('Choose a wrapped present on this board.');
  const automatic = round.chainQueue.length > 0;
  if (automatic && cell !== round.chainQueue[0]) throw Error('Wait for the queued chain reaction present.');
  const prize = {...round.plan[round.opened.length]};
  if (!KINDS.has(prize.kind)) throw Error('The prepared prize is invalid.');
  const before = {cashCents: round.cashCents, multiplier: round.multiplier, nextCashMultiplier: round.nextCashMultiplier,
    rows: round.rows, cols: round.cols, remaining: round.remaining, allocated: round.allocated, chainQueue: [...round.chainQueue]};
  if (automatic) round.chainQueue.shift();
  round.remaining--;
  if (prize.kind === 'cash') {
    if (!Number.isSafeInteger(prize.baseCents) || prize.baseCents < 1 || prize.baseCents > MAX_CASH_CENTS ||
        prize.awardedCents !== prize.baseCents * round.nextCashMultiplier || prize.value !== prize.awardedCents / 100) {
      throw Error('The prepared cash prize is invalid.');
    }
    round.cashCents += prize.awardedCents;
    round.nextCashMultiplier = 1;
  } else if (prize.kind === 'multiply') {
    if (![2, 4, 6].includes(prize.value)) throw Error('The prepared total multiplier is invalid.');
    round.multiplier *= prize.value;
  } else if (prize.kind === 'double') {
    if (prize.value !== 2 || round.nextCashMultiplier !== 1) throw Error('The next cash prize already has a double.');
    round.nextCashMultiplier = 2;
  } else if (prize.kind === 'coal' && prize.value !== 0) {
    throw Error('Coal must leave the total unchanged.');
  }
  if (GRANTS.has(prize.kind)) {
    const expectedGrant = prize.kind === 'chain' ? 2 : ['row', 'column'].includes(prize.kind) ? 1 : prize.value;
    if (!Number.isInteger(expectedGrant) || expectedGrant < 1 || expectedGrant > 3 ||
        prize.granted !== expectedGrant || prize.value !== expectedGrant) throw Error('The prepared extra picks are invalid.');
    let rows = round.rows + (prize.kind === 'row' ? 1 : 0), cols = round.cols + (prize.kind === 'column' ? 1 : 0);
    if (rows > 5 || cols > 5) throw Error('The prepared expansion exceeds the board.');
    const allocated = round.allocated + prize.granted;
    ({rows, cols} = compactDimensions(rows, cols, allocated));
    if (prize.nextRows !== rows || prize.nextCols !== cols) throw Error('The prepared expansion is invalid.');
    Object.assign(round, {rows, cols, allocated, remaining: round.remaining + prize.granted});
  }
  const totalBefore = before.cashCents * before.multiplier, totalAfter = round.cashCents * round.multiplier;
  if (!Number.isSafeInteger(totalAfter) || totalAfter < totalBefore) throw Error('The prepared total is invalid.');
  const shot = {id, cell, index: round.opened.length, prize, openedAt: now,
    cashCentsBefore: before.cashCents, cashCentsAfter: round.cashCents, totalBefore, totalAfter,
    multiplierBefore: before.multiplier, multiplierAfter: round.multiplier,
    nextCashMultiplierBefore: before.nextCashMultiplier, nextCashMultiplierAfter: round.nextCashMultiplier,
    rowsBefore: before.rows, rowsAfter: round.rows, colsBefore: before.cols, colsAfter: round.cols,
    remainingBefore: before.remaining, remainingAfter: round.remaining, allocatedBefore: before.allocated,
    allocatedAfter: round.allocated, chainQueueBefore: before.chainQueue, automatic};
  round.opened.push(shot);
  if (prize.kind === 'chain') {
    const reserved = new Set(round.chainQueue);
    const extraCells = availableVarietyCells(round).filter(c => !reserved.has(c)).slice(0, 2);
    if (extraCells.length !== 2) throw Error('The chain reaction does not fit on the board.');
    round.chainQueue.push(...extraCells);
  }
  shot.chainQueueAfter = [...round.chainQueue];
  if (round.remaining === 0) round.completedAt = now;
  return shot;
}

/** Validate every planned reveal and replay saved progress without randomness. */
export function validateVarietyRound(round) {
  if (!round || round.version !== 1 || typeof round.id !== 'string' || !round.id ||
      typeof round.viewer !== 'string' || round.viewer.length > 32 || !round.range ||
      !Array.isArray(round.plan) || round.plan.length < 4 || round.plan.length > 25 ||
      !Array.isArray(round.opened) || round.opened.length > round.plan.length || !Array.isArray(round.chainQueue)) {
    throw Error('This saved Presents round is invalid.');
  }
  timeValue(round.startedAt);
  const min = cents(round.range.min), max = cents(round.range.max);
  if (min > max || !round.plan.slice(0, 3).some(p => p && p.kind !== 'cash' && p.kind !== 'coal') ||
      !['cash', 'multiply'].includes(round.plan.at(-1)?.kind)) throw Error('The prepared round needs a useful early bonus and a cash or multiplier ending.');
  const simulation = emptyRound(round);
  const checkProgress = () => {
    for (const key of STATE_KEYS) if (round[key] !== simulation[key]) throw Error(`The saved ${key} does not match the revealed prizes.`);
    if (JSON.stringify(round.chainQueue) !== JSON.stringify(simulation.chainQueue)) throw Error('The saved chain reaction queue is invalid.');
  };
  if (round.opened.length === 0) checkProgress();
  let previousTime = round.startedAt;
  for (let i = 0; i < round.plan.length; i++) {
    const saved = round.opened[i];
    const now = saved ? timeValue(saved.openedAt) : previousTime;
    if (now < previousTime || (saved && (typeof saved.id !== 'string' || !saved.id))) throw Error('The saved reveal history is invalid.');
    const cell = saved?.cell ?? simulation.chainQueue[0] ?? availableVarietyCells(simulation)[0];
    const shot = applyReveal(simulation, cell, now, saved?.id ?? `validation-${i}`);
    if (saved) {
      for (const key of SHOT_KEYS) if (saved[key] !== shot[key]) throw Error('The saved reveal history does not match its prizes.');
      for (const key of ['chainQueueBefore', 'chainQueueAfter']) {
        if (JSON.stringify(saved[key]) !== JSON.stringify(shot[key])) throw Error('The saved reveal queue does not match its prizes.');
      }
      // Compare known prize properties, independent of JSON object key order.
      const keys = new Set([...Object.keys(shot.prize), ...Object.keys(saved.prize ?? {})]);
      for (const key of keys) if (saved.prize?.[key] !== shot.prize[key]) throw Error('The saved prize does not match its prepared reveal.');
    }
    previousTime = now;
    if (i + 1 === round.opened.length) checkProgress();
  }
  const total = simulation.cashCents * simulation.multiplier;
  if (simulation.remaining !== 0 || simulation.allocated !== round.plan.length || simulation.nextCashMultiplier !== 1 ||
      simulation.chainQueue.length !== 0 || total < min || total > max) {
    throw Error('The complete prepared round does not meet its range and bonus rules.');
  }
  return total;
}

export function openVariety(round, cell, now = Date.now()) {
  // Validate before mutating so invalid restores, cells and times leave the
  // stored game untouched. A normal reveal never clamps or repairs the total.
  validateVarietyRound(round);
  timeValue(now);
  if (now < (round.opened.at(-1)?.openedAt ?? round.startedAt)) throw Error('Reveal times must move forward.');
  return applyReveal(round, cell, now, randomUUID());
}

/** Explicit allowlist: future prizes, selected range and custom private fields stay local. */
export function publicVarietyRound(round) {
  if (!round) return null;
  const opened = round.opened.map(shot => {
    const clean = {id: shot.id, openedAt: shot.openedAt};
    for (const key of [...SHOT_KEYS, 'chainQueueBefore', 'chainQueueAfter']) clean[key] = shot[key];
    clean.prize = {};
    for (const key of ['kind', 'value', 'baseCents', 'awardedCents', 'granted', 'nextRows', 'nextCols']) {
      if (shot.prize[key] !== undefined) clean.prize[key] = shot.prize[key];
    }
    return clean;
  });
  return structuredClone({version: round.version, id: round.id, viewer: round.viewer, startedAt: round.startedAt,
    completedAt: round.completedAt, rows: round.rows, cols: round.cols, remaining: round.remaining,
    allocated: round.allocated, cashCents: round.cashCents, multiplier: round.multiplier,
    nextCashMultiplier: round.nextCashMultiplier, chainQueue: round.chainQueue, opened});
}
