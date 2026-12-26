import React, { useEffect, useRef, useState } from 'react';
import { Wallet, TrendingUp, PlusCircle, LayoutGrid, Lock, Lightbulb, Calendar, DollarSign, RefreshCw, ListFilter, ClipboardCheck } from 'lucide-react';
import ThoughtsView from './components/ThoughtsView';
import SpendingPlanView from './components/SpendingPlanView';
import PointsView from './components/PointsView';
import AssetForm, { emptyAssetForm } from './components/AssetForm';
import ExchangeRates from './components/ExchangeRates';
import AssetTrend from './components/AssetTrend';
import CategoryTotals from './components/CategoryTotals';
import AssetDistribution from './components/AssetDistribution';
import AssetWorkspace from './components/AssetWorkspace';
import PortfolioInsights from './components/PortfolioInsights';
import Modal from './components/Modal';
import { DEFAULT_ASSET_FILTERS } from './utils/assetWorkspace';
import { assetPayload, validAssetAmount } from './utils/currency';
import { useAssets } from './hooks/useAssets';
import { getErrorMessage } from './api/errorMessage';
import { assetApi } from './api/assetApi';
import { APP_PASSWORD } from './constants/assetConstants';

const LOGIN_SESSION_KEY = 'money-di-tab-unlocked-v1';
// The tab session remembers the screen lock; API authentication is separate.
const readLoginSession = () => {
  try { return sessionStorage.getItem(LOGIN_SESSION_KEY) === 'true'; }
  catch { return false; }
};
const defaultFilters = () => ({ ...DEFAULT_ASSET_FILTERS });
const won = value => `₩ ${Number(value).toLocaleString('ko-KR')}`;

