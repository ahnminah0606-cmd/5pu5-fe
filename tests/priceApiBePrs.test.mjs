// 2026-12-08 | BE 열린 PR(#115 상품 대표 가격 출처, #123 변경 원인·통화 점검·환율 추이, #124 외부 주간 시장 추이)이 병합된다고 보고 FE 계약 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const compiled = await build({ entryPoints: ['src/services/priceApi.js'], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' });
const { createPriceApi, normalizePriceResponse, offeringSourceUrl, marketHistoryQuery } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const json = value => ({ ok: true, status: 200, json: async () => ({ success: true, data: value }) });
function api(response) {
  const urls = [];
  return { urls, get: createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async url => { urls.push(url); return json(response); } }) };
}

const offering = { id: 'o1', name: null, billing_type: 'on_demand', contract_months: null, normalized_price_usd_per_gpu_hour: 2.5, node_price_usd_per_hour: 20,
  memory_gb_per_gpu: null, vcpu: null, ram_gb: null, availability: 'unknown', fetched_at: '2026-12-01T18:00:00Z' };

test('#115 상품 상세: price_source를 보존하고 상단 출처는 그 주소를 먼저 쓴다', () => {
  const detail = normalizePriceResponse('offering', { ...offering,
    price_source: { kind: 'previous_official', url: 'https://provider.example/gpu', observation_id: 'obs-1', checked_at: '2026-11-30T23:15:00Z' },
    evidence: [{ field: 'price_evidence', value: '2.40', status: 'reported', source: { url: 'https://provider.example/gpu' },
      official_price: { observation_id: 'obs-1', historical: true, passage: { url: 'javascript:alert(1)', text: '$2.40 / GPU / hour', contract_months: 24 },
        candidate: { kind: 'table_cell', amount: '2.40', currency_text: '$' } } }, { field: 'memory', value: 288, source: null }] });
  assert.deepEqual(detail.price_source, { kind: 'previous_official', url: 'https://provider.example/gpu', observation_id: 'obs-1', checked_at: '2026-11-30T23:15:00Z' });
  assert.equal(detail.evidence[0].official_price.historical, true);
  assert.equal(detail.evidence[0].official_price.passage.url, null, '열 수 없는 주소는 지운다');
  assert.equal(detail.evidence[0].official_price.candidate.amount, '2.40');
  assert.equal(Object.hasOwn(detail.evidence[1], 'official_price'), false);
  assert.equal(offeringSourceUrl(detail, { sourceUrl: 'https://getdeploying.com/x' }), 'https://provider.example/gpu');
  const fallback = normalizePriceResponse('offering', { ...offering, price_source: { kind: 'unknown', url: 'https://x.example' } });
  assert.equal(Object.hasOwn(fallback, 'price_source'), false);
  assert.equal(offeringSourceUrl(fallback, { sourceUrl: 'https://getdeploying.com/x' }), 'https://getdeploying.com/x');
});

const change = { changed_at: '2026-12-02T19:00:06Z', offering_id: 'o1', offering_name: null, provider: { id: 'p', name: 'P' }, billing_type: 'on_demand', contract_months: null,
  previous_price: 5450.5, current_price: 5984.0, change_amount: 533.5, change_pct: 9.79 };

test('#123 변경 이력: 원인·세 몫·원래 통화 가격과 cause 필터를 보존하고 잘못된 원인은 거부', async () => {
  const row = { ...change, cause: 'provider_and_source_fx', original_currency: 'USD', previous_original_price: 4.0602, current_original_price: 4.4215578,
    provider_effect: 570.782916, source_fx_effect: -57.65484, fx_effect: 20.301, source_fx_pct: -1, previous_fx_krw_per_usd: 1342.4, current_fx_krw_per_usd: 1353.6 };
  const { urls, get } = api({ currency: 'KRW', unit: 'KRW/GPU-hour', cause: 'all', changes: [row, { ...change, offering_id: 'o2', previous_price: null, current_price: null, change_amount: null, change_pct: null, cause: 'source_fx' }] });
  const data = await get('changes', { gpu_model: 'B300', currency: 'KRW', cause: 'all' });
  assert.match(urls[0], /\/api\/v1\/prices\/changes\?gpu_model=B300&currency=KRW&cause=all$/);
  assert.equal(data.cause, 'all');
  assert.equal(data.changes.find(item => item.offering_id === 'o1').source_fx_effect, -57.65484);
  assert.throws(() => normalizePriceResponse('changes', { unit: 'USD/GPU-hour', changes: [{ ...change, cause: 'fx' }] }), /형식/);
  assert.throws(() => normalizePriceResponse('changes', { unit: 'USD/GPU-hour', cause: 'everything', changes: [] }), /형식/);
  assert.equal(normalizePriceResponse('changes', { unit: 'USD/GPU-hour', changes: [change] }).changes.length, 1, '원인 필드가 없는 이전 서버도 읽는다');
});

