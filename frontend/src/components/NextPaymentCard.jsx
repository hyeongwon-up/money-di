import React, { useEffect, useState } from 'react';
import { ArrowRight, Calendar } from 'lucide-react';
import { summarizeDuePlans } from '../utils/spending';
import { spendingApi } from '../api/spendingApi';

export default function NextPaymentCard({ onOpen }) {
  const [state, setState] = useState({ status: 'loading', plans: [] });
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data } = await spendingApi.getPlans();
        if (!Array.isArray(data)) throw new Error('Invalid payment response');
        if (active) setState({ status: 'ready', plans: data });
      } catch {
        if (active) setState({ status: 'error', plans: [] });
      }
    }
    load();
    return () => { active = false; };
  }, []);
  const { next, overdueCount } = summarizeDuePlans(state.plans);
  const amount = next?.amount != null && next.amount !== '' ? Number(next.amount) : NaN;
  return (
    <section aria-labelledby="home-payment-title" aria-busy={state.status === 'loading'} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 id="home-payment-title" className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Calendar size={17} aria-hidden="true" />다음 납부</h3>
      <div className="mt-1" aria-live="polite">
        {next ? <>
          <p className="font-bold text-slate-900">{next.title}</p>
          <p className="mt-1 text-sm text-slate-700"><time dateTime={next.dueDate}>{next.dueDate}</time> · <strong className="tabular-nums">{Number.isFinite(amount) ? `₩ ${amount.toLocaleString('ko-KR')}` : '금액 확인 필요'}</strong></p>
        </> : <p className="text-sm text-slate-600">{state.status === 'loading' ? '불러오는 중…' : state.status === 'error' ? '납부 일정을 확인하지 못했어요.' : '다가오는 미납 일정이 없어요.'}</p>}
        {overdueCount > 0 && <p className="mt-2 text-xs font-semibold text-amber-800">기한 경과 {overdueCount}건</p>}
      </div>
      <button type="button" onClick={onOpen} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-blue-700">납부 일정 보기 <ArrowRight size={14} aria-hidden="true" /></button>
    </section>
  );
}
