// # 2026-11-09 | 서버 없이 응답 계약과 실패·취소 경계 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 기존 데모 JSON도 사용하는 브라우저 모듈을 Node에서 동일하게 로드
const compiled = await build({ entryPoints: ['src/services/priceApi.js'], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' });
const { createPriceApi, normalizePriceResponse, priceFilterQuery } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const summary = { min_price: 1, median_price: 2, max_price: 3, unit: 'USD/GPU-hour' };
const json = value => ({ ok: true, status: 200, json: async () => ({ success: true, data: value }) });

test('선택 모델·약정·리전 쿼리 및 서버 중앙값을 유지', async () => {
  let requested;
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices/', fetchImpl: async url => { requested = new URL(url); return json(summary); } });
  const result = await api('summary', { gpu_model: 'GB300 NVL72', billing_type: 'reserved', contract_months: 36, region: 'eu' });
  assert.equal(requested.pathname, '/api/v1/prices/summary');
  assert.equal(requested.searchParams.get('gpu_model'), 'GB300 NVL72');
  assert.equal(requested.searchParams.get('contract_months'), '36');
  assert.equal(requested.searchParams.get('region'), 'eu');
  assert.equal(result.median, 2);
});
test('빈 데이터와 0원 가격을 구분', () => {
  assert.equal(normalizePriceResponse('summary', { min_price: null, median_price: null, max_price: null, unit: 'USD/GPU-hour' }).empty, true);
  assert.equal(normalizePriceResponse('summary', { ...summary, min_price: 0 }).min, 0);
  assert.deepEqual(normalizePriceResponse('providers', { unit: 'USD/GPU-hour', providers: [] }), []);
});
test('가격 문자열·음수·순서 오류를 거부', () => {
  for (const fields of [{ min_price: '1' }, { min_price: -1 }, { min_price: 5 }, { median_price: null }]) {
    assert.throws(() => normalizePriceResponse('summary', { ...summary, ...fields }));
  }
});
test('HTTP 오류 시 데모로 대체하지 않음', async () => {
  const api = createPriceApi({ mode: 'api', baseUrl: '/api/prices', fetchImpl: async () => ({ ok: false, status: 503 }) });
  await assert.rejects(api('summary', {}), /503/);
});
test('JSON 오류·네트워크 오류를 처리', async () => {
  const broken = createPriceApi({ mode: 'api', baseUrl: '/api', fetchImpl: async () => ({ ok: true, json: async () => { throw new SyntaxError(); } }) });
  await assert.rejects(broken('summary', {}), /형식/);
  const offline = createPriceApi({ mode: 'api', baseUrl: '/api', fetchImpl: async () => { throw new TypeError(); } });
  await assert.rejects(offline('summary', {}), /연결/);
});
const waitingFetch = async (_url, { signal }) => new Promise((resolve, reject) => {
  signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
});
test('취소 신호를 요청에 전달', async () => {
  const controller = new AbortController();
  const api = createPriceApi({ mode: 'api', baseUrl: '/api', fetchImpl: waitingFetch });
  const request = api('summary', {}, { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
});
test('시간제한 초과를 사용자 오류로 변환', async () => {
  const api = createPriceApi({ mode: 'api', baseUrl: '/api', timeoutMs: 5, fetchImpl: waitingFetch });
  await assert.rejects(api('summary', {}), /응답이 늦어/);
});
test('기간이 다른 Reserved 표본을 데모 요약에 혼합하지 않음', async () => {
  const api = createPriceApi({ mode: 'demo' });
  const one = await api('summary', { gpu_model: 'B300', billing_type: 'reserved', contract_months: 12 });
  const three = await api('summary', { gpu_model: 'B300', billing_type: 'reserved', contract_months: 36 });
  assert.equal(one.min, 5.51);
  assert.equal(three.empty, true);
});
test('출처 URL 검증 및 미공개 가격 null 유지', () => {
  const [provider] = normalizePriceResponse('providers', { unit: 'USD/GPU-hour', providers: [{ id: 'one', name: '회사', prices: { reserved: null }, source_url: 'javascript:alert(1)', logo_url: null, availability: 'unknown' }] });
  assert.equal(provider.sourceUrl, null);
  assert.equal(provider.prices.reserved, null);
});
test('중복 시계열을 거부하고 결측을 0원으로 채우지 않음', () => {
  const row = { date: '2026-11-02', billing_type: 'on_demand', contract_months: null, min_price: 1, median_price: 2, max_price: 3, provider_count: 2, offering_count: 3 };
  assert.throws(() => normalizePriceResponse('history', { unit: 'USD/GPU-hour', rows: [row, row] }));
  assert.deepEqual(normalizePriceResponse('history', { unit: 'USD/GPU-hour', rows: [{ ...row, median_price: null }] }).rows, []);
});
test('노드 단위를 GPU 단위로 오인하지 않도록 응답 단위를 검증', () => {
  assert.throws(() => normalizePriceResponse('providers', { unit: 'USD/node-hour', providers: [] }));
  assert.throws(() => normalizePriceResponse('history', { unit: 'USD/node-hour', rows: [] }));
});
test('상세 구성의 GPU당 가격과 전체 가격을 별도로 유지', () => {
  const config = { id: 'two', name: 'Secure', gpu_count: 2, billing_type: 'on_demand', normalized_price_usd_per_gpu_hour: 8.99, node_price_usd_per_hour: 17.98 };
  const response = { unit: 'USD/GPU-hour', providers: [{ id: 'runpod', name: 'Runpod', prices: { on_demand: 8.99 }, configurations: [config] }] };
  const [provider] = normalizePriceResponse('providers', response);
  assert.equal(provider.configurations[0].normalized_price_usd_per_gpu_hour, 8.99);
  assert.equal(provider.configurations[0].node_price_usd_per_hour, 17.98);
  assert.throws(() => normalizePriceResponse('providers', { ...response, providers: [{ ...response.providers[0], configurations: [{ ...config, gpu_count: 0 }] }] }));
});

// # 2026-11-11 | 기본 범위 때문에 사양 미확인 상품이 제외되는 회귀 방지
 test('기본 범위는 생략하고 변경한 경계만 실제 URL로 전송', async () => {
  let requested;
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => { requested = new URL(url); return json(summary); } });
  const defaults = { gpuCount: [1, 72], price: [0, 50] };
  const request = filters => api('summary', { ...priceFilterQuery('B300', filters), billing_type: 'on_demand', contract_months: null });
  await request(defaults);
  for (const key of ['gpu_count_min', 'gpu_count_max', 'price_min', 'price_max', 'memory_gb_min', 'memory_gb_max', 'contract_months']) assert.equal(requested.searchParams.has(key), false);
  await request({ gpuCount: [2, 72], price: [0, 20] });
  assert.equal(requested.searchParams.get('gpu_count_min'), '2');
  assert.equal(requested.searchParams.get('price_max'), '20');
  assert.equal(requested.searchParams.has('gpu_count_max'), false);
  assert.equal(requested.searchParams.has('price_min'), false);
  await request({ gpuCount: [1, 8], price: [3, 50] });
  assert.equal(requested.searchParams.get('gpu_count_max'), '8');
  assert.equal(requested.searchParams.get('price_min'), '3');
  assert.equal(requested.searchParams.has('gpu_count_min'), false);
  assert.equal(requested.searchParams.has('price_max'), false);
  await request(defaults);
  assert.equal(requested.searchParams.has('gpu_count_min'), false);
  assert.equal(requested.searchParams.has('price_max'), false);
});
test('H100 메모리 쿼리는 기존 동작 유지', () => {
  const query = priceFilterQuery('H100', { memory: [0, 256] });
  assert.equal(query.memory_gb_min, 80);
  assert.equal(query.memory_gb_max, 94);
  assert.equal(priceFilterQuery('B300', { memory: [80, 94] }).memory_gb_min, null);
});
