// # 2026-11-16 | 상품 색·가격 단위·실제 날짜·부분 실패·요청 취소의 경계 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { assignFavoriteHues, validFavoriteHue, favoriteGraphOffers, favoriteChangeSeries, loadFavoriteChanges } from '../src/utils/favoriteGraph.js';
import { favoriteOfferingKey } from '../src/utils/favoriteOfferings.js';
const saved = [{ id: 'eight', model: 'B300' }, { id: 'spot', model: 'B300' }];
const hues = assignFavoriteHues({}, saved, () => .4);
const configuration = { id: 'eight', name: null, gpu_count: 8, memory_gb_per_gpu: 288, billing_type: 'on_demand', contract_months: null, normalized_price_usd_per_gpu_hour: 4, node_price_usd_per_hour: 32 };
const providers = [{ id: 'lium', name: 'Lium', logo: null, configurations: [configuration, { ...configuration, id: 'spot', billing_type: 'spot', normalized_price_usd_per_gpu_hour: 0 }, { ...configuration, id: 'unsaved', normalized_price_usd_per_gpu_hour: 1 }] }];
const change = (timestamp, price, offering = 'eight') => ({ changed_at: timestamp, offering_id: offering, provider: { id: 'lium', name: 'Lium' }, billing_type: 'on_demand', contract_months: null, current_price: price, previous_price: 99 });

test('상품별 무작위 색은 파랑·초록·주황 제외, 중복 없이 배정하고 기존 색 유지', () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ id: `${i}`, model: 'B300' }));
  const colors = assignFavoriteHues({}, many, () => 0);
  assert.equal(new Set(Object.values(colors)).size, 100);
  assert.ok(Object.values(colors).every(validFavoriteHue));
  assert.equal(assignFavoriteHues(colors, many), colors);
  assert.equal(assignFavoriteHues(colors, [{ id: 'new', model: 'H100' }], () => .5)[favoriteOfferingKey(many[0])], colors[favoriteOfferingKey(many[0])]);
});

test('현재 단가는 정확한 상품 ID로 선택, 8장 상품도 1장당 가격, 실제 0원·로고 보존', () => {
  const offers = favoriteGraphOffers(providers, saved, 'B300', hues);
  assert.equal(offers.length, 2);
  assert.equal(offers[0].price, 4);
  assert.equal(offers[0].gpuCount, 8);
  assert.equal(offers[0].productName, 'B300');
  assert.equal(offers[0].logo, '/assets/providers/lium.png');
  assert.equal(offers[1].price, 0);
  assert.equal(Object.hasOwn(offers[0], 'date'), false);
  assert.equal(favoriteGraphOffers(providers, saved, 'H100', hues).length, 0);
  assert.equal(favoriteGraphOffers(providers, saved, 'B300', hues, { visible: { SPOT: false } }).length, 1);
  assert.equal(favoriteGraphOffers([{ ...providers[0], configurations: [{ ...configuration, normalized_price_usd_per_gpu_hour: null }] }], saved, 'B300', hues).length, 0);
});

test('약정기간·사업자 조건이 다른 상품을 잘못 연결하지 않음', () => {
  const reserved = [{ ...providers[0], configurations: [{ ...configuration, billing_type: 'reserved', contract_months: 36 }] }];
  assert.equal(favoriteGraphOffers(reserved, saved, 'B300', hues, { term: 12 }).length, 0);
  assert.equal(favoriteGraphOffers(reserved, saved, 'B300', hues, { term: null }).length, 1);
});

test('PRICE-007 변경 시각의 단가만 사용, 같은 날 최신 값 선택. 이전 가격 날짜를 생성하지 않음', () => {
  const offers = favoriteGraphOffers(providers, saved, 'B300', hues);
  const records = [change('2026-11-09T10:00:00Z', 5), change('2026-11-09T11:00:00Z', 4), change('2026-11-02T10:00:00Z', 6), change('2026-11-01T00:00:00Z', 1, 'unsaved'), { ...change('2026-11-04T00:00:00Z', 1), provider: { id: 'different', name: 'Other' } }];
  const before = JSON.stringify(records);
  const series = favoriteChangeSeries(offers, records);
  assert.equal(series.length, 1);
  assert.deepEqual(series[0].rows.map(row => [row.date, row.median_price]), [['2026-11-02', 6], ['2026-11-09', 4]]);
  assert.equal(series[0].offer.productName, 'B300');
  assert.equal(JSON.stringify(records), before);
  assert.deepEqual(favoriteChangeSeries(offers, []), []);
});

test('회사별 변경 조회는 중복 요청 제거·최대 동시 수·개별 오류 구분. 상품 ID 파라미터는 전송하지 않음', async () => {
  const calls = [];
  let active = 0, peak = 0;
  const result = await loadFavoriteChanges(['a', 'a', 'b', 'c'], { gpu_model: 'B300', period_months: 6 }, async query => {
    calls.push(query); active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 2)); active--;
    if (query.provider === 'b') throw new Error('실패');
    return { changes: query.provider === 'c' ? Array(200).fill(change('2026-11-09T00:00Z', 1)) : [] };
  }, undefined, 2);
  assert.equal(calls.length, 3);
  assert.equal(peak, 2);
  assert.ok(calls.every(query => query.limit === 200 && query.period_months === 6 && !Object.hasOwn(query, 'offering_id')));
  assert.deepEqual(result.map(item => item.status), ['success', 'error', 'success']);
  assert.equal(result[2].limited, true);
});

test('즐겨찾기 종료·기간 전환 시 요청 취소 및 대기 중 회사 호출 중단', async () => {
  const controller = new AbortController(); let calls = 0;
  const promise = loadFavoriteChanges(['a', 'b'], {}, async (_query, { signal }) => {
    calls++;
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
  }, controller.signal, 1);
  controller.abort();
  await assert.rejects(promise, { name: 'AbortError' });
  assert.equal(calls, 1);
});
