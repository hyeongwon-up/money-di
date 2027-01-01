import { emptyHousingPlan, HOUSING_PLAN_KEY, parseMoney } from './housingFunding.js';

export const HOUSING_PLANNER_KEY = 'money-di-housing-plan-v2';

export const emptyScenario = () => ({
  dueDate: '', closingAmount: '', closingConfirmed: false, aggregate: false, closingSource: '',
  cashAmount: '', cashConfirmed: false, firstSavingDate: '', monthlyAmount: '', monthlyConfirmed: false,
  rows: [], separateCash: false, separateCosts: false, separateSavings: false, confirmedOnly: false,
});

const rowKinds = new Set(['cost', 'spending', 'asset', 'saving', 'loan', 'deposit', 'other']);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Validate the shape, not the completeness of a draft. Unfinished decimal
// amounts, unknown dates, and unchecked assumptions must survive a reload.
function validScenario(plan) {
  if (!isObject(plan) || !Array.isArray(plan.rows)) return false;
  const template = emptyScenario();
  if (!Object.keys(template).every(key => typeof plan[key] === typeof template[key])) return false;
  if (plan.legacyCashPending !== undefined && typeof plan.legacyCashPending !== 'boolean') return false;
  const ids = new Set(['cash', 'closing', 'monthly']);
  for (const row of plan.rows) {
    if (!isObject(row) || !rowKinds.has(row.kind) || typeof row.id !== 'string' || !row.id.trim() || ids.has(row.id)
      || !['label', 'date', 'amount'].every(key => typeof row[key] === 'string')
      || typeof row.confirmed !== 'boolean' || typeof row.enabled !== 'boolean'
      || (row.sourceId !== undefined && typeof row.sourceId !== 'string')
      || (row.sourceDate !== undefined && typeof row.sourceDate !== 'string')
      || (row.sourceAmount !== undefined && (!Number.isSafeInteger(row.sourceAmount) || row.sourceAmount < 0))) return false;
    ids.add(row.id);
  }
  return true;
}

function parsePlanner(raw) {
  const value = JSON.parse(raw);
  if (!Array.isArray(value?.scenarios) || ![1, 2].includes(value.scenarios.length)
    || !value.scenarios.every(validScenario) || !Number.isInteger(value.active)
    || !value.scenarios[value.active]) throw new Error('입주 계획 형식 오류');
  return { scenarios: value.scenarios, active: value.active };
}

function fromLegacy(legacy) {
  const plan = emptyScenario();
  if (!legacy) return plan;
  plan.dueDate = legacy.dueDate;
  // The previous requirement covered every cost; it was not just the balance.
  plan.closingAmount = legacy.required;
  plan.aggregate = Boolean(legacy.required.trim());
  plan.cashAmount = legacy.current;
  // "Available by closing" in the old calculator did not mean available today.
  if (parseMoney(legacy.current) > 0) plan.legacyCashPending = true;
  for (const [key, kind, label] of [
    ['savings', 'saving', '추가 저축 총액'],
    ['deposit', 'deposit', '보증금 반환 순액'],
    ['loan', 'loan', '새 대출'],
  ]) {
    if (legacy[key].trim()) plan.rows.push({
      id: `legacy-${key}`, kind, label, date: '', amount: legacy[key], confirmed: false, enabled: parseMoney(legacy[key]) !== 0,
    });
  }
  return plan;
}

export function readHousingPlanner(storage) {
  const doc = { scenarios: [emptyScenario()], active: 0, legacy: null, storageError: '', dirty: false };
  let raw;
  try {
    storage ??= globalThis.localStorage;
    raw = storage.getItem(HOUSING_PLANNER_KEY);
  } catch {
    doc.storageError = '이 브라우저의 저장 공간에 접근할 수 없어요. 입력한 내용은 화면에서만 유지돼요.';
    return doc;
  }
  try {
    const previous = storage.getItem(HOUSING_PLAN_KEY);
    if (previous !== null) {
      const saved = JSON.parse(previous);
      const legacy = emptyHousingPlan();
      if (!isObject(saved) || !Object.keys(legacy).some(key => typeof saved[key] === 'string')) throw new Error();
      for (const key of Object.keys(legacy)) {
        if (typeof saved[key] === 'string') legacy[key] = saved[key];
        else if (saved[key] !== undefined) doc.storageError = '이전 계산기의 일부 값을 읽지 못했어요. 원본은 유지돼요.';
      }
      doc.legacy = legacy;
    }
  } catch {
    doc.storageError = '이전 계산기의 입력값을 읽지 못했어요. 원본은 유지돼요.';
  }
  if (raw === null) doc.scenarios = [fromLegacy(doc.legacy)];
  else {
    try { Object.assign(doc, parsePlanner(raw)); }
    catch { doc.storageError = '저장된 입주 계획을 읽지 못했어요. 원본 보호를 위해 덮어쓰지 않아요.'; }
  }
  return doc;
}

export function saveHousingPlanner({ scenarios, active }, storage) {
  storage ??= globalThis.localStorage;
  // Recheck before every explicit save, including after a failed initial read.
  const existing = storage.getItem(HOUSING_PLANNER_KEY);
  if (existing !== null) parsePlanner(existing);
  const serialized = JSON.stringify({ scenarios, active });
  parsePlanner(serialized);
  storage.setItem(HOUSING_PLANNER_KEY, serialized);
}
