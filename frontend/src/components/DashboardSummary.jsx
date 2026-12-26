import React from 'react';
import { Wallet } from 'lucide-react';
import { summarizeAssets } from '../utils/assetSummary';

const won = amount => `₩ ${amount.toLocaleString('ko-KR')}`;

export default function DashboardSummary({ assets, fetching, fetchError }) {
  const summary = summarizeAssets(assets);
  const missing = !assets.length && (fetching || fetchError);
  const format = amount => missing ? '확인 필요' : won(amount);

  return (
    <section aria-labelledby="home-cash-title" aria-busy={fetching} className="min-w-0 rounded-2xl border border-blue-950 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-4 text-white sm:p-6">
      <h3 id="home-cash-title" className="flex items-center gap-2 text-sm font-medium text-blue-100">
        <Wallet size={16} aria-hidden="true" /> 등록 기준 순자산
      </h3>
      <p className="mt-2 break-words text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
        {fetching && !assets.length ? '불러오는 중…' : format(summary.netWorth)}
      </p>
      <dl className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-white/15 pt-3">
        <dt className="text-sm text-blue-100">금융자산 <span className="ml-1 text-xs text-blue-200/80">부동산·부채 제외</span></dt>
        <dd className="break-words text-base font-semibold tabular-nums">{format(summary.financialAssets)}</dd>
      </dl>
      <details className="mt-1">
        <summary className="min-h-11 cursor-pointer rounded-md py-3 text-sm font-medium text-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-200">현금화 구분</summary>
        <p className="mb-3 text-xs leading-relaxed text-blue-100">금융자산 합계는 바로 출금할 수 있는 잔액과 달라요. 즉시 출금 가능액은 등록 정보만으로 확인할 수 없어요.</p>
        <dl className="space-y-2 pb-1 text-sm text-blue-100">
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
