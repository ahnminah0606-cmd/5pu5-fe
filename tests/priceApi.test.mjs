// # 2026-11-09 | 서버 없이 응답 계약과 실패·취소 경계 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// 기존 데모 JSON도 사용하는 브라우저 모듈을 Node에서 동일하게 로드
const compiled = await build({ entryPoints: ['src/services/priceApi.js'], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' });
const { createPriceApi, normalizePriceResponse, priceFilterQuery, providerPriceQuery } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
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
  const api = createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async () => ({ ok: false, status: 503 }) });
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

// # 2026-11-11 | PRICE-003 계약 탭을 바꿀 때 잘못된 약정기간 전송 방지
 test('사업자 목록 약정기간은 All/Reserved에만 전송하고 전체는 생략', () => {
  for (const tab of ['on_demand', 'spot', 'custom']) {
    assert.equal(providerPriceQuery('B300', { contractMonths: 12 }, tab).contract_months, null);
  }
  for (const tab of ['all', 'reserved']) {
    for (const term of [12, 36]) assert.equal(providerPriceQuery('B300', { contractMonths: String(term) }, tab).contract_months, term);
    assert.equal(providerPriceQuery('B300', { contractMonths: 'all' }, tab).contract_months, null);
  }
  assert.equal(providerPriceQuery('B300', {}, 'all', true).include_unknown_stock, false);
});
test('선택적 상품 구성 생략·null과 공식 URL을 처리하고 잘못된 배열은 거부', () => {
  const provider = { id: 'one', name: '회사', prices: { on_demand: 0, custom: null }, source_url: 'https://example.com/pricing' };
  for (const config of [undefined, null, []]) {
    const [result] = normalizePriceResponse('providers', { unit: 'USD/GPU-hour', providers: [{ ...provider, configurations: config }] });
    assert.deepEqual(result.configurations, []);
    assert.equal(result.sourceUrl, provider.source_url);
    assert.equal(result.prices.on_demand, 0);
  }
  assert.throws(() => normalizePriceResponse('providers', { unit: 'USD/GPU-hour', providers: [{ ...provider, configurations: {} }] }));
});

// # 2026-11-11 | PRICE-004는 GPU 수량 없이 받아 003 수량과 별도로 사용
const offering = { id: 'b300-secure-2', name: 'B300 Secure', memory_gb_per_gpu: 288, vcpu: 52, ram_gb: 240,
  billing_type: 'on_demand', contract_months: null, normalized_price_usd_per_gpu_hour: 8.99, node_price_usd_per_hour: 17.98, availability: 'unknown' };
test('상품 상세는 URL 경로로 ID를 전달하고 필터를 보내지 않음', async () => {
  let requested;
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => { requested = new URL(url); return json({ ...offering, id: 'id/한글' }); } });
  const data = await api('offering', { offering_id: 'id/한글', gpu_model: 'B300' });
  assert.equal(requested.pathname, '/api/v1/prices/offerings/id%2F%ED%95%9C%EA%B8%80');
  assert.equal(requested.search, '');
  assert.equal(data.node_price_usd_per_hour, 17.98);
  assert.equal('gpu_count' in data, false);
});
test('상품 상세 null·0원 보존, 다른 상품 응답·잘못된 가격 거부', async () => {
  const data = normalizePriceResponse('offering', { ...offering, memory_gb_per_gpu: null, normalized_price_usd_per_gpu_hour: 0, node_price_usd_per_hour: null });
  assert.equal(data.normalized_price_usd_per_gpu_hour, 0);
  assert.equal(data.node_price_usd_per_hour, null);
  assert.throws(() => normalizePriceResponse('offering', { ...offering, node_price_usd_per_hour: '17.98' }));
  const api = createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async () => json(offering) });
  await assert.rejects(api('offering', { offering_id: 'different' }), /형식/);
});
test('데모 상품 상세는 기존 구성만 사용하고 API 404는 데모로 대체하지 않음', async () => {
  const demo = createPriceApi();
  const data = await demo('offering', { gpu_model: 'B300', offering_id: offering.id });
  assert.equal(data.normalized_price_usd_per_gpu_hour, 8.99);
  const api = createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({ success: false, error: { code: 'RESOURCE_NOT_FOUND', message: '상품을 찾을 수 없어요.' } }) }) });
  await assert.rejects(api('offering', { offering_id: offering.id }), error => error.code === 'RESOURCE_NOT_FOUND');
});

