// # 2026-11-16 | 즐겨찾기 필터의 상품 식별·대표 가격·재고·모델 경계를 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { favoriteProviderListings } from '../src/utils/favoriteProviders.js';
import { providerCounts } from '../src/utils/providerCounts.js';

const row = (id, price, billing = 'on_demand', stock = 'in_stock') => ({ id, normalized_price_usd_per_gpu_hour: price, billing_type: billing, availability: stock });
const providers = [
  { id: 'a', name: 'Alpha', prices: { on_demand: 1, spot: 2 }, status: 'In stock', configurations: [row('cheap-unsaved', 1), row('saved-od', 9), row('saved-spot', 4, 'spot', 'unknown')] },
  { id: 'b', name: 'Beta', prices: { on_demand: 2 }, status: 'In stock', configurations: [row('other-unsaved', 2)] },
];
const favorites = [{ model: 'B300', id: 'saved-od' }, { model: 'B300', id: 'saved-spot' }];

test('저장한 상품만 포함하고 회사 가격도 저장 상품으로 다시 계산. 원본 응답은 유지', () => {
  const before = JSON.stringify(providers);
  const result = favoriteProviderListings(providers, favorites, 'B300');
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].configurations.map(item => item.id), ['saved-od', 'saved-spot']);
  assert.deepEqual(result[0].prices, { on_demand: 9, spot: 4 });
  assert.deepEqual(providerCounts(result), { providers: 1, configurations: 2 });
  assert.equal(JSON.stringify(providers), before);
});

test('계약·재고 조건과 교집합 적용하며 빈 결과·해제·다른 모델은 회사도 제외', () => {
  assert.deepEqual(favoriteProviderListings(providers, favorites, 'B300', { billingType: 'spot', hideUnknown: true }), []);
  const selected = favoriteProviderListings(providers, favorites, 'B300', { billingType: 'spot' });
  assert.equal(selected[0].status, 'Not reported');
  assert.deepEqual(selected[0].prices, { spot: 4 });
  assert.deepEqual(favoriteProviderListings(providers, favorites, 'H100'), []);
  assert.deepEqual(favoriteProviderListings(providers, [], 'B300'), []);
  assert.deepEqual(favoriteProviderListings([], favorites, 'B300'), []);
});

test('동명 상품은 ID로 구분. 0원과 견적 문의는 보존하고 상품 전체 가격으로 바꾸지 않음', () => {
  const rows = [row('one', null), row('eight', 0), row('paid', 4)];
  const selected = favoriteProviderListings([{ ...providers[0], configurations: rows }], rows.map(item => ({ model: 'B300', id: item.id })), 'B300');
  assert.equal(selected[0].prices.on_demand, 0);
  assert.equal(favoriteProviderListings([{ ...providers[0], configurations: rows }], [{ model: 'B300', id: 'one' }], 'B300')[0].prices.on_demand, null);
  assert.equal(selected[0].configurations.length, 3);
});
