// ISO calendar days, independent of the browser's time zone and local DST.
export function isPlanDate(value) {
  if (typeof value !== 'string' || !/^2[01]\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
}

export function savingDates(first, today, due) {
  if (![first, today, due].every(isPlanDate) || first > due || today > due) return [];
  const anchorDay = Number(first.slice(-2));
  const start = first > today ? first : today;
  const [year, month] = start.split('-').map(Number);
  const dates = [];
  // Reuse the original day every month: Jan 31 → Feb 28/29 → Mar 31.
  for (let index = month - 1; ; index += 1) {
    const date = new Date(Date.UTC(year, index + 1, 0));
    date.setUTCDate(Math.min(anchorDay, date.getUTCDate()));
    const day = date.toISOString().slice(0, 10);
    if (day > due) break;
    if (day >= start) dates.push(day);
  }
  return dates;
}

// The caller resolves eligibility, duplicates and scenario assumptions. Planned
// savings are already events; the schedule here only measures *extra* savings.
export function buildLedger({ events, today, dueDate, firstSavingDate }) {
  if (!isPlanDate(today) || !isPlanDate(dueDate) || today > dueDate) {
    throw new RangeError('계획 기간을 확인해 주세요.');
  }
  const dates = savingDates(firstSavingDate, today, dueDate);
  const ordered = [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.direction === b.direction) return 0;
    return a.direction === 'in' ? -1 : 1;
  });
  const rows = [];
  let income = 0;
  let expense = 0;
  let firstShortfall = null;
  let peakShortfall = null;
  let savingCount = 0;
  let extra = 0;
  let bridge = 0;
  for (const [index, event] of ordered.entries()) {
    const { amount, date, direction } = event;
    if (!isPlanDate(date) || date < today || date > dueDate ||
        !Number.isSafeInteger(amount) || amount < 0 || !['in', 'out'].includes(direction)) {
      throw new RangeError('입출금 날짜와 원 단위 금액을 확인해 주세요.');
    }
    if (direction === 'in') income += amount;
    else expense += amount;
    if (!Number.isSafeInteger(income) || !Number.isSafeInteger(expense)) {
      throw new RangeError('입출금 합계가 계산 가능한 범위를 넘었습니다.');
    }
    const running = income - expense;
    rows.push({ ...event, running });
    if (ordered[index + 1]?.date === date || running >= 0) continue;

    // Evaluate after all inflows and outflows of this day. A later loan can
    // repair the closing balance without fixing an earlier cash shortage.
    const deficit = { date, amount: -running };
    if (!firstShortfall) firstShortfall = deficit;
    if (!peakShortfall || deficit.amount > peakShortfall.amount) peakShortfall = deficit;
    while (savingCount < dates.length && dates[savingCount] <= date) savingCount += 1;
    if (!savingCount) bridge = Math.max(bridge, deficit.amount);
    // Once deposits begin, the pre-saving peak is final. Assume that amount
    // was supplied once up front and remains in the plan through closing.
    else extra = Math.max(extra, Math.ceil((deficit.amount - bridge) / savingCount));
  }
  return {
    rows, income, expense, balance: income - expense, firstShortfall, peakShortfall,
    savingCount: dates.length, bridge,
    // A shortage before the first available deposit cannot be solved by
    // increasing that deposit. Don't offer a misleading monthly target.
    monthlyExtra: dates.length && !bridge ? extra : null,
    afterBridgeMonthlyExtra: dates.length && bridge > 0 ? extra : null,
  };
}
