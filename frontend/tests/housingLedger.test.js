import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLedger, isPlanDate, savingDates } from '../src/utils/housingLedger.js';

const today = '2028-01-01';
const dueDate = '2028-03-31';
const run = (events, firstSavingDate = '2028-01-31') =>
  buildLedger({ events, today, dueDate, firstSavingDate });
const entry = (id, date, direction, amount) => ({ id, label: id, date, direction, amount });

test('날짜는 윤년과 실제 월말을 확인하고 잘못된 값은 다음 달로 넘기지 않는다', () => {
  assert.equal(isPlanDate('2028-02-29'), true);
  for (const value of ['2027-02-29', '2027-02-30', '2028-01-32', '2028-04-31',
    '2028-00-10', '2028-13-01', '2028-01-00', '2028-3-01', '2028-03-01T00:00:00Z', '', null]) {
    assert.equal(isPlanDate(value), false);
  }
});

test('월말 저축은 원래 날짜를 유지하고 오늘과 잔금일을 모두 포함한다', () => {
  assert.deepEqual(savingDates('2027-12-31', '2028-01-31', dueDate),
    ['2028-01-31', '2028-02-29', '2028-03-31']);
  assert.deepEqual(savingDates('2027-01-31', '2027-02-01', '2027-03-30'), ['2027-02-28']);
  assert.deepEqual(savingDates('2027-12-30', '2028-02-29', '2028-03-31'), ['2028-02-29', '2028-03-30']);
  assert.deepEqual(savingDates(today, today, today), [today]);
  assert.deepEqual(savingDates('2028-03-01', '2028-03-02', dueDate), []);
  assert.deepEqual(savingDates('2028-04-01', today, dueDate), []);
  assert.deepEqual(savingDates('', today, dueDate), []);
  assert.deepEqual(savingDates(today, '2028-04-01', dueDate), []);
});

test('같은 날 가용 자금을 먼저 반영하고 각 항목의 잔액을 표시한다', () => {
  const entries = [
    entry('잔금', dueDate, 'out', 800),
    entry('비용', dueDate, 'out', 200),
    entry('대출', dueDate, 'in', 400),
    entry('현금', today, 'in', 300),
    entry('보증금', dueDate, 'in', 300),
  ];
  const result = run(entries);
  assert.deepEqual(result.rows.map(r => [r.id, r.running]), [
    ['현금', 300], ['대출', 700], ['보증금', 1000], ['잔금', 200], ['비용', 0],
  ]);
  assert.equal(entries[0].id, '잔금');
  assert.equal('running' in entries[0], false);
  assert.equal(result.balance, 0);
  assert.equal(result.income, 1000);
  assert.equal(result.expense, 1000);
  assert.equal(result.firstShortfall, null);
  assert.equal(result.peakShortfall, null);
  assert.equal(result.monthlyExtra, 0);
});

test('잔금일에 여유가 생겨도 중간 부족을 놓치지 않고 부족일별 필요 저축액을 비교한다', () => {
  const result = run([
    entry('1월 저축', '2028-01-31', 'in', 20),
    entry('비용', '2028-01-31', 'out', 40),
    entry('중도금', '2028-01-31', 'out', 60),
    entry('2월 저축', '2028-02-29', 'in', 20),
    entry('중도금 2', '2028-02-29', 'out', 81),
    entry('보증금', dueDate, 'in', 300),
    entry('잔금', dueDate, 'out', 150),
  ]);
  assert.deepEqual(result.firstShortfall, { date: '2028-01-31', amount: 80 });
  assert.deepEqual(result.peakShortfall, { date: '2028-02-29', amount: 141 });
  assert.equal(result.balance, 9);
  assert.equal(result.savingCount, 3);
  assert.equal(result.bridge, 0);
  assert.equal(result.monthlyExtra, 80);
  assert.equal(result.afterBridgeMonthlyExtra, null);
});

test('기존 저축을 한 번만 반영하고 필요한 추가 저축은 1원 단위로 올림한다', () => {
  const events = savingDates('2028-01-31', today, dueDate).map(date => entry('저축', date, 'in', 50));
  const result = run([...events, entry('잔금', dueDate, 'out', 251)]);
  assert.equal(result.income, 150);
  assert.equal(result.balance, -101);
  assert.equal(result.monthlyExtra, 34);
});

test('첫 저축 이전 부족은 별도 필요액으로 남기고 저축 가능일 미입력과 0원을 구별한다', () => {
  const events = [entry('중도금', today, 'out', 100), entry('추가 비용', '2028-01-15', 'out', 25),
    entry('잔금', dueDate, 'out', 1000)];
  const result = run(events);
  assert.equal(result.bridge, 125);
  assert.equal(result.monthlyExtra, null);
  assert.equal(result.afterBridgeMonthlyExtra, 334);
  assert.equal(result.peakShortfall.amount, 1125);
  for (const date of ['', '2028-04-01', '2028-02-31']) {
    const unavailable = run(events, date);
    assert.equal(unavailable.savingCount, 0);
    assert.equal(unavailable.monthlyExtra, null);
    assert.equal(unavailable.afterBridgeMonthlyExtra, null);
    assert.equal(unavailable.bridge, 1125);
  }
});

test('선납 부족분을 먼저 마련해도 중간 지출이 있으면 잔금일 여유와 별도로 월 저축이 필요하다', () => {
  const events = [
    entry('선납', today, 'out', 100),
    entry('1월 비용', '2028-01-31', 'out', 23),
    entry('2월 비용', '2028-02-29', 'out', 32),
    entry('보증금', dueDate, 'in', 300),
  ];
  const result = run(events);
  assert.equal(result.bridge, 100);
  assert.equal(result.monthlyExtra, null);
  assert.equal(result.afterBridgeMonthlyExtra, 28);
  assert.equal(result.balance, 145);
  const covered = run([events[0], events[3]]);
  assert.equal(covered.afterBridgeMonthlyExtra, 0);
  assert.equal(covered.monthlyExtra, null);
});

test('잘못된 날짜·원 단위 금액·안전 범위를 넘는 합계를 거부한다', () => {
  for (const amount of [1.1, -1, NaN, null, '', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => run([entry('현금', today, 'in', amount)]), RangeError);
  }
  for (const date of ['2027-12-31', '2028-04-01', '2028-02-31']) {
    assert.throws(() => run([entry('현금', date, 'in', 1)]), RangeError);
  }
  assert.throws(() => run([entry('현금', today, 'in', Number.MAX_SAFE_INTEGER),
    entry('대출', today, 'in', 1)]), RangeError);
});
