import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Copy, Home, RefreshCw, Save } from 'lucide-react';
import { spendingApi } from '../api/spendingApi';
import { koreaToday } from '../utils/assetTrend';
import { saveHousingPlanner } from '../utils/housingPlanStorage';
import { isExpense, projectHousing, sourceLabels, sourceRow } from '../utils/housingProjection';
import HousingSourcePicker from './HousingSourcePicker';
import HousingInputs from './HousingInputs';
import { CalculationNotes, HousingComparison, HousingSummary, HousingTimeline } from './HousingResults';
import Modal from './Modal';

function useSpendingSources() {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({ status: 'loading', records: [] });
  useEffect(() => {
    let active = true;
    setState({ status: 'loading', records: [] });
    spendingApi.getPlans().then(({ data }) => {
      if (!Array.isArray(data)) throw new Error('Invalid spending plans');
      if (active) setState({ status: 'ready', records: data });
    }).catch(() => {
      if (active) setState({ status: 'error', records: [] });
    });
    return () => { active = false; };
  }, [version]);
  return { ...state, retry: () => setVersion(previous => previous + 1) };
}

function LegacyInputs({ legacy }) {
  return <details className="housing-panel text-sm">
    <summary className="cursor-pointer font-semibold">이전 계산기 입력값 보기</summary>
    <p className="mt-2 text-sm leading-relaxed text-slate-600">기존 필요액은 부대비용을 포함한 합계, 저축은 일시 저축 총액으로 옮겼어요. 날짜 없는 자금은 입금일을 입력해야 반영돼요. 원본은 별도로 보존돼요.</p>
    <dl className="mt-3 grid gap-2 sm:grid-cols-2">
      {[['dueDate', '납부 기준일'], ['required', '필요 총액'], ['current', '기존 배정금'], ['savings', '추가 저축 총액'], ['loan', '대출'], ['deposit', '보증금 순반환액']].map(([key, label]) =>
        <div key={key} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 p-2">
          <dt>{label}</dt><dd className="font-semibold">{legacy[key] ? legacy[key] + (key === 'dueDate' ? '' : '만원') : '미입력'}</dd>
        </div>)}
    </dl>
  </details>;
}

const modes = [['edit', '계획 입력'], ['flow', '자금 흐름'], ['compare', '시나리오 비교']];

