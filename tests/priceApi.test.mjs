// # 2026-11-09 | 서버 없이 응답 계약과 실패·취소 경계 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { providerCounts } from '../src/utils/providerCounts.js';

// 기존 데모 JSON도 사용하는 브라우저 모듈을 Node에서 동일하게 로드
const compiled = await build({ entryPoints: ['src/services/priceApi.js'], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' });
const { createPriceApi, normalizePriceResponse, priceFilterQuery, providerPriceQuery } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const summary = { min_price: 1, median_price: 2, max_price: 3, unit: 'USD/GPU-hour' };
const json = value => ({ ok: true, status: 200, json: async () => ({ success: true, data: value }) });

test('재고 숨김은 서버가 제외한 상품 개수와 변경된 회사 시작가를 함께 보존', async () => {
  const row = (id, amount, availability) => ({ id, name: null, gpu_count: 1, billing_type: 'reserved',
    normalized_price_usd_per_gpu_hour: amount, node_price_usd_per_hour: amount, availability });
  const unknown = row('unknown-cheap', 4.32, 'unknown');
  const known = row('known-price', 4.49, 'waitlist');
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => {
    const hidden = new URL(url).searchParams.get('include_unknown_stock') === 'false';
    return json({ unit: 'USD/GPU-hour', providers: [{ id: 'one', name: '회사', availability: 'waitlist',
      prices: { reserved: hidden ? 4.49 : 4.32 }, configurations: hidden ? [known] : [unknown, known] }] });
  } });
  const full = await api('providers', providerPriceQuery('B300', {}, 'all', false));
  const filtered = await api('providers', providerPriceQuery('B300', {}, 'all', true));
  assert.deepEqual(providerCounts(full), { providers: 1, configurations: 2 });
  assert.deepEqual(providerCounts(filtered), { providers: 1, configurations: 1 });
  assert.equal(full[0].prices.reserved, 4.32);
  assert.equal(filtered[0].prices.reserved, 4.49);
  assert.deepEqual(filtered[0].configurations.map(row => row.id), ['known-price']);
});

test('데모 재고 숨김도 미확인 구성을 제외하고 전체 조회를 훼손하지 않음', async () => {
  const api = createPriceApi({ mode: 'demo' });
  const query = { gpu_model: 'B300', billing_type: 'all', include_unknown_stock: true };
  const full = await api('providers', query);
  const filtered = await api('providers', { ...query, include_unknown_stock: false });
  assert.ok(filtered.length > 0 && filtered.length < full.length);
  assert.ok(filtered.every(provider => provider.configurations.every(row => row.availability !== 'unknown')));
  assert.ok(providerCounts(filtered).configurations < providerCounts(full).configurations);
  assert.deepEqual(await api('providers', query), full);
});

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
test('추이 각 행의 과거 사업자 목록을 응답 순서와 식별자 그대로 보존', () => {
  const providers=[{id:'retired-provider',name:'A Cloud'},{id:'active-provider',name:'B Cloud'}];
  const row={date:'2026-11-02',billing_type:'on_demand',contract_months:null,min_price:1,median_price:2,max_price:3,provider_count:2,offering_count:3,providers};
  const result=normalizePriceResponse('history',{unit:'USD/GPU-hour',rows:[row]});
  assert.deepEqual(result.rows[0].providers,providers);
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

// # 2026-11-13 | PRICE-001 전체 기간 URL과 반올림 전 서버 값 유지 검증
 test('001 전체 약정기간은 URL에서 생략하고 정밀 가격은 계산용으로 유지', async () => {
  const { selectedReservedTerm } = await import('../src/utils/contractTerms.js');
  let requested;
  const raw = { min_price: 1.23456, median_price: 2.34567, max_price: 3.45678, unit: 'USD/GPU-hour' };
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => { requested = new URL(url); return json(raw); } });
  const result = await api('summary', { ...priceFilterQuery('B300', { ranges: { gpu_count: { min: 1, max: 256 }, price: { min: 0, max: 100 }, memory_gb: null }, gpuCount: [1, 256], price: [0, 100] }), billing_type: 'reserved', contract_months: selectedReservedTerm([12, 36], 'all', true) });
  for (const key of ['contract_months', 'gpu_count_min', 'gpu_count_max', 'price_min', 'price_max']) assert.equal(requested.searchParams.has(key), false);
  assert.equal(result.min, raw.min_price);
  assert.equal(result.median, raw.median_price);
  assert.equal(result.max, raw.max_price);
});

