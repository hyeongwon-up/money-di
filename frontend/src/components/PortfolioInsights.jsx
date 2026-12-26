import React from 'react';
import { ArrowUpRight, HelpCircle, ScanLine } from 'lucide-react';
import { INITIAL_CATEGORIES } from '../constants/assetConstants';
import { getPortfolioInsights } from '../utils/portfolioInsights';

const won = amount => `₩ ${amount.toLocaleString('ko-KR')}`;
const percent = value => value == null ? '비교 불가' : `${value.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}%`;
const currencyNames = { KRW: '원화', USD: '미국 달러', USDT: '테더' };
const currencyColors = { KRW: 'bg-blue-500', USD: 'bg-violet-500', USDT: 'bg-teal-500' };

function InsightCard({ label, value, detail, description, onClick, disabled }) {
  return <button type="button" onClick={onClick} disabled={disabled} aria-controls="asset-list" className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default disabled:hover:border-slate-200 disabled:hover:bg-white">
    <span className="flex items-center gap-2 text-sm font-semibold text-slate-600">{label}<ArrowUpRight aria-hidden="true" size={15} className="ml-auto shrink-0 text-slate-400 group-hover:text-blue-600" /></span>
    <strong className="mt-2 block break-words text-xl font-bold tabular-nums text-slate-900">{value}</strong>
    <span className="mt-1 block text-sm tabular-nums text-slate-700">{detail}</span>
    <span className="mt-2 block text-xs leading-relaxed text-slate-500">{description}</span>
  </button>;
}

export default function PortfolioInsights({ assets = [], fetching, fetchError, onSelectFilter }) {
  const summary = getPortfolioInsights(assets);
  const unavailable = fetchError && !assets.length;
  const largest = summary.largestCategory;
  const select = filter => onSelectFilter?.(filter);
  return <section aria-labelledby="portfolio-insights-title" aria-busy={fetching} className="rounded-3xl border border-slate-200 bg-slate-50/80 p-4 sm:p-6">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 id="portfolio-insights-title" className="flex items-center gap-2 text-lg font-bold text-slate-900"><ScanLine size={19} aria-hidden="true" className="text-blue-600" />자산 구성 점검</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">전체 등록 자산 기준 · 검색 및 차트 필터와 무관</p>
      </div>
      {fetching && <span role="status" className="text-xs text-blue-700">불러오는 중…</span>}
    </div>
    {!assets.length ? <p role="status" className="rounded-2xl border border-dashed border-slate-300 p-5 text-sm leading-relaxed text-slate-600">{fetching ? '자산 정보를 불러오면 구성과 비중을 표시합니다.' : unavailable ? '자산을 불러오지 못해 구성과 비중을 확인할 수 없습니다. 자산 목록에서 다시 조회해주세요.' : '자산을 등록하면 현금화 가능 금액, 부채와 통화별 비중을 한눈에 확인할 수 있습니다.'}</p> : summary.invalidCount === assets.length ? <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-relaxed text-amber-900">자산의 평가액을 확인할 수 없어 구성과 비중을 계산하지 않았습니다. 자산 목록에서 금액을 확인해주세요.</p> : <>
      {fetchError && <p role="status" className="mb-3 text-sm text-amber-800">최신 조회에 실패해 이전에 불러온 자산으로 계산했습니다.</p>}
      {(summary.invalidCount > 0 || summary.excludedNegativeCount > 0 || summary.savedRateCount > 0) && <div className="mb-4 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900" role="status">
        {summary.invalidCount > 0 && <p>금액을 확인할 수 없는 {summary.invalidCount}개 자산은 계산에서 제외했습니다. 아래 합계는 확인 가능한 금액만 반영합니다.</p>}
        {summary.excludedNegativeCount > 0 && <p>부채 카테고리 외 음수 자산 {summary.excludedNegativeCount}개는 양수 자산 비중에서 제외했습니다.</p>}
        {summary.savedRateCount > 0 && <p>외화 자산 {summary.savedRateCount}개는 이전 시세 또는 마지막 저장 평가액을 사용합니다.</p>}
      </div>}
      <p className="mb-3 text-xs leading-relaxed text-slate-600">비중 기준: <strong className="font-semibold tabular-nums text-slate-800">양수 자산 {won(summary.positiveTotal)}</strong> · 부채 제외 · 원화 평가액</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <InsightCard label="현금화 가능" value={percent(summary.liquidShare)} detail={`${won(summary.liquidTotal)} · ${summary.liquidCount}개`} description="현금화 가능으로 표시한 양수 자산입니다. 현금 잔액과는 다를 수 있어요." onClick={() => select({ liquidity: 'LIQUID' })} disabled={!onSelectFilter} />
        <InsightCard label="부채 / 양수 자산" value={percent(summary.debtShare)} detail={`${won(summary.debtTotal)} · ${summary.debtCount}개 부채`} description="부채 절댓값 ÷ 양수 자산 합계입니다. 양수 자산이 없으면 비율을 계산하지 않아요." onClick={() => select({ category: 'DEBT' })} disabled={!onSelectFilter} />
        <InsightCard label="비중이 가장 큰 자산군" value={largest ? INITIAL_CATEGORIES[largest.category]?.label || largest.category : '양수 자산 없음'} detail={largest ? `${percent(largest.share)} · ${won(largest.amount)}` : '비중 계산 기준이 없습니다'} description="가장 많은 금액을 보유한 자산군입니다. 선택하면 구성 자산을 확인할 수 있어요." onClick={() => largest && select({ category: largest.category })} disabled={!largest || !onSelectFilter} />
      </div>
      <div className="mt-5 border-t border-slate-200 pt-4">
        <h4 className="text-sm font-bold text-slate-800">통화별 보유 비중</h4>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">등록 통화 기준으로 원화 환산합니다. USD와 USDT는 별도 자산으로 구분해요.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {summary.currencies.map(item => <button type="button" key={item.currency} onClick={() => select({ currency: item.currency })} disabled={!onSelectFilter} aria-controls="asset-list" className="min-w-0 rounded-xl p-3 text-left hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
            <span className="flex items-center justify-between gap-2 text-sm"><span className="font-semibold text-slate-700">{currencyNames[item.currency] || item.currency} <span className="text-xs font-normal text-slate-500">{item.currency}</span></span><span className="tabular-nums text-slate-700">{percent(item.share)}</span></span>
            <span aria-hidden="true" className="my-2 block h-1.5 overflow-hidden rounded-full bg-slate-200"><span className={`block h-full rounded-full ${currencyColors[item.currency] || 'bg-slate-500'}`} style={{ width: `${item.share ?? 0}%` }} /></span>
            <span className="block text-sm tabular-nums text-slate-800">{won(item.amount)}</span>
            {item.debt > 0 && <span className="mt-1 block text-xs tabular-nums text-rose-700">별도 부채 {won(item.debt)}</span>}
          </button>)}
        </div>
        <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-slate-500"><HelpCircle size={14} aria-hidden="true" className="mt-0.5 shrink-0" />보유 구성에 대한 요약이며 투자 수익률을 의미하지 않습니다. 항목을 선택하면 해당 자산 목록으로 이동합니다.</p>
      </div>
    </>}
  </section>;
}
