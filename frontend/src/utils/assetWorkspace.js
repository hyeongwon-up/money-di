import { groupHomeAssets, normalizeCategory } from './homeAssets.js';

export const DEFAULT_ASSET_FILTERS = {
  category: 'TOTAL', currency: 'ALL', liquidity: 'ALL', search: '', sort: 'group'
};

export { normalizeCategory };

const amountOf = asset => Number.isFinite(Number(asset.amount)) ? Number(asset.amount) : 0;
export const isLiquidAsset = asset => Boolean(asset.liquid) && amountOf(asset) > 0 && normalizeCategory(asset.category) !== 'DEBT';

export function filterAssets(assets, filters = {}) {
  const selected = { ...DEFAULT_ASSET_FILTERS, ...filters };
  const query = selected.search.trim().toLocaleLowerCase('ko-KR');
  return assets.filter(asset =>
    (selected.category === 'TOTAL' || normalizeCategory(asset.category) === selected.category) &&
    (selected.currency === 'ALL' || (asset.currency || 'KRW') === selected.currency) &&
    (selected.liquidity === 'ALL' || isLiquidAsset(asset) === (selected.liquidity === 'LIQUID')) &&
    `${asset.name || ''} ${asset.platform || ''} ${asset.description || ''}`.toLocaleLowerCase('ko-KR').includes(query)
  );
}

export function sortAssets(assets, sort = 'group', categoryOrder = []) {
  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ko') || String(a.id).localeCompare(String(b.id));
  if (sort === 'group') {
    const byAmount = [...assets].sort((a, b) => Math.abs(amountOf(b)) - Math.abs(amountOf(a)) || byName(a, b));
    return groupHomeAssets(byAmount).flatMap(group => group.assets);
  }
  const categoryRank = asset => {
    const index = categoryOrder.indexOf(normalizeCategory(asset.category));
    return index < 0 ? categoryOrder.length : index;
  };
  return [...assets].sort((a, b) => {
    if (sort === 'name') return byName(a, b);
    if (sort === 'category') {
      return categoryRank(a) - categoryRank(b) || String(normalizeCategory(a.category)).localeCompare(String(normalizeCategory(b.category))) || Math.abs(amountOf(b)) - Math.abs(amountOf(a)) || byName(a, b);
    }
    const difference = Math.abs(amountOf(a)) - Math.abs(amountOf(b));
    return (sort === 'amount-asc' ? difference : -difference) || byName(a, b);
  });
}

export function summarizeAssets(assets) {
  return assets.reduce((summary, asset) => ({
    count: summary.count + 1,
    total: summary.total + amountOf(asset),
    positive: summary.positive + Math.max(0, amountOf(asset)),
    negative: summary.negative + Math.min(0, amountOf(asset))
  }), { count: 0, total: 0, positive: 0, negative: 0 });
}

// Quoting alone does not stop spreadsheet formulas. Neutralize user text while
// keeping trusted numeric columns numeric (including negative debt balances).
const csvText = value => {
  const text = String(value ?? '');
  const safe = /^[\s\u0000-\u001f\u007f]*[=+\-@]/u.test(text) || /^[\t\r\n]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};
const csvNumber = value => {
  if (value === null || value === undefined || String(value).trim() === '' || !Number.isFinite(Number(value))) return '';
  const decimal = String(value).trim();
  // Preserve decimal quantity precision, but never pass control characters,
  // leading plus signs or other unexpected numeric representations into CSV.
  return /^-?\d+(?:\.\d+)?$/.test(decimal) ? decimal : String(Number(value));
};

export function createAssetsCsv(assets, categories = {}) {
  const headings = ['자산명', '분류', '금융사/플랫폼', '통화', '입력 금액/수량', '원화 평가액', '적용 환율(원)', '환율 기준', '현금화 가능', '메모'];
  const rows = assets.map(asset => {
    const currency = asset.currency || 'KRW';
    const rate = asset.exchangeRate;
    return [
      csvText(asset.name), csvText(categories[normalizeCategory(asset.category)]?.label || '기타'),
      csvText(asset.platform), csvText(currency), csvNumber(currency === 'KRW' ? asset.amount : asset.foreignAmount),
      csvNumber(asset.amount), currency === 'KRW' ? '1' : rate?.available ? csvNumber(rate.rate) : '',
      csvText(currency === 'KRW' ? '' : rate?.asOf), csvText(isLiquidAsset(asset) ? '가능' : '그 외 자산'), csvText(asset.description)
    ].join(',');
  });
  return '\uFEFF' + [headings.map(csvText).join(','), ...rows].join('\r\n');
}