export default function HousingPlanView({ planner, setPlanner, assets, assetStatus, refreshAssets, fetching }) {
  const plans = useSpendingSources();
  const [today, setToday] = useState(koreaToday);
  const [view, setView] = useState('edit');
  const [picker, setPicker] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [notice, setNotice] = useState('');
  const [focusEntry, setFocusEntry] = useState('');
  const root = useRef(null);
  const top = useRef(null);
  const { active, scenarios, legacy, storageError, dirty } = planner;
  const plan = scenarios[active];
  const context = { today, assets, assetStatus, spending: plans.records, spendingStatus: plans.status };
  const results = scenarios.map(scenario => projectHousing(scenario, context));
  const result = results[active];

  useEffect(() => {
    const tick = () => setToday(koreaToday());
    const timer = setInterval(tick, 60000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  useEffect(() => {
    if (!focusEntry) return;
    const field = Array.from(root.current.querySelectorAll('[data-entry]')).find(node => node.dataset.entry === focusEntry);
    field?.querySelector('[data-initial-focus]')?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'nearest' });
    setFocusEntry('');
  }, [focusEntry]);

  const change = patch => {
    setNotice('');
    setPlanner(previous => ({
      ...previous, dirty: true,
      scenarios: previous.scenarios.map((scenario, i) => i === previous.active ? { ...scenario, ...patch } : scenario),
    }));
  };
  const show = mode => {
    setView(mode);
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: 'start' });
  };
  const select = index => {
    setNotice('');
    setPlanner(previous => ({ ...previous, active: index }));
    show('edit');
  };
  const copy = () => {
    if (scenarios.length !== 1) return;
    const second = { ...plan, rows: plan.rows.map(row => ({ ...row })) };
    setPlanner({ ...planner, dirty: true, scenarios: [plan, second], active: 1 });
    setNotice('A안을 복사했어요. B안의 금액과 날짜를 바꿔 비교하세요.');
    show('edit');
  };
  const add = (kind, record) => {
    if (record && plan.rows.some(row => row.kind === kind && row.sourceId === String(record.id).trim())) return;
    const ids = new Set(plan.rows.map(row => row.id));
    let next = ids.size + 1;
    while (ids.has('entry-' + next)) next++;
    const id = 'entry-' + next;
    const row = record ? sourceRow(kind, record, id) : {
      id, kind, label: sourceLabels[kind], date: '', amount: '', enabled: true, confirmed: false,
    };
    change({
      rows: [...plan.rows, row],
      ...(isExpense(row) ? { separateCosts: false } : { separateCash: false }),
      ...(kind === 'saving' && { separateSavings: false }),
    });
    setPicker(null);
    setFocusEntry(row.id);
  };
  const remove = () => {
    change({ rows: plan.rows.filter(row => row.id !== removing.id),
      closingSource: removing.id === plan.closingSource ? '' : plan.closingSource });
    setRemoving(null);
    top.current?.focus({ preventScroll: true });
  };
  const save = () => {
    try {
      saveHousingPlanner(planner);
      setPlanner(previous => ({ ...previous, dirty: false }));
      setNotice('입력 중인 항목까지 이 브라우저에 저장했어요.');
    } catch {
      setNotice('저장할 수 없어요. 기존 저장값은 그대로 두고 화면에 입력 내용을 유지했어요.');
    }
  };
  const loadSources = () => {
    if (!fetching) refreshAssets();
    plans.retry();
  };
  const sourceError = assetStatus === 'error' || plans.status === 'error';
  const pickerAsset = picker === 'asset';
  const savingControls = <button type="button" className="primary-action !px-3.5" onClick={save}>
    <Save size={17} aria-hidden="true" />계획 저장
  </button>;
  const saveStatus = notice || (dirty ? '저장하지 않은 변경사항이 있어요.' : '이 브라우저에만 저장돼요.');

  return <main ref={root} className="housing-planner mx-auto max-w-6xl space-y-4 px-4 pb-8 pt-5 sm:px-6 sm:pt-8" aria-labelledby="housing-title">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="housing-title" className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl"><Home className="text-blue-700" size={22} aria-hidden="true" />광명 입주자금</h2>
        <p className="mt-1 text-sm text-slate-600">잔금일까지 필요한 돈과 실제 입금일을 맞춰보세요.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3"><span className="text-xs text-slate-600" role="status">{saveStatus}</span>{savingControls}</div>
    </header>
    {storageError && <p className="feedback error" role="alert">{storageError}</p>}
    {legacy && <LegacyInputs legacy={legacy} />}
    <section ref={top} aria-label="계획 선택" tabIndex={-1} className="flex scroll-mt-48 flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="flex flex-wrap gap-2">
        {scenarios.map((_, i) => <button key={i} type="button" aria-pressed={i === active}
          className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${i === active ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-600'}`}
          onClick={() => select(i)}>{i ? 'B안' : 'A안'}</button>)}
        {scenarios.length === 1 && <button type="button" className="housing-action" onClick={copy}><Copy size={15} aria-hidden="true" />복사해 B안 만들기</button>}
      </div>
      <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={plan.confirmedOnly} onChange={e => change({ confirmedOnly: e.target.checked })} />
        확정 유입만 반영 <span className="text-xs font-normal text-slate-600">예상 지출은 유지</span>
      </label>
    </section>
    <HousingSummary result={result} plan={plan} today={today} />
    {sourceError && <div role="alert" className="feedback error">
      <p>{[assetStatus === 'error' && '자산', plans.status === 'error' && '지출 계획'].filter(Boolean).join('·')} 조회 실패 · 연결한 해당 항목을 확인할 때까지 계산에서 제외해요.</p>
      <button type="button" disabled={fetching || plans.status === 'loading'} onClick={loadSources}>다시 조회</button>
    </div>}
    {result.ledger && result.issues.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p className="font-semibold">부분 추정 · {result.issues.map(issue => issue.label).join(' · ')}</p>
      <p className="mt-1 text-xs leading-relaxed">{result.issues[0].reason}</p>
    </div>}
    <div className="dashboard-switcher" role="group" aria-label="입주 계획 화면">
      {modes.map(([id, label]) => <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}
    </div>
    {view === 'edit' && <>
      <HousingInputs plan={plan} result={result} context={context} change={change} onAdd={add} onPick={setPicker} onRemove={setRemoving} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="housing-action" type="button" disabled={fetching || plans.status === 'loading'} onClick={loadSources}>
          <RefreshCw size={15} aria-hidden="true" />자산·지출 다시 조회
        </button>
        <button type="button" className="primary-action" onClick={() => show('flow')}>자금 흐름 보기<ArrowRight size={16} aria-hidden="true" /></button>
      </div>
    </>}
    {view === 'flow' && <HousingTimeline result={result} onEdit={() => show('edit')} />}
    {view === 'compare' && <HousingComparison scenarios={scenarios} results={results} onCopy={copy} onSelect={select} />}
    <CalculationNotes result={result} plan={plan} today={today} />
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
      <div><p className="text-sm font-medium text-slate-700">{saveStatus}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">모든 안이 이 브라우저에만 저장돼요. 원래 자산과 지출 계획에는 영향을 주지 않아요.</p></div>
      {savingControls}
    </footer>
    <Modal open={!!picker} id="housing-picker" title={pickerAsset ? '보유 자산 선택' : '지출 계획에서 선택'} onClose={() => setPicker(null)}>
      <HousingSourcePicker kind={picker} assets={assets} spending={plans.records} rows={plan.rows} dueDate={plan.dueDate} today={today}
        status={pickerAsset ? assetStatus : plans.status} onRetry={pickerAsset ? refreshAssets : plans.retry} onPick={record => add(picker, record)} />
    </Modal>
    <Modal open={!!removing} id="housing-remove" title="이 계획에서 뺄까요?" onClose={() => setRemoving(null)}>
      <p className="text-sm">{removing?.label} 항목을 현재 안에서만 빼요. 원본 자산·지출은 그대로 유지돼요.</p>
      <div className="mt-5 flex gap-2"><button className="housing-action flex-1" data-modal-focus type="button" onClick={() => setRemoving(null)}>취소</button>
        <button className="primary-action flex-1" type="button" onClick={remove}>계획에서 빼기</button></div>
    </Modal>
  </main>;
}
