import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateHousingFunding, emptyHousingPlan } from '../src/utils/housingFunding.js';

const plan = values => ({ ...emptyHousingPlan(), ...values });

test('removes only the net deposit amount in the delayed case', () => {
  const result = calculateHousingFunding(plan({ required: '50000', current: '20000', savings: '5000', loan: '4000', deposit: '25000' }));
  assert.equal(result.required, 500000000);
  assert.deepEqual(result.onTime, { available: 540000000, shortage: 0, surplus: 40000000, percent: 100 });
  assert.deepEqual(result.delayed, { available: 290000000, shortage: 210000000, surplus: 0, percent: 58 });
});

test('unentered funding contributes nothing and fractional 만원 is exact', () => {
  const result = calculateHousingFunding(plan({ required: '1', current: '0.9999' }));
  assert.deepEqual(result.onTime, { available: 9999, shortage: 1, surplus: 0, percent: 99.9 });
  assert.deepEqual(result.delayed, result.onTime);
  assert.equal(calculateHousingFunding(plan({ required: '1', current: '0' })).delayed.percent, 0);
});

test('missing totals or invalid numeric entries are not shown as zero', () => {
  assert.equal(calculateHousingFunding(plan({ required: '', current: '0' })), null);
  assert.equal(calculateHousingFunding(plan({ required: '0', current: '100' })), null);
  assert.equal(calculateHousingFunding(plan({ required: '1', current: '' })), null);
  assert.equal(calculateHousingFunding(plan({ required: '1', current: '0', deposit: '-1' })), null);
  assert.equal(calculateHousingFunding(plan({ required: '1', current: '0', loan: '1e4' })), null);
});
