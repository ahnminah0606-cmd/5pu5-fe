import test from 'node:test';
import assert from 'node:assert/strict';
import { distributionPrices, priceDistribution, distributionLabel, demoDistributionProviders } from '../src/utils/priceDistribution.js';

const offer = (id, price, extra = {}) => ({ id, gpu_count: 1, billing_type: 'on_demand',
  normalized_price_usd_per_gpu_hour: price, price_status: 'valid', ...extra });

test('단일 가격 상품만 세고 0원·중복 단가·수량별 구성은 보존, ID 중복은 한 번 처리', () => {
  const providers = [{ id: 'a', configurations: [offer('zero', 0), offer('one', 7), offer('eight', 7, { gpu_count: 8 }),
    offer('one', 7), offer('none', null), offer('range', 5, { price_status: 'range' }),
    offer('starting', 4, { price_status: 'starting' }), offer('unknown', 8, { price_status: null }),
    offer('spot', 3, { billing_type: 'spot' })] }];
  assert.deepEqual(distributionPrices(providers, { billing_type: 'on_demand' }), [0, 7, 7]);
  assert.deepEqual(distributionPrices(providers, { billing_type: 'on_demand', gpu_count_min: 8 }), [7]);
});

test('예약 기간·사업자·가격·메모리 조건을 지키고 데모의 상태 생략만 별도로 허용', () => {
  const providers = [{ id: 'a', configurations: [offer('12', 2, { billing_type: 'reserved', contract_months: 12, memory_gb_per_gpu: 80 }),
    offer('36', 3, { billing_type: 'reserved', contract_months: 36, memory_gb_per_gpu: 94 })] }];
  assert.deepEqual(distributionPrices(providers, { billing_type: 'reserved', contract_months: 36 }), [3]);
  assert.deepEqual(distributionPrices(providers, { billing_type: 'reserved', memory_gb_max: 80 }), [2]);
  assert.deepEqual(distributionPrices(providers, { billing_type: 'reserved', provider: 'b' }), []);
  assert.deepEqual(distributionPrices(providers, { billing_type: 'reserved', price_min: 2.5 }), [3]);
  assert.deepEqual(distributionPrices([{ configurations: [offer('demo', 4, { price_status: undefined })] }], { billing_type: 'on_demand' }, { demo: true }), [4]);
});

test('구간 경계와 마지막 최댓값을 중복 없이 세고 선택 범위에는 원본 정밀 가격을 사용', () => {
  const bins = priceDistribution([0, 1, 2, 3, 4, 5]);
  assert.deepEqual(bins.map(bin => bin.count), [1, 1, 1, 1, 2]);
  assert.equal(bins.reduce((sum, bin) => sum + bin.count, 0), 6);
  const prices = [7.123456, 7.2, 8.234567, 10.99];
  const groups = priceDistribution(prices);
  for (const price of prices) assert.equal(groups.filter(bin => bin.range && price >= bin.range[0] && price <= bin.range[1]).length, 1);
  assert.ok(groups.some(bin => bin.range?.[0] === 7.123456));
});

test('빈 목록·동일 가격·0원·소수점 구간을 유지하고 없는 가격·가짜 구간을 생성하지 않음', () => {
  assert.deepEqual(priceDistribution([null, undefined, NaN, Infinity, -1]), []);
  assert.deepEqual(priceDistribution([0, 0]), [{ lower: 0, upper: 0, count: 2, range: [0, 0] }]);
  assert.equal(distributionLabel({ lower: 0.25, upper: 0.5 }), '$0.25–0.5');
  assert.equal(distributionLabel({ lower: 7.123456, upper: 7.123456 }), '$7.12');
});

test('선택한 가격대의 데모 목록과 구성 개수·대표 단가가 일치하며 원본을 변경하지 않음', () => {
  const providers = [{ id: 'a', prices: { on_demand: 2 }, configurations: [offer('a', 2), offer('b', 3), offer('c', 4, { billing_type: 'spot' })] },
    { id: 'b', prices: { on_demand: 9 }, configurations: [offer('d', 9)] }];
  const before = JSON.stringify(providers);
  const result = demoDistributionProviders(providers, { range: [2.5, 4], billingType: 'on_demand', contractMonths: null });
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].configurations.map(item => item.id), ['b']);
  assert.equal(result[0].prices.on_demand, 3);
  const all = demoDistributionProviders(providers, { range: [2.5, 4], billingType: 'all', contractMonths: 12 });
  assert.deepEqual(all[0].configurations.map(item => item.id), ['b', 'c']);
  assert.deepEqual(all[0].prices, { on_demand: 3, spot: 4 });
  assert.equal(JSON.stringify(providers), before);
});

test("국내 단일 가격 분포는 달러 소수 둘째 자리로 표시한다", () => {
  assert.equal(distributionLabel({lower: 9.09090909, upper: 9.09090909}), "$9.09");
  assert.equal(distributionLabel({lower: 5, upper: 10}), "$5–10");
});
