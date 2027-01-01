import React from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, AlertCircle, Landmark } from 'lucide-react';
import { asWon, sourceLabels } from '../utils/housingProjection';

const balanceText = value => value === 0 ? '수지 균형' : asWon(Math.abs(value)) + (value > 0 ? ' 여유' : ' 부족');
const balanceTone = value => value < 0 ? 'text-rose-700' : value > 0 ? 'text-emerald-700' : 'text-slate-700';
const signed = value => (value < 0 ? '−' : '') + asWon(Math.abs(value));
const shortDate = date => date.slice(5).replace('-', '.') + '.';
const incomeText = ledger => ledger.rows.some(r => r.direction === 'in') ? asWon(ledger.income) : '반영 항목 없음';

function MonthlyTarget({ result, plan }) {
  const { ledger, monthlyTarget, afterBridgeTarget, monthly } = result;
  if (!plan.firstSavingDate) return <p className="mt-2 text-sm text-slate-200">첫 저축일을 입력하세요.</p>;
  if (!ledger.savingCount) return <p className="mt-2 text-sm text-amber-200">잔금일까지 남은 저축일이 없어요.</p>;
  const counted = monthly !== null && (!plan.confirmedOnly || plan.monthlyConfirmed);
  const extra = ledger.monthlyExtra ?? ledger.afterBridgeMonthlyExtra;
  return <>
    {ledger.bridge > 0 && <p className="mt-1 text-sm font-semibold text-amber-200">첫 부족일까지 {asWon(ledger.bridge)} 별도 마련 후</p>}
    <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">{asWon(monthlyTarget ?? afterBridgeTarget)}</p>
    <p className="mt-1 text-xs leading-relaxed text-blue-100">{ledger.savingCount}회 남음 · {counted
      ? extra ? `매월 ${asWon(extra)} 추가 필요` : '계획한 월액으로 충당'
      : monthly === null ? (plan.monthlyAmount ? '계획액 확인 필요' : '계획액 미입력') : '가정한 월 저축 제외'}</p>
  </>;
}

export function HousingSummary({ result, plan, today }) {
  const { ledger, issues } = result;
  if (!ledger) return <section aria-label="잔금 준비 요약" className="rounded-2xl bg-slate-900 p-5 text-white">
    <div role="status">
      <h3 className="text-lg font-bold">계산 대기 · {issues.map(issue => issue.label).join(' · ')}</h3>
      <p className="mt-1 text-sm text-blue-100">{issues[0]?.reason}</p>
    </div>
  </section>;
  const first = ledger.firstShortfall;
  const days = (Date.parse(plan.dueDate) - Date.parse(today)) / 86400000;
  const assumptions = ledger.rows.filter(row => !row.confirmed).length;
  const closingOnly = (plan.closingSource || !plan.aggregate) && ledger.rows.filter(row => row.direction === 'out').length === 1;
  return <section aria-label="잔금 준비 요약" className="rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 px-5 py-5 text-white sm:p-6">
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.2fr_1fr_1fr] md:items-center md:gap-6">
      <div className="col-span-2 min-w-0 md:col-span-1" role="status" aria-atomic="true">
        <div className="flex flex-wrap items-center gap-2 text-sm text-blue-100">
          <span>{issues.length ? '잔금일 부분 추정' : '잔금일 예상 잔액'}</span>
          <span className="rounded-md bg-white/10 px-2 py-1 text-xs font-semibold">{days ? `D−${days}` : '오늘'} · {plan.dueDate}</span>
        </div>
        <p className={`mt-2 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${ledger.balance < 0 ? 'text-rose-200' : ''}`}>
          {balanceText(ledger.balance)}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-blue-100">{issues.length > 0 && `확인 필요한 항목 ${issues.length}건 미반영 · `}
          {assumptions ? `가정한 입출금 ${assumptions}건 포함` : '입력한 확정 항목 기준'}</p>
      </div>
      <div className="min-w-0 border-t border-white/15 pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
        <p className="flex items-center gap-1.5 text-sm text-blue-100"><CalendarDays size={16} aria-hidden="true" />최초 부족일</p>
        <p className={`mt-1 text-lg font-bold tabular-nums sm:text-xl ${first ? 'text-amber-200' : ''}`}>{first?.date || '입력분 내 부족 없음'}</p>
        {first && <p className="mt-1 text-sm text-amber-100">{asWon(first.amount)} 부족</p>}
      </div>
      <div className="min-w-0 border-t border-white/15 pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
        <p className="flex items-center gap-1.5 text-sm text-blue-100"><Landmark size={16} aria-hidden="true" />필요한 월 저축액</p>
        <MonthlyTarget result={result} plan={plan} />
      </div>
    </div>
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/15 pt-4 text-sm tabular-nums">
      <span className="inline-flex items-center gap-1.5"><ArrowDownLeft size={16} className="text-teal-300" aria-hidden="true" />현금·유입 {incomeText(ledger)}</span>
      <span className="inline-flex items-center gap-1.5"><ArrowUpRight size={16} className="text-rose-300" aria-hidden="true" />지출 {asWon(ledger.expense)}{closingOnly && ' · 잔금만 반영'}</span>
      {ledger.peakShortfall && <span className="text-amber-200 md:ml-auto">최대 부족 {asWon(ledger.peakShortfall.amount)} · {ledger.peakShortfall.date}</span>}
    </div>
  </section>;
}