// # 2026-11-13 | PRICE-003 nullable 필드·동명 상품 ID·약정기간·재고 계약 회귀 검증
 test('003 같은 이름의 다른 ID를 유지하고 미공개·0원·없는 계약 키를 구분', () => {
  const config = { id: 'one', name: null, gpu_count: 8, memory_gb_per_gpu: 80, vcpu: null, ram_gb: null, billing_type: 'reserved', contract_months: null, availability: 'unknown', normalized_price_usd_per_gpu_hour: null, node_price_usd_per_hour: null };
  const provider = { id: 'p', name: 'Provider', logo_url: null, source_url: 'https://collector.example/prices', fetched_at: '2026-11-12T00:00:00Z', availability: 'unknown', prices: { reserved: null, spot: 0 }, configurations: [config, { ...config, id: 'two', contract_months: 18 }] };
  const [result] = normalizePriceResponse('providers', { unit: 'USD/GPU-hour', providers: [provider] });
  assert.deepEqual(result.configurations.map(row => row.id), ['one', 'two']);
  assert.equal(result.configurations[0].name, null);
  assert.equal(result.configurations[0].normalized_price_usd_per_gpu_hour, null);
  assert.equal(result.configurations[0].gpu_count, 8);
  assert.equal(result.configurations[0].memory_gb_per_gpu, 80);
  assert.equal(result.prices.reserved, null);
  assert.equal(result.prices.spot, 0);
  assert.equal(Object.hasOwn(result.prices, 'on_demand'), false);
  assert.equal(result.logo, null);
  assert.equal(result.sourceUrl, provider.source_url);
  for (const value of [0, -1, 1.5, '12']) assert.throws(() => normalizePriceResponse('providers', { unit: 'USD/GPU-hour', providers: [{ ...provider, configurations: [{ ...config, contract_months: value }] }] }));
  assert.throws(() => normalizePriceResponse('providers', { unit: 'USD/GPU-hour', providers: [{ ...provider, configurations: [{ ...config, availability: 'invalid' }] }] }));
});
 test('003 모든 계약 탭에서 기본 범위와 전체 약정 조건을 보내지 않음', async () => {
  const filters = { contractOptions: [6, 18], contractMonths: 'all', ranges: { gpu_count: { min: 1, max: 256 }, price: { min: 0, max: 100 }, memory_gb: null }, gpuCount: [1, 256], price: [0, 100] };
  for (const tab of ['all', 'on_demand', 'spot', 'reserved', 'custom']) {
    let url;
    const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async value => { url = new URL(value); return json({ unit: 'USD/GPU-hour', providers: [] }); } });
    assert.deepEqual(await api('providers', providerPriceQuery('B300', filters, tab)), []);
    assert.equal(url.searchParams.get('billing_type'), tab);
    assert.equal(url.searchParams.get('include_unknown_stock'), 'true');
    for (const key of ['contract_months', 'price_min', 'price_max', 'gpu_count_min', 'gpu_count_max']) assert.equal(url.searchParams.has(key), false);
  }
});

