export const HOUSING_PLAN_KEY = 'money-di-housing-plan-v1';
export const emptyHousingPlan = () => ({ dueDate: '', required: '', current: '', savings: '', loan: '', deposit: '' });

export function readHousingPlan() {
  const empty = emptyHousingPlan();
  try {
    const saved = JSON.parse(localStorage.getItem(HOUSING_PLAN_KEY));
    return Object.fromEntries(Object.entries(empty).map(([key, value]) => [
      key, typeof saved?.[key] === 'string' ? saved[key] : value,
    ]));
  } catch {
    return empty;
  }
}

// Inputs are in 만원. Convert to whole won before performing arithmetic.
export function parseMoney(value) {
  const raw = value.trim();
  if (!/^\d{1,11}(?:\.\d{1,4})?$/.test(raw)) return null;
  const [whole, fraction = ''] = raw.split('.');
  return Number(whole) * 10000 + Number(fraction.padEnd(4, '0'));
}

export function calculateHousingFunding(plan) {
  const required = parseMoney(plan.required);
  const current = parseMoney(plan.current);
  const optional = ['savings', 'loan', 'deposit'].map(key => plan[key].trim() ? parseMoney(plan[key]) : 0);
  if (!required || current === null || optional.includes(null)) return null;

  const [savings, loan, deposit] = optional;
  const withoutDeposit = current + savings + loan;
  const summarize = available => ({
    available,
    shortage: Math.max(0, required - available),
    surplus: Math.max(0, available - required),
    percent: available >= required ? 100 : Math.min(99.9, Math.floor((available / required) * 1000) / 10),
  });
  return { required, onTime: summarize(withoutDeposit + deposit), delayed: summarize(withoutDeposit) };
}
