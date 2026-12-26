import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ASSET_FILTERS, filterAssets, sortAssets, summarizeAssets, createAssetsCsv } from '../src/utils/assetWorkspace.js';
import { groupHomeAssets } from '../src/utils/homeAssets.js';

const assets = [
  { id: 1, name: '생활비', category: 'SAVINGS', platform: '은행', amount: 300, liquid: true },
  { id: 2, name: '달러 예금', category: 'SAVINGS', currency: 'USD', amount: 1400, foreignAmount: '1', description: '여행 경비', liquid: true },
  { id: 3, name: '주택 대출', category: 'LOAN', amount: -10000, liquid: false },
  { id: 4, name: '테더', category: 'CRYPTO', currency: 'USDT', amount: 700, foreignAmount: '0.5', liquid: false }
];

test('분류·통화·현금화·검색 조건을 함께 적용하고 기존 원화 및 LOAN을 지원한다', () => {
  assert.deepEqual(filterAssets(assets, { category: 'SAVINGS', currency: 'USD', liquidity: 'LIQUID', search: ' 여행 ' }).map(asset => asset.id), [2]);
  assert.deepEqual(filterAssets(assets, { category: 'DEBT' }).map(asset => asset.id), [3]);
  assert.deepEqual(filterAssets(assets, { currency: 'KRW', search: '은행' }).map(asset => asset.id), [1]);
  assert.deepEqual(filterAssets(assets, { liquidity: 'NON_LIQUID' }).map(asset => asset.id), [3, 4]);
  assert.equal(filterAssets(assets, { search: '없는 메모' }).length, 0);
  const liquidityCases = [
    ...assets,
    { id: 5, name: '대출', category: 'DEBT', amount: 200, liquid: true },
    { id: 6, name: '이전 대출', category: 'LOAN', amount: -200, liquid: true },
    { id: 7, name: '빈 계좌', category: 'SAVINGS', amount: 0, liquid: true },
    { id: 8, name: '음수 계좌', category: 'SAVINGS', amount: -1, liquid: true }
  ];
  assert.deepEqual(filterAssets(liquidityCases, { liquidity: 'LIQUID' }).map(asset => asset.id), [1, 2]);
  assert.deepEqual(filterAssets(liquidityCases, { liquidity: 'NON_LIQUID' }).map(asset => asset.id), [3, 4, 5, 6, 7, 8]);
});

test('금액 정렬은 부채 절댓값을 포함한 전체 순서이며 원본 목록을 바꾸지 않는다', () => {
  assert.deepEqual(sortAssets(assets, 'amount-desc').map(asset => asset.id), [3, 2, 4, 1]);
  assert.deepEqual(sortAssets(assets, 'amount-asc').map(asset => asset.id), [1, 4, 2, 3]);
  assert.deepEqual(assets.map(asset => asset.id), [1, 2, 3, 4]);
  assert.deepEqual(sortAssets(assets, 'category', ['SAVINGS', 'CRYPTO', 'DEBT']).map(asset => asset.id), [2, 1, 4, 3]);
});

test('기본 보기는 기존 대분류 순서를 따르고 부채와 미지정 분류를 빠짐없이 포함한다', () => {
  assert.equal(DEFAULT_ASSET_FILTERS.sort, 'group');
  const withOther = [...assets, { id: 5, name: '기타 기록', category: 'UNKNOWN', amount: 12 }];
  const ordered = sortAssets(withOther);
  assert.deepEqual(ordered.map(asset => asset.id), [2, 1, 4, 3, 5]);
  const groups = groupHomeAssets(ordered);
  assert.deepEqual(groups.map(group => group.key), ['cash', 'investment', 'property', 'other']);
  assert.equal(groups[0].amount, 1700);
  assert.equal(groups[2].amount, -10000);
  const matches = groupHomeAssets(filterAssets(ordered, { currency: 'USD' }));
  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].assets.map(asset => asset.id), [2]);
  assert.equal(matches[0].amount, 1400);
});

test('선택 목록 합계는 부채를 차감하고 빈 목록은 0으로 집계한다', () => {
  assert.deepEqual(summarizeAssets(assets), { count: 4, total: -7600, positive: 2400, negative: -10000 });
  assert.equal(summarizeAssets(filterAssets(assets, { currency: 'USD' })).total, 1400);
  assert.deepEqual(summarizeAssets([]), { count: 0, total: 0, positive: 0, negative: 0 });
});

test('CSV는 선택한 원금·통화·원화 평가액과 음수 부채를 유지한다', () => {
  const csv = createAssetsCsv([assets[1], assets[2]], { SAVINGS: { label: '예금' }, DEBT: { label: '부채' } });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"USD",1,1400,'));
  assert.ok(csv.includes('"KRW",-10000,-10000,1,'));
  assert.ok(csv.includes('"부채"'));
  assert.ok(!csv.includes('생활비'));
});

test('CSV의 사용자 입력은 따옴표·줄바꿈을 보존하고 스프레드시트 수식을 무력화한다', () => {
  const csv = createAssetsCsv([{ name: '=1+2', platform: '  @SUM(1)', description: '\t=cmd', amount: -2, category: 'DEBT' }]);
  assert.ok(csv.includes('"\'=1+2"'));
  assert.ok(csv.includes('"\'  @SUM(1)"'));
  assert.ok(csv.includes('"\'\t=cmd"'));
  const quoted = createAssetsCsv([{ name: '은행, "예금"', description: '첫 줄\n둘째 줄', amount: 0 }]);
  assert.ok(quoted.includes('"은행, ""예금"""'));
  assert.ok(quoted.includes('"첫 줄\n둘째 줄"'));
  const numeric = createAssetsCsv([{ name: '외화', currency: 'USD', foreignAmount: '\t123456789012.12345678\r', amount: '\r+1400', exchangeRate: { available: true, rate: '\t1400.50' } }]);
  assert.ok(numeric.includes('"USD",123456789012.12345678,1400,1400.50,'));
  assert.ok(!numeric.includes('\t'));
});