// # 2026-11-13 | PRICE-004 실제 URL·404·null 사양·단위 분리 경계 검증
 test('004 미공개 상품도 사양을 유지하고 003 전용 필드를 만들어내지 않음', async () => {
  let url;
  const payload = { ...offering, id: 'no-price', name: null, memory_gb_per_gpu: null, vcpu: 0, ram_gb: null, billing_type: 'reserved', contract_months: 18, normalized_price_usd_per_gpu_hour: null, node_price_usd_per_hour: null, availability: 'unknown' };
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async value => { url = new URL(value); return json(payload); } });
  const result = await api('offering', { offering_id: payload.id, gpu_model: 'H100', region: 'US', gpu_count_min: 8 });
  assert.equal(url.pathname, '/api/v1/prices/offerings/no-price');
  assert.equal(url.search, '');
  assert.equal(result.name, null);
  assert.equal(result.memory_gb_per_gpu, null);
  assert.equal(result.vcpu, 0);
  assert.equal(result.contract_months, 18);
  assert.equal(result.normalized_price_usd_per_gpu_hour, null);
  assert.equal(result.node_price_usd_per_hour, null);
  for (const field of ['gpu_count', 'provider', 'region', 'source_url', 'verification', 'checks']) assert.equal(Object.hasOwn(result, field), false);
});
 test('004 없는 상품의 404 상태·오류 코드·빈 details를 보존', async () => {
  const api = createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({ success: false, data: null, error: { code: 'RESOURCE_NOT_FOUND', message: '요청한 데이터를 찾을 수 없습니다.', details: [] } }) }) });
  await assert.rejects(api('offering', { offering_id: 'missing' }), error => error.status === 404 && error.code === 'RESOURCE_NOT_FOUND' && error.details.length === 0);
});

// # 2026-11-13 | PRICE-006 쿼리 없음, PRICE-007 nullable·하락·0원 경계와 실제 URL 확인
 test('006 공통 조회 조건이 넘어와도 모델 목록 URL에 파라미터를 붙이지 않음', async () => {
  let url;
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async value => { url = new URL(value); return json([]); } });
  await api('models', { gpu_model: 'B300', region: 'US' });
  assert.equal(url.pathname, '/api/v1/prices/models');
  assert.equal(url.search, '');
});
const changeRow = { changed_at: '2026-11-03T03:40:00Z', offering_id: 'offering-7', offering_name: null, provider: { id: 'lambda', name: 'Lambda' }, billing_type: 'reserved', contract_months: 18, previous_price: 5.29, current_price: 4.99, change_amount: -.3, change_pct: -5.7 };
 test('007 하락·미확인 상품명·이전 0원 변동률 null을 원본 그대로 보존', () => {
  const zero = { ...changeRow, offering_id: 'zero', changed_at: '2026-11-04T00:00:00Z', previous_price: 0, current_price: 2, change_amount: 2, change_pct: null };
  const data = normalizePriceResponse('changes', { unit: 'USD/GPU-hour', changes: [changeRow, zero] });
  assert.deepEqual(data.changes, [zero, changeRow]);
  assert.equal(data.changes[0].change_pct, null);
  assert.equal(data.changes[1].offering_name, null);
  assert.equal(data.changes[1].change_pct, -5.7);
  assert.deepEqual(normalizePriceResponse('changes', { unit: 'USD/GPU-hour', changes: [] }).changes, []);
  for (const patch of [{ previous_price: '5.29' }, { changed_at: 'invalid' }, { contract_months: -1 }, { change_amount: '-0.3' }]) assert.throws(() => normalizePriceResponse('changes', { unit: 'USD/GPU-hour', changes: [{ ...changeRow, ...patch }] }));
  // 2026-12-07 | 달러 칸이 빈 관측(원화 원본)은 달러 응답에도 null 금액으로 온다(BE dev 가격 계약 3장).
  assert.equal(normalizePriceResponse('changes', { unit: 'USD/GPU-hour', changes: [{ ...changeRow, current_price: null, change_amount: null }] }).changes[0].current_price, null);
});
 test('007 필터·기간·한도를 서버에 전달하고 HTTP 오류를 빈 이력으로 숨기지 않음', async () => {
  let url;
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async value => { url = new URL(value); return json({ unit: 'USD/GPU-hour', changes: [changeRow] }); } });
  await api('changes', { ...priceFilterQuery('H100', { region: 'US', provider: 'lambda' }), billing_type: 'all', contract_months: null, period_months: 3, min_change_pct: 0, limit: 50 });
  assert.equal(url.pathname, '/api/v1/prices/changes');
  assert.equal(url.searchParams.get('region'), 'US');
  assert.equal(url.searchParams.get('period_months'), '3');
  assert.equal(url.searchParams.get('limit'), '50');
  assert.equal(url.searchParams.has('contract_months'), false);
  const broken = createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({ success: false, data: null, error: { code: 'INTERNAL_ERROR', message: '서버 오류', details: [] } }) }) });
  await assert.rejects(broken('changes', { gpu_model: 'H100' }), error => error.status === 500);
});

