import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyScenario, HOUSING_PLANNER_KEY, readHousingPlanner, saveHousingPlanner } from '../src/utils/housingPlanStorage.js';
import { HOUSING_PLAN_KEY } from '../src/utils/housingFunding.js';

const timelineKey = 'money-di-housing-timeline-v1';
const legacy = { dueDate: '2028-03-30', required: '75000', current: '10000.1234', savings: '3000', loan: '20000', deposit: '17000' };
function memoryStorage(data = {}) {
  const entries = new Map(Object.entries(data));
  return {
    entries,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
}

test('기존 총액은 세부 비용이나 매월 저축으로 증식하지 않고 날짜 미확정 상태로 이전한다', () => {
  const storage = memoryStorage({ [HOUSING_PLAN_KEY]: JSON.stringify(legacy), [timelineKey]: 'old' });
  const doc = readHousingPlanner(storage);
  assert.equal(storage.entries.size, 2);
  const [a] = doc.scenarios;
  assert.equal(a.aggregate, true);
  assert.equal(a.closingAmount, legacy.required);
  assert.equal(a.dueDate, legacy.dueDate);
  assert.equal(a.cashAmount, legacy.current);
  assert.equal(a.legacyCashPending, true);
  assert.equal(a.monthlyAmount, '');
  assert.deepEqual(a.rows.map(row => [row.kind, row.amount, row.date, row.confirmed, row.enabled]), [
    ['saving', '3000', '', false, true], ['deposit', '17000', '', false, true], ['loan', '20000', '', false, true],
  ]);
  assert.deepEqual(doc.legacy, legacy);
  a.rows[0].amount = '3100';
  saveHousingPlanner(doc, storage);
  assert.equal(storage.getItem(HOUSING_PLAN_KEY), JSON.stringify(legacy));
  assert.equal(storage.getItem(timelineKey), 'old');
  assert.deepEqual(readHousingPlanner(storage), doc);
});

test('미입력과 명시적인 0을 구분하고 원본을 반복해서 더하지 않는다', () => {
  const storage = memoryStorage({ [HOUSING_PLAN_KEY]: JSON.stringify({ savings: '0', current: '0', deposit: ' ' }) });
  const doc = readHousingPlanner(storage);
  assert.equal(doc.scenarios[0].aggregate, false);
  assert.equal(doc.scenarios[0].cashAmount, '0');
  assert.equal(doc.scenarios[0].legacyCashPending, undefined);
  assert.equal(doc.scenarios[0].rows[0].enabled, false);
  assert.deepEqual(doc.scenarios[0].rows.map(row => row.amount), ['0']);
  doc.scenarios[0].rows = [];
  saveHousingPlanner(doc, storage);
  assert.deepEqual(readHousingPlanner(storage).scenarios[0].rows, []);
});

test('두 계획의 미완성 숫자·선택 자산·활성 탭을 복원하되 조회 상태와 원본 사본은 저장하지 않는다', () => {
  const storage = memoryStorage();
  const a = { ...emptyScenario(), cashAmount: '12.', closingSource: '13', rows: [
    { id: 'a1', kind: 'asset', label: '예금', confirmed: false, enabled: true, date: '', amount: '', sourceId: '3', sourceAmount: 10000000 },
  ] };
  const b = { ...emptyScenario(), confirmedOnly: true };
  saveHousingPlanner({ scenarios: [a, b], active: 1, dirty: true, legacy, storageError: '오류' }, storage);
  assert.deepEqual(JSON.parse(storage.getItem(HOUSING_PLANNER_KEY)), { scenarios: [a, b], active: 1 });
  assert.deepEqual(readHousingPlanner(storage), { scenarios: [a, b], active: 1, dirty: false, storageError: '', legacy: null });
});

test('손상된 계획과 충돌하는 식별자는 오류로 표시하고 새 계획으로 덮어쓰지 않는다', () => {
  const row = { id: 'r', kind: 'other', label: '', date: '', amount: '', confirmed: false, enabled: true };
  const invalid = [
    '{', 'null', JSON.stringify({ scenarios: [emptyScenario()], active: 1 }),
    ...[[row, row], [{ ...row, id: 'closing' }], [{ ...row, amount: null }], [null]]
      .map(rows => JSON.stringify({ scenarios: [{ ...emptyScenario(), rows }], active: 0 })),
  ];
  for (const raw of invalid) {
    const storage = memoryStorage({ [HOUSING_PLANNER_KEY]: raw });
    const doc = readHousingPlanner(storage);
    assert.ok(doc.storageError);
    assert.throws(() => saveHousingPlanner(doc, storage));
    assert.equal(storage.getItem(HOUSING_PLANNER_KEY), raw);
  }
});

test('저장 공간 접근 거부와 용량 부족 시 입력을 유지하고 오류를 반환한다', () => {
  const denied = { getItem() { throw new Error('denied'); } };
  assert.ok(readHousingPlanner(denied).storageError);
  const storage = memoryStorage();
  const doc = readHousingPlanner(storage);
  doc.scenarios[0].dueDate = '2027-08-31';
  storage.setItem = () => { throw new Error('quota'); };
  assert.throws(() => saveHousingPlanner(doc, storage), /quota/);
  assert.equal(doc.scenarios[0].dueDate, '2027-08-31');
  assert.equal(storage.entries.size, 0);
});
