import React, { useEffect, useRef, useState } from 'react';
import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, BarChart, Bar, LabelList
} from 'recharts';
import { Wallet, TrendingUp, PieChart as PieChartIcon, PlusCircle, ChevronDown, Building2, LayoutGrid, Lock, Home, Calendar, Search, RefreshCw } from 'lucide-react';
import SpendingPlanView from './components/SpendingPlanView';
import HousingPlanView from './components/HousingPlanView';
import { readHousingPlan } from './utils/housingFunding';
import AssetForm, { emptyAssetForm } from './components/AssetForm';
import AssetCard from './components/AssetCard';
import ExchangeRates from './components/ExchangeRates';
import { assetPayload, validAssetAmount } from './utils/currency';
import AssetTrend from './components/AssetTrend';
import DashboardSummary from './components/DashboardSummary';
import NextPaymentCard from './components/NextPaymentCard';
import { getAssetGroup, groupHomeAssets, normalizeCategory } from './utils/homeAssets';
import CategoryTotals from './components/CategoryTotals';
import { useAssets } from './hooks/useAssets';
import { getErrorMessage } from './api/errorMessage';
import { assetApi } from './api/assetApi';
import { COLORS, INITIAL_CATEGORIES, APP_PASSWORD } from './constants/assetConstants';

const LOGIN_SESSION_KEY = 'money-di-tab-unlocked-v1';

// This remembers the existing screen lock only; it is not API authentication.
const readLoginSession = () => {
  try { return sessionStorage.getItem(LOGIN_SESSION_KEY) === 'true'; }
  catch { return false; }
};

