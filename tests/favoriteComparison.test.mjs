import test from 'node:test';
import assert from 'node:assert/strict';
import { toggleComparison } from '../src/utils/favoriteComparison.js';
const item = (id, providerId, model = 'B300') => ({ id, providerId, providerName: providerId, model });
test('동일 사업자의 서로 다른 상품을 교체하지 않고 3개까지 함께 비교한다', () => {
  let selected = [];
  for (const id of ['a','b','c']) selected = toggleComparison(selected, item(id,'same-provider')).items;
  assert.deepEqual(selected.map(value => value.id), ['a','b','c']);
  const result = toggleComparison(selected, item('d','same-provider'));
  assert.equal(result.items,selected);
  assert.match(result.message,/최대 3개/);
});
test('A사업자 두 상품과 B사업자 한 상품을 담고 네 번째는 기존 선택을 보존한다', () => {
  const selected = [item('a1','a'),item('a2','a'),item('b1','b')];
  const result = toggleComparison(selected,item('c1','c'));
  assert.equal(result.items,selected);
  assert.match(result.message,/최대 3개/);
});
test('이름이나 객체가 달라도 같은 모델·상품 ID를 다시 누르면 중복 없이 해제한다', () => {
  const selected = [item('a1','a'),item('a2','a'),item('b1','b')];
  const result = toggleComparison(selected,{...item('a2','a'),providerName:'변경된 이름'});
  assert.deepEqual(result.items.map(value=>value.id),['a1','b1']);
  assert.equal(result.message,'');
  assert.equal(selected.length,3);
});
test('사업자 ID가 없거나 이름이 같아도 상품 ID/모델이 다르면 별도 비교한다', () => {
  const first = {...item('a',null),providerName:'Bentaus'};
  let selected = toggleComparison([first],{...item('b',null),providerName:'Bentaus'}).items;
  selected = toggleComparison(selected,{...first,model:'H100'}).items;
  assert.equal(selected.length,3);
});
