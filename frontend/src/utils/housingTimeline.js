export const HOUSING_TIMELINE_KEY = 'money-di-housing-timeline-v1';

export const HOUSING_MILESTONES = [
  { id: 'renewal', label: '전세 갱신 증액분' },
  { id: 'installment5', label: '중도금 5차' },
  { id: 'installment6', label: '중도금 6차' },
  { id: 'closing', label: '입주 잔금' },
];

export const emptyHousingTimeline = () => ({
  currentCash: '', monthlySavings: '', firstSavingDate: '',
  depositGross: '', depositDebt: '', depositDate: '',
  newLoan: '', newLoanDate: '',
  interimDebt: '', closingCosts: '',
  milestones: Object.fromEntries(HOUSING_MILESTONES.map(({ id }) => [id, { date: '', amount: '', paid: false }])),
});

export function readHousingTimeline(storage) {
  const empty = emptyHousingTimeline();
  try {
    const saved = JSON.parse((storage ?? globalThis.localStorage).getItem(HOUSING_TIMELINE_KEY));
    for (const key of Object.keys(empty)) {
      if (key !== 'milestones' && typeof saved?.[key] === 'string') empty[key] = saved[key];
    }
    for (const { id } of HOUSING_MILESTONES) {
      const entry = saved?.milestones?.[id];
      for (const key of ['date', 'amount']) {
        if (typeof entry?.[key] === 'string') empty.milestones[id][key] = entry[key];
      }
      empty.milestones[id].paid = entry?.paid === true;
    }
  } catch {
    return emptyHousingTimeline();
  }
  return empty;
}

// Use whole won, not floating-point 만원.
const toWon = value => {
  const raw = value.trim();
  if (!raw) return 0;
  if (!/^\d{1,8}(?:\.\d{1,4})?$/.test(raw)) return null;
  const [whole, fraction = ''] = raw.split('.');
  return Number(whole) * 10000 + Number(fraction.padEnd(4, '0'));
};

const dateParts = value => {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.toISOString().slice(0, 10) === value ? [year, month, day] : null;
};

export function monthlyTransfers(first, due) {
  const start = dateParts(first);
  const end = dateParts(due);
  if (!start || !end || first > due) return 0;
  const [startYear, startMonth, day] = start;
  const [year, month, dueDay] = end;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return (year - startYear) * 12 + month - startMonth + Number(dueDay >= Math.min(day, lastDay));
}

export function calculateHousingTimeline(plan) {
  const errors = {};
  const money = (value, key) => {
    const amount = toWon(value);
    if (amount === null) errors[key] = '0 이상, 소수점 넷째 자리까지 숫자로 입력해 주세요.';
    return amount ?? 0;
  };
  const checkDate = (value, needed, key) => {
    if ((needed || value) && !dateParts(value)) errors[key] = '2000~2099년 사이의 날짜를 입력해 주세요.';
  };
  const current = money(plan.currentCash, 'currentCash');
  const monthly = money(plan.monthlySavings, 'monthlySavings');
  const gross = money(plan.depositGross, 'depositGross');
  const depositDebt = money(plan.depositDebt, 'depositDebt');
  const loan = money(plan.newLoan, 'newLoan');
  const interimDebt = money(plan.interimDebt, 'interimDebt');
  const costs = money(plan.closingCosts, 'closingCosts');
  const refund = Math.max(0, gross - depositDebt);

  if (depositDebt > gross) errors.depositDebt = '전세대출 상환액은 돌려받을 보증금 이하여야 해요.';
  checkDate(plan.firstSavingDate, monthly > 0, 'firstSavingDate');
  checkDate(plan.depositDate, refund > 0, 'depositDate');
  checkDate(plan.newLoanDate, loan > 0, 'newLoanDate');

  const rows = HOUSING_MILESTONES.map(({ id, label }, order) => {
    const row = plan.milestones[id];
    const amount = money(row.amount, id + 'Amount');
    const total = amount + (id === 'closing' ? interimDebt + costs : 0);
    checkDate(row.date, total > 0, id + 'Date');
    return { id, label, order, due: row.date, total, paid: row.paid };
  });

  if (Object.keys(errors).length) return { errors, rows: [], refund };
  let required = 0;
  const result = rows.filter(row => row.total > 0).sort((a, b) => a.due.localeCompare(b.due) || a.order - b.order).map(row => {
    if (!row.paid) required += row.total;
    const savingsCount = monthlyTransfers(plan.firstSavingDate, row.due);
    // New loan is earmarked for move-in. Never fund pre-closing instalments with it.
    const closing = rows.find(entry => entry.id === 'closing');
    const loanEligible = !closing.paid && closing.due && closing.due <= row.due && plan.newLoanDate <= row.due
      && (closing.due < row.due || row.id === 'closing');
    const available = current + monthly * savingsCount + (loanEligible ? Math.min(loan, closing.total) : 0);
    const eligibleRefund = plan.depositDate && plan.depositDate <= row.due ? refund : 0;
    const summarize = funds => ({
      shortage: Math.max(0, required - funds),
      surplus: Math.max(0, funds - required),
      percent: required ? Math.min(100, Math.floor(funds / required * 1000) / 10) : null,
    });
    return { ...row, required, savingsCount, eligibleRefund, onTime: summarize(available + eligibleRefund), delayed: summarize(available) };
  });
  return { errors, rows: result, refund };
}
