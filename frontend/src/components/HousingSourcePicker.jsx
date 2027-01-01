import React, { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { INITIAL_CATEGORIES } from '../constants/assetConstants';
import { isPlanDate } from '../utils/housingLedger.js';

function sourceOptions(records, picked, asset, dueDate, today) {
  const options = new Map();
  for (const item of records) {
    if (!item) continue;
    const id = typeof item.id === 'string' ? item.id.trim()
      : Number.isSafeInteger(item.id) ? String(item.id) : '';
    if (id && options.has(id)) {
      options.get(id).reason = '같은 번호의 원본 항목이 여러 개예요.';
      continue;
    }

    const label = (asset ? item.name : item.title) || '이름 미입력';
    const amount = typeof item.amount === 'number' || /^-?\d+$/.test(String(item.amount ?? '').trim())
      ? Number(item.amount) : NaN;
    const validAmount = Number.isSafeInteger(amount);
    const date = !asset && isPlanDate(item.dueDate) ? item.dueDate : null;
    const category = INITIAL_CATEGORIES[item.category === 'LOAN' ? 'DEBT' : item.category];
    const currency = item.currency || 'KRW';
    const detail = asset ? [category?.label, item.platform, currency].filter(Boolean).join(' · ')
      : date ? `납부일 ${date}` : '납부일 확인 필요';
    let reason;
    if (!id) reason = '원본 항목 번호가 없어요.';
    else if (asset && category?.isLiability) reason = '부채는 입주자금으로 쓸 수 없어요.';
    else if (!asset && (item.paid || item.isPaid)) reason = '이미 납부한 지출이에요.';
    else if (!validAmount || amount <= 0) reason = '0원보다 큰 원화 금액이 필요해요.';
    else if (!asset && !date) reason = '지출 계획에서 납부일을 확인해 주세요.';
    else if (date && isPlanDate(dueDate) && date > dueDate) reason = '잔금일 이후에 납부할 지출이에요.';
    else if (picked.has(id)) reason = '이미 이 계획에 추가했어요.';

    const notes = [];
    if (date && date < today) notes.push('기한 경과 · 오늘 납부로 반영');
    if (asset && (!item.liquid || ['INSTALLMENT', 'STOCK', 'CRYPTO', 'REAL_ESTATE'].includes(item.category))) {
      notes.push('만기·매도 후 실제 입금일 확인 필요');
    }
    if (asset && currency !== 'KRW' && (!item.exchangeRate?.available || item.exchangeRate.stale)) {
      notes.push('이전 시세 또는 저장된 원화 평가액');
    }
    options.set(id || Symbol(), { item, id, label, detail, amount, validAmount, reason, notes });
  }
  return [...options.values()];
}

export default function HousingSourcePicker({
  kind, assets = [], spending = [], rows = [], dueDate, today, status, onRetry, onPick,
}) {
  const [query, setQuery] = useState('');
  const asset = kind === 'asset';
  const source = asset ? '자산 현황' : '지출 계획';
  const searchLabel = asset ? '자산명·금융사 검색' : '지출명 검색';
  if (status === 'loading') return <p role="status" className="py-4 text-sm text-slate-600">{source}을 불러오고 있어요.</p>;
  if (status === 'error') return <div className="feedback error">
    <p role="alert">{source}을 확인할 수 없어요. 연결 후 다시 시도해 주세요.</p>
    <button type="button" data-modal-focus onClick={onRetry} className="min-h-11">다시 불러오기</button>
  </div>;

  const picked = new Set(rows.filter(row => row.kind === kind).map(row => String(row.sourceId)));
  const options = sourceOptions(asset ? assets : spending, picked, asset, dueDate, today);
  const matches = options.filter(({ label, detail }) =>
    `${label} ${detail}`.toLocaleLowerCase('ko-KR').includes(query.trim().toLocaleLowerCase('ko-KR')));
  const eligible = matches.filter(option => !option.reason);
  const excluded = matches.filter(option => option.reason);

  return <div className="space-y-4">
    <p className="rounded-xl bg-blue-50 p-3 text-sm leading-relaxed text-blue-900">
      {asset ? '선택 후 실제로 쓸 금액과 입금일을 입력하세요. 이미 현금으로 잡은 돈은 빼주세요.'
        : '아직 납부하지 않은 지출만 선택하세요. 직접 입력한 잔금이나 부대비용과 중복되지 않게 확인해 주세요.'}
    </p>
    <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
      <Search aria-hidden="true" size={17} className="shrink-0 text-slate-500" />
      <input type="search" data-modal-focus aria-label={searchLabel} placeholder={searchLabel}
        value={query} onChange={event => setQuery(event.target.value)} className="w-full py-2.5 outline-none" />
    </label>
    <p role="status" className="text-sm text-slate-600">
      {!options.length ? `${source}에 등록된 항목이 없어요.`
        : !matches.length ? '검색 결과가 없어요.' : `선택 가능 ${eligible.length}개 · 제외 ${excluded.length}개`}
    </p>
    {[eligible, excluded].map((group, index) => group.length > 0 && <section key={index}>
      <h3 className="mb-2 text-sm font-bold text-slate-700">{index ? '제외 항목' : '선택 가능한 항목'}</h3>
      <ul className="space-y-2">
        {group.map(({ item, id, label, detail, validAmount, amount, reason, notes }, i) => (
          <li key={id ? `source-${id}` : `missing-${i}`} className={`rounded-xl border p-3 ${reason ? 'border-slate-100 bg-slate-50' : 'border-slate-200'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{label}</p>
                <p className="mt-0.5 text-xs text-slate-600">{detail}</p>
                <p className="mt-1 text-sm font-bold tabular-nums">
                  {asset && '평가액 '}{validAmount ? `${amount.toLocaleString('ko-KR')}원` : '금액 확인 필요'}
                </p>
              </div>
              {!reason && <button type="button" onClick={() => onPick(item)} aria-label={`${label} 추가`}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-blue-50 px-3 text-sm font-semibold text-blue-700 hover:bg-blue-100">
                <Plus size={16} aria-hidden="true" />추가
              </button>}
            </div>
            {reason ? <p className="mt-1.5 text-xs text-slate-600">{reason}</p>
              : notes.map(note => <p key={note} className="mt-1.5 text-xs font-medium text-amber-800">{note}</p>)}
          </li>
        ))}
      </ul>
    </section>)}
  </div>;
}