test('#123 통화 점검: /prices/currency-checks에 days만 보내고 통화 검사 없이 읽는다', async () => {
  const response = { checked_at: '2026-12-02T19:00:06Z', days: 7, warning_count: 1, info_count: 1, items: [
    { rule: 'currency_unknown', severity: 'warning', provider: { id: 'p1', name: 'P1' }, hq_country_code: 'US', expected_currency: 'USD', price_currency: null, billing_currency: null,
      evidence_count: 3, last_seen_at: '2026-12-02T18:00:43Z', example_offering_id: 'o1', source_fx_pct: null, message: '통화를 모르는 관측이 있어요.' },
    { rule: 'fx_linked', severity: 'info', provider: { id: 'p2', name: 'P2' }, hq_country_code: 'DE', expected_currency: 'EUR', price_currency: 'USD', billing_currency: null,
      evidence_count: 5, last_seen_at: '2026-12-02T18:00:43Z', example_offering_id: null, source_fx_pct: -0.12, message: '함께 움직였습니다.' }] };
  const { urls, get } = api(response);
  const data = await get('currencyChecks', { days: 7, currency: 'KRW', gpu_model: 'B300' });
  assert.equal(urls[0], '/api/v1/prices/currency-checks?days=7');
  assert.equal(data.items.length, 2);
  assert.throws(() => normalizePriceResponse('currencyChecks', { ...response, warning_count: 0 }), /형식/);
  assert.throws(() => normalizePriceResponse('currencyChecks', { ...response, items: [{ ...response.items[0], rule: 'other' }], info_count: 0 }), /형식/);
});

test('#123 환율 추이: /api/v1/fx/usd-krw/history 경로로 days·tz만 보내고 날짜순으로 읽는다', async () => {
  const { urls, get } = api({ pair: 'USD/KRW', days: 90, tz: 'Asia/Seoul', points: [
    { date: '2026-12-03', fx_krw_per_usd: 1324.7, base_date: '2026-12-02', source: 'koreaexim', stale: false, fetched_at: '2026-12-02T19:00:06Z' },
    { date: '2026-11-30', fx_krw_per_usd: 1342.7, base_date: null, source: 'stored_prices', stale: false, fetched_at: '2026-11-30T00:49:58Z' }] });
  const data = await get('fxHistory', { days: 90, tz: 'Asia/Seoul', currency: 'KRW' });
  assert.equal(urls[0], '/api/v1/fx/usd-krw/history?days=90&tz=Asia%2FSeoul');
  assert.deepEqual(data.points.map(row => row.date), ['2026-11-30', '2026-12-03']);
  assert.throws(() => normalizePriceResponse('fxHistory', { pair: 'USD/KRW', days: 1, tz: 'UTC', points: [{ date: '2026-12-03', fx_krw_per_usd: 0, base_date: null, source: 's', stale: false, fetched_at: null }] }), /형식/);
});

// 2026-12-09 | 병합된 BE #140(V19) 운영 응답 모양. USD만 있고 source_id가 없다.
const marketResponse = { gpu_model: 'B300', unit: 'USD/GPU-hour', currency: 'USD', earliest_date: '2025-12-08', latest_date: '2026-11-30',
  source: { name: 'GetDeploying', license: 'CC BY 4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/',
    dataset_url: 'https://getdeploying.com/dataset/gpu-prices', note: '품절 상품을 뺀 주간 집계 표본이라 현재 가격(사업자별 최신 관측)과 값이 다를 수 있습니다.' },
  rows: [
    { date: '2025-12-08', billing_type: 'on_demand', contract_months: null, min_price: 4.95, median_price: 5.67, max_price: 7.25, provider_median_price: 5.0, provider_count: 3, offering_count: 11 },
    { date: '2025-12-08', billing_type: 'reserved', contract_months: 12, min_price: 3.1, median_price: 3.4, max_price: 4.0, provider_median_price: null, provider_count: null, offering_count: null },
    { date: '2025-12-08', billing_type: 'reserved', contract_months: null, min_price: 3.5, median_price: 3.5, max_price: 3.5, provider_median_price: 3.5, provider_count: 1, offering_count: 1 }] };

test('#140 외부 주간 시장 추이: 서버가 받는 쿼리와 선택 통화를 보낸다', async () => {
  const { urls, get } = api(marketResponse);
  // 2026-12-10 운영 BE는 선택 통화를 받는다. 지원하지 않는 다른 필터만 제외한다.
  const data = await get('marketHistory', { gpu_model: 'B300', billing_type: 'all', period_months: 12, currency: 'USD', region: 'all', provider: 'all', interval: 'week' });
  assert.equal(urls[0], '/api/v1/prices/market-history?gpu_model=B300&billing_type=all&period_months=12&currency=USD');
  assert.equal(data.currency, 'USD');
  assert.equal(data.source.license, 'CC BY 4.0');
  assert.equal(data.source.source_id, null);
  assert.deepEqual(data.rows.map(row => [row.billing_type, row.reservation_months]), [['ON_DEMAND', null], ['RESERVATION', 12], ['RESERVATION', null]]);
  assert.equal(data.rows[1].provider_count, null, '사업자 수 null은 모름으로 둔다');
  assert.equal(data.rows[0].provider_median_price, 5);
});