test('005 빈 범위는 정상, 잘못된 범위는 오류', () => {
  const metadata = { gpu_model: 'B300', regions: [], providers: [], billing_types: [], ranges: { gpu_count: null, price: null, memory_gb: null } };
  assert.equal(normalizePriceResponse('filters', metadata).empty, true);
  assert.throws(() => normalizePriceResponse('filters', { ...metadata, ranges: { ...metadata.ranges, gpu_count: { min: 8, max: 2 } } }));
});
test('005 서버 경계는 전송 생략, 바꾼 쪽만 전송', () => {
  const filters = { ranges: { gpu_count: { min: 2, max: 8 }, price: { min: 3, max: 100 }, memory_gb: { min: 80, max: 94 } }, gpuCount: [2, 8], price: [3, 100], memory: [80, 94] };
  const query = priceFilterQuery('H100', filters);
  for (const key of ['gpu_count_min', 'gpu_count_max', 'price_min', 'price_max', 'memory_gb_min', 'memory_gb_max']) assert.equal(query[key], undefined);
  assert.equal(priceFilterQuery('H100', { ...filters, price: [3, 20] }).price_max, 20);
});
test('005 데모도 모델별 메타데이터 형식 제공', async () => {
  const api = createPriceApi();
  const result = await api('filters', { gpu_model: 'B300' });
  assert.equal(result.gpu_model, 'B300');
  assert.ok(result.providers.length);
  assert.equal(result.ranges.memory_gb, null);
});

test('006은 파라미터 없이 조회하고 배열 응답·빈 목록 허용', async () => {
  let requested;
  const rows = [{ gpu_model_id: 'database-h100', model_name: 'H100' }];
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => { requested = new URL(url); return json(rows); } });
  assert.deepEqual(await api('models', {}), rows);
  assert.equal(requested.pathname, '/api/v1/prices/models');
  assert.equal(requested.search, '');
  assert.deepEqual(normalizePriceResponse('models', []), []);
  assert.throws(() => normalizePriceResponse('models', [rows[0], rows[0]]));
  assert.throws(() => normalizePriceResponse('models', [{ gpu_model_id: '', model_name: 'H100' }]));
});

// # 2026-11-13 | 이름 없는 상품 하나 때문에 사업자 전체 목록이 실패하지 않도록 검증
 test('003 상품명 null은 유지하여 화면이 모델명으로 표시하고 다른 상품과 가격은 유지', () => {
  const config = { id: 'unnamed', name: null, gpu_count: 8, billing_type: 'on_demand', normalized_price_usd_per_gpu_hour: 2.5, node_price_usd_per_hour: 20 };
  const payload = { unit: 'USD/GPU-hour', providers: [{ id: 'one', name: '사업자', prices: { on_demand: 2.5 }, logo_url: null,
    configurations: [config, { ...config, id: 'named', name: 'H100 Node' }] }] };
  const [provider] = normalizePriceResponse('providers', payload);
  assert.equal(provider.configurations.length, 2);
  assert.equal(provider.configurations[0].name, null);
  assert.equal(provider.configurations[1].name, 'H100 Node');
  assert.equal(provider.configurations[0].gpu_count, 8);
  assert.equal(provider.configurations[0].normalized_price_usd_per_gpu_hour, 2.5);
  assert.equal(provider.logo, null);
  assert.equal(payload.providers[0].configurations[0].name, null);
  for (const name of [123, {}]) assert.throws(() => normalizePriceResponse('providers', { ...payload, providers: [{ ...payload.providers[0], configurations: [{ ...config, name }] }] }));
});

// # 2026-11-13 | 005 국가 코드가 요약·추이·목록 요청에 변환 없이 전달되는지 확인
 test('서버 리전 US를 요약·추이·목록 URL에 그대로 전송', async () => {
  const requested = [];
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => {
    const parsed = new URL(url);
    requested.push(parsed);
    if (parsed.pathname.endsWith('/history')) return json({ unit: 'USD/GPU-hour', snapshot_date: null, rows: [] });
    if (parsed.pathname.endsWith('/providers')) return json({ unit: 'USD/GPU-hour', providers: [] });
    return json(summary);
  } });
  for (const resource of ['summary', 'history', 'providers']) await api(resource, priceFilterQuery('B300', { region: 'US' }));
  assert.equal(requested.length, 3);
  for (const url of requested) assert.equal(url.searchParams.get('region'), 'US');
});

