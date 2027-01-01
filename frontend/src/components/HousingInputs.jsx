import React from 'react';
import { CalendarPlus, Plus, Wallet, Trash2 } from 'lucide-react';
import { asWon, isExpense, sourceLabels, toManwon } from '../utils/housingProjection';
import { parseMoney } from '../utils/housingFunding';
import { isPlanDate } from '../utils/housingLedger';

function Field({ label, value, onChange, type = 'money', min, positive, focus, disabled, error }) {
  const id = React.useId();
  const money = type === 'money';
  const date = type === 'date';
  const amount = money ? parseMoney(value) : null;
  const invalid = error || (money && value && amount === null
    ? '만원 단위로 소수 넷째 자리까지 입력하세요.' : positive && amount === 0 ? '0보다 큰 금액을 입력하세요.' : null);
  return <div className="min-w-0">
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}{money && <span className="ml-1 text-xs font-normal text-slate-600">(만원)</span>}</label>
    <input id={id} className="housing-field" type={date ? 'date' : 'text'} value={value}
      data-initial-focus={focus || undefined} disabled={disabled} inputMode={money ? 'decimal' : undefined}
      min={date ? min || '2000-01-01' : undefined} max={date ? '2199-12-31' : undefined}
      maxLength={money ? 16 : 100} placeholder={money ? '금액 입력' : undefined}
      aria-invalid={invalid ? true : undefined} aria-describedby={invalid || money ? id + '-note' : undefined}
      onChange={event => onChange(event.target.value)} />
    {(invalid || money) && <p id={id + '-note'} className={`mt-1 text-xs tabular-nums ${invalid ? 'text-rose-700' : 'text-slate-500'}`}>
      {invalid || (amount === null ? '미입력' : asWon(amount))}
    </p>}
  </div>;
}

