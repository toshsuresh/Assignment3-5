import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { dataset, metrics, decompose, range } from './model.mjs';

const data = dataset(JSON.parse(readFileSync(new URL('./data/power.json', import.meta.url))));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.00001, String(actual));

test('contains 50 complete state series and the published national series', () => {
  assert.equal(data.places.length, 51);
  assert.deepEqual(data.years, Array.from({length: 25}, (_, i) => i + 2001));
  assert.equal(data.places.reduce((n, place) => n + data.years.filter(y => data.at(place.code, y)).length, 0), 1275);
  assert.equal(data.at('US', 2025).generation, 4519.79);
});

test('selecting endpoints compares shares and absolute emissions in distinct units', () => {
  const values = metrics(data.at('TX', 2001), data.at('TX', 2025));
  near(values.coal, (68.889 / 596.319 - 135.1 / 371.711) * 100);
  near(values.windSolar, (129.458 + 64.073) / 596.319 * 100);
  near(values.emissions, -8.549);
  assert.equal(data.at('MD', 2001).fuels.Solar, 0);
  assert.equal(data.at('AZ', 2025).fuels['Other fossil'], -0.443);
});

test('Texas volume and intensity effects offset and reconcile exactly', () => {
  const result = decompose(data.at('TX', 2001), data.at('TX', 2025));
  assert.ok(result.volume > 100);
  assert.ok(result.intensity < -100);
  near(result.volume + result.intensity, -8.549);
  near(result.start + result.volume + result.intensity, result.end);
});

test('ledger effects reconcile for every state and start/end year pair', () => {
  for (const {code} of data.places) for (const [i, start] of data.years.entries()) {
    for (const end of data.years.slice(i + 1)) {
      const d = decompose(data.at(code, start), data.at(code, end));
      near(d.volume + d.intensity, d.delta);
    }
  }
});

test('time controls keep one year of separation and stay in the observed period', () => {
  assert.deepEqual(range('start', 2030, [2001, 2025], data.years), [2024, 2025]);
  assert.deepEqual(range('end', 2001, [2020, 2025], data.years), [2020, 2021]);
  assert.deepEqual(range('end', 2030, [2001, 2025], data.years), [2001, 2025]);
});
