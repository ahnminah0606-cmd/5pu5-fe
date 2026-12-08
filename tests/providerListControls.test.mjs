import test from 'node:test';
import assert from 'node:assert/strict';
import { configurationMatchesQuery, sortProviders, listFilterCount, unknownStockCount } from '../src/utils/providerListControls.js';

test('product boundaries are inclusive and unknown prices survive only unrestricted price filters', () => {
  const row = { gpu_count: 2, memory_gb_per_gpu: 80, normalized_price_usd_per_gpu_hour: 4.49 };
  assert.equal(configurationMatchesQuery(row, { gpu_count_min: 2, gpu_count_max: 8, price_max: 4.49, memory_gb_min: 80 }), true);
  assert.equal(configurationMatchesQuery(row, { gpu_count_min: 3 }), false);
  assert.equal(configurationMatchesQuery(row, { memory_gb_min: 94 }), false);
  assert.equal(configurationMatchesQuery({ ...row, normalized_price_usd_per_gpu_hour: null }, {}), true);
  assert.equal(configurationMatchesQuery({ ...row, normalized_price_usd_per_gpu_hour: null }, { price_min: 0 }), false);
  assert.equal(configurationMatchesQuery({ ...row, normalized_price_usd_per_gpu_hour: 0 }, { price_max: 0 }), true);
});
test('both price directions keep quote-only providers last and do not mutate the response', () => {
  const providers = [{ name: 'Quote', price: null }, { name: 'Beta', price: 6.5 }, { name: 'Alpha', price: 4.49 }, { name: 'Free', price: 0 }];
  const price = row => row.price;
  assert.deepEqual(sortProviders(providers, 'price-asc', price).map(row => row.name), ['Free', 'Alpha', 'Beta', 'Quote']);
  assert.deepEqual(sortProviders(providers, 'price-desc', price).map(row => row.name), ['Beta', 'Alpha', 'Free', 'Quote']);
  assert.deepEqual(sortProviders(providers, 'name', price).map(row => row.name), ['Alpha', 'Beta', 'Free', 'Quote']);
  assert.equal(providers[0].name, 'Quote');
});
test('filter badge counts groups rather than each changed boundary', () => {
  const ranges = { gpu_count: { min: 1, max: 8 }, price: { min: 0, max: 20 } };
  assert.equal(listFilterCount({ gpuCount: [1, 8], price: [0, 20], contractMonths: 'all' }, ranges), 0);
  assert.equal(listFilterCount({ gpuCount: [2, 4], price: [1, 10], contractMonths: '12' }, ranges), 3);
});

test('미확인 건수는 현재 계약·가격·수량 조건의 상품 구성 수이며 숨기기 전 응답으로 유지한다', () => {
  const providers = [{ configurations: [
    { availability: 'unknown', billing_type: 'on_demand', gpu_count: 1, normalized_price_usd_per_gpu_hour: 5 },
    { availability: null, billing_type: 'reserved', contract_months: 12, gpu_count: 2, normalized_price_usd_per_gpu_hour: 3 },
    { availability: 'in_stock', billing_type: 'reserved', contract_months: 12, gpu_count: 2, normalized_price_usd_per_gpu_hour: 3 },
    { availability: 'unknown', billing_type: 'reserved', contract_months: 36, gpu_count: 8, normalized_price_usd_per_gpu_hour: 2 },
  ] }];
  assert.equal(unknownStockCount(providers, {}), 3);
  assert.equal(unknownStockCount(providers, {}, 'on_demand'), 1);
  assert.equal(unknownStockCount(providers, { contract_months: 12 }, 'reserved'), 1);
  assert.equal(unknownStockCount(providers, { gpu_count_max: 2, price_min: 4 }), 1);
  assert.equal(unknownStockCount(providers, { price_max: 0 }), 0);
});
