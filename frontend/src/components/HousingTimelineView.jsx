import React, { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { calculateHousingTimeline, emptyHousingTimeline, HOUSING_MILESTONES, HOUSING_TIMELINE_KEY, readHousingTimeline } from '../utils/housingTimeline';

const won = value => `${value.toLocaleString('ko-KR')}원`;
const panel = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5';
const field = 'block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900';
const secondary = 'min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold';

function Field({ id, label, value, update, errors, date = false }) {
  const error = errors[id];
  return <div className="min-w-0">
    <label htmlFor={`timeline-${id}`} className="mb-1 block text-sm font-semibold">
      {label}{!date && <span className="ml-1 font-normal text-slate-500">(만원)</span>}
    </label>
    <input
      id={`timeline-${id}`}
      className={field}
      type={date ? 'date' : 'text'}
      inputMode={date ? undefined : 'decimal'}
      min={date ? '2000-01-01' : undefined}
      max={date ? '2099-12-31' : undefined}
      maxLength={date ? undefined : 13}
      value={value}
      placeholder={date ? undefined : '0'}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `timeline-error-${id}` : undefined}
      onChange={event => update(event.target.value)}
    />
    {error && <p id={`timeline-error-${id}`} className="mt-1 text-xs text-rose-700">{error}</p>}
  </div>;
}

function Balance({ label, result }) {
  const text = result.percent === null ? '납부할 금액 없음'
    : result.shortage ? `부족 ${won(result.shortage)}`
    : result.surplus ? `남음 ${won(result.surplus)}` : '준비 완료';
  return <div className="min-w-0 rounded-xl bg-slate-50 p-3">
    <dt className="text-xs font-medium text-slate-600">{label}</dt>
    <dd className={`mt-1 break-words text-sm font-bold tabular-nums ${result.shortage ? 'text-rose-700' : 'text-emerald-800'}`}>{text}</dd>
    {result.percent !== null && <progress aria-label={label + ' 준비율'} className="mt-2 block h-1.5 w-full accent-blue-700" value={result.percent} max="100" />}
  </div>;
}

