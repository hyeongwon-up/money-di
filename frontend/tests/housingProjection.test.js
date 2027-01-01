import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyScenario, readHousingPlanner } from '../src/utils/housingPlanStorage.js';
import { HOUSING_PLAN_KEY } from '../src/utils/housingFunding.js';
import { projectHousing, sourceRow } from '../src/utils/housingProjection.js';

// Calendar dates are supplied as Korean local days. Drafts use 만원, linked
// records and the resulting ledger use whole won.
const today = '2028-01-31';
const dueDate = '2028-03-31';
const context = { today, assetStatus: 'ready', spendingStatus: 'ready', assets: [], spending: [] };
const scenario = { ...emptyScenario(), dueDate, closingAmount: '100', cashAmount: '0', cashConfirmed: true };
const project = (changes = {}, sources = {}) =>
  projectHousing({ ...scenario, ...changes }, { ...context, ...sources });
const item = (kind, amount, date, label = kind) =>
  ({ id: label, label, kind, amount, date, enabled: true, confirmed: false });
const account = Object.freeze({ id: 7, name: '외화 예금', currency: 'USD', amount: 600001, category: 'SAVINGS' });
const cost = Object.freeze({ id: 7, title: '이사비', amount: 123456, dueDate: '2028-02-29', paid: false });
const allocation = { ...sourceRow('asset', account, 'a'), amount: '37.1234', date: today };
const linkedCost = sourceRow('spending', cost, 's');

test('잔금일·잔금·현재 현금이 없거나 잘못되면 결과를 확정하지 않고, 현금 0원은 인정한다', () => {
  for (const patch of [{ dueDate: '' }, { dueDate: '2028-02-30' }, { dueDate: '2028-01-30' },
    { closingAmount: '' }, { closingAmount: '0' }, { cashAmount: '' }, { cashAmount: '-1' }]) {
    const result = project(patch);
    assert.equal(result.ledger, null);
    assert.ok(result.issues.length > 0);
  }
  const result = project({ dueDate: today, closingAmount: '0.0001' });
  assert.equal(result.ledger.balance, -1);
  assert.deepEqual(result.ledger.firstShortfall, { date: today, amount: 1 });
  assert.equal(result.monthlyTarget, null);
  assert.equal(result.monthly, null);
});

test('날짜·금액이 빠진 항목과 과거 유입은 확인 대상으로 남기고, 제외된 항목을 더하지 않는다', () => {
  const result = project({ rows: [
    item('deposit', '50', ''), item('cost', '', dueDate), item('loan', '10', '2028-01-30'),
    item('other', '20', '2028-04-01'), { ...item('saving', '100', today), enabled: false },
  ] });
  assert.equal(result.ledger.balance, -1000000);
  assert.deepEqual(result.issues.map(issue => issue.id).sort(), ['cost', 'deposit', 'loan']);
  assert.equal(result.excluded.length, 5);
});

test('자산은 배정한 현금화 금액만 반영하고 같은 번호의 지출은 별개의 원본으로 처리한다', () => {
  const sources = { assets: [account], spending: [cost] };
  const untouched = project({}, sources);
  assert.equal(untouched.ledger.income, 0);
  assert.equal(untouched.ledger.expense, 1000000);
  const selected = project({ rows: [allocation, linkedCost], separateCosts: true }, sources);
  assert.equal(selected.ledger.income, 371234);
  assert.equal(selected.ledger.expense, 1123456);
  assert.equal(selected.ledger.balance, -752222);
  assert.equal(selected.issues.length, 0);
  assert.equal(sourceRow('asset', account, 'fresh').amount, '');
});

test('현재 평가액 초과, 부채, 삭제·중복된 원본 및 조회 실패는 저축 재원으로 쓰지 않는다', () => {
  for (const patch of [
    { assets: [{ ...account, amount: 371233 }] },
    { assets: [{ ...account, category: 'DEBT' }] },
    { assets: [{ ...account, category: 'LOAN' }] },
    { assets: [account, account] }, { assets: [] },
    { assets: [account], assetStatus: 'error' },
  ]) {
    const result = project({ rows: [allocation] }, patch);
    assert.equal(result.ledger.income, 0);
    assert.ok(result.issues.some(issue => issue.id === allocation.id));
  }
  const result = project({ rows: [allocation] }, { assets: [{ ...account, amount: 371234 }] });
  assert.equal(result.ledger.income, 371234);
});

