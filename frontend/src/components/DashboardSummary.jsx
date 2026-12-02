import React from 'react';
import { Wallet, DollarSign } from 'lucide-react';
import { summarizeAssets } from '../utils/assetSummary';

export default function DashboardSummary({ assets, fetching, fetchError }) {
  const summary = summarizeAssets(assets);
  const format = amount => fetchError && !assets.length ? '확인 필요'
    : fetching && !assets.length ? '불러오는 중…'
      : `₩ ${amount.toLocaleString('ko-KR')}`;

  return (
    <section className="summary-grid" aria-label="자산 요약" aria-busy={fetching}>
      <article className="summary-card featured">
        <span className="summary-label"><Wallet size={18} aria-hidden="true" />전체 순자산</span>
        <strong>{format(summary.netWorth)}</strong>
        <p>부동산·전세보증금 포함, 전체 부채 차감</p>
      </article>
      <article className="summary-card">
        <span className="summary-label"><DollarSign size={18} aria-hidden="true" />금융자산</span>
        <strong>{format(summary.financialAssets)}</strong>
        <p>부동산·전세보증금 및 대출·부채 제외</p>
      </article>
      <article className="summary-card">
        <h3 className="text-sm font-semibold text-slate-700">금융자산의 현금화 구분</h3>
        <dl className="text-xs mt-3 space-y-2">
          {[
            ['매도·출금 필요', summary.saleOrWithdrawal],
            ['만기·용도 제한', summary.restricted],
            ['즉시 사용 여부 확인 필요', summary.needsReview],
          ].map(([label, amount]) => <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"><dt>{label}</dt><dd className="font-bold tabular-nums break-all">{format(amount)}</dd></div>)}
        </dl>
        <p className="mt-3">양수 잔액 기준. 예금·기타는 출금 조건을 확인하기 전까지 즉시 사용 가능액으로 집계하지 않아요.</p>
      </article>
    </section>
  );
}