// # 2026-11-13 | OPS-002는 /prices 아래가 아니며 로컬 프록시 prefix는 그대로 유지
 test('OPS-002 서버·개발 프록시 경로와 days/source_id 전달', async () => {
  for (const baseUrl of ['https://example.com/api/v1/prices/', '/price-api/api/v1/prices']) {
    let requested;
    const api = createPriceApi({ mode: 'api', baseUrl, fetchImpl: async url => { requested = new URL(url, 'https://frontend.example'); return json({ last_success_at: null, last_run_at: null, last_run_status: null, daily: [], sources: [] }); } });
    await api('collectionStatus', { days: 14, source_id: 'getdeploying' });
    assert.equal(requested.pathname, baseUrl.startsWith('/') ? '/price-api/api/v1/ops/collection-status' : '/api/v1/ops/collection-status');
    assert.equal(requested.searchParams.get('days'), '14');
    assert.equal(requested.searchParams.get('source_id'), 'getdeploying');
  }
});

// # 2026-11-16 | PRICE-002 offering_id 계약. 일반 시장 응답을 상품 곡선으로 오인하지 않음
const offeringHistory = { unit: 'USD/GPU-hour', snapshot_date: '2026-11-12', rows: [{ date: '2026-11-09', billing_type: 'spot', contract_months: null, min_price: 4.08, median_price: 4.08, max_price: 4.08, provider_count: 1, offering_count: 1 }] };
test('상품 주간 추이는 ID를 URL 인코딩하고 snapshot_date·단가를 재환산 없이 사용', async () => {
  let requested;
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices', fetchImpl: async url => { requested = new URL(url); return json(offeringHistory); } });
  const result = await api('history', { gpu_model: 'B300', billing_type: 'all', period_months: 3, interval: 'weekly', statistic: 'median', offering_id: 'product/a+b &8' });
  assert.equal(requested.pathname, '/api/v1/prices/history');
  assert.equal(requested.searchParams.get('offering_id'), 'product/a+b &8');
  assert.equal(requested.searchParams.has('limit'), false);
  assert.equal(requested.searchParams.has('min_change_pct'), false);
  assert.equal(result.snapshotDate, '2026-11-12'); assert.equal(result.rows[0].median_price, 4.08);
});
test('상품 history의 빈 결과는 정상이며 시장 집계 응답·잘못된 ID는 거부', async () => {
  const empty = createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async () => json({ ...offeringHistory, snapshot_date: null, rows: [] }) });
  assert.deepEqual(await empty('history', { offering_id: 'empty' }), { rows: [], snapshotDate: null });
  for (const patch of [{ provider_count: 2 }, { offering_count: 2 }, { max_price: 5 }]) {
    const api = createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async () => json({ ...offeringHistory, rows: [{ ...offeringHistory.rows[0], ...patch }] }) });
    await assert.rejects(api('history', { offering_id: 'one' }), /형식/);
  }
  await assert.rejects(empty('history', { offering_id: ' ' }), /상품 ID/);
});
test('상품 history의 400·404는 status·code·details를 보존하고 데모로 대체하지 않음', async () => {
  for (const status of [400, 404]) {
    const details = status === 400 ? [{ field: 'offering_id', reason: 'gpu_model과 같은 모델의 상품이어야 합니다.' }] : [];
    const code = status === 400 ? 'INVALID_INPUT' : 'RESOURCE_NOT_FOUND';
    const api = createPriceApi({ mode: 'api', baseUrl: '/api/v1/prices', fetchImpl: async () => ({ ok: false, status, json: async () => ({ success: false, data: null, error: { code, message: '오류', details } }) }) });
    await assert.rejects(api('history', { offering_id: 'one' }), error => error.status === status && error.code === code && JSON.stringify(error.details) === JSON.stringify(details));
  }
});
test('데모는 상품별 누적 이력이 없으므로 시장 선을 복제하지 않고 빈 이력 반환', async () => {
  const api = createPriceApi({ mode: 'demo' });
  const market = await api('history', { gpu_model: 'B300' });
  assert.ok(market.rows.length > 0);
  assert.deepEqual(await api('history', { gpu_model: 'B300', offering_id: 'one' }), { rows: [], snapshotDate: null });
});

