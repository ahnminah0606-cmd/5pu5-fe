import test from 'node:test';
import assert from 'node:assert/strict';
import { toggleComparison } from '../src/utils/favoriteComparison.js';
const item = (id, providerId, model = 'B300') => ({ id, providerId, providerName: providerId, model });
test('비교는 3개 사업자까지, 네 번째 선택은 기존 선택을 보존한다', () => {
  let selected = [];
  for (const provider of ['a', 'b', 'c']) selected = toggleComparison(selected, item(provider, provider)).items;
  const result = toggleComparison(selected, item('d', 'd'));
  assert.equal(result.items, selected);
  assert.match(result.message, /최대 3개/);
});
test('같은 사업자의 다른 모델/상품은 기존 자리에 교체하고 재선택은 비교만 해제한다', () => {
  const selected = [item('a', 'provider'), item('b', 'other'), item('c', 'third')];
  const changed = toggleComparison(selected, item('different', 'provider', 'H100'));
  assert.equal(changed.items.length, 3);
  assert.equal(changed.items[0].id, 'different');
  assert.equal(selected[0].id, 'a');
  assert.equal(toggleComparison(changed.items, changed.items[0]).items.length, 2);
});
test('사업자 ID 없는 저장 상품도 이름 기준으로 한 칸만 사용한다', () => {
  const selected = [{ ...item('a', null), providerName: 'BentAus' }];
  const result = toggleComparison(selected, { ...item('b', null), providerName: 'bentaus' });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, 'b');
});
