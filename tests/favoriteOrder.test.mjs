import test from 'node:test';
import assert from 'node:assert/strict';
import { favoriteOfferingKey as key } from '../src/utils/favoriteOfferings.js';
import { favoriteOrderStorageKey, parseFavoriteOrder, orderFavorites, moveFavoriteOrder } from '../src/utils/favoriteOrder.js';
const a = { id: 'a', model: 'B300' }, b = { id: 'b', model: 'H100' }, c = { id: 'c', model: 'B300' }, d = { id: 'd', model: 'H100' };
test('순서 키는 계정·브라우저별로 분리하고 깨진 저장값과 중복 키를 처리', () => {
  assert.notEqual(favoriteOrderStorageKey('browser'), favoriteOrderStorageKey('account:1'));
  assert.notEqual(favoriteOrderStorageKey('account:1'), favoriteOrderStorageKey('account:2'));
  for (const raw of ['bad', '{}', '[null]', JSON.stringify(Array(101).fill('key'))]) assert.deepEqual(parseFavoriteOrder(raw), []);
  assert.deepEqual(parseFavoriteOrder(JSON.stringify([key(a), key(a), key(b)])), [key(a), key(b)]);
});
test('서버의 최근 추가 순서와 달라도 사용자 순서를 유지하고 신규 항목만 맨 앞에 표시', () => {
  assert.deepEqual(orderFavorites([a, b, c], [key(c), key(a), 'missing']), [b, c, a]);
  assert.deepEqual(orderFavorites([a, b], []), [a, b]);
  assert.deepEqual(orderFavorites([], [key(a)]), []);
});
test('드래그·방향키용 이동은 실제 상품만 재배치하고 필터로 숨긴 슬롯을 유지', () => {
  const all = [a, b, c, d];
  assert.deepEqual(moveFavoriteOrder(all, all.map(key), key(a), key(d)), [b, c, d, a]);
  assert.deepEqual(moveFavoriteOrder(all, [key(a), key(c)], key(c), key(a)), [c, b, a, d]);
  assert.equal(moveFavoriteOrder(all, [key(a)], key(c), key(a)), all);
  assert.equal(moveFavoriteOrder(all, all.map(key), key(a), key(a)), all);
  assert.equal(moveFavoriteOrder(all, all.map(key), 'missing', key(a)), all);
});