export default function HousingTimelineView({ showLegacy }) {
  const [plan, setPlan] = useState(readHousingTimeline);
  const [notice, setNotice] = useState('');
  const [modified, setModified] = useState(false);
  const { errors, rows, refund } = calculateHousingTimeline(plan);
  const invalid = Object.keys(errors).length > 0;
  const next = rows.find(row => !row.paid);
  const closing = rows.find(row => row.id === 'closing');
  const update = (key, value) => {
    setPlan(previous => ({ ...previous, [key]: value }));
    setModified(true);
    setNotice('');
  };
  const updateMilestone = (id, key, value) => {
    setPlan(previous => ({ ...previous, milestones: { ...previous.milestones, [id]: { ...previous.milestones[id], [key]: value } } }));
    setModified(true);
    setNotice('');
  };
  const save = event => {
    event.preventDefault();
    if (invalid) {
      setNotice('표시된 금액과 날짜를 먼저 확인해 주세요.');
      document.querySelector('#housing-timeline [aria-invalid="true"]')?.focus();
      return;
    }
    try {
      localStorage.setItem(HOUSING_TIMELINE_KEY, JSON.stringify(plan));
      setModified(false);
      setNotice('이 브라우저에 저장했어요.');
    } catch {
      setNotice('브라우저에 저장하지 못했어요. 입력값은 이 화면에 남아 있어요.');
    }
  };
  const reset = () => {
    if (!window.confirm('납부 일정과 이 브라우저에 저장된 입력값을 지울까요? 단일 계산기에는 영향이 없어요.')) return;
    try {
      localStorage.removeItem(HOUSING_TIMELINE_KEY);
      setPlan(emptyHousingTimeline());
      setModified(false);
      setNotice('납부 일정 입력값을 지웠어요.');
    } catch {
      setNotice('저장된 입력값을 지우지 못했어요.');
    }
  };
  const input = (id, label, date = false) =>
    <Field id={id} label={label} value={plan[id]} update={value => update(id, value)} errors={errors} date={date} />;

  return <main id="housing-timeline" aria-labelledby="timeline-title" className="mx-auto max-w-5xl space-y-4 px-4 pb-6 pt-5 sm:px-6 sm:pt-8">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="timeline-title" className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl"><CalendarDays size={22} aria-hidden="true" />광명 입주자금</h2>
        <p className="mt-1 text-sm text-slate-600">전세 갱신부터 입주까지, 납부일마다 돈이 얼마나 필요한지 확인해요.</p>
      </div>
      <button type="button" className={secondary} onClick={showLegacy}>기존 단일 계산기</button>
    </header>

    <section aria-labelledby="timeline-summary" className={panel + ' bg-slate-50'}>
      <h3 id="timeline-summary" className="font-bold">다음 납부</h3>
      {invalid ? <p className="mt-2 text-sm text-rose-700">아래 표시된 금액과 날짜를 확인하면 계산을 다시 보여드려요.</p>
        : next ? <div className="mt-2 space-y-2">
          <p className="text-lg font-bold">{next.label} <span className="text-sm font-medium text-slate-600"><time dateTime={next.due}>{next.due}</time></span></p>
          <p className="text-sm text-slate-700">납부액 <strong>{won(next.total)}</strong> · {next.onTime.shortage ? `예상 부족 ${won(next.onTime.shortage)}` : '입력 기준 준비 가능'}</p>
        </div> : <p className="mt-2 text-sm text-slate-600">{rows.length ? '입력한 일정이 모두 납부 완료 상태예요.' : '아래에서 납부일과 금액을 입력해 시작하세요.'}</p>}
      {!invalid && closing && !closing.paid && plan.depositDate && refund > 0 && <p className={`mt-3 text-sm ${plan.depositDate > closing.due ? 'font-semibold text-rose-700' : 'text-slate-600'}`}>
        {plan.depositDate > closing.due ? '보증금 반환일이 입주 납부일보다 늦어 잔금에 반영하지 않았어요.' : '보증금 반환이 밀릴 경우의 부족액도 아래에서 비교하세요.'}
      </p>}
    </section>

    {rows.length > 0 && <section aria-labelledby="timeline-breakdown" className="space-y-3">
      <div>
        <h3 id="timeline-breakdown" className="font-bold">납부일별 준비 현황</h3>
        <p className="mt-1 text-sm text-slate-600">같은 돈을 두 번 쓰지 않도록 그날까지의 미납액을 합산해요.</p>
      </div>
      <ol className="grid gap-3 md:grid-cols-2">
        {rows.map(row => <li key={row.id} className={panel}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-bold">{row.label}</h4>
            <time dateTime={row.due} className="text-sm text-slate-600">{row.due}</time>
          </div>
          <p className="mt-1 text-sm text-slate-700">{row.paid ? '납부 완료 · ' : ''}{won(row.total)}</p>
          {!row.paid && <>
            <p className="mt-2 text-sm">누적 미납 <strong className="tabular-nums">{won(row.required)}</strong>{row.savingsCount > 0 && ` · 예정 저축 ${row.savingsCount}회`}</p>
            <dl className={row.eligibleRefund > 0 ? 'mt-3 grid gap-2 sm:grid-cols-2' : 'mt-3'}>
              <Balance label={row.eligibleRefund > 0 ? '예정대로 반환' : '반환금 제외'} result={row.onTime} />
              {row.eligibleRefund > 0 && <Balance label="반환이 늦어질 때" result={row.delayed} />}
            </dl>
          </>}
        </li>)}
      </ol>
    </section>}

    <form onSubmit={save} noValidate className="space-y-4">
      <section className={panel + ' space-y-4'} aria-labelledby="timeline-dues">
        <div>
          <h3 id="timeline-dues" className="font-bold">1. 납부 일정</h3>
          <p className="mt-1 text-sm text-slate-600">계약서 기준으로 입력하세요. 입주일을 모르면 계획용 날짜를 넣고 확정 후 변경하세요.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {HOUSING_MILESTONES.map(({ id, label }) => {
            const row = plan.milestones[id];
            return <fieldset key={id} className="min-w-0 rounded-xl border border-slate-200 p-3">
              <legend className="px-1 text-sm font-bold">{label}</legend>
              <div className="space-y-3">
                <Field id={id + 'Date'} label="납부일" value={row.date} update={value => updateMilestone(id, 'date', value)} errors={errors} date />
                <Field id={id + 'Amount'} label={id === 'closing' ? '분양 잔금만' : '납부액'} value={row.amount} update={value => updateMilestone(id, 'amount', value)} errors={errors} />
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={row.paid} onChange={event => updateMilestone(id, 'paid', event.target.checked)} />
                  {id === 'closing' ? '입주 관련 금액 모두 납부 완료' : '납부 완료'}
                </label>
              </div>
            </fieldset>;
          })}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input('interimDebt', '입주 시 정리할 중도금 대출 원금')}
          {input('closingCosts', '입주 기타 비용 (취득세·옵션 등)')}
        </div>
      </section>

      <section className={panel + ' space-y-4'} aria-labelledby="timeline-funds">
        <div>
          <h3 id="timeline-funds" className="font-bold">2. 마련할 돈</h3>
          <p className="mt-1 text-sm text-slate-600">미납 일정용으로 이미 따로 둔 돈은 현재 자금에 포함하세요. 아직 받지 않은 보증금과 새 대출은 제외하세요. 저축 입금 후에는 현재 자금과 다음 입금일을 함께 갱신하세요.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input('currentCash', '현재 배정 가능액')}
          {input('monthlySavings', '월 저축액')}
          {input('firstSavingDate', '다음 저축 입금일', true)}
        </div>
        <p className="text-xs text-slate-600">매월 같은 날짜에 입금하는 것으로 계산해요. 그 날짜가 없는 달은 말일을 적용해요.</p>
      </section>

      <section className={panel + ' space-y-4'} aria-labelledby="timeline-refund">
        <div>
          <h3 id="timeline-refund" className="font-bold">3. 전세 반환금과 새 주담대</h3>
          <p className="mt-1 text-sm text-slate-600">보증금은 실제 입금 예정일을 써요. 새 주담대는 입주 비용에만 반영하며, 미확정이면 비워두세요. 받은 돈을 현재 자금에 넣었다면 여기서는 빼주세요.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input('depositGross', '돌려받을 보증금 총액')}
          {input('depositDebt', '반환 시 갚을 전세대출')}
          {input('depositDate', '예상 보증금 반환일', true)}
        </div>
        {refund > 0 && !errors.depositGross && !errors.depositDebt && <p className="text-sm">실수령 예상액 <strong>{won(refund)}</strong></p>}
        <div className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
          {input('newLoan', '확정된 새 주담대')}
          {input('newLoanDate', '새 주담대 실행일', true)}
        </div>
      </section>

      <div className={panel + ' space-y-2'}>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="primary-action">이 브라우저에 저장</button>
          <button type="button" className={secondary} onClick={reset}>입력값 지우기</button>
        </div>
        <p className="text-xs text-slate-600">이 브라우저에만 저장돼요. 자산 목록에 반영되거나 다른 기기와 동기화되지 않아요.</p>
        <p role="status" className="text-sm font-medium text-slate-700">{notice || (modified ? '저장하지 않은 변경사항이 있어요.' : '')}</p>
      </div>
    </form>
  </main>;
}
