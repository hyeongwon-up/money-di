// Presentation groups only; asset categories and API payloads are unchanged.
const groups = [
  { key: 'cash', label: '현금·예금', categories: ['SAVINGS', 'INSTALLMENT'] },
  { key: 'investment', label: '투자', categories: ['STOCK', 'CRYPTO'] },
  { key: 'property', label: '부동산·부채', categories: ['REAL_ESTATE', 'DEBT'] },
  { key: 'other', label: '기타', categories: ['OTHER'] },
];

export const normalizeCategory = category => category === 'LOAN' ? 'DEBT' : category;
export const getAssetGroup = category =>
  groups.find(group => group.categories.includes(normalizeCategory(category)))?.key ?? 'other';

export function groupHomeAssets(assets) {
  const byGroup = Object.fromEntries(groups.map(group => [group.key, []]));
  assets.forEach(asset => byGroup[getAssetGroup(asset.category)].push(asset));
  return groups.filter(group => byGroup[group.key].length).map(group => ({
    ...group,
    assets: byGroup[group.key],
    amount: byGroup[group.key].reduce((total, asset) => {
      const amount = Number(asset.amount);
      return Number.isFinite(amount) ? total + amount : total;
    }, 0),
  }));
}
