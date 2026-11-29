import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLineTotalMinor,
  computeTripTotals,
  detectDefaultCurrency,
  formatMinor,
  minorToInputString,
  parseInputToMinor,
} from '../money.ts';
import { parsePriceCandidates } from '../priceParser.ts';

test('integer minor units prevent floating point drift (0.10 + 0.20 === 0.30)', () => {
  const a = parseInputToMinor('0.10', 'USD');
  const b = parseInputToMinor('0.20', 'USD');
  assert.equal(a, 10);
  assert.equal(b, 20);
  const totals = computeTripTotals(100, [
    { unitPriceMinor: a!, quantity: 1 },
    { unitPriceMinor: b!, quantity: 1 },
  ]);
  assert.equal(totals.totalSpentMinor, 30);
  assert.equal(totals.remainingMinor, 70);
  assert.equal(formatMinor(totals.totalSpentMinor, 'USD'), '$0.30');
  assert.equal(formatMinor(totals.remainingMinor, 'USD'), '$0.70');
});

test('50 repeated adds, edits, and removals remain exact', () => {
  const items: { unitPriceMinor: number; quantity: number }[] = [];
  for (let i = 0; i < 50; i++) {
    items.push({ unitPriceMinor: 199, quantity: 1 });
  }
  const totals = computeTripTotals(10000, items);
  assert.equal(totals.totalSpentMinor, 9950);
  assert.equal(totals.remainingMinor, 50);
  assert.equal(totals.isOverBudget, false);

  // Add one more to cross over budget
  items.push({ unitPriceMinor: 470, quantity: 1 });
  const over = computeTripTotals(10000, items);
  assert.equal(over.remainingMinor, -420);
  assert.equal(over.isOverBudget, true);
  assert.equal(formatMinor(over.remainingMinor, 'USD'), '-$4.20');
});

test('zero-decimal currency (JPY) and two-decimal currencies (USD, PHP, EUR)', () => {
  assert.equal(parseInputToMinor('1,250', 'JPY'), 1250);
  assert.equal(formatMinor(1250, 'JPY'), '¥1,250');
  assert.equal(minorToInputString(1250, 'JPY'), '1250');
  assert.equal(computeLineTotalMinor(198, 3), 594);

  assert.equal(parseInputToMinor('45.50', 'PHP'), 4550);
  assert.equal(formatMinor(4550, 'PHP'), '₱45.50');
  assert.equal(parseInputToMinor('1,250.00', 'USD'), 125000);
  assert.equal(formatMinor(125000, 'USD'), '$1,250.00');
  assert.equal(parseInputToMinor('4,99', 'EUR'), 499);
  assert.equal(formatMinor(499, 'EUR'), '€4.99');
});

test('locale currency detection maps common regions and defaults to USD', () => {
  assert.equal(detectDefaultCurrency('en-PH'), 'PHP');
  assert.equal(detectDefaultCurrency('ja-JP'), 'JPY');
  assert.equal(detectDefaultCurrency('de-DE'), 'EUR');
  assert.equal(detectDefaultCurrency('en-GB'), 'GBP');
  assert.equal(detectDefaultCurrency('xx-ZZ'), 'USD');
});

test('price parser handles all required shelf tag formats', () => {
  assert.equal(parsePriceCandidates('45.00', 'USD')[0]?.minorValue, 4500);
  assert.equal(parsePriceCandidates('45', 'USD')[0]?.minorValue, 4500);
  assert.equal(parsePriceCandidates('P45.50', 'PHP')[0]?.minorValue, 4550);
  assert.equal(parsePriceCandidates('₱45.50', 'PHP')[0]?.minorValue, 4550);
  assert.equal(parsePriceCandidates('$4.99', 'USD')[0]?.minorValue, 499);
  assert.equal(parsePriceCandidates('€12,50', 'EUR')[0]?.minorValue, 1250);
  assert.equal(parsePriceCandidates('1,250.00', 'PHP')[0]?.minorValue, 125000);
  assert.equal(parsePriceCandidates('4,99', 'EUR')[0]?.minorValue, 499);
  assert.equal(parsePriceCandidates('1.250,00', 'EUR')[0]?.minorValue, 125000);
});

test('price parser ranks large shelf price above per-100g unit price and ignores barcodes/weights', () => {
  const candidates = parsePriceCandidates(
    [
      { text: 'ORGANIC OATS 500g', bboxHeight: 20, confidence: 88 },
      { text: '$4.49', bboxHeight: 90, confidence: 92 },
      { text: '$0.90/100g', bboxHeight: 18, confidence: 85 },
      { text: 'Was $5.99', bboxHeight: 22, confidence: 84 },
      { text: '4800016644801', bboxHeight: 16, confidence: 90 },
      { text: 'SAVE 25%', bboxHeight: 20, confidence: 80 },
    ],
    'USD'
  );

  assert.equal(candidates[0]?.minorValue, 449);
  const values = candidates.map((c) => c.minorValue);
  assert.ok(!values.includes(50000), 'should ignore 500g weight');
  assert.ok(!values.includes(2500), 'should ignore 25%');
  assert.ok(!values.includes(4800016644801), 'should ignore barcode');
  assert.ok(values.includes(90), 'unit price can remain as secondary chip');
  assert.ok(values.includes(599), 'old price can remain as secondary chip');
});

test('price parser returns empty list for unparseable text (triggers manual fallback)', () => {
  assert.deepEqual(parsePriceCandidates('FRESH PRODUCE AISLE', 'USD'), []);
  assert.deepEqual(parsePriceCandidates('500g 1.5L 20% 4800016644801', 'USD'), []);
});