function Certainty({ label, confirmed, onChange, ready }) {
  if (!ready) return <p className="flex min-h-11 items-center text-xs font-medium text-amber-800">입력 후 확정 가능</p>;
  return <label className="inline-flex min-h-11 items-center gap-2 text-sm font-medium">
    <input type="checkbox" className="h-4 w-4" aria-label={label + ' 확정'} checked={confirmed} onChange={e => onChange(e.target.checked)} />
    금액·일정 확정
    <span className={`rounded-md px-2 py-1 text-xs ${confirmed ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>{confirmed ? '확정' : '가정'}</span>
  </label>;
}

function Check({ active, checked, onChange, children }) {
  if (!active) return null;
  return <label className={`flex min-h-11 items-start gap-2 rounded-xl p-3 text-sm ${checked ? 'bg-slate-50 text-slate-700' : 'bg-amber-50 text-amber-900'}`}>
    <input className="mt-0.5 h-4 w-4 shrink-0" type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{children}
  </label>;
}

function Entry({ row, context, plan, result, update, remove, setClosing }) {
  const expense = isExpense(row);
  const asset = row.kind === 'asset';
  const linked = asset || row.kind === 'spending';
  const isClosing = plan.closingSource === row.id;
  const record = linked && (asset ? context.assets : context.spending).find(item => item?.id != null && String(item.id).trim() === row.sourceId);
  const currentValue = Number(record?.amount);
  const hasAmount = Number.isSafeInteger(currentValue) && currentValue > 0;
  const changed = !asset && record && (row.sourceDate !== record.dueDate || row.sourceAmount !== currentValue);
  const exclusion = result.excluded.find(item => item.id === row.id);
  const patch = values => update(row, values);
  const paymentDate = isClosing ? plan.dueDate : row.date;
  return <fieldset data-entry={row.id} className="min-w-0 scroll-mt-48 rounded-xl border border-slate-200 p-3 sm:p-4">
    <legend className="max-w-full break-words px-1 text-sm font-bold text-slate-800">{sourceLabels[row.kind]}{linked && ' · ' + row.label}</legend>
    {linked && <div className="mb-3 space-y-1 text-xs leading-relaxed text-slate-600">
      {record && <p>{asset ? `현재 평가액 · ${record.currency || 'KRW'}` : `원본 납부일 ${record.dueDate}`} · {hasAmount ? asWon(currentValue) : '금액 확인 필요'}</p>}
      {row.kind === 'spending' && record && !changed && (paymentDate !== record.dueDate || parseMoney(row.amount) !== currentValue) &&
        <p className="text-amber-800">이 안의 납부일 또는 금액이 원본 지출 계획과 달라요.</p>}
      {asset && record?.currency && record.currency !== 'KRW' && (!record.exchangeRate?.available || record.exchangeRate.stale) &&
        <p className="text-amber-800">이전 환율 또는 저장된 원화 평가액이에요.</p>}
      {asset && <p>매도·만기 후 실제 받을 금액과 입금일을 입력하세요. 수수료와 세금은 미리 빼주세요.</p>}
      {changed && hasAmount && !record.paid && !record.isPaid && isPlanDate(record.dueDate) && <button type="button" className="housing-action"
        onClick={() => patch({ sourceDate: record.dueDate, sourceAmount: currentValue, amount: toManwon(currentValue), date: record.dueDate, confirmed: false })}>
        원본 날짜·금액으로 다시 설정
      </button>}
    </div>}
    <div className={`grid gap-3 ${linked ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
      {!linked && <Field label="항목명" value={row.label} type="text" onChange={label => patch({ label })} />}
      <Field label={asset ? '현금화 순액' : row.kind === 'deposit' ? '대출 상환 후 순반환액' : expense ? '납부액' : '입금액'} focus positive value={row.amount} onChange={amount => patch({ amount })} />
      <Field label={isClosing ? '잔금일과 동일' : expense ? '납부일' : '실제 가용일'} type="date" disabled={isClosing} value={paymentDate} onChange={date => patch({ date })} />
    </div>
    {row.kind === 'spending' && <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-800">
      <input type="checkbox" checked={isClosing} disabled={!row.enabled && !isClosing} onChange={event => setClosing(event.target.checked ? row : null)} />
      이 지출을 잔금으로 사용
    </label>}
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <Certainty label={row.label} ready={row.label.trim() && parseMoney(row.amount) > 0 && isPlanDate(paymentDate)}
        confirmed={row.confirmed} onChange={confirmed => patch({ confirmed })} />
      <div className="flex min-h-11 items-center gap-3 text-sm">
        {!isClosing && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={row.enabled} onChange={e => patch({ enabled: e.target.checked })} />계산에 포함</label>}
        <button type="button" className="inline-flex min-h-11 items-center gap-1 px-1 text-slate-600 hover:text-rose-700" onClick={() => remove(row)} aria-label={row.label + ' 계획에서 빼기'}><Trash2 size={16} aria-hidden="true" />빼기</button>
      </div>
    </div>
    {exclusion && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">제외 · {exclusion.reason}</p>}
  </fieldset>;
}

export default function HousingInputs({ plan, result, context, change, onAdd, onPick, onRemove }) {
  const { checks, dates } = result;
  const updateRow = (row, patch) => {
    const updated = { ...row, ...patch };
    if ('date' in patch || 'amount' in patch) updated.confirmed = false;
    const changes = { rows: plan.rows.map(item => item === row ? updated : item) };
    if ('amount' in patch || 'enabled' in patch) {
      if (isExpense(row)) changes.separateCosts = false;
      else {
        changes.separateCash = false;
        if (row.kind === 'saving') changes.separateSavings = false;
      }
    }
    change(changes);
  };
  const closing = plan.rows.find(row => row.id === plan.closingSource);
  const setClosing = next => {
    const dueDate = !plan.dueDate && isPlanDate(next?.date) && next.date >= context.today ? next.date : plan.dueDate;
    change({
      dueDate, closingSource: next?.id || '', separateCosts: false,
      rows: plan.rows.map(row => (row === closing || row === next) && row.date !== dueDate
        ? { ...row, confirmed: false } : row),
    });
  };
  const entry = row => <Entry key={row.id} row={row} plan={plan} result={result} context={context}
    update={updateRow} remove={onRemove} setClosing={setClosing} />;
  const aggregate = !plan.closingSource && plan.aggregate;
  const cashError = plan.cashAmount && parseMoney(plan.cashAmount) === null;
  return <div className="space-y-4">
    <section className="housing-panel space-y-4" aria-labelledby="housing-basics">
      <h3 id="housing-basics" className="text-lg font-bold">잔금과 현재 현금</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Field type="date" label="잔금일" min={context.today} value={plan.dueDate} onChange={dueDate => change({
            dueDate, closingConfirmed: false,
            rows: plan.rows.map(row => row === closing ? { ...row, confirmed: false } : row),
          })}
            error={plan.dueDate && (!isPlanDate(plan.dueDate) || plan.dueDate < context.today) ? '오늘부터 2199년까지 입력하세요.' : ''} />
          <p className="mt-2 text-xs leading-relaxed text-slate-600">한국 날짜 기준 · 오늘 {context.today}</p>
        </div>
        <div>
          {plan.closingSource ? <div className="text-sm">
            <p className="font-semibold">잔금으로 지정한 지출</p><p className="mt-2 font-bold">{closing?.label || '연결 확인 필요'}</p>
            <p className="mt-1 text-xs text-slate-600">직접 입력액은 보존하고 제외해요.</p>
            <button type="button" className="mt-1 min-h-11 font-semibold text-blue-700" onClick={() => setClosing(null)}>직접 입력으로 전환</button>
          </div> : <>
            <Field label={aggregate ? '잔금·비용 합계' : '입주 잔금'} positive value={plan.closingAmount} onChange={closingAmount => change({ closingAmount, closingConfirmed: false, separateCosts: false })} />
            <Certainty label="잔금" ready={parseMoney(plan.closingAmount) > 0 && isPlanDate(plan.dueDate)}
              confirmed={plan.closingConfirmed} onChange={closingConfirmed => change({ closingConfirmed })} />
          </>}
        </div>
        <div>
          <Field label="현재 배정 현금" value={plan.cashAmount} onChange={cashAmount => change({ cashAmount, cashConfirmed: false, legacyCashPending: false, separateCash: false })} error={cashError ? '0 이상 금액을 확인하세요.' : ''} />
          {plan.legacyCashPending ? <div className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
            <p>이전 배정금 중 오늘 쓸 금액만 남겨주세요. 나중에 받을 돈은 아래에 입금일과 함께 추가하세요.</p>
            <button type="button" className="housing-action mt-2" onClick={() => change({ legacyCashPending: false })}>이 금액을 오늘 현금으로 적용</button>
          </div> : <Certainty label="현재 현금" ready={parseMoney(plan.cashAmount) !== null}
            confirmed={plan.cashConfirmed} onChange={cashConfirmed => change({ cashConfirmed })} />}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-slate-600">오늘 이미 쓸 수 있는 현금만 넣고, 없으면 0을 입력하세요. 아래에 따로 배정한 자산·보증금·대출은 빼주세요. 입력은 만원 단위로 1원까지 가능해요.</p>
    </section>
    <section className="housing-panel space-y-3" aria-labelledby="housing-expenses">
      <h3 id="housing-expenses" className="text-lg font-bold">잔금일까지 낼 돈</h3>
      {!plan.closingSource && <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={plan.aggregate} onChange={e => change({ aggregate: e.target.checked, separateCosts: false })} />
        잔금 입력액에 모든 관련 비용이 포함돼 있어요
      </label>}
      <p className={`rounded-lg p-3 text-sm leading-relaxed ${aggregate ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-600'}`}>
        {aggregate ? '총액을 잔금일에 한 번만 차감해요. 날짜별로 나누려면 체크를 해제하고 위 금액을 순수 잔금으로 수정하세요.'
          : '중도금 상환, 취득세, 이사비 등 아직 내지 않은 비용을 추가하세요. 지출 계획에 있는 잔금은 불러온 뒤 잔금으로 지정할 수 있어요.'}
      </p>
      {plan.rows.filter(isExpense).map(entry)}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="housing-action" onClick={() => onPick('spending')}><CalendarPlus size={17} aria-hidden="true" />지출 계획에서 선택</button>
        <button type="button" className="housing-action" disabled={aggregate} onClick={() => onAdd('cost')}><Plus size={16} aria-hidden="true" />비용 직접 추가</button>
      </div>
      <Check active={checks.separateCosts} checked={plan.separateCosts} onChange={separateCosts => change({ separateCosts })}>가져온 지출은 직접 입력한 잔금·비용과 겹치지 않아요.</Check>
    </section>
    <section className="housing-panel space-y-3" aria-labelledby="housing-funding">
      <h3 id="housing-funding" className="text-lg font-bold">마련할 자금</h3>
      <p className="text-sm leading-relaxed text-slate-600">자산은 선택한 금액만 반영해요. 보증금은 전세대출을 갚은 뒤 받을 순액으로, 신규 대출은 실제로 입금되는 금액으로 입력하세요. 나중에 쓸 수 있는 현금은 기타 입금으로 추가하세요.</p>
      {plan.rows.filter(row => !isExpense(row)).map(entry)}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="housing-action" onClick={() => onPick('asset')}><Wallet size={17} aria-hidden="true" />보유 자산 선택</button>
        {['deposit', 'loan', 'saving', 'other'].map(kind => <button type="button" key={kind} className="housing-action" onClick={() => onAdd(kind)}>
          <Plus size={16} aria-hidden="true" />{sourceLabels[kind]}
        </button>)}
      </div>
      <Check active={checks.separateCash} checked={plan.separateCash} onChange={separateCash => change({ separateCash })}>선택한 자산은 현재 현금 및 다른 입금과 겹치지 않아요.</Check>
    </section>
    <section className="housing-panel space-y-3" aria-labelledby="housing-monthly">
      <h3 id="housing-monthly" className="text-lg font-bold">매월 저축 계획</h3>
      <p className="text-sm text-slate-600">첫 입금일만 정해도 필요한 월 저축액을 계산해요. 매월 같은 날짜에 입금하고, 없는 날짜는 말일로 잡아요.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Field type="date" label="첫 저축 입금일" value={plan.firstSavingDate} onChange={firstSavingDate => change({ firstSavingDate, monthlyConfirmed: false })} />
          {dates.length > 0 && <p className="mt-2 text-sm font-medium text-blue-700">남은 입금 {dates.length}회 · 다음 {dates[0]}</p>}
        </div>
        <div>
          <Field label="계획한 월 저축액" value={plan.monthlyAmount} onChange={monthlyAmount => change({ monthlyAmount, monthlyConfirmed: false, separateSavings: false })} />
          <Certainty label="매월 저축" ready={parseMoney(plan.monthlyAmount) > 0 && isPlanDate(plan.firstSavingDate)}
            confirmed={plan.monthlyConfirmed} onChange={monthlyConfirmed => change({ monthlyConfirmed })} />
        </div>
      </div>
      <Check active={checks.separateSavings} checked={plan.separateSavings} onChange={separateSavings => change({ separateSavings })}>일시 저축액에는 월 저축 예정분이 포함되지 않았어요.</Check>
    </section>
  </div>;
}
