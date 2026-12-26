const CURRENCY_ORDER = ['KRW', 'USD', 'USDT'];
const isDebt = asset => ['DEBT', 'LOAN'].includes(asset.category);
const share = (amount, total) => total > 0 ? amount / total * 100 : null;

// Amounts are the existing KRW valuations, including a saved valuation when a
// live rate is unavailable. Foreign quantities are never added to won amounts.
export function getPortfolioInsights(assets = []) {
  const currencies = new Map(CURRENCY_ORDER.map(currency => [currency, { currency, amount: 0, debt: 0, count: 0 }]));
  const categories = new Map();
  let positiveTotal = 0;
  let debtTotal = 0;
  let liquidTotal = 0;
  let liquidCount = 0;
  let debtCount = 0;
  let invalidCount = 0;
  let excludedNegativeCount = 0;
  let savedRateCount = 0;

  for (const asset of assets) {
    if (asset.amount == null || String(asset.amount).trim() === '' || !Number.isFinite(Number(asset.amount))) {
      invalidCount += 1;
      continue;
    }
    const amount = Number(asset.amount);
    const currency = asset.currency || 'KRW';
    if (!currencies.has(currency)) currencies.set(currency, { currency, amount: 0, debt: 0, count: 0 });
    const exposure = currencies.get(currency);
    if (currency !== 'KRW' && (!asset.exchangeRate?.available || asset.exchangeRate?.stale)) savedRateCount += 1;

    if (isDebt(asset)) {
      debtTotal += Math.abs(amount);
      exposure.debt += Math.abs(amount);
      debtCount += 1;
      continue;
    }
    if (amount < 0) {
      excludedNegativeCount += 1;
      continue;
    }
    if (amount === 0) continue;
    positiveTotal += amount;
    exposure.amount += amount;
    exposure.count += 1;
    if (asset.liquid) {
      liquidTotal += amount;
      liquidCount += 1;
    }
    const category = asset.category || 'OTHER';
    categories.set(category, (categories.get(category) || 0) + amount);
  }

  const largestCategory = [...categories.entries()]
    .sort(([keyA, amountA], [keyB, amountB]) => amountB - amountA || keyA.localeCompare(keyB))[0];

  return {
    positiveTotal, debtTotal, debtCount, liquidTotal, liquidCount,
    invalidCount, excludedNegativeCount, savedRateCount,
    liquidShare: share(liquidTotal, positiveTotal),
    debtShare: share(debtTotal, positiveTotal),
    currencies: [...currencies.values()].map(currency => ({ ...currency, share: share(currency.amount, positiveTotal) })),
    largestCategory: largestCategory ? { category: largestCategory[0], amount: largestCategory[1], share: share(largestCategory[1], positiveTotal) } : null,
  };
}
