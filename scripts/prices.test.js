import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCache } from './prices.js';
import { priceView, HOUR, hourOf, validCache } from '../src/prices.js';

function quarters(from, count) {
  const records = [];
  for (let i = 0; i < count * 4; i++) {
    const TimeUTC = new Date(Date.parse(from) + i * HOUR / 4).toISOString().slice(0, 19);
    records.push({ TimeUTC, PriceArea: 'DK1', DayAheadPriceDKK: i * 100 });
    records.push({ TimeUTC, PriceArea: 'DK2', DayAheadPriceDKK: -400 });
  }
  return records;
}

const start = '2026-12-11T23:00:00Z';
const records = quarters(start, 48);
const cache = buildCache(records.toReversed(), '2026-12-12', '2026-12-14', Date.parse(start));

test('averages all quarters by area, converts MWh to kWh and adds VAT', () => {
  assert.ok(validCache(cache));
  assert.equal(cache.hours[0].DK1, 0.1875);
  assert.equal(cache.hours[0].DK2, -0.5);
});

test('rejects gaps, duplicates and null prices before publishing', () => {
  const build = rows => buildCache(rows, '2026-12-12', '2026-12-14', 0);
  assert.throws(() => build(records.slice(1)), /Mangler/);
  assert.throws(() => build([...records, records[0]]), /gentaget/);
  assert.throws(() => build([{ ...records[0], DayAheadPriceDKK: null }]), /Ugyldig/);
});

test('includes tomorrow until 14, keeping today’s average and the next price at midnight', () => {
  const now = Date.parse('2026-12-12T22:59:59Z');
  const view = priceView(cache.hours, 'DK1', now);
  assert.equal(view.current, 23);
  assert.equal(view.points.length, 38);
  assert.equal(view.points[24].price, cache.hours[24].DK1);
  assert.equal(hourOf(view.points.at(-1).time + HOUR), 14);
  assert.equal(view.average, 5.9375);
  const next = priceView(cache.hours, 'DK1', now + 1000);
  assert.equal(next.current, 0);
  assert.equal(next.points.length, 24);
  assert.equal(next.points[0].price, view.points[24].price);
  assert.equal(priceView(cache.hours, 'DK1', now + 25 * HOUR).current, -1);
});

test('keeps both autumn hours and skips the missing spring hour', () => {
  const autumn = buildCache(quarters('2026-10-24T22:00Z', 25), '2026-10-25', '2026-10-26', 0);
  assert.equal(autumn.hours.length, 25);
  assert.deepEqual(autumn.hours.slice(1, 5).map(row => hourOf(row.time)), [1, 2, 2, 3]);
  const spring = buildCache(quarters('2026-03-28T23:00Z', 23), '2026-03-29', '2026-03-30', 0);
  assert.equal(spring.hours.length, 23);
  assert.deepEqual(spring.hours.slice(1, 3).map(row => hourOf(row.time)), [1, 3]);
});
