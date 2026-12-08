import React from 'react';
import { Wallet } from 'lucide-react';
import { summarizeAssets } from '../utils/assetSummary';

const won = amount => `₩ ${amount.toLocaleString('ko-KR')}`;

export default function DashboardSummary({ assets, fetching, fetchError }) {
  const summary = summarizeAssets(assets);
  const missing = !assets.length && (fetching || fetchError);
  const format = amount => missing ? '확인 필요' : won(amount);

  return (
    <section aria-labelledby="home-cash-title" aria-busy={fetching} className="min-w-0 rounded-2xl bg-slate-900 p-4 text-white sm:p-5">
      <h3 id="home-cash-title" className="flex items-center gap-2 text-sm font-semibold text-slate-200">
        <Wallet size={17} aria-hidden="true" /> 바로 쓸 수 있는 돈
      </h3>
      <p className="mt-1 text-2xl font-bold tracking-tight">{fetching && !assets.length ? '불러오는 중…' : '확인 필요'}</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-300">등록 정보만으로는 즉시 출금 가능한 원화 잔액을 확인할 수 없어요.</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-700 pt-3">
        {[['전체 순자산', summary.netWorth], ['금융자산', summary.financialAssets]].map(([label, amount]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-slate-300">{label}</dt>
            <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums">{format(amount)}</dd>
          </div>
        ))}
      </dl>
      <details className="mt-2">
        <summary className="cursor-pointer py-2 text-xs font-semibold text-slate-200">금융자산 현금화 구분</summary>
        <dl className="space-y-2 pb-2 text-xs text-slate-200">
          {[
            ['매도·출금 필요', summary.saleOrWithdrawal],
            ['만기·용도 제한', summary.restricted],
            ['즉시 사용 여부 미확인', summary.needsReview],
          ].map(([label, amount]) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-2">
              <dt>{label}</dt><dd className="font-semibold tabular-nums">{format(amount)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
