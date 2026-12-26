import React, { useMemo, useState } from 'react';
import { ChevronDown, Download, Filter, LayoutGrid, Plus, Search, X } from 'lucide-react';
import AssetCard from './AssetCard';
import { INITIAL_CATEGORIES } from '../constants/assetConstants';
import { DEFAULT_ASSET_FILTERS, createAssetsCsv, filterAssets, normalizeCategory, sortAssets, summarizeAssets } from '../utils/assetWorkspace';
import { getAssetGroup, groupHomeAssets } from '../utils/homeAssets';

const won = value => `₩ ${value.toLocaleString('ko-KR')}`;
const selectClass = 'w-full min-h-[44px] mt-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const groupEmoji = { cash: '💰', investment: '📈', property: '🏠', other: '📁' };

export default function AssetWorkspace({ assets, rates, busy, fetching, fetchError, onSave, onDelete, onCreate, filters, onFiltersChange }) {
  const selected = { ...DEFAULT_ASSET_FILTERS, ...filters };
  const [downloadNotice, setDownloadNotice] = useState('');
  const [groupVisibility, setGroupVisibility] = useState({ queryKey: '', expanded: {} });
  const orderedAssets = useMemo(() => sortAssets(assets, selected.sort, Object.keys(INITIAL_CATEGORIES)), [assets, selected.sort]);
  const visibleAssets = filterAssets(orderedAssets, selected);
  const visibleIds = new Set(visibleAssets.map(asset => asset.id));
  const summary = summarizeAssets(visibleAssets);
  const activeFilters = selected.category !== 'TOTAL' || selected.currency !== 'ALL' || selected.liquidity !== 'ALL' || selected.search.trim() !== '';
  const queryKey = activeFilters ? JSON.stringify([selected.category, selected.currency, selected.liquidity, selected.search.trim().toLocaleLowerCase('ko-KR')]) : '';
  const majorGroups = groupHomeAssets(visibleAssets);
  const majorGroupsByKey = Object.fromEntries(majorGroups.map(group => [group.key, group]));
  const groupIsOpen = key => groupVisibility.queryKey === queryKey ? (groupVisibility.expanded[key] ?? activeFilters) : activeFilters;
  const toggleGroup = key => {
    const expanded = Object.fromEntries(majorGroups.map(group => [group.key, groupIsOpen(group.key)]));
    setGroupVisibility({ queryKey, expanded: { ...expanded, [key]: !groupIsOpen(key) } });
  };
  const update = patch => onFiltersChange({ ...selected, ...patch });
  const resetFilters = () => onFiltersChange({ ...DEFAULT_ASSET_FILTERS, sort: selected.sort });
  const counts = assets.reduce((result, asset) => {
    const category = normalizeCategory(asset.category);
    result[category] = (result[category] || 0) + 1;
    return result;
  }, {});
  const groupedTotals = visibleAssets.reduce((result, asset) => {
    const category = normalizeCategory(asset.category);
    if (!result[category]) result[category] = [];
    result[category].push(asset);
    return result;
  }, {});
  const firstInGroup = Object.fromEntries(Object.entries(groupedTotals).map(([category, items]) => [category, items[0].id]));
  const exportCsv = () => {
    let url;
    try {
      const csv = createAssetsCsv(visibleAssets, INITIAL_CATEGORIES);
      url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
      link.download = `money-di-assets-${date}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setDownloadNotice(`자산 ${visibleAssets.length}개를 CSV 파일로 내보냈습니다.`);
    } catch {
      setDownloadNotice('파일을 내보내지 못했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      if (url) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  return (
    <section aria-labelledby="asset-workspace-title" aria-busy={fetching} className="bg-white p-4 sm:p-6 rounded-3xl border border-slate-200 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h3 id="asset-workspace-title" className="text-xl font-bold text-slate-900">내 자산 관리</h3><p className="text-sm text-slate-500 mt-1">필요한 자산을 찾고, 카드에서 바로 수정하세요.</p></div>
        <button type="button" onClick={onCreate} disabled={busy} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"><Plus size={17} aria-hidden="true" />자산 등록</button>
      </div>

      <div className="mt-6 flex flex-wrap gap-2" aria-label="자산 분류 필터">
        {[['TOTAL', { label: '전체', emoji: '' }], ...Object.entries(INITIAL_CATEGORIES)].map(([key, category]) => (
          <button key={key} type="button" aria-pressed={selected.category === key} onClick={() => update({ category: key })} className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${selected.category === key ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            {category.emoji && <span aria-hidden="true">{category.emoji}</span>}{category.label}<span className={selected.category === key ? 'text-blue-100' : 'text-slate-400'}>{key === 'TOTAL' ? assets.length : counts[key] || 0}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-400">분류별 개수는 전체 등록 자산 기준입니다.</p>

      <div className="mt-5 rounded-2xl bg-slate-50 p-3 sm:p-4">
        <label className="flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
          <Search size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
          <input type="search" aria-label="자산 검색" value={selected.search} onChange={event => update({ search: event.target.value })} placeholder="자산명, 금융사, 메모 검색" className="w-full min-w-0 bg-transparent py-3 text-sm outline-none" />
          {selected.search && <button type="button" aria-label="검색어 지우기" onClick={() => update({ search: '' })} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"><X size={16} /></button>}
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
          <label className="text-xs font-semibold text-slate-500">통화<select aria-label="통화 필터" className={selectClass} value={selected.currency} onChange={event => update({ currency: event.target.value })}><option value="ALL">모든 통화</option><option value="KRW">원화 · KRW</option><option value="USD">달러 · USD</option><option value="USDT">테더 · USDT</option></select></label>
          <label className="text-xs font-semibold text-slate-500">현금화 여부<select aria-label="현금화 필터" className={selectClass} value={selected.liquidity} onChange={event => update({ liquidity: event.target.value })}><option value="ALL">모든 자산</option><option value="LIQUID">현금화 가능</option><option value="NON_LIQUID">그 외 자산</option></select></label>
          <label className="col-span-2 sm:col-span-1 text-xs font-semibold text-slate-500">정렬<select aria-label="자산 정렬" className={selectClass} value={selected.sort} onChange={event => update({ sort: event.target.value })}><option value="group">대분류별 접어 보기</option><option value="amount-desc">금액 큰 순 · 절댓값</option><option value="amount-asc">금액 작은 순 · 절댓값</option><option value="name">자산 이름순</option><option value="category">세부 분류별 보기</option></select></label>
        </div>
        <p className="mt-2 text-xs text-slate-500">현금화 가능은 해당 표시가 있는 양수 자산 기준이며, 부채와 0원 자산은 제외합니다.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 my-5">
        <div role="status" aria-live="polite" aria-atomic="true">
          <p className="text-sm text-slate-500">{fetching && assets.length === 0 ? '자산을 불러오는 중' : fetchError && assets.length === 0 ? '자산을 불러오지 못했습니다' : <><strong className="text-slate-800">{summary.count}개</strong> / 전체 {assets.length}개 · 선택한 목록 합계</>}</p>
          {(assets.length > 0 || (!fetching && !fetchError)) && <p className={`text-2xl font-bold tabular-nums mt-1 ${summary.total < 0 ? 'text-rose-600' : 'text-slate-900'}`}>{won(summary.total)}</p>}
          <p className="text-xs text-slate-500 mt-1">원화 평가액 기준 · 부채는 차감 · 차트 필터와 무관</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeFilters && <button type="button" onClick={resetFilters} className="inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium text-blue-700 hover:bg-blue-50"><X size={16} aria-hidden="true" />필터 초기화</button>}
          <button type="button" disabled={visibleAssets.length === 0 || busy || fetching} onClick={exportCsv} title="현재 목록의 원본 금액과 원화 평가액을 CSV로 저장" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"><Download size={16} aria-hidden="true" />목록 내보내기</button>
        </div>
      </div>
      {downloadNotice && <p role="status" className="mb-4 text-sm text-slate-600">{downloadNotice}</p>}
      {fetchError && assets.length > 0 && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">연결을 확인하지 못해 마지막으로 불러온 자산을 표시합니다. 최신 금액과 다를 수 있습니다.</p>}
      {selected.sort === 'group' && visibleAssets.length > 0 && <p className="mb-3 text-xs text-slate-500">그룹을 눌러 자산을 펼쳐보세요. 검색하거나 필터를 선택하면 결과가 자동으로 펼쳐집니다.</p>}

      <div className="space-y-3">
        {/* Keep every keyed card mounted: changing filters never discards an edit draft. */}
        {orderedAssets.map(asset => {
          const category = normalizeCategory(asset.category);
          const categoryInfo = INITIAL_CATEGORIES[category];
          const visible = visibleIds.has(asset.id);
          const showGroup = visible && selected.sort === 'category' && firstInGroup[category] === asset.id;
          const majorGroup = majorGroupsByKey[getAssetGroup(asset.category)];
          const showMajorGroup = visible && selected.sort === 'group' && majorGroup?.assets[0].id === asset.id;
          const cardVisible = visible && (selected.sort !== 'group' || groupIsOpen(majorGroup.key));
          return <div key={asset.id} hidden={!visible || (!cardVisible && !showMajorGroup)}>
            {showMajorGroup && <h4 className={cardVisible ? 'mb-3' : ''}>
              <button type="button" aria-expanded={groupIsOpen(majorGroup.key)} aria-controls={majorGroup.assets.map(item => `workspace-asset-${item.id}`).join(' ')} onClick={() => toggleGroup(majorGroup.key)} className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-left hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                <span className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className="text-2xl">{groupEmoji[majorGroup.key]}</span><span><span className="block font-bold text-slate-800">{majorGroup.label}</span><span className="mt-1 block text-xs font-normal text-slate-500">{majorGroup.assets.length}개 자산</span></span></span>
                <span className="ml-auto flex shrink-0 items-center gap-2"><span className={`text-sm sm:text-base font-bold tabular-nums ${majorGroup.amount < 0 ? 'text-rose-600' : 'text-slate-900'}`}>{won(majorGroup.amount)}</span><ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-slate-400 transition-transform ${groupIsOpen(majorGroup.key) ? 'rotate-180' : ''}`} /></span>
              </button>
            </h4>}
            {showGroup && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pt-3 pb-3 mb-3"><h4 className="font-bold text-slate-700">{categoryInfo?.emoji} {categoryInfo?.label || '기타'}</h4><span className="text-xs text-slate-500">{groupedTotals[category].length}개 · {won(summarizeAssets(groupedTotals[category]).total)}</span></div>}
            <div id={`workspace-asset-${asset.id}`} hidden={!cardVisible}><AssetCard asset={asset} rates={rates} busy={busy} onSave={onSave} onDelete={onDelete} /></div>
          </div>;
        })}
      </div>
      {visibleAssets.length === 0 && <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-5 py-10 text-center">
        {activeFilters && assets.length > 0 ? <Filter size={28} className="mb-3 text-slate-300" aria-hidden="true" /> : <LayoutGrid size={28} className="mb-3 text-slate-300" aria-hidden="true" />}
        <p className="font-semibold text-slate-700">{fetching && assets.length === 0 ? '자산을 불러오고 있어요' : fetchError && assets.length === 0 ? '서버 연결을 확인해주세요' : assets.length === 0 ? '첫 자산을 등록해보세요' : '조건에 맞는 자산이 없어요'}</p>
        <p className="mt-2 text-sm text-slate-500 leading-relaxed">{fetching && assets.length === 0 ? '서버가 깨어나는 동안 잠시 기다려주세요.' : fetchError && assets.length === 0 ? '상단의 새로고침으로 다시 조회할 수 있습니다.' : assets.length === 0 ? '예금부터 외화, 부채까지 한곳에서 관리할 수 있어요.' : '검색어를 바꾸거나 필터를 초기화해보세요.'}</p>
        {!fetching && (!fetchError || assets.length > 0) && <button type="button" disabled={busy} onClick={assets.length === 0 ? onCreate : resetFilters} className="mt-4 min-h-[44px] rounded-xl bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100">{assets.length === 0 ? '자산 등록' : '필터 초기화'}</button>}
      </div>}
    </section>
  );
}