// # 2026-11-16 | PRICE-004의 출처 목록 상태와 마지막 확인 시각. 누락은 미확인으로 유지
 test('004 listed/delisted/null과 UTC fetched_at을 보존, 구버전 필드 생략도 미확인', () => {
  for (const listing_status of ['listed', 'delisted', null]) {
    const data = normalizePriceResponse('offering', { ...offering, listing_status, fetched_at: '2026-11-12T23:30:00Z' });
    assert.equal(data.listing_status, listing_status); assert.equal(data.fetched_at, '2026-11-12T23:30:00Z');
  }
  const legacy = normalizePriceResponse('offering', offering);
  assert.equal(legacy.listing_status, null); assert.equal(legacy.fetched_at, null);
  for (const fields of [{ listing_status: 'sold_out' }, { listing_status: false }, { fetched_at: 'not-a-date' }, { fetched_at: 123 }, { fetched_at: '2026-11-12T23:30:00+09:00' }]) {
    assert.throws(() => normalizePriceResponse('offering', { ...offering, ...fields }));
  }
});
test('요약의 p25·p75와 null을 보존하고 이전 요약에서 추정하지 않는다', () => {
  const actual = normalizePriceResponse('summary', { ...summary, p25_price: 1.5, p75_price: 2.5 });
  assert.equal(actual.p25, 1.5); assert.equal(actual.p75, 2.5);
  assert.equal(normalizePriceResponse('summary', summary).p25, null);
  assert.equal(normalizePriceResponse('summary', { ...summary, p25_price: null, p75_price: null }).p75, null);
  assert.throws(() => normalizePriceResponse('summary', { ...summary, p25_price: '1.5' }));
  assert.throws(() => normalizePriceResponse('summary', { ...summary, p75_price: 1.5 }));
});