const App = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(readLoginSession);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState(false);
  const {
    assets, setAssets, history, itemHistory, itemHistoryError, historyFetching,
    loading, setLoading, isServerOnline, refreshAssets, fetching, fetchError, lastUpdatedAt,
    rates, rateLoading, rateError, refreshRates,
  } = useAssets({ enabled: isAuthenticated });
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboardView, setDashboardView] = useState('overview');
  const [filters, setFilters] = useState(defaultFilters);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(emptyAssetForm);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyAmount, setHistoryAmount] = useState('');
  const [dialogError, setDialogError] = useState('');
  const workspaceRef = useRef(null);
  const pendingListFocus = useRef(false);

  useEffect(() => {
    if (dashboardView === 'manage' && pendingListFocus.current) {
      pendingListFocus.current = false;
      workspaceRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
      workspaceRef.current?.focus({ preventScroll: true });
    }
  }, [dashboardView, filters, deleteTarget]);

  const changeTab = tab => { setActiveTab(tab); window.scrollTo({ top: 0 }); };
  const selectAssets = selection => {
    pendingListFocus.current = true;
    setFilters({ ...defaultFilters(), ...selection });
    setDashboardView('manage');
  };
  const openCreate = () => { setDialogError(''); setCreateOpen(true); };
  const openDelete = id => {
    const asset = assets.find(item => item.id === id);
    if (!asset || loading) return;
    setDialogError('');
    setDeleteTarget(asset);
  };
  const openHistory = point => {
    const record = history.find(item => item.id === point.id);
    if (!record || loading) return;
    setDialogError('');
    setHistoryTarget(record);
    setHistoryAmount(String(record.totalAmount));
  };

  const handleSubmit = async event => {
    event.preventDefault();
    if (loading) return;
    if (!form.name.trim() || !validAssetAmount(form)) {
      setDialogError('자산명과 올바른 금액 또는 수량을 입력해주세요.');
      return;
    }
    setDialogError('');
    setLoading(true);
    try {
      const response = await assetApi.saveAsset(assetPayload(form));
      setAssets(previous => [...previous, response.data]);
      setForm(emptyAssetForm());
      setCreateOpen(false);
      setNotice({ text: `${response.data.name} 자산을 등록했습니다.` });
      selectAssets({ search: response.data.name });
      await refreshAssets();
    } catch (error) { setDialogError(getErrorMessage(error)); }
    finally { setLoading(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget || loading) return;
    setDialogError('');
    setLoading(true);
    try {
      await assetApi.deleteAsset(deleteTarget.id);
      setAssets(previous => previous.filter(asset => asset.id !== deleteTarget.id));
      setNotice({ text: `${deleteTarget.name} 자산을 삭제했습니다.` });
      pendingListFocus.current = true;
      setDeleteTarget(null);
      await refreshAssets();
    } catch (error) { setDialogError(getErrorMessage(error)); }
    finally { setLoading(false); }
  };

  const handleUpdateAsset = async (id, values) => {
    if (loading) throw new Error('다른 저장 작업이 끝난 뒤 다시 시도해주세요.');
    setLoading(true);
    try {
      const response = await assetApi.updateAsset(id, assetPayload(values));
      setAssets(previous => previous.map(asset => asset.id === id ? response.data : asset));
      setNotice({ text: `${response.data.name} 자산 정보를 수정했습니다.` });
      await refreshAssets();
    } finally { setLoading(false); }
  };

  const handleHistoryUpdate = async event => {
    event.preventDefault();
    if (!historyTarget || loading) return;
    if (!historyAmount.trim() || !Number.isSafeInteger(Number(historyAmount))) {
      setDialogError('원 단위의 올바른 정수 금액을 입력해주세요.');
      return;
    }
    setDialogError('');
    setLoading(true);
    try {
      await assetApi.updateHistory(historyTarget.id, { ...historyTarget, totalAmount: Number(historyAmount) });
      setHistoryTarget(null);
      setNotice({ text: '순자산 총액 기록을 수정했습니다.' });
      await refreshAssets();
    } catch (error) { setDialogError(getErrorMessage(error)); }
    finally { setLoading(false); }
  };

  const totalAmount = assets.reduce((sum, asset) => sum + Number(asset.amount), 0);
  const liquidTotal = assets.filter(asset => asset.liquid && !['DEBT', 'LOAN'].includes(asset.category) && Number(asset.amount) > 0).reduce((sum, asset) => sum + Number(asset.amount), 0);
  const initialLoading = fetching && !lastUpdatedAt && !assets.length;
  const summaryValue = value => initialLoading ? '불러오는 중…' : fetchError && !lastUpdatedAt && !assets.length ? '확인 필요' : value;
  const handleLogin = (e) => {
    e.preventDefault();
    if (passwordInput === APP_PASSWORD) {
      try { sessionStorage.setItem(LOGIN_SESSION_KEY, 'true'); }
      catch { /* Storage may be blocked; login still works for this page load. */ }
      setPasswordInput('');
      setIsAuthenticated(true);
      setLoginError(false);
    } else {
      setLoginError(true);
      setPasswordInput('');
    }
  };

  const handleLogout = () => {
    try { sessionStorage.removeItem(LOGIN_SESSION_KEY); }
    catch { /* Keep the current page locked even if storage is unavailable. */ }
    setIsAuthenticated(false);
    setPasswordInput('');
    setLoginError(false);
    setForm(emptyAssetForm());
    setNotice(null);
    setFilters(defaultFilters());
    setDashboardView('overview');
    setCreateOpen(false);
    setDeleteTarget(null);
    setHistoryTarget(null);
    setDialogError('');
    setActiveTab('dashboard');
    window.scrollTo({ top: 0 });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white p-8 rounded-3xl shadow-lg border border-slate-100 text-center">
          <div className="bg-blue-100 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Lock className="text-blue-600 w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-slate-800 mb-2">MONEY DI</h1>
          <p className="text-slate-500 mb-8 font-bold text-sm">자산 관리 시스템에 접속하려면 비밀번호를 입력하세요</p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <input
                aria-label="비밀번호" autoComplete="current-password" aria-invalid={loginError} aria-describedby={loginError ? "login-error" : undefined} type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="비밀번호"
                className={`w-full p-4 bg-slate-50 border rounded-xl text-center text-lg tracking-widest font-black focus:outline-none focus:ring-2 focus:ring-blue-500 ${loginError ? 'border-red-400 focus:ring-red-400' : 'border-slate-200'}`}
                autoFocus
              />
              {loginError && <p id="login-error" role="alert" className="text-red-500 text-xs font-bold mt-2">비밀번호가 올바르지 않습니다.</p>}
            </div>
            <button type="submit" className="w-full bg-blue-600 text-white font-bold p-4 rounded-xl shadow-lg hover:bg-blue-700 transition">
              접속하기
            </button>
          </form>
          <p className="mt-4 text-xs text-slate-500 leading-relaxed">현재 탭에서는 새로고침해도 접속 상태가 유지됩니다.<br />사용을 마치면 로그아웃해주세요.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-10">
      <a className="skip-link" href="#main-content">본문으로 바로가기</a>
      <nav className="app-nav" aria-label="주 메뉴">
        <div className="nav-inner">
          <a href="#" className="brand" onClick={event => { event.preventDefault(); changeTab('dashboard'); }}>
            <span className="brand-icon"><Wallet size={22} /></span><span>MONEY DI<span className="brand-caption">나의 자산을 한눈에</span></span>
          </a>
          <div className="nav-tabs">
            {[['dashboard', TrendingUp, '자산 현황'], ['thoughts', Lightbulb, '생각 정리'], ['spending', Calendar, '지출 계획'], ['points', Wallet, '포인트 현황']].map(([key, Icon, label]) => (
              <button key={key} aria-current={activeTab === key ? 'page' : undefined} onClick={() => changeTab(key)} className={activeTab === key ? 'active' : ''}><Icon size={17} />{label}</button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-3">
            <span className="connection-status"><span className={`status-dot ${isServerOnline ? 'online' : ''}`} />{fetching ? '자료 확인 중' : isServerOnline ? '서버 연결됨' : '연결 확인 필요'}</span>
            <button type="button" disabled={loading} onClick={handleLogout} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"><Lock size={14} aria-hidden="true" />로그아웃</button>
          </div>
        </div>
      </nav>
      <div id="main-content" tabIndex={-1}>
        {activeTab === 'thoughts' && <div className="pt-8 px-4 sm:px-6"><ThoughtsView /></div>}
        {activeTab === 'spending' && <div className="pt-8 px-4 sm:px-6"><SpendingPlanView /></div>}
        {activeTab === 'points' && <div className="pt-8 px-4 sm:px-6"><PointsView /></div>}
        <main hidden={activeTab !== 'dashboard'} className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 sm:mt-8 space-y-6">
          <header className="dashboard-heading">
            <div><p className="eyebrow">MY FINANCIAL OVERVIEW</p><h2>내 자산 한눈에 보기</h2><p className="text-slate-500 text-sm mt-2">변화를 확인하고, 자산을 정리하고, 다음 계획을 세워보세요.</p></div>
            <div className="flex items-center gap-2">
              <button type="button" disabled={fetching || loading} onClick={() => refreshAssets()} aria-label="자산 새로고침" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm font-semibold text-slate-600"><RefreshCw size={17} className={fetching ? 'animate-spin' : ''} /><span className="hidden sm:inline">새로고침</span></button>
              <button type="button" disabled={loading} className="primary-action" onClick={openCreate}><PlusCircle size={18} />자산 등록</button>
            </div>
          </header>
          {fetchError && <div role="alert" className="feedback error"><div><strong>최신 자산 정보를 불러오지 못했습니다.</strong><p>서버가 시작 중일 수 있습니다. 화면을 보고 있으면 자동으로 다시 확인하며, 이전 자료는 유지합니다.</p></div><button disabled={fetching} onClick={() => refreshAssets()}><RefreshCw size={16} />{fetching ? '확인 중' : '다시 시도'}</button></div>}
          {notice && <div role={notice.error ? 'alert' : 'status'} className={`feedback ${notice.error ? 'error' : 'success'}`}><span>{notice.text}</span><button onClick={() => setNotice(null)} aria-label="알림 닫기">닫기</button></div>}
          <div className="space-y-3">
            <div className="dashboard-switcher" role="group" aria-label="자산 화면 선택">
              {[['overview', TrendingUp, '요약·추이'], ['manage', ListFilter, '자산 관리'], ['insights', ClipboardCheck, '자산 점검']].map(([key, Icon, label]) => <button type="button" key={key} aria-pressed={dashboardView === key} aria-controls={`dashboard-${key}`} onClick={() => setDashboardView(key)}><Icon size={17} aria-hidden="true" />{label}</button>)}
            </div>
            <p className="text-xs text-slate-500 text-right" role="status">{fetching ? lastUpdatedAt ? '기존 자료를 표시하며 최신 내용을 확인하고 있습니다.' : '처음 연결할 때는 조금 더 걸릴 수 있습니다.' : lastUpdatedAt ? `자산 조회 ${new Date(lastUpdatedAt).toLocaleString('ko-KR')} · 원화 평가액 기준` : '서버 연결 후 자산 정보를 확인할 수 있습니다.'}</p>
          </div>
          <section id="dashboard-overview" hidden={dashboardView !== 'overview'} aria-label="자산 요약과 추이" className="space-y-6">
            <section className="summary-grid" aria-label="자산 요약" aria-busy={fetching}>
              <article className="summary-card featured"><span className="summary-label"><Wallet size={18} />총 순자산</span><strong>{summaryValue(won(totalAmount))}</strong><p>전체 보유 자산에서 부채를 반영한 금액</p></article>
              <article className="summary-card"><span className="summary-label"><DollarSign size={18} />현금화 가능 자산</span><strong>{summaryValue(won(liquidTotal))}</strong><p>현금화 가능으로 표시한 자산 · 부채 제외</p></article>
              <article className="summary-card"><span className="summary-label"><LayoutGrid size={18} />관리 중인 자산</span><strong>{summaryValue(`${assets.length}개`)}</strong><button type="button" onClick={() => selectAssets({})} className="text-sm font-semibold text-blue-700 underline underline-offset-4">전체 자산 확인하기</button></article>
            </section>
            <CategoryTotals assets={assets} fetching={fetching} fetchError={fetchError} onSelect={category => selectAssets({ category })} />
            {dashboardView === 'overview' && activeTab === 'dashboard' && <AssetTrend history={history} assets={assets} itemHistory={itemHistory} itemHistoryError={itemHistoryError} historyFetching={historyFetching} fetching={fetching} fetchError={fetchError} onEditHistory={openHistory} onSelectAsset={asset => selectAssets({ category: asset.category, search: asset.name })} />}
          </section>
          <section id="dashboard-manage" hidden={dashboardView !== 'manage'} className="space-y-6" aria-label="자산 관리">
            <div id="asset-list" ref={workspaceRef} tabIndex={-1} className="asset-form rounded-3xl" aria-label="상세 자산 현황">
              <AssetWorkspace assets={assets} rates={rates} busy={loading} fetching={fetching} fetchError={fetchError} onSave={handleUpdateAsset} onDelete={openDelete} onCreate={openCreate} filters={filters} onFiltersChange={setFilters} />
            </div>
          </section>
          <section id="dashboard-insights" hidden={dashboardView !== 'insights'} className="space-y-6" aria-label="자산 점검">
            <PortfolioInsights assets={assets} fetching={fetching} fetchError={fetchError} onSelectFilter={selectAssets} />
            {dashboardView === 'insights' && activeTab === 'dashboard' && <AssetDistribution assets={assets} fetching={fetching} fetchError={fetchError} />}
          </section>
          <ExchangeRates rates={rates} rateLoading={rateLoading} rateError={rateError} refreshRates={refreshRates} />
        </main>
      </div>
      <Modal open={createOpen} id="create-asset" title="새 자산 등록" description="닫아도 작성 중인 내용은 유지됩니다." busy={loading} onClose={() => setCreateOpen(false)}>
        {dialogError && <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{dialogError}</p>}
        <AssetForm rates={rates} id="asset-create" value={form} onChange={setForm} onSubmit={handleSubmit} disabled={loading} saving={loading} onCancel={() => setCreateOpen(false)} cancelLabel="닫기" />
      </Modal>
      <Modal open={!!deleteTarget} id="delete-asset" title="자산을 삭제할까요?" busy={loading} onClose={() => setDeleteTarget(null)}>
        {deleteTarget && <><div className="rounded-xl bg-slate-50 p-4"><p className="font-semibold">{deleteTarget.name}</p><p className="mt-2 tabular-nums">{won(deleteTarget.amount)}</p>{deleteTarget.platform && <p className="mt-1 text-sm text-slate-500">{deleteTarget.platform}</p>}</div><p className="my-4 text-sm text-slate-600">목록에서 삭제되며 순자산 총액에도 반영됩니다. 삭제한 자산은 되돌릴 수 없습니다.</p></>}
        {dialogError && <p role="alert" className="mb-4 text-sm text-rose-700">{dialogError}</p>}
        <div className="flex gap-3"><button type="button" data-modal-focus disabled={loading} onClick={() => setDeleteTarget(null)} className="flex-1 rounded-xl border border-slate-200 py-3 font-semibold">유지하기</button><button type="button" disabled={loading} onClick={handleDelete} className="flex-1 rounded-xl bg-rose-600 py-3 font-semibold text-white">{loading ? '삭제 중…' : '삭제하기'}</button></div>
      </Modal>
      <Modal open={!!historyTarget} id="history-edit" title="순자산 기록 수정" description={`${historyTarget?.recordedDate || ''}에 저장된 총액만 수정합니다. 개별 자산 금액은 바뀌지 않습니다.`} busy={loading} onClose={() => setHistoryTarget(null)}>
        <form onSubmit={handleHistoryUpdate} className="space-y-4">
          <div><label htmlFor="history-amount" className="block text-sm font-semibold mb-2">순자산 총액 (원)</label><input id="history-amount" data-modal-focus required type="number" step="1" min={-Number.MAX_SAFE_INTEGER} max={Number.MAX_SAFE_INTEGER} value={historyAmount} disabled={loading} onChange={event => setHistoryAmount(event.target.value)} className="w-full rounded-xl border border-slate-200 p-3" /></div>
          {dialogError && <p role="alert" className="text-sm text-rose-700">{dialogError}</p>}
          <div className="flex gap-3"><button type="button" disabled={loading} onClick={() => setHistoryTarget(null)} className="rounded-xl border border-slate-200 px-5 py-3 font-semibold">취소</button><button type="submit" disabled={loading} className="primary-action flex-1">{loading ? '저장 중…' : '기록 저장'}</button></div>
        </form>
      </Modal>
    </div>
  );
};

export default App;