export function CalculationNotes({ result, today, plan }) {
  const { dates, excluded, ledger } = result;
  const assumptions = ledger?.rows.some(row => row.date === plan.dueDate && row.direction === 'in' && row.id !== 'cash');
  return <div className="space-y-3">
    {assumptions && <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm leading-relaxed text-amber-900">
      <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />잔금일 당일 입금이 있어요. 납부 시각 전에 실제로 쓸 수 있는지 확인하세요.
    </p>}
    {excluded.length > 0 && <section className="housing-panel" aria-label="제외 항목">
      <h3 className="font-bold">계산에서 제외한 항목 · {excluded.length}건</h3>
      <ul className="mt-2 divide-y divide-slate-100">{excluded.map(item =>
        <li key={item.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
          <span className="font-medium">{item.label}</span><span className="text-slate-600">{item.reason}</span>
        </li>)}</ul>
    </section>}
    <details className="housing-panel text-sm">
      <summary className="cursor-pointer font-semibold">계산 기준과 저축 일정</summary>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-slate-600">
        <li>한국 날짜 {today}부터 잔금일까지 계산해요. 현재 현금에 입금을 더하고 지출을 빼요. 같은 날은 입금 후 납부 순서이며 부족액은 하루가 끝날 때 기준이에요.</li>
        <li>지난 미납 지출은 오늘 납부로 잡아요. 과거 입금은 다시 더하지 않아요. 이미 받은 돈은 현재 현금에 한 번만 입력하세요.</li>
        <li>선택하지 않은 자산과 지출, 납부가 끝난 건, 잔금일 이후 원본 지출과 입출금은 제외해요. 자산은 원화 평가액 범위에서 입력한 순수령액만 반영해요.</li>
        <li>‘확정 유입만’은 가정한 자금만 빼고 지출은 모두 남겨요. 조회 실패나 입력 누락이 있으면 확인된 항목만으로 부분 추정해요.</li>
        <li>필요한 월액은 월 저축을 빼고 각 부족일까지 모자란 금액을 그날까지 남은 입금 횟수로 나눈 뒤, 가장 큰 값을 원 단위로 올림해요. 추가 필요액은 계획한 월 저축까지 반영한 차이예요.</li>
        <li>첫 저축 전에 부족하면 그 기간의 최대 부족액을 미리 확보한 조건으로 월액을 계산해요. 이 돈은 예상 잔액에 자동으로 더하지 않아요.</li>
        <li>첫 저축일과 같은 날에 매월 입금해요. 해당 날짜가 없는 달에는 말일을 적용하며 이미 지난 회차는 빼요.</li>
      </ul>
      {dates.length > 0 && <p className="mt-3 max-h-32 overflow-auto rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">남은 저축일 {dates.length}회 · {dates.join(' · ')}</p>}
    </details>
  </div>;
}

export function HousingTimeline({ result, onEdit }) {
  const { ledger, issues } = result;
  if (!ledger) return <div className="housing-panel text-sm">
    <p>계획 입력에서 날짜와 금액, 중복 여부를 확인하면 날짜별 잔액을 볼 수 있어요.</p>
    <button type="button" className="housing-action mt-3" onClick={onEdit}>계획 입력하기</button>
  </div>;
  return <section aria-labelledby="cashflow-title" className="housing-panel">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id="cashflow-title" className="text-lg font-bold">날짜별 자금 흐름</h3>
      <span className="text-xs text-slate-600">{issues.length ? '부분 추정 · ' : ''}같은 날은 입금 후 지출 · 원화 기준</span>
    </div>
    <div className="mt-4 hidden grid-cols-[8rem_1fr_1fr_1fr] gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 sm:grid" aria-hidden="true">
      <span>가용일·납부일</span><span>항목</span><span className="text-right">유입·유출</span><span className="text-right">누적 잔액</span>
    </div>
    <ol className="divide-y divide-slate-100">
      {ledger.rows.map((row, index) => {
        const first = ledger.firstShortfall?.date === row.date && ledger.rows[index + 1]?.date !== row.date;
        const incoming = row.direction === 'in';
        return <li key={row.id} className={`grid min-w-0 grid-cols-2 items-center gap-x-3 gap-y-2 px-1 py-3 text-sm sm:grid-cols-[8rem_1fr_1fr_1fr] sm:px-3 ${first ? 'rounded-lg bg-rose-50' : ''}`}>
          <div className="col-span-2 flex flex-wrap items-center gap-2 text-xs sm:col-span-1 sm:block sm:text-sm">
            <time dateTime={row.date} className="font-medium tabular-nums">{row.date}</time>
            {first && <span className="text-xs font-semibold text-rose-700 sm:block">최초 부족</span>}
            {row.overdue && <p className="text-xs text-amber-800">기한 경과 · {row.overdue}</p>}
          </div>
          <div className="min-w-0"><p className="font-semibold">{row.label}</p>
            <p className="mt-1 text-xs text-slate-600">{row.kind && sourceLabels[row.kind] + ' · '}{row.confirmed ? '확정' : '가정'}</p>
          </div>
          <p className={`text-right font-semibold tabular-nums ${incoming ? 'text-blue-700' : 'text-slate-800'}`}>
            <span className="sr-only">{incoming ? '유입' : '유출'}</span>{incoming ? '+' : '−'}{asWon(row.amount)}
          </p>
          <p className={`col-span-2 text-right font-bold tabular-nums sm:col-span-1 ${balanceTone(row.running)}`}><span className="mr-1 text-xs font-normal text-slate-600 sm:sr-only">누적 잔액</span>{signed(row.running)}</p>
        </li>;
      })}
    </ol>
  </section>;
}

export function HousingComparison({ scenarios, results, onSelect, onCopy }) {
  const comparable = results.length === 2 && results.every(result => result.ledger && !result.issues.length)
    && scenarios[0].dueDate === scenarios[1].dueDate;
  const delta = comparable ? results[1].ledger.balance - results[0].ledger.balance : null;
  return <section aria-label="두 계획 비교" className="housing-panel">
    <h3 className="text-lg font-bold">시나리오 비교</h3>
    <p className="mt-1 text-sm text-slate-600">보증금이 늦어지거나 대출이 줄어들 때, 부족해지는 날짜와 금액을 비교하세요.</p>
    {Number.isSafeInteger(delta) && <p className="mt-3 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-900">
      {delta === 0 ? '두 안의 잔금일 잔액이 같아요.' : `B안의 잔금일 잔액이 A안보다 ${asWon(Math.abs(delta))} ${delta > 0 ? '많아요.' : '적어요.'}`}
    </p>}
    {scenarios.length === 1 ? <button type="button" onClick={onCopy} className="primary-action mt-4">A안을 복사해 B안 만들기</button> :
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{results.map(({ ledger, issues, monthlyTarget, afterBridgeTarget, excluded }, i) => {
        const plan = scenarios[i];
        const first = ledger?.firstShortfall;
        return <article className="min-w-0 rounded-xl border border-slate-200 p-4" key={i}>
          <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold">{i ? 'B안' : 'A안'} · {plan.dueDate || '잔금일 미정'}</h4>
            <span className="text-xs text-slate-600">{plan.confirmedOnly ? '확정 유입만' : '가정 유입 포함'}</span></div>
          {ledger && <><p className={`my-3 text-xl font-bold ${balanceTone(ledger.balance)}`}>{balanceText(ledger.balance)}</p>
            <dl className="space-y-2 text-sm">{[
              ['현금·유입', incomeText(ledger)], ['총지출', asWon(ledger.expense)],
              ['최초 부족', first ? `${first.date} · ${asWon(first.amount)}` : '입력분 내 없음'],
              ['필요 월 저축', !ledger.savingCount ? '저축일 확인 필요' : ledger.bridge > 0
                ? `${asWon(ledger.bridge)} 먼저 마련 후 월 ${asWon(afterBridgeTarget)}` : asWon(monthlyTarget)],
              ['반영한 보증금', ledger.rows.filter(row => row.kind === 'deposit').map(row => `${shortDate(row.date)} ${asWon(row.amount)}`).join(', ') || '반영 항목 없음'],
              ['반영한 대출', ledger.rows.filter(row => row.kind === 'loan').map(row => `${shortDate(row.date)} ${asWon(row.amount)}`).join(', ') || '반영 항목 없음'],
            ].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2"><dt className="text-slate-600">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}</dl></>}
          {issues.length > 0 && <p className="mt-3 text-sm font-semibold text-amber-800">{ledger ? '부분 추정' : '계산 대기'} · {issues[0].label} 등 {issues.length}건 확인</p>}
          <p className="mt-2 text-xs text-slate-600">제외 항목 {excluded.length}건</p>
          <button type="button" className="housing-action mt-3 w-full" onClick={() => onSelect(i)}>{i ? 'B안' : 'A안'} 수정</button>
        </article>;
      })}</div>}
  </section>;
}
