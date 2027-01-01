import { parseMoney } from './housingFunding.js';
import { buildLedger, isPlanDate, savingDates } from './housingLedger.js';

export const sourceLabels = {
  cost: '부대비용', spending: '지출 계획', asset: '자산 현금화',
  saving: '일시 저축', loan: '신규 대출', deposit: '보증금 순반환', other: '기타 입금',
};
export const isExpense = row => ['cost', 'spending'].includes(row.kind);
export const asWon = value => `${value.toLocaleString('ko-KR')}원`;
export const toManwon = value => {
  const whole = Math.floor(value / 10000);
  const fraction = String(value % 10000).padStart(4, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : String(whole);
};

export function sourceRow(kind, record, id) {
  const asset = kind === 'asset';
  return {
    id, kind, label: (asset ? record.name : record.title) || sourceLabels[kind],
    sourceId: String(record.id).trim(), sourceAmount: Number(record.amount),
    ...(asset ? {} : { sourceDate: record.dueDate }),
    date: asset ? '' : record.dueDate, amount: asset ? '' : toManwon(Number(record.amount)),
    confirmed: false, enabled: true,
  };
}

export function overlapChecks(plan) {
  const rows = plan.rows.filter(row => row.enabled && (isExpense(row) || !plan.confirmedOnly || row.confirmed));
  const costs = rows.filter(isExpense);
  const manualClosing = !plan.closingSource;
  return {
    separateCash: rows.some(row => row.kind === 'asset') &&
      ((!plan.confirmedOnly || plan.cashConfirmed) && parseMoney(plan.cashAmount) > 0 ||
        rows.some(row => !isExpense(row) && row.kind !== 'asset')),
    separateCosts: !(manualClosing && plan.aggregate) && costs.some(row => row.kind === 'spending') &&
      (manualClosing || costs.some(row => row.kind === 'cost')),
    separateSavings: rows.some(row => row.kind === 'saving') &&
      (!plan.confirmedOnly || plan.monthlyConfirmed) && parseMoney(plan.monthlyAmount) > 0,
  };
}

function verifySource(row, context, amount) {
  const asset = row.kind === 'asset';
  const status = asset ? context.assetStatus : context.spendingStatus;
  const items = asset ? context.assets : context.spending;
  if (status !== 'ready') return status === 'loading' ? '원본 조회 중' : '원본 조회 실패 · 다시 불러오세요.';
  const found = items.filter(item => item?.id != null && String(item.id).trim() === row.sourceId);
  if (!row.sourceId || found.length !== 1) return found.length > 1 ? '원본 번호 중복' : '원본을 찾을 수 없어요.';
  const source = found[0];
  const value = Number(source.amount);
  if (!Number.isSafeInteger(value) || value <= 0) return '원본 금액 확인 필요';
  if (asset) {
    if (['DEBT', 'LOAN'].includes(source.category)) return '부채는 자금으로 쓸 수 없어요.';
    if (amount > value) return `현재 평가액 ${asWon(value)} 초과`;
  } else {
    if (source.paid || source.isPaid) return '이미 납부한 지출';
    if (!isPlanDate(source.dueDate)) return '원본 납부일 확인 필요';
    if (row.sourceAmount !== value || row.sourceDate !== source.dueDate) return '지출 계획 변경 · 원본을 다시 확인하세요.';
    if (isPlanDate(context.dueDate) && source.dueDate > context.dueDate) return '원본 납부일이 잔금일 이후예요.';
  }
  return null;
}

// Resolve source eligibility before either scenario is sent to the dated ledger.
// All allocations are explicit. Linked records are never modified or summed directly.
export function projectHousing(plan, context) {
  const { today } = context;
  const { dueDate, firstSavingDate } = plan;
  const issues = [];
  const excluded = [];
  const events = [];
  const skip = (id, label, reason, needsReview = false) => {
    const message = { id, label, reason };
    excluded.push(message);
    if (needsReview) issues.push(message);
  };
  const problem = (id, label, reason) => issues.push({ id, label, reason });
  const validPeriod = isPlanDate(dueDate) && dueDate >= today;
  const checks = overlapChecks(plan);
  const cash = parseMoney(plan.cashAmount);
  const closing = plan.rows.find(row => row.kind === 'spending' && row.id === plan.closingSource);
  const manual = !plan.closingSource;
  const amount = parseMoney(plan.closingAmount);
  if (!validPeriod) problem('due', '잔금일', !dueDate ? '날짜를 입력하세요.' : '오늘부터 2199년까지의 날짜를 입력하세요.');
  if (cash === null) problem('cash', '현재 배정 현금', '실제 남은 금액을 입력하세요. 없으면 0을 입력하세요.');
  else if (plan.legacyCashPending) problem('cash', '기존 배정금', '이전 계산기 금액 중 오늘 바로 쓸 수 있는 현금을 확인하세요.');
  if (manual && !amount) problem('closing', '잔금', '납부할 금액을 입력하세요.');
  if (!manual && !closing) problem('closing', '잔금', '연결한 지출 항목을 확인하세요.');
  if (checks.separateCash && !plan.separateCash) problem('separateCash', '현금과 자산', '같은 자금을 두 번 넣지 않았는지 확인하세요.');
  if (checks.separateCosts && !plan.separateCosts) problem('separateCosts', '지출 계획', '직접 입력한 비용과 겹치지 않는지 확인하세요.');
  if (checks.separateSavings && !plan.separateSavings) problem('separateSavings', '저축', '일시 저축과 월 저축이 별도 자금인지 확인하세요.');
  const blocked = issues.length > 0;
  if (cash !== null) {
    if (plan.confirmedOnly && !plan.cashConfirmed) skip('cash', '현재 배정 현금', '가정한 유입 제외');
    else events.push({ id: 'cash', label: '현재 배정 현금', date: today, amount: cash, confirmed: plan.cashConfirmed, direction: 'in' });
  }
  if (manual && amount) {
    events.push({ id: 'closing', label: plan.aggregate ? '잔금·비용 합계' : '잔금', date: dueDate, amount, confirmed: plan.closingConfirmed, direction: 'out' });
  } else if (!manual && plan.closingAmount) {
    skip('closing', '직접 입력한 잔금', '선택한 지출을 잔금으로 사용해요.');
  }

  const seen = new Set();
  const fingerprints = new Set();
  const fingerprint = (label, date, value, direction) => {
    const name = label.replace(/\s/g, '').toLowerCase();
    const closingAlias = direction === 'out' && /^(입주|분양|아파트|광명입주)잔금$/.test(name);
    return JSON.stringify([closingAlias ? '잔금' : name, date, value, direction]);
  };
  const dates = savingDates(firstSavingDate, today, dueDate);
  const monthly = parseMoney(plan.monthlyAmount);
  const includeMonthly = !plan.confirmedOnly || plan.monthlyConfirmed;
  for (const event of events) fingerprints.add(fingerprint(event.label, event.date, event.amount, event.direction));
  if (monthly > 0 && includeMonthly) {
    for (const date of dates) fingerprints.add(fingerprint('월 저축', date, monthly, 'in'));
  }
  // Give the closing item priority even in case of duplicate references in saved data.
  const rows = closing ? [closing, ...plan.rows.filter(row => row !== closing)] : plan.rows;
  for (const row of rows) {
    const { id, label, kind, confirmed } = row;
    const expense = isExpense(row);
    const direction = expense ? 'out' : 'in';
    const isClosing = row === closing;
    const date = isClosing ? dueDate : row.date;
    const value = parseMoney(row.amount);
    const omit = (reason, review = false) => skip(id, label || sourceLabels[kind], reason, review || isClosing);
    if (!row.enabled) { omit('계획에서 제외함'); continue; }
    if (expense && manual && plan.aggregate) { omit('잔금·비용 합계에 포함된 것으로 처리'); continue; }
    if (!expense && plan.confirmedOnly && !confirmed) { omit('가정한 유입 제외'); continue; }
    if (['asset', 'spending'].includes(kind)) {
      const key = kind + ':' + String(row.sourceId).trim();
      if (seen.has(key)) { omit('같은 원본이 이미 연결되어 있어요.', true); continue; }
      seen.add(key);
      const reason = verifySource(row, { ...context, dueDate }, value);
      if (reason) { omit(reason, true); continue; }
    }
    if (!label.trim()) { omit('항목명 미입력', true); continue; }
    if (!value) { omit(row.amount.trim() ? '0보다 큰 금액을 만원 단위로 입력하세요.' : '금액 미입력', true); continue; }
    if (!isPlanDate(date)) { omit('날짜 미입력 또는 오류', true); continue; }
    if (validPeriod && date > dueDate) { omit(`${date} · 잔금일 이후`); continue; }
    if (!expense && date < today) { omit('지난 유입 · 현재 현금 반영 여부 확인', true); continue; }
    const effectiveDate = date < today ? today : date;
    const key = fingerprint(label, effectiveDate, value, direction);
    if (fingerprints.has(key)) { omit('이름·날짜·금액이 같은 중복 항목', true); continue; }
    fingerprints.add(key);
    events.push({
      id, label: isClosing ? `잔금 · ${label}` : label, kind, direction, date: effectiveDate,
      amount: value, confirmed, overdue: date < today ? date : null,
    });
  }

  if (plan.monthlyAmount.trim() && monthly === null) skip('monthly', '월 저축', '금액 형식 오류', true);
  else if (monthly > 0 && !includeMonthly) skip('monthly', '월 저축', '가정한 유입 제외');
  else if (monthly > 0 && !dates.length) skip('monthly', '월 저축', '잔금일까지 저축할 날짜가 없어요.', !isPlanDate(firstSavingDate));
  if (firstSavingDate && !isPlanDate(firstSavingDate) && !monthly) problem('monthly', '월 저축', '첫 입금일을 확인하세요.');
  const result = { issues, excluded, dates, checks, ledger: null, monthlyTarget: null, afterBridgeTarget: null, monthly };
  if (blocked || (!manual && !events.some(event => event.id === plan.closingSource))) return result;
  const timeline = entries => buildLedger({ events: entries, today, dueDate, firstSavingDate });
  try {
    // Solve for the total monthly saving independently from the user's existing plan.
    const base = timeline(events);
    result.monthlyTarget = base.monthlyExtra;
    result.afterBridgeTarget = base.afterBridgeMonthlyExtra;
    if (monthly > 0 && includeMonthly) {
      for (const date of dates) events.push({ id: 'monthly-' + date, label: '월 저축', date, direction: 'in', amount: monthly, confirmed: plan.monthlyConfirmed });
    }
    result.ledger = timeline(events);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    problem('total', '합계', error.message);
  }
  return result;
}