test('KRW summary preserves currency, collection date, counts and previous observation', () => {
  const result = normalizePriceResponse('summary', { ...summary, currency:'KRW',unit:'KRW/GPU-hour',min_price:1333.7,median_price:2667.4,max_price:4001.1,
    snapshot_date:'2026-12-02',sample_count:3,provider_count:2,previous:{snapshot_date:'2026-12-01',min_price:1200,median_price:2500,max_price:3900,sample_count:3} });
  assert.equal(result.currency,'KRW');assert.equal(result.median,2667.4);assert.equal(result.previous.median_price,2500);assert.equal(result.sample_count,3);
  assert.throws(() => normalizePriceResponse('summary', { ...summary,currency:'KRW' }));
});
test('KRW product values remain distinct from USD and missing stored KRW never falls back to USD', () => {
  const config = {id:'one',name:null,gpu_count:8,billing_type:'spot',contract_months:null,normalized_price_usd_per_gpu_hour:2.5,node_price_usd_per_hour:20,
    normalized_price_per_gpu_hour:null,node_price_per_hour:null,availability:'unknown'};
  const result = normalizePriceResponse('providers', {currency:'KRW',unit:'KRW/GPU-hour',providers:[{id:'p',name:'P',prices:{spot:null},configurations:[config]}]});
  assert.equal(result[0].configurations[0].normalized_price_per_gpu_hour,null);assert.equal(result[0].configurations[0].normalized_price_usd_per_gpu_hour,2.5);
  assert.equal(result[0].currency,'KRW');
  assert.throws(() => normalizePriceResponse('providers', {currency:'KRW',unit:'KRW/GPU-hour',providers:[{id:'p',name:'P',prices:{spot:2.5},configurations:[{...config,normalized_price_per_gpu_hour:'3334'}]}]}));
});
test('KRW changes allow missing conversion amounts while preserving original-currency change_pct', () => {
  const row={changed_at:'2026-12-02T00:00:00Z',offering_id:'o',offering_name:null,provider:{id:'p',name:'P'},billing_type:'spot',contract_months:null,
    previous_price:null,current_price:3334.25,change_amount:null,change_pct:-10};
  assert.equal(normalizePriceResponse('changes',{currency:'KRW',unit:'KRW/GPU-hour',changes:[row]}).changes[0].change_pct,-10);
  assert.deepEqual(normalizePriceResponse('history',{currency:'KRW',unit:'KRW/GPU-hour',snapshot_date:null,rows:[]}).rows,[]);
});
test('KRW price filters round minimum down and maximum up', () => {
  const result=priceFilterQuery('B300',{currency:'KRW',price:[3334.25,8002.8],ranges:{price:{min:0,max:10000},gpu_count:null,memory_gb:null}});
  assert.equal(result.price_min,3334);assert.equal(result.price_max,8003);
});
test('publication API forwards only model and currency, sanitizes source and keeps unknown dates', async () => {
  let called;
  const api=createPriceApi({mode:'api',baseUrl:'https://example.com/api/v1/prices',fetchImpl:async url=>{called=new URL(url);return json({gpu_model:'VR200 NVL72',currency:'KRW',tracked_provider_count:1,published_provider_count:1,providers:[{id:'p',name:'P',status:'published',first_price:null,first_published_at:null,last_checked_at:null,source_url:'javascript:bad'}]});}});
  const result=await api('publicationStatus',{gpu_model:'VR200 NVL72',currency:'KRW',region:'all',price_min:1});
  assert.deepEqual([...called.searchParams.keys()],['gpu_model','currency']);assert.equal(result.providers[0].source_url,null);
});
test('demo KRW does not manufacture an exchange rate or price history', async () => {
  const api=createPriceApi({mode:'demo'});
  assert.equal((await api('summary',{gpu_model:'B300',currency:'KRW',billing_type:'on_demand'})).median,null);
  assert.deepEqual((await api('history',{gpu_model:'B300',currency:'KRW'})).rows,[]);
  assert.equal((await api('filters',{gpu_model:'B300',currency:'KRW'})).ranges.price,null);
  assert.ok((await api('providers',{gpu_model:'B300',currency:'KRW'})).every(p=>p.configurations.every(c=>c.normalized_price_per_gpu_hour===null)));
});
test('a server returning USD to a KRW request is rejected instead of relabeled',async()=>{
 const api=createPriceApi({mode:'api',baseUrl:'https://example.com/prices',fetchImpl:async()=>json(summary)});
 await assert.rejects(api('summary',{gpu_model:'B300',currency:'KRW'}),/요청한 통화/);
});

test('summary 요청에 한국 시간대를 전달하고 providers 요청에는 추가하지 않는다', async () => {
  const requests = [];
  const api = createPriceApi({ mode: 'api', baseUrl: 'https://example.com/api/v1/prices/', fetchImpl: async url => {
    requests.push(new URL(url));
    return json(requests.at(-1).pathname.endsWith('/summary') ? summary : []);
  }});
  await api('summary', { gpu_model: 'B300', billing_type: 'on_demand', tz: 'Asia/Seoul' });
  await api('providers', { gpu_model: 'B300', billing_type: 'all' });
  assert.equal(requests[0].searchParams.get('tz'), 'Asia/Seoul');
  assert.equal(requests[1].searchParams.has('tz'), false);
});