test('005 기간 목록이 비면 회사 목록도 저장된 12개월을 생략', async () => {
  let requested;
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => { requested = new URL(url); return json({ unit: 'USD/GPU-hour', providers: [] }); } });
  await api('providers', providerPriceQuery('B300', { contractMonths: '12', contractOptions: [] }, 'reserved'));
  assert.equal(requested.searchParams.has('contract_months'), false);
  assert.equal(providerPriceQuery('B300', { contractMonths: '36', contractOptions: [12] }, 'all').contract_months, null);
  assert.equal(providerPriceQuery('B300', { contractMonths: '36', contractOptions: [36] }, 'reserved').contract_months, 36);
});

// # 2026-11-13 | 기간 미확인 Reserved 행 하나가 전체 그래프를 오류로 만들지 않도록 검증
 test('주간 Reserved의 null 약정기간은 그대로 보존하고 정상 행과 함께 표시 가능', () => {
  const row = { date: '2026-11-09', billing_type: 'reserved', contract_months: null,
    min_price: 2, median_price: 3, max_price: 4, provider_count: 2, offering_count: 3 };
  const response = normalizePriceResponse('history', { unit: 'USD/GPU-hour', snapshot_date: '2026-11-10', rows: [row, { ...row, contract_months: 12 }, { ...row, contract_months: 36 }] });
  assert.equal(response.rows.length, 3);
  assert.equal(response.rows[0].reservation_months, null);
  assert.equal(response.rows[0].contract_months, null);
  assert.equal(response.rows[0].median_price, 3);
  assert.equal(response.rows[1].reservation_months, 12);
  assert.equal(response.rows[2].reservation_months, 36);
  for (const term of ['12', 0, -1, 1.5]) assert.throws(() => normalizePriceResponse('history', { unit: 'USD/GPU-hour', rows: [{ ...row, contract_months: term }] }));
  assert.throws(() => normalizePriceResponse('history', { unit: 'USD/GPU-hour', rows: [row, row] }));
});

test('범위 정보 null이면 남아 있는 과거 가격·수량 조건도 전송하지 않음', () => {
  const query = priceFilterQuery('B300', { gpuCount: [1, 72], price: [0, 50], ranges: { gpu_count: null, price: null, memory_gb: null } });
  for (const key of ['gpu_count_min', 'gpu_count_max', 'price_min', 'price_max']) assert.equal(query[key], undefined);
});

test('004 이름 없는 상품 상세도 정상이며 GPU당 가격은 그대로 유지', () => {
  const result = normalizePriceResponse('offering', { ...offering, name: null });
  assert.equal(result.name, null);
  assert.equal(result.normalized_price_usd_per_gpu_hour, 8.99);
  assert.equal(result.node_price_usd_per_hour, 17.98);
});

test('005 리전 label null은 정상이며 원본 국가 코드는 그대로 보존', () => {
  const metadata = { gpu_model: 'B300', regions: [{ code: 'US', label: null }], providers: [], billing_types: [], ranges: { gpu_count: null, price: null, memory_gb: null } };
  const result = normalizePriceResponse('filters', metadata);
  assert.equal(result.regions[0].code, 'US');
  assert.equal(result.regions[0].label, null);
  assert.throws(() => normalizePriceResponse('filters', { ...metadata, regions: [{ code: 'US', label: 123 }] }));
});

test('약정기간 6·18·24·60개월을 필터·이력·목록 요청에서 허용', async () => {
  const terms = [6, 18, 24, 60];
  const metadata = { gpu_model: 'B300', regions: [], providers: [], billing_types: [{ code: 'reserved', contract_months: terms }], ranges: { gpu_count: null, price: null, memory_gb: null } };
  assert.deepEqual(normalizePriceResponse('filters', metadata).billing_types[0].contract_months, terms);
  for (const months of terms) {
    const row = { date: '2026-11-09', billing_type: 'reserved', contract_months: months, min_price: 1, median_price: 2, max_price: 3, provider_count: 1, offering_count: 1 };
    assert.equal(normalizePriceResponse('history', { unit: 'USD/GPU-hour', rows: [row] }).rows[0].reservation_months, months);
    let requested;
    const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => { requested = new URL(url); return json({ unit: 'USD/GPU-hour', providers: [] }); } });
    await api('providers', providerPriceQuery('B300', { contractMonths: String(months), contractOptions: terms }, 'reserved'));
    assert.equal(requested.searchParams.get('contract_months'), String(months));
  }
  for (const months of [0, -1, 1.5, '12']) assert.throws(() => normalizePriceResponse('filters', { ...metadata, billing_types: [{ code: 'reserved', contract_months: [months] }] }));
});
