import test from 'node:test';
import assert from 'node:assert/strict';
import { getPortfolioInsights } from '../src/utils/portfolioInsights.js';

test('부채와 음수 일반 자산을 제외한 양수 평가액으로 현금화 및 통화 비중을 계산한다', () => {
  const result = getPortfolioInsights([
    { category: 'SAVINGS', amount: '600000', liquid: true },
    { category: 'STOCK', amount: 400000, currency: 'USD', foreignAmount: 300, liquid: true, exchangeRate: { available: true } },
    { category: 'DEBT', amount: -200000, currency: 'USD', liquid: true, exchangeRate: { available: true } },
    { category: 'OTHER', amount: -10000, liquid: true },
  ]);
  assert.equal(result.positiveTotal, 1000000);
  assert.equal(result.liquidTotal, 1000000);
  assert.equal(result.liquidCount, 2);
  assert.equal(result.liquidShare, 100);
  assert.equal(result.debtShare, 20);
  assert.equal(result.excludedNegativeCount, 1);
  assert.deepEqual(result.largestCategory, { category: 'SAVINGS', amount: 600000, share: 60 });
  assert.deepEqual(result.currencies.find(item => item.currency === 'USD'), { currency: 'USD', amount: 400000, debt: 200000, count: 1, share: 40 });
});

test('레거시 부채 및 양수로 저장된 부채도 절댓값으로 합산하고 비율은 100%를 넘을 수 있다', () => {
  const result = getPortfolioInsights([
    { category: 'LOAN', amount: -200 },
    { category: 'DEBT', amount: 300 },
    { category: 'SAVINGS', amount: 100 },
  ]);
  assert.equal(result.debtTotal, 500);
  assert.equal(result.debtCount, 2);
  assert.equal(result.positiveTotal, 100);
  assert.equal(result.debtShare, 500);
});

test('양수 자산이 없으면 비율을 0%로 오인하게 표시하지 않는다', () => {
  for (const assets of [[], [{ category: 'STOCK', amount: 0 }], [{ category: 'DEBT', amount: -100 }]]) {
    const result = getPortfolioInsights(assets);
    assert.equal(result.positiveTotal, 0);
    assert.equal(result.liquidShare, null);
    assert.equal(result.debtShare, null);
    assert.equal(result.largestCategory, null);
    assert.ok(result.currencies.every(item => item.share === null));
  }
});

test('USD와 USDT는 수량이 아닌 저장된 원화 평가액을 따로 집계하고 이전 시세를 표시한다', () => {
  const result = getPortfolioInsights([
    { category: 'SAVINGS', currency: 'USD', amount: 140000, foreignAmount: 100, exchangeRate: { available: true, stale: true } },
    { category: 'CRYPTO', currency: 'USDT', amount: 150000, foreignAmount: 100 },
    { category: 'DEBT', currency: 'USDT', amount: -15000, foreignAmount: 10, exchangeRate: { available: true } },
  ]);
  assert.equal(result.positiveTotal, 290000);
  assert.equal(result.savedRateCount, 2);
  assert.equal(result.currencies.find(item => item.currency === 'USD').amount, 140000);
  assert.equal(result.currencies.find(item => item.currency === 'USDT').amount, 150000);
  assert.equal(result.currencies.find(item => item.currency === 'USDT').debt, 15000);
});

test('확인 불가능한 금액은 합계를 오염시키지 않고 별도 집계한다', () => {
  const result = getPortfolioInsights([
    { amount: null }, { amount: undefined }, { amount: '' }, { amount: '  ' }, { amount: 'NaN' }, { amount: Infinity },
    { category: 'SAVINGS', amount: 100 },
  ]);
  assert.equal(result.invalidCount, 6);
  assert.equal(result.positiveTotal, 100);
  assert.equal(result.debtTotal, 0);
});
