import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecentOfferings, recentOfferingsStorageKey, rememberOffering } from '../src/utils/recentOfferings.js';
import { toggleComparison } from '../src/utils/favoriteComparison.js';
const item = (id, providerId = id) => ({ id, model: 'B300', providerId, providerName: providerId, name: null, gpu_count: 1, memory_gb_per_gpu: 288, billing_type: 'on_demand', contract_months: null });
test('최근 본 상품은 중복 없이 최신순 3개이고 다시 열면 맨 앞으로 온다', () => {
  let items = [];
  for (const id of ['a','b','c','d','b']) items = rememberOffering(items, item(id));
  assert.deepEqual(items.map(x => x.id), ['b','d','c']);
});
test('저장 형식이 손상되면 비우고 가격·재고·기타 필드는 저장 목록에 남기지 않는다', () => {
  for (const raw of ['{', '{}', '[null]', '[{"id":"a"}]']) assert.deepEqual(parseRecentOfferings(raw), []);
  const clean = rememberOffering([], { ...item('a'), normalized_price_usd_per_gpu_hour: 12, availability: 'in_stock', token: 'not-persisted' });
  assert.equal('normalized_price_usd_per_gpu_hour' in clean[0], false);
  assert.equal('availability' in clean[0], false);
  assert.equal('token' in clean[0], false);
  assert.deepEqual(rememberOffering(clean, { id:'bad' }), clean);
});
test('계정과 비로그인 목록은 서로 다른 브라우저 키를 쓴다', () => {
  assert.notEqual(recentOfferingsStorageKey('account:1'), recentOfferingsStorageKey('account:2'));
  assert.notEqual(recentOfferingsStorageKey('account:1'), recentOfferingsStorageKey('browser'));
});
test('즐겨찾기 없이 최근 상품을 비교하고 사업자 교체와 3곳 제한을 유지한다', () => {
  const selected = ['a','b','c'].reduce((rows, id) => toggleComparison(rows,item(id)).items, []);
  assert.equal(toggleComparison(selected,item('d')).items, selected);
  const replaced = toggleComparison(selected,item('a2','a')).items;
  assert.deepEqual(replaced.map(x => x.id), ['a2','b','c']);
  assert.equal(toggleComparison(replaced,item('a2','a')).items.length,2);
});