test('#140 외부 주간 시장 추이: 통화 단위 불일치·빈 가격·잘못된 약정은 막는다', () => {
  assert.equal(normalizePriceResponse('marketHistory', marketResponse).rows.length, 3);
  assert.equal(normalizePriceResponse('marketHistory', { ...marketResponse, unit: 'KRW/GPU-hour', currency: 'KRW' }).currency, 'KRW');
  assert.throws(() => normalizePriceResponse('marketHistory', { ...marketResponse, currency: 'KRW' }), /형식/);
  assert.throws(() => normalizePriceResponse('marketHistory', { ...marketResponse, rows: [{ ...marketResponse.rows[0], median_price: null }] }), /형식/);
  assert.throws(() => normalizePriceResponse('marketHistory', { ...marketResponse, rows: [{ ...marketResponse.rows[0], min_price: 6 }] }), /형식/);
  assert.throws(() => normalizePriceResponse('marketHistory', { ...marketResponse, rows: [{ ...marketResponse.rows[0], billing_type: 'spot', contract_months: 12 }] }), /형식/);
  assert.throws(() => normalizePriceResponse('marketHistory', { ...marketResponse, rows: [marketResponse.rows[0], marketResponse.rows[0]] }), /형식/);
  assert.throws(() => normalizePriceResponse('marketHistory', { ...marketResponse, source: null }), /형식/);
  const empty = normalizePriceResponse('marketHistory', { ...marketResponse, earliest_date: null, latest_date: null, rows: [] });
  assert.deepEqual(empty.rows, []);
});

test('#140 외부 주간 시장 추이 쿼리: 모델·약정·기간만 만들고 없는 약정은 비운다', () => {
  assert.deepEqual(marketHistoryQuery('GB200 NVL72', { periodMonths: 6, contractMonths: 12 }),
    { gpu_model: 'GB200 NVL72', billing_type: 'all', contract_months: 12, period_months: 6 });
  assert.deepEqual(marketHistoryQuery('H100', { periodMonths: 3, contractMonths: null }),
    { gpu_model: 'H100', billing_type: 'all', contract_months: null, period_months: 3 });
  assert.equal(marketHistoryQuery('H100', { contractMonths: 0 }).contract_months, null);
});

test('데모 모드의 새 조회는 관측을 만들지 않는다', async () => {
  const demo = createPriceApi({ mode: 'demo' });
  assert.deepEqual((await demo('marketHistory', { gpu_model: 'B300', currency: 'USD' })).rows, []);
  assert.equal((await demo('marketHistory', { gpu_model: 'B300', currency: 'KRW' })).unit, 'KRW/GPU-hour', '데모도 요청 통화만 표시하고 가격은 만들지 않음');
  assert.deepEqual((await demo('currencyChecks', { days: 7 })).items, []);
  assert.deepEqual((await demo('fxHistory', { days: 30 })).points, []);
});


test('엑셀의 요약·추이 요청은 목록 전용 재고 조건을 빼고 다른 조건은 유지한다', async () => {
  for (const resource of ['summary', 'history']) {
    const response = resource === 'summary' ? { min_price: 1, median_price: 2, max_price: 3, unit: 'USD/GPU-hour' } : [];
    const { urls, get } = api(response);
    await get(resource, { gpu_model:'H100', currency:'USD', provider:'runcrate', billing_type:'reserved', contract_months:12, include_unknown_stock:false, price_min:1 });
    const sent = new URL(urls[0], 'http://local').searchParams;
    assert.equal(sent.has('include_unknown_stock'), false);
    for (const [key, value] of Object.entries({gpu_model:'H100', currency:'USD', provider:'runcrate', billing_type:'reserved', contract_months:'12', price_min:'1'})) assert.equal(sent.get(key), value);
  }
  const { urls, get } = api({ unit:'USD/GPU-hour', providers:[] });
  await get('providers', { gpu_model:'H100', include_unknown_stock:false });
  assert.equal(new URL(urls[0], 'http://local').searchParams.get('include_unknown_stock'), 'false');
});
test('즐겨찾기 상세의 확정 가격 상태를 보존하되 숫자만으로 확정이라고 추정하지 않는다', () => {
  for (const [raw, expected] of [['VALID','valid'], ['confirmed','valid'], ['starting_at','starting_at'], ['range','range']])
    assert.equal(normalizePriceResponse('offering', { ...offering, price_status:raw }).price_status, expected);
  assert.equal(normalizePriceResponse('offering', offering).price_status, undefined);
});

test('과거 원화 이력은 BE의 금액을 환율 재계산 없이 보존한다', async () => {
  const response={...marketResponse,unit:'KRW/GPU-hour',currency:'KRW',rows:[{...marketResponse.rows[0],min_price:7306.092728,median_price:12665.6717,max_price:31730.84068,fx_krw_per_usd:1333.2286}]};
  const {get,urls}=api(response);
  const data=await get('marketHistory',{gpu_model:'B300',currency:'KRW'});
  assert.equal(data.rows[0].median_price,12665.6717);
  assert.equal(data.rows[0].fx_krw_per_usd,1333.2286);
  assert.match(urls[0],/currency=KRW/);
});