test('같은 원본을 다른 이름·날짜로 연결해도 한 번만 계산하며 수동 중복도 표시한다', () => {
  const result = project({ separateCosts: true, rows: [
    allocation, { ...allocation, id: 'a2', date: dueDate, label: '예금 인출' },
    linkedCost, { ...linkedCost, id: 's2', label: '이사 잔금', date: today },
    item('cost', '12.3456', cost.dueDate, ' 이 사 비 '), item('cost', '100', dueDate, '잔금'),
  ] }, { assets: [account], spending: [cost] });
  assert.equal(result.ledger.income, 371234);
  assert.equal(result.ledger.expense, 1123456);
  assert.equal(result.excluded.length, 4);
});

test('미납 기한 경과분은 오늘 필요하고, 납부 완료·원본 변경·연결 단절은 확인 전 제외한다', () => {
  const overdue = { ...cost, dueDate: '2027-12-20' };
  const plan = { rows: [sourceRow('spending', overdue, 'past')], separateCosts: true };
  const active = project(plan, { spending: [overdue] });
  assert.deepEqual(active.ledger.firstShortfall, { date: today, amount: cost.amount });
  assert.equal(active.ledger.rows.find(row => row.id === 'past').overdue, overdue.dueDate);
  for (const sources of [
    { spending: [{ ...overdue, paid: true }] }, { spending: [{ ...overdue, isPaid: true }] },
    { spending: [{ ...overdue, amount: 200 }] }, { spending: [cost] },
    { spending: [overdue], spendingStatus: 'loading' }, { spending: [] },
  ]) {
    const result = project(plan, sources);
    assert.equal(result.ledger.expense, 1000000);
    assert.ok(result.issues.some(issue => issue.id === 'past'));
  }
});

test('지출 계획으로 잔금을 지정하면 원래 잔금과 중복하지 않고 연결이 끊기면 계산을 멈춘다', () => {
  const payment = { ...cost, title: '분양 대금', amount: 500001, dueDate };
  const linked = sourceRow('spending', payment, 'final');
  const plan = { closingSource: linked.id, rows: [{ ...linked, id: 'another', amount: '5' }, linked] };
  const result = project(plan, { spending: [payment] });
  assert.equal(result.ledger.expense, payment.amount);
  assert.equal(result.ledger.rows.filter(row => row.direction === 'out').length, 1);
  assert.ok(result.excluded.some(entry => entry.id === 'closing'));
  assert.equal(project(plan, { spending: [{ ...payment, paid: true }] }).ledger, null);
  assert.equal(project({ ...plan, rows: [] }).ledger, null);
});

test('직접 입력과 연결 금액이 겹칠 수 있으면 각각 중복 여부를 확인할 때까지 합산을 보류한다', () => {
  const inputs = { cashAmount: '10', monthlyAmount: '2', firstSavingDate: today,
    rows: [allocation, linkedCost, item('saving', '4', dueDate)] };
  const sources = { assets: [account], spending: [cost] };
  const gates = { separateCash: true, separateCosts: true, separateSavings: true };
  for (const key of Object.keys(gates)) {
    const result = project({ ...inputs, ...gates, [key]: false }, sources);
    assert.equal(result.ledger, null);
    assert.ok(result.issues.some(issue => issue.id === key));
  }
  const reviewed = project({ ...inputs, ...gates }, sources);
  assert.equal(reviewed.ledger.income, 100000 + 371234 + 3 * 20000 + 40000);
  assert.equal(reviewed.ledger.expense, 1000000 + cost.amount);
});

test('기존 계산기 필요 총액에는 별도 입력·연결한 비용을 다시 더하지 않는다', () => {
  const legacy = { required: '200', current: '100', savings: '5', dueDate };
  const [plan] = readHousingPlanner({ getItem: key => key === HOUSING_PLAN_KEY ? JSON.stringify(legacy) : null }).scenarios;
  plan.rows.push(linkedCost, item('cost', '10', today));
  const pending = projectHousing(plan, { ...context, spending: [cost] });
  assert.equal(pending.ledger, null);
  assert.ok(pending.issues.some(issue => issue.id === 'cash'));
  assert.equal(plan.cashAmount, '100');
  plan.legacyCashPending = false;
  const result = projectHousing(plan, { ...context, spending: [cost] });
  assert.equal(result.ledger.expense, 2000000);
  assert.equal(result.ledger.balance, -1000000);
  assert.ok(result.issues.some(issue => issue.id === 'legacy-savings'));
});

