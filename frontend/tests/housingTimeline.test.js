import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateHousingTimeline, emptyHousingTimeline, monthlyTransfers, readHousingTimeline } from '../src/utils/housingTimeline.js';

const example = () => {
  const plan = { ...emptyHousingTimeline(), currentCash: '3000', monthlySavings: '100', firstSavingDate: '2030-01-15',
    depositGross: '9000', depositDebt: '3000', depositDate: '2030-12-10',
    interimDebt: '5000', closingCosts: '200', newLoan: '4000', newLoanDate: '2030-12-20' };
  plan.milestones = {
    renewal: { date: '2030-02-10', amount: '500', paid: false },
    installment5: { date: '2030-05-20', amount: '2000', paid: false },
    installment6: { date: '2030-09-14', amount: '2000', paid: false },
    closing: { date: '2030-12-20', amount: '4000', paid: false },
  };
  return plan;
};

test('counts monthly deposits by date and clamps nonexistent days to the end of the month', () => {
  assert.equal(monthlyTransfers('2030-01-31', '2030-02-27'), 1);
  assert.equal(monthlyTransfers('2030-01-31', '2030-02-28'), 2);
  assert.equal(monthlyTransfers('2030-01-31', '2030-03-30'), 2);
  assert.equal(monthlyTransfers('2032-01-31', '2032-02-29'), 2);
  assert.equal(monthlyTransfers('2030-02-01', '2030-01-31'), 0);
});

test('accumulates earlier unpaid milestones without reusing funds', () => {
  const { rows, refund } = calculateHousingTimeline(example());
  assert.deepEqual(rows.map(row => row.required), [5000000, 25000000, 45000000, 137000000]);
  assert.deepEqual(rows.map(row => row.savingsCount), [1, 5, 8, 12]);
  assert.equal(rows[1].onTime.shortage, 0);
  assert.equal(rows[2].onTime.shortage, 7000000);
  assert.equal(refund, 60000000);
  assert.equal(rows[3].onTime.surplus, 5000000);
  assert.equal(rows[3].delayed.shortage, 55000000);
});

test('excludes completed payments and includes refunds only by their receipt date', () => {
  const plan = example();
  plan.milestones.renewal.paid = true;
  plan.depositDate = '2031-01-01';
  const { rows } = calculateHousingTimeline(plan);
  assert.equal(rows[0].onTime.percent, null);
  assert.equal(rows[1].required, 20000000);
  assert.equal(rows[3].eligibleRefund, 0);
  assert.deepEqual(rows[3].onTime, rows[3].delayed);
});

test('does not fund earlier installments with a closing loan even if executed early', () => {
  const plan = example();
  plan.newLoanDate = '2030-09-01';
  assert.equal(calculateHousingTimeline(plan).rows[2].onTime.shortage, 7000000);
  plan.newLoanDate = '2030-12-21';
  assert.equal(calculateHousingTimeline(plan).rows[3].onTime.shortage, 35000000);
  plan.milestones.closing.paid = true;
  assert.equal(calculateHousingTimeline(plan).rows[3].delayed.shortage, 3000000);
});

test('keeps whole-won precision and rejects invalid dates, amounts and missing transfer timing', () => {
  const plan = emptyHousingTimeline();
  plan.currentCash = '0.9999';
  plan.milestones.renewal = { date: '2030-01-01', amount: '1', paid: false };
  assert.equal(calculateHousingTimeline(plan).rows[0].onTime.shortage, 1);
  plan.milestones.renewal.date = '2030-02-30';
  plan.depositDebt = '1';
  plan.monthlySavings = '0.1';
  plan.currentCash = '-1';
  assert.deepEqual(Object.keys(calculateHousingTimeline(plan).errors).sort(), ['currentCash', 'depositDebt', 'firstSavingDate', 'renewalDate']);
});

test('storage reader ignores old or malformed fields without mutating defaults', () => {
  const partial = readHousingTimeline({ getItem: () => '{"currentCash":"9","milestones":{"closing":{"paid":true,"amount":1}}}' });
  assert.equal(partial.currentCash, '9');
  assert.deepEqual(partial.milestones.closing, { date: '', amount: '', paid: true });
  assert.deepEqual(readHousingTimeline({ getItem: () => 'bad JSON' }), emptyHousingTimeline());
});
