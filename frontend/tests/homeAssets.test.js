import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupHomeAssets, getAssetGroup, normalizeCategory } from '../src/utils/homeAssets.js';

test('groups assets for the home list without losing legacy or unknown categories', () => {
  const assets = [
    { id: 1, category: 'SAVINGS', amount: '1000' },
    { id: 2, category: 'INSTALLMENT', amount: 2000 },
    { id: 3, category: 'STOCK', amount: 3000 },
    { id: 4, category: 'CRYPTO', amount: 4000 },
    { id: 5, category: 'REAL_ESTATE', amount: 5000 },
    { id: 6, category: 'DEBT', amount: -600 },
    { id: 7, category: 'LOAN', amount: -700 },
    { id: 8, category: 'OTHER', amount: 800 },
    { id: 9, category: 'UNKNOWN', amount: 'invalid' },
  ];
  assert.deepEqual(groupHomeAssets(assets).map(({ key, amount, assets: rows }) =>
    [key, amount, rows.map(row => row.id)]), [
    ['cash', 3000, [1, 2]],
    ['investment', 7000, [3, 4]],
    ['property', 3700, [5, 6, 7]],
    ['other', 800, [8, 9]],
  ]);
  assert.equal(normalizeCategory('LOAN'), 'DEBT');
  assert.equal(getAssetGroup('LOAN'), 'property');
  assert.equal(assets[6].category, 'LOAN');
});

test('omits empty groups but retains assets with a zero balance', () => {
  assert.deepEqual(groupHomeAssets([]), []);
  assert.equal(groupHomeAssets([{ category: 'SAVINGS', amount: 0 }])[0].assets.length, 1);
});