const App = () => {
  const {
    assets,
    setAssets,
    history,
    itemHistory,
    itemHistoryError,
    itemHistoryLastSuccess,
    loading,
    setLoading,
    isServerOnline,
    refreshAssets,
    fetching,
    fetchError,
    rates, rateLoading, rateError, refreshRates,
  } = useAssets();

  const formRef = useRef(null);
  const assetListRef = useRef(null);
  const registerButton = useRef(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [openGroups, setOpenGroups] = useState({});
  const focusAssetList = () => {
    assetListRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    assetListRef.current?.focus({ preventScroll: true });
  };
  const selectCategoryTotal = category => {
    setSelectedListCategory(normalizeCategory(category));
    setSearch('');
    if (category !== 'TOTAL') setOpenGroups(previous => ({ ...previous, [getAssetGroup(category)]: true }));
    focusAssetList();
  };
  const changeTab = (tab) => { setActiveTab(tab); window.scrollTo({ top: 0 }); };
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(emptyAssetForm);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [housingPlan, setHousingPlan] = useState(readHousingPlan);

  useEffect(() => {
    if (showCreate && activeTab === 'dashboard') {
      formRef.current?.scrollIntoView({ block: 'start' });
      formRef.current?.querySelector('[data-asset-name]')?.focus({ preventScroll: true });
    }
  }, [showCreate, activeTab]);

  const closeCreate = () => {
    setShowCreate(false);
    setNotice(previous => previous?.scope === 'create' ? null : previous);
    registerButton.current?.focus();
  };

  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(readLoginSession);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState(false);

  // 이력 수정 핸들러
  const handleHistoryUpdate = async (historyItem) => {
    historyItem = history.find(item => item.id === historyItem.id) || historyItem;
    const newAmount = prompt(
      `${historyItem.recordedDate}의 순 자산 금액을 수정하시겠습니까?\n(현재: ₩${historyItem.totalAmount.toLocaleString()})`, 
      historyItem.totalAmount
    );
    
    if (newAmount === null) return;
    if (!newAmount.trim() || !Number.isSafeInteger(Number(newAmount))) {
      setNotice({ error: true, text: '원 단위의 올바른 정수 금액을 입력해주세요.' });
      return;
    }

    try {
      setLoading(true);
      await assetApi.updateHistory(historyItem.id, {
        ...historyItem,
        totalAmount: parseInt(newAmount, 10)
      });
      await refreshAssets();
      setNotice({ text: '자산 이력을 수정했습니다.' });
    } catch (error) {
      console.error('Failed to update history', error);
      setNotice({ error: true, text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  // 플랫폼 분포 그래프용 카테고리 필터 상태
  const [selectedChartCategory, setSelectedChartCategory] = useState('TOTAL');

  // 상세 자산 현황 리스트 카테고리 필터 상태
  const [selectedListCategory, setSelectedListCategory] = useState('TOTAL');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    if (!form.name.trim() || !validAssetAmount(form)) {
      setNotice({ scope: 'create', error: true, text: '자산명과 올바른 금액 또는 수량을 입력해주세요.' });
      return;
    }
    setNotice(null);
    setLoading(true);
    try {
      const response = await assetApi.saveAsset(assetPayload(form));
      setAssets(previous => [...previous, response.data]);
      setForm(emptyAssetForm());
      setShowCreate(false);
      registerButton.current?.focus();
      setNotice({ scope: 'create', text: '새 자산을 등록했습니다.' });
      await refreshAssets();
    } catch (error) { setNotice({ scope: 'create', error: true, text: getErrorMessage(error) }); }
    finally { setLoading(false); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('정말 삭제하시겠습니까?')) return;
    setLoading(true);
    try {
      await assetApi.deleteAsset(id);
      setNotice({ text: '자산을 삭제했습니다.' });
      await refreshAssets();
    } catch (error) { setNotice({ error: true, text: getErrorMessage(error) }); }
    finally { setLoading(false); }
  };

  const handleUpdateAsset = async (id, values) => {
    setLoading(true);
    try {
      const response = await assetApi.updateAsset(id, assetPayload(values));
      setAssets(previous => previous.map(asset => asset.id === id ? response.data : asset));
      setNotice({ text: `${response.data.name} 자산 정보를 수정했습니다.` });
      await refreshAssets();
    } finally { setLoading(false); }
  };

  // 카테고리별 비중 데이터
  const categorySummary = Object.keys(INITIAL_CATEGORIES).map(key => {
    const total = assets.filter(a => a.category === key).reduce((sum, a) => sum + Number(a.amount), 0);
    return { name: INITIAL_CATEGORIES[key].label, value: Math.abs(total), fill: INITIAL_CATEGORIES[key].color };
  }).filter(item => item.value > 0);

  // 플랫폼별 분포 데이터 (선택된 카테고리에 따라 필터링)
  const filteredAssetsForChart = selectedChartCategory === 'TOTAL'
    ? assets
    : assets.filter(a => a.category === selectedChartCategory);

  const categoryTotalForChart = filteredAssetsForChart.reduce((acc, curr) => acc + Math.abs(Number(curr.amount)), 0);

  const platformSummary = filteredAssetsForChart.reduce((acc, curr) => {
    const p = curr.platform || '기타';
    const amt = Math.abs(Number(curr.amount));
    const existing = acc.find(item => item.name === p);
    if (existing) existing.value += amt;
    else acc.push({ name: p, value: amt });
    return acc;
  }, []).map(item => ({
    ...item,
    percent: categoryTotalForChart > 0 ? ((item.value / categoryTotalForChart) * 100).toFixed(1) : 0
  })).sort((a, b) => b.value - a.value);

  const matchingAssets = assets.filter(a =>
    (selectedListCategory === 'TOTAL' || normalizeCategory(a.category) === selectedListCategory) &&
    `${a.name} ${a.platform || ''} ${a.description || ''}`.toLowerCase().includes(search.trim().toLowerCase())
  );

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
    setShowCreate(false);
    setShowAnalysis(false);
    setOpenGroups({});
    setSelectedListCategory('TOTAL');
    setNotice(null);
    setSearch('');
    setHousingPlan(readHousingPlan());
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
          <a href="#" className="brand" onClick={e => { e.preventDefault(); changeTab('dashboard'); }}>
            <span className="brand-icon"><Wallet size={22} /></span><span>MONEY DI<span className="brand-caption">나의 자산을 한눈에</span></span>
          </a>
          <div className="nav-tabs">
            {[['dashboard', TrendingUp, '자산 현황'], ['spending', Calendar, '지출 계획'], ['housing', Home, '광명 입주자금']].map(([key, Icon, label]) => (
              <button key={key} aria-current={activeTab === key ? 'page' : undefined} onClick={() => changeTab(key)} className={activeTab === key ? 'active' : ''}><Icon size={17} aria-hidden="true" />{label}</button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1 sm:gap-3">
            <span className="connection-status"><span className={`status-dot ${isServerOnline ? 'online' : ''}`} />{isServerOnline ? '서버 연결됨' : '연결 확인 필요'}</span>
            <button type="button" onClick={handleLogout} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"><Lock size={14} aria-hidden="true" />로그아웃</button>
          </div>
        </div>
      </nav>
      <div id="main-content" tabIndex={-1}>
      {activeTab === 'spending' ? (
        <div className="pt-8 px-6">
          <SpendingPlanView />
        </div>
      ) : activeTab === 'housing' ? (
        <HousingPlanView plan={housingPlan} setPlan={setHousingPlan} />
      ) : (
        <main className="max-w-6xl mx-auto px-4 sm:px-6 mt-5 sm:mt-8 space-y-4 sm:space-y-5">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">자산 현황</h2>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">보유 자산과 납부 일정을 한눈에</p>
            </div>
            <button type="button" ref={registerButton} className="primary-action !min-h-11 !gap-1.5 !px-3" aria-expanded={showCreate} aria-controls={showCreate ? "home-asset-form" : undefined} onClick={() => { if (!loading) showCreate ? closeCreate() : setShowCreate(true); }}><PlusCircle size={17} aria-hidden="true" /> 자산 등록</button>
          </header>
          {fetchError && <div role="alert" className="feedback error"><div><strong>자산 정보를 불러오지 못했습니다.</strong><p>서버가 시작 중일 수 있습니다. 15초 후 자동으로 다시 확인하며, 이전 데이터가 있으면 유지합니다.</p></div><button disabled={fetching} onClick={refreshAssets}><RefreshCw size={16} /> {fetching ? '확인 중' : '다시 시도'}</button></div>}
          {notice && <div role={notice.error ? 'alert' : 'status'} className={`feedback ${notice.error ? 'error' : 'success'}`}><span>{notice.text}</span><button onClick={() => setNotice(null)} aria-label="알림 닫기">닫기</button></div>}
          {showCreate && (
            <section id="home-asset-form" ref={formRef} aria-labelledby="asset-create-title" className="asset-form bg-white p-4 sm:p-6 rounded-3xl border border-slate-200">
              <h3 id="asset-create-title" className="text-xl font-bold mb-4">새 자산 등록</h3>
              {notice?.scope === 'create' && notice.error && <p className="text-sm mb-4 text-red-700">{notice.text}</p>}
              <AssetForm rates={rates} id="asset-create" value={form} onChange={setForm} onSubmit={handleSubmit} onCancel={closeCreate} disabled={loading} saving={loading} />
            </section>
          )}
          <div className="grid gap-3 md:grid-cols-5">
            <div className="md:col-span-3 [&>section]:h-full"><DashboardSummary assets={assets} fetching={fetching} fetchError={fetchError} /></div>
            <div className="md:col-span-2 [&>section]:h-full"><NextPaymentCard onOpen={() => changeTab('spending')} /></div>
          </div>
          <section id="asset-list" ref={assetListRef} tabIndex={-1} aria-labelledby="home-asset-list-title" className="asset-form min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 id="home-asset-list-title" className="text-lg font-bold">자산 목록</h3>
              <span className="text-sm text-slate-600">{matchingAssets.length}개</span>
            </div>
            {selectedListCategory !== 'TOTAL' && (
              <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <span>{INITIAL_CATEGORIES[selectedListCategory]?.label || '선택한 자산'}만 표시 중</span>
                <button type="button" className="min-h-11 px-2 font-semibold text-blue-700" onClick={() => { setSelectedListCategory('TOTAL'); setSearch(''); }}>전체 보기</button>
              </div>
            )}
            <label className="asset-search !mb-3"><Search size={18} aria-hidden="true" /><input type="search" aria-label="자산 검색" placeholder="자산명, 금융사, 메모 검색" value={search} onChange={e => {
              const query = e.target.value;
              setSearch(query);
              if (query.trim()) setOpenGroups({ cash: true, investment: true, property: true, other: true });
            }} /></label>
            <div className="divide-y divide-slate-100">
              {groupHomeAssets(matchingAssets).map(group => (
                <div key={group.key}>
                  <button type="button" aria-expanded={Boolean(openGroups[group.key])} aria-controls={`home-assets-${group.key}`} onClick={() => setOpenGroups(previous => ({ ...previous, [group.key]: !previous[group.key] }))} className="flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-2 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                    <span className="text-sm font-semibold text-slate-800">{group.label} <span className="ml-1 text-xs font-normal text-slate-600">{group.assets.length}개</span></span>
                    <span className="flex items-center gap-2 text-sm font-semibold tabular-nums"><span className="break-words">₩ {group.amount.toLocaleString('ko-KR')}</span><ChevronDown size={16} aria-hidden="true" className={openGroups[group.key] ? 'rotate-180' : ''} /></span>
                  </button>
                  <div id={`home-assets-${group.key}`} hidden={!openGroups[group.key]} className="space-y-3 pb-3">
                    {openGroups[group.key] && group.assets.map(asset => <AssetCard rates={rates} key={asset.id} asset={asset} busy={loading} onSave={handleUpdateAsset} onDelete={handleDelete} />)}
                  </div>
                </div>
              ))}
              {!matchingAssets.length && (
                <p className="px-1 py-4 text-sm text-slate-600">
                  {fetching ? '불러오는 중…' : fetchError && !assets.length ? '자산을 불러오지 못했어요.' : search.trim() || selectedListCategory !== 'TOTAL' ? '조건에 맞는 자산이 없어요.' : '아직 등록된 자산이 없어요.'}
                </p>
              )}
            </div>
          </section>
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <button type="button" aria-expanded={showAnalysis} aria-controls="home-analysis" onClick={() => setShowAnalysis(previous => !previous)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left font-bold">
              <span>자산 분석 <span className="ml-1 text-xs font-normal text-slate-600">추이 · 환율 · 비중</span></span><ChevronDown size={18} aria-hidden="true" className={showAnalysis ? 'rotate-180' : ''} />
            </button>
            <div id="home-analysis" hidden={!showAnalysis} className="min-w-0 space-y-4 pt-3">
              {showAnalysis && <>
              <AssetTrend history={history} assets={assets} itemHistory={itemHistory} itemHistoryError={itemHistoryError} itemHistoryLastSuccess={itemHistoryLastSuccess} onRetryItemHistory={refreshAssets} fetching={fetching} fetchError={fetchError} onEditHistory={handleHistoryUpdate} onSelectAsset={asset => {
                setSelectedListCategory(normalizeCategory(asset.category));
                setSearch(asset.name);
                setOpenGroups(previous => ({ ...previous, [getAssetGroup(asset.category)]: true }));
                focusAssetList();
              }} />
              <ExchangeRates rates={rates} rateLoading={rateLoading} rateError={rateError} refreshRates={refreshRates} />
              <CategoryTotals assets={assets} fetching={fetching} fetchError={fetchError} onSelect={selectCategoryTotal} />


              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                  <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><PieChartIcon className="w-5 h-5 text-blue-600" /> 카테고리 비중</h3>
                  <p className="text-xs text-slate-500 mb-2">전체 등록 자산 기준 · 부채를 포함한 금액의 절댓값</p><div className="h-[250px]">
                    {!categorySummary.length ? <div className="empty-state"><PieChartIcon size={30} /><p>{fetching ? '불러오는 중…' : fetchError ? '연결 후 비중을 확인할 수 있습니다.' : '자산을 등록하면 비중을 확인할 수 있어요.'}</p></div> : <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={categorySummary} innerRadius={60} outerRadius={85} paddingAngle={5} dataKey="value">
                          {categorySummary.map((entry, index) => <Cell key={index} fill={entry.fill} />)}
                        </Pie>
                        <Tooltip formatter={(val) => `₩${Number(val).toLocaleString()}`} />
                        <Legend verticalAlign="bottom" height={36} />
                      </PieChart>
                    </ResponsiveContainer></>}
                  </div>
                </div>

                <div className="lg:col-span-8 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                  <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
                    <div className="flex flex-col gap-1">
                      <h3 className="font-bold text-lg flex items-center gap-2"><Building2 className="w-5 h-5 text-blue-600" /> 플랫폼별 상세 분포</h3>
                      <p className="text-xs font-black text-blue-600 bg-blue-50 px-2 py-1 rounded-md w-fit">
                        선택 합계 (절댓값): ₩ {categoryTotalForChart.toLocaleString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 overflow-x-auto pb-2 md:pb-0">
                      <button aria-pressed={selectedChartCategory === 'TOTAL'} onClick={() => setSelectedChartCategory('TOTAL')} className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${selectedChartCategory === 'TOTAL' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>전체</button>
                      {Object.entries(INITIAL_CATEGORIES).map(([key, { label }]) => (
                        <button key={key} aria-pressed={selectedChartCategory === key} onClick={() => setSelectedChartCategory(key)} className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${selectedChartCategory === key ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>{label}</button>
                      ))}
                    </div>
                  </div>

                  <div className="h-[300px]">
                    {platformSummary.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={platformSummary} layout="vertical" margin={{ left: 20, right: 60 }}>
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                          <XAxis type="number" hide />
                          <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={80} style={{ fontSize: '12px', fontWeight: 'bold' }} />
                          <Tooltip
                            cursor={{ fill: 'transparent' }}
                            content={({ active, payload }) => {
                              if (active && payload && payload.length) {
                                return (
                                  <div className="bg-white p-3 rounded-xl shadow-xl border border-slate-100 text-xs">
                                    <p className="font-bold text-slate-800 mb-1">{payload[0].payload.name}</p>
                                    <p className="text-blue-600 font-black">₩ {Number(payload[0].value).toLocaleString()}</p>
                                    <p className="text-slate-400">비중: {payload[0].payload.percent}%</p>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Bar dataKey="value" radius={[0, 10, 10, 0]} barSize={25}>
                            {platformSummary.map((entry, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                            <LabelList
                              dataKey="percent"
                              position="right"
                              formatter={(val) => `${val}%`}
                              style={{ fontSize: '11px', fontWeight: 'bold', fill: '#64748b' }}
                            />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-slate-400 italic">
                        <LayoutGrid className="w-10 h-10 mb-2 opacity-20" />
                        {fetching ? '불러오는 중…' : fetchError ? '연결 상태를 확인하고 다시 시도해주세요.' : '표시할 자산이 없습니다. 자산을 등록하거나 필터를 바꿔보세요.'}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              </>}
            </div>
          </section>
        </main>
      )}
      </div>
    </div>
  );
};

export default App;
