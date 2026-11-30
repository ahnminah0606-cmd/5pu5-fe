// # 2026-11-16 | 출처 목록 상태는 004만으로 판정. 재고·필터·오류와 분리
import test from 'node:test';
import assert from 'node:assert/strict';
import { listingLabel, lastCheckedLabel, removedFavorites, loadFavoriteDetails } from '../src/utils/favoriteListingStatus.js';
const favorites = [{ model: 'B300', id: 'one' }, { model: 'B300', id: 'two' }, { model: 'H100', id: 'one' }];
const response = (id, listing_status, extra = {}) => ({ model: 'B300', offeringId: id, status: 'success', data: { listing_status, ...extra } });

test('필터 누락·품절·null·404는 delisted가 아니며 모델/ID가 같은 명시적 응답만 보관 표시', () => {
  const results = [response('one', 'listed', { availability: 'out_of_stock' }), response('two', 'delisted')];
  assert.deepEqual(removedFavorites(favorites, 'B300', results).map(row => row.favorite.id), ['two']);
  assert.deepEqual(removedFavorites(favorites, 'H100', results), []);
  assert.deepEqual(removedFavorites(favorites, 'B300', [response('one', null), { model: 'B300', offeringId: 'two', status: 'error', error: { status: 404 } }]), []);
  assert.deepEqual(removedFavorites(favorites, 'B300', []), []);
});

test('재등장하면 listed로 복구하고 즐겨찾기 저장 데이터는 변경하지 않음', () => {
  const original = JSON.stringify(favorites);
  assert.equal(removedFavorites(favorites, 'B300', [response('one', 'delisted')]).length, 1);
  assert.equal(removedFavorites(favorites, 'B300', [response('one', 'listed')]).length, 0);
  assert.equal(JSON.stringify(favorites), original);
});

test('상태 문구는 판매 종료로 단정하지 않고 마지막 확인 날짜는 UTC로 표시', () => {
  assert.equal(listingLabel('delisted'), '목록에서 내려감');
  assert.equal(listingLabel('listed'), '목록에 있음');
  assert.equal(listingLabel(null), '목록 상태 미확인');
  assert.equal(lastCheckedLabel('2026-11-12T23:30:00Z'), '마지막 확인 11/12 (UTC)');
  assert.equal(lastCheckedLabel(null), null);
});

test('상세 조회에는 모델과 상품 ID만 전달. 동시 수 제한과 개별 실패 격리', async () => {
  let active = 0, peak = 0; const calls = [];
  const targets = [...favorites, favorites[0], { model: 'B300', id: 'missing' }].map(item => ({ model: item.model, offeringId: item.id }));
  const results = await loadFavoriteDetails(targets, async query => {
    calls.push(query); active++; peak = Math.max(active, peak);
    await new Promise(resolve => setTimeout(resolve, 2)); active--;
    if (query.offering_id === 'missing') throw Object.assign(new Error('404'), { status: 404 });
    return { listing_status: 'listed', fetched_at: null };
  }, undefined, 2);
  assert.equal(calls.length, 4); assert.equal(peak, 2);
  assert.ok(calls.every(query => Object.keys(query).sort().join(',') === 'gpu_model,offering_id'));
  assert.deepEqual(results.map(row => row.status), ['success', 'success', 'success', 'error']);
  assert.equal(results[3].error.status, 404);
});

test('모델·즐겨찾기 변경 시 대기 상품을 호출하지 않고 현재 요청을 취소', async () => {
  const controller = new AbortController(); let calls = 0;
  const request = loadFavoriteDetails([{ model: 'B300', offeringId: 'one' }, { model: 'B300', offeringId: 'two' }], async (_query, { signal }) => {
    calls++; return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
  }, controller.signal, 1);
  controller.abort(); await assert.rejects(request, { name: 'AbortError' }); assert.equal(calls, 1);
});
