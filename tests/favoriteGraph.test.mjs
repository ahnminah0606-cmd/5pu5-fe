// # 2026-11-16 | 상품 색·가격 단위·실제 날짜·부분 실패·요청 취소의 경계 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { assignFavoriteHues, validFavoriteHue, favoriteGraphOffers, favoriteHistoryTargets, favoriteHistorySeries, loadFavoriteHistories } from '../src/utils/favoriteGraph.js';
import { favoriteOfferingKey } from '../src/utils/favoriteOfferings.js';
const saved = [{ id: 'eight', model: 'B300' }, { id: 'spot', model: 'B300' }];
const hues = assignFavoriteHues({}, saved, () => .4);
const configuration = { id: 'eight', name: null, gpu_count: 8, memory_gb_per_gpu: 288, billing_type: 'on_demand', contract_months: null, normalized_price_usd_per_gpu_hour: 4, node_price_usd_per_hour: 32 };
const providers = [{ id: 'lium', name: 'Lium', logo: null, configurations: [configuration, { ...configuration, id: 'spot', billing_type: 'spot', normalized_price_usd_per_gpu_hour: 0 }, { ...configuration, id: 'unsaved', normalized_price_usd_per_gpu_hour: 1 }] }];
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

const historyRow = (date, price, billing_type = 'ON_DEMAND', reservation_months = null) => ({ date, min_price: price, median_price: price, max_price: price, provider_count: 1, offering_count: 1, billing_type, reservation_months });
const targets = () => favoriteHistoryTargets(saved.map(item => ({ ...item, providerName: 'Lium', providerId: 'lium', name: null, gpu_count: 8, memory_gb_per_gpu: 288, billing_type: 'on_demand', contract_months: null })), 'B300', hues, providers);

test('현재가가 없거나 현재 조건의 목록에 없어도 저장한 모델·상품 ID로 이력 요청 대상을 유지', () => {
  const missing = favoriteHistoryTargets([{ ...saved[0], providerName: 'Lium', name: null, gpu_count: 8, memory_gb_per_gpu: 288, billing_type: 'spot', contract_months: null }], 'B300', hues, []);
  assert.equal(missing.length, 1);
  assert.equal(missing[0].offeringId, 'eight');
  assert.equal(missing[0].logo, '/assets/providers/lium.png');
  assert.equal(Object.hasOwn(missing[0], 'price'), false);
});

test('PRICE-002는 같은 가격의 관측 주도 보존하고 결측 주를 채우지 않으며 요청 ID로 연결', () => {
  const rows = [historyRow('2026-11-09', 4), historyRow('2026-10-26', 4)];
  const results = [{ model: 'B300', offeringId: 'spot', status: 'error' }, { model: 'H100', offeringId: 'eight', status: 'success', data: { rows: [historyRow('2026-11-09', 99)] } },
    { model: 'B300', offeringId: 'eight', status: 'success', data: { rows, snapshotDate: '2026-11-12' } }];
  const before = JSON.stringify(results);
  const series = favoriteHistorySeries(targets(), results);
  assert.equal(series.length, 1);
  assert.equal(series[0].snapshotDate, '2026-11-12');
  assert.deepEqual(series[0].rows.map(row => [row.date, row.median_price]), [['2026-10-26', 4], ['2026-11-09', 4]]);
  assert.equal(series[0].offer.offeringId, 'eight');
  assert.equal(JSON.stringify(results), before);
  assert.deepEqual(favoriteHistorySeries(targets(), [{ model: 'B300', offeringId: 'eight', status: 'success', data: { rows: [], snapshotDate: null } }]), []);
});

test('예약 이력은 약정기간별로 분리하고 툴팁도 해당 응답 계약을 사용', () => {
  const results = [{ model: 'B300', offeringId: 'eight', status: 'success', data: { snapshotDate: '2026-11-12', rows: [historyRow('2026-11-09', 4, 'RESERVATION', null), historyRow('2026-11-09', 3, 'RESERVATION', 24)] } }];
  const series = favoriteHistorySeries(targets(), results);
  assert.equal(series.length, 2);
  assert.deepEqual(series.map(line => line.offer.contractMonths), [null, 24]);
  assert.ok(series.every(line => line.offer.billingType === 'reserved'));
  assert.equal(new Set(series.map(line => line.id)).size, 2);
});

test('상품별 조회는 모델·ID로 중복 제거, 공통 AND 조건 유지·동시 수 제한·400/404 부분 실패 격리', async () => {
  const calls = []; let active = 0, peak = 0;
  const items = [{ model: 'B300', offeringId: 'a' }, { model: 'B300', offeringId: 'a' }, { model: 'H100', offeringId: 'a' }, { model: 'B300', offeringId: '404' }, { model: 'B300', offeringId: '400' }];
  const query = { gpu_model: 'B300', region: 'US', provider: 'lium', price_min: 3, gpu_count_max: 8, memory_gb_min: 80, billing_type: 'all', contract_months: 24, period_months: 6, interval: 'weekly', statistic: 'median' };
  const result = await loadFavoriteHistories(items, query, async params => {
    calls.push(params); active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, params.gpu_model === 'B300' ? 5 : 1)); active--;
    if (['404', '400'].includes(params.offering_id)) throw Object.assign(new Error('실패'), { status: Number(params.offering_id), code: 'INVALID_INPUT', details: [{ field: 'offering_id', reason: '오류' }] });
    return { rows: [historyRow('2026-11-09', params.gpu_model === 'B300' ? 4 : 8)], snapshotDate: '2026-11-12' };
  }, undefined, 2);
  assert.equal(calls.length, 4); assert.equal(peak, 2);
  assert.ok(calls.every(params => params.provider === 'lium' && params.region === 'US' && params.period_months === 6 && params.contract_months === 24 && params.price_min === 3 && params.gpu_count_max === 8 && params.memory_gb_min === 80 && !Object.hasOwn(params, 'limit') && !Object.hasOwn(params, 'min_change_pct')));
  assert.deepEqual(result.map(item => item.status), ['success', 'success', 'error', 'error']);
  assert.equal(result[0].data.rows[0].median_price, 4); assert.equal(result[1].data.rows[0].median_price, 8);
  assert.equal(result[2].error.status, 404); assert.equal(result[3].error.details[0].field, 'offering_id');
});

test('기간·모델·조건 변경 시 요청 취소 및 대기 중 상품 호출 중단', async () => {
  const controller = new AbortController(); let calls = 0;
  const promise = loadFavoriteHistories([{ model: 'B300', offeringId: 'a' }, { model: 'B300', offeringId: 'b' }], {}, async (_query, { signal }) => {
    calls++;
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
  }, controller.signal, 1);
  controller.abort();
  await assert.rejects(promise, { name: 'AbortError' }); assert.equal(calls, 1);
});
