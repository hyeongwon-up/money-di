import React, { useState } from 'react';
import { Home } from 'lucide-react';
import HousingTimelineView from './HousingTimelineView';
import { calculateHousingFunding, emptyHousingPlan, HOUSING_PLAN_KEY } from '../utils/housingFunding';

const inputs = [
  ['required', '납부일까지 필요한 총액', '아직 내지 않은 잔금과 입주비용을 합쳐요. 대출은 여기서 미리 빼지 않아요.'],
  ['current', '이미 마련한 입주자금', '납부일까지 실제로 쓸 수 있는 금액만. 보증금 반환액과 새 대출은 제외해요.'],
  ['savings', '납부일까지 추가로 모을 돈', '이미 마련한 돈은 다시 넣지 않아요.'],
  ['loan', '납부일까지 실행이 확정된 새 대출', '실행일이나 금액이 미정이면 비워두세요.'],
  ['deposit', '전세대출 상환 후 돌려받을 보증금', '상환할 전세대출을 뺀 실수령액만 입력해요.'],
];
const won = amount => `${amount.toLocaleString('ko-KR')}원`;
const inputStyle = 'block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900';

function Scenario({ title, scenario }) {
  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-2 text-3xl font-bold tabular-nums">{scenario.percent.toLocaleString('ko-KR')}<span className="text-lg">%</span></p>
      <progress aria-label={`${title} 준비율`} className="mt-2 block h-2 w-full accent-blue-600" value={scenario.percent} max="100" />
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-slate-600">납부일까지 마련할 금액</dt><dd className="font-semibold tabular-nums">{won(scenario.available)}</dd></div>
        <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-slate-600">부족액</dt><dd className={`font-bold tabular-nums ${scenario.shortage ? 'text-rose-700' : 'text-slate-900'}`}>{won(scenario.shortage)}</dd></div>
        {scenario.surplus > 0 && <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-slate-600">초과액</dt><dd className="font-semibold tabular-nums">{won(scenario.surplus)}</dd></div>}
      </dl>
    </article>
  );
}

function SingleHousingPlan({ plan, setPlan, showTimeline }) {
  const [notice, setNotice] = useState('');
  const result = calculateHousingFunding(plan);
  const update = event => {
    const { name, value } = event.target;
    setPlan(previous => ({ ...previous, [name]: value }));
    setNotice('');
  };
  const save = event => {
    event.preventDefault();
    if (!result) return;
    try {
      localStorage.setItem(HOUSING_PLAN_KEY, JSON.stringify(plan));
      setNotice('이 브라우저에 입력값을 저장했어요.');
    } catch {
      setNotice('이 브라우저에 저장하지 못했어요. 입력과 계산은 계속할 수 있어요.');
    }
  };
  const clear = () => {
    if (!window.confirm('입력값과 이 브라우저에 저장된 입주자금 계획을 지울까요?')) return;
    try {
      localStorage.removeItem(HOUSING_PLAN_KEY);
      setPlan(emptyHousingPlan());
      setNotice('이 브라우저의 입주자금 입력값을 지웠어요.');
    } catch {
      setNotice('저장된 입력값을 지우지 못했어요.');
    }
  };

  return (
    <main aria-labelledby="housing-title" className="mx-auto max-w-5xl space-y-4 px-4 pt-5 sm:px-6 sm:pt-8">
      <header>
        <h2 id="housing-title" className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl"><Home size={21} aria-hidden="true" />광명 입주자금 준비율</h2>
        <p className="mt-1 text-sm text-slate-600">보증금이 제때 돌아올 때와 납부일 이후로 늦어질 때를 한 날짜 기준으로 비교해요.</p>
        <button type="button" className="mt-3 min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold" onClick={showTimeline}>납부 일정으로 돌아가기</button>
      </header>
      <section aria-labelledby="housing-results" className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="housing-results" className="font-bold">예상 준비율</h3>
          {plan.dueDate && <span className="text-sm text-slate-600">납부 기준일 <time dateTime={plan.dueDate}>{plan.dueDate}</time></span>}
        </div>
        {result ? <>
          <p className="mb-3 text-sm text-slate-700">총 필요액 <strong className="tabular-nums">{won(result.required)}</strong></p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Scenario title="보증금 제때 반환" scenario={result.onTime} />
            <Scenario title="보증금 반환 지연" scenario={result.delayed} />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600">입력값 기준 추정이에요. 지연 시나리오에서는 납부일까지 받을 보증금을 0원으로 계산해요.</p>
        </> : <p className="text-sm text-slate-600">필요한 총액과 이미 마련한 입주자금을 올바르게 입력하면 표시돼요.</p>}
      </section>
      <form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div>
          <h3 className="font-bold">계산에 사용할 금액</h3>
          <p className="mt-1 text-sm text-slate-600">만원 단위예요. 추가 저축·대출·보증금을 비워두면 그 금액은 반영하지 않아요. 자산 목록은 자동으로 합산하지 않아요.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold" htmlFor="housing-dueDate">납부 기준일 <span className="font-normal text-slate-500">(선택)</span></label>
            <input id="housing-dueDate" className={inputStyle} type="date" name="dueDate" value={plan.dueDate} onChange={update} />
          </div>
          {inputs.map(([key, label, help]) => (
            <div key={key} className="min-w-0">
              <label className="mb-1 block text-sm font-semibold" htmlFor={`housing-${key}`}>{label} <span className="font-normal text-slate-500">(만원)</span></label>
              <input id={`housing-${key}`} className={inputStyle} type="text" inputMode="decimal" name={key} value={plan[key]} onChange={update} pattern="[0-9]{1,11}([.][0-9]{1,4})?" maxLength={16} required={key === 'required' || key === 'current'} aria-describedby={`housing-help-${key}`} />
              <p id={`housing-help-${key}`} className="mt-1 text-xs leading-relaxed text-slate-600">{help}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="primary-action" type="submit" disabled={!result}>이 브라우저에 저장</button>
          <button type="button" className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold" onClick={clear}>입력값 지우기</button>
        </div>
        <p className="text-xs leading-relaxed text-slate-600">저장해도 서버로 전송되거나 다른 기기에 동기화되지 않아요. 공용 기기에서는 저장하지 마세요.</p>
        {notice && <p className="text-sm font-semibold text-slate-700" role="status">{notice}</p>}
      </form>
    </main>
  );
}

export default function HousingPlanView(props) {
  const [legacy, setLegacy] = useState(false);
  return <>
    <div hidden={legacy}><HousingTimelineView showLegacy={() => setLegacy(true)} /></div>
    <div hidden={!legacy}><SingleHousingPlan {...props} showTimeline={() => setLegacy(false)} /></div>
  </>;
}
