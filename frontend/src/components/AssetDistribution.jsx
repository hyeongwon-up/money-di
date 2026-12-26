import React, { useState } from 'react';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, BarChart, Bar, LabelList } from 'recharts';
import { PieChart as PieChartIcon, Building2, LayoutGrid } from 'lucide-react';
import { COLORS, INITIAL_CATEGORIES } from '../constants/assetConstants';

export default function AssetDistribution({ assets, fetching, fetchError }) {
  const [includeRealEstate, setIncludeRealEstate] = useState(true);
  const [selectedChartCategory, setSelectedChartCategory] = useState('TOTAL');
  // 부동산/대출 필터링된 현재 자산 목록
  const activeAssets = includeRealEstate
    ? assets
    : assets.filter(a => a.category !== 'REAL_ESTATE' && a.category !== 'DEBT' && a.category !== 'LOAN');

  // 카테고리별 비중 데이터
  const categorySummary = Object.keys(INITIAL_CATEGORIES).map(key => {
    const total = activeAssets.filter(a => a.category === key).reduce((sum, a) => sum + Math.abs(Number(a.amount)), 0);
    return { name: INITIAL_CATEGORIES[key].label, value: Math.abs(total), fill: INITIAL_CATEGORIES[key].color };
  }).filter(item => item.value > 0);

  // 플랫폼별 분포 데이터 (선택된 카테고리에 따라 필터링)
  const filteredAssetsForChart = selectedChartCategory === 'TOTAL'
    ? activeAssets
    : activeAssets.filter(a => a.category === selectedChartCategory);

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

  return <section className="space-y-4" aria-label="자산 상세 분포">
    <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={includeRealEstate} onChange={e => setIncludeRealEstate(e.target.checked)} />아래 분포 차트에 부동산·대출 포함</label>
<div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
              <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><PieChartIcon className="w-5 h-5 text-blue-600" /> 카테고리 비중</h3>
              <p className="text-xs text-slate-500 mb-2">부채를 포함한 금액의 절댓값 기준</p><div className="h-[250px]">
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
  </section>;
}