test('확정 유입만 보는 경우 가정한 현금·대출·월 저축은 빼고 예상 지출은 유지한다', () => {
  const inputs = { cashAmount: '5', cashConfirmed: false, firstSavingDate: today, monthlyAmount: '1',
    rows: [{ ...item('deposit', '40', dueDate), confirmed: true },
      item('loan', '50', today), item('cost', '2', today)] };
  const assumed = project(inputs);
  const conservative = project({ ...inputs, confirmedOnly: true });
  assert.equal(assumed.ledger.income, 980000);
  assert.equal(conservative.ledger.income, 400000);
  assert.equal(conservative.ledger.expense, 1020000);
  assert.equal(conservative.ledger.firstShortfall.amount, 20000);
  assert.deepEqual(conservative.excluded.map(entry => entry.id).sort(), ['cash', 'loan', 'monthly']);
});

test('보증금은 실제 가용일에만 반영하고 잔금일을 넘기거나 날짜가 없으면 충당되지 않는다', () => {
  for (const [date, expected] of [[dueDate, 500000], ['2028-04-01', -1000000], ['', -1000000]]) {
    const result = project({ rows: [item('deposit', '150', date)] });
    assert.equal(result.ledger.balance, expected);
    assert.equal(result.issues.length, date === '' ? 1 : 0);
  }
});

test('월 저축 총 목표와 추가 필요액을 구별하고 추가 저축으로 막을 수 없는 선납금도 드러낸다', () => {
  const plan = { firstSavingDate: today, monthlyAmount: '10' };
  const result = project(plan);
  assert.equal(result.ledger.savingCount, 3);
  assert.equal(result.ledger.income, 300000);
  assert.equal(result.monthlyTarget, 333334);
  assert.equal(result.ledger.monthlyExtra, 233334);
  const noDate = project({ ...plan, firstSavingDate: '' });
  assert.equal(noDate.ledger.income, 0);
  assert.equal(noDate.monthlyTarget, null);
  assert.ok(noDate.issues.some(issue => issue.id === 'monthly'));
  const early = project({ ...plan, firstSavingDate: '2028-02-01', rows: [item('cost', '7', today)] });
  assert.equal(early.ledger.bridge, 70000);
  assert.equal(early.monthlyTarget, null);
  assert.equal(early.afterBridgeTarget, 500000);
  assert.equal(early.ledger.afterBridgeMonthlyExtra, 400000);
  assert.equal(early.ledger.balance, -870000);
});

test('확정 유입만 반영할 때 이미 제외한 가정 자금은 중복 확인을 요구하지 않는다', () => {
  const result = project({ confirmedOnly: true, cashAmount: '30', monthlyAmount: '4', firstSavingDate: today,
    rows: [allocation, { ...item('saving', '7', dueDate), confirmed: true }] }, { assets: [account] });
  assert.deepEqual(result.checks, { separateCash: false, separateCosts: false, separateSavings: false });
  assert.equal(result.ledger.income, 370000);
  assert.equal(result.ledger.monthlyExtra, 210000);
});

test('배정 현금·반복 저축·입주 잔금을 동일 금액과 날짜로 다시 넣어도 한 번만 계산한다', () => {
  const final = { ...cost, title: '입주 잔금', amount: 1000000, dueDate };
  const result = project({ cashAmount: '1', monthlyAmount: '3', firstSavingDate: today,
    separateCosts: true, rows: [item('other', '1', today, '현재 배정 현금'),
      item('other', '3', '2028-02-29', '월 저축'), sourceRow('spending', final, 'balance')] },
    { spending: [final] });
  assert.equal(result.ledger.income, 100000);
  assert.equal(result.ledger.expense, 1000000);
  assert.equal(result.excluded.length, 3);
  assert.ok(result.excluded.every(item => item.reason.includes('중복')));
});

test('잔금일 미정일 때는 원본 지출을 잔금일 이후 지출로 오인하지 않는다', () => {
  const result = project({ rows: [linkedCost], dueDate: '', separateCosts: true }, { spending: [cost] });
  assert.equal(result.ledger, null);
  assert.deepEqual(result.issues.map(entry => entry.id), ['due']);
  assert.equal(result.excluded.length, 0);
});
