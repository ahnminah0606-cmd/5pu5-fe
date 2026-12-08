import test from 'node:test';
import assert from 'node:assert/strict';
import { createCostApi, validateCostResult } from '../src/services/costApi.js';
import { costCalculateRequest, costSaveRequest } from '../src/utils/costRequest.js';
import { createCostDraft } from '../src/utils/costDraft.js';
const draft = { ...createCostDraft(), model: 'B300', gpuCount: '24', purchasePrice: '40000000', lifetimeMonths: '48', availability: '98', utilization: '70', margin: '30', exchangeRate: '1440', billingHours: '744', network: '0', labor: '500' };
const result = { monthly_opex_krw: 500, monthly_depreciation_krw: 20000000, monthly_total_cost_krw: 20000500, paid_gpu_hours: 12249.216, cost_per_gpu_hour_krw: 1632.8, recommended_price_krw: 2332.6, recommended_price_usd: 1.62, applied_target_margin_rate: .3, market: null, strategies: [{ strategy: 'balanced', price_krw: 2332.6, price_usd: 1.62 }] };
const response = data => new Response(JSON.stringify({ success: true, data }), { headers: { 'Content-Type': 'application/json' } });
test('실제 DTO 필드로 계산 요청을 만들고 비율·추가 운영비·0원·월 시간을 보존한다', () => {
  const parsed = costCalculateRequest(draft);
  assert.equal(parsed.valid, true);
  assert.deepEqual(parsed.input, { gpu_model: 'B300', gpu_count: 24, unit_price_krw: 40000000, useful_life_months: 48, availability_rate: .98, paid_utilization_rate: .7, target_margin_rate: .3, billing_hours: 744, fx_krw_per_usd: 1440, monthly_opex: { network_krw: 0, labor_krw: 500 } });
  assert.equal(costCalculateRequest({ ...draft, network: '', labor: '' }).input, null);
  for (const [key, value] of [['purchasePrice', '0'], ['availability', '0'], ['utilization', '0'], ['margin', '100'], ['exchangeRate', '0'], ['network', '1.001']]) assert.equal(costCalculateRequest({ ...draft, [key]: value }).valid, false);
});
test('저장은 같은 계산 입력·엑셀 원본을 유지하고 custom에서만 직접 가격을 보낸다', () => {
  const input = costCalculateRequest(draft).input;
  const bill = { billing_hours: 720, network_krw: 100 };
  const saved = costSaveRequest(input, { label: '  B300 기록  ', strategy: 'balanced', customPrice: '9999', bill });
  assert.equal(saved.label, 'B300 기록'); assert.equal(saved.bill, bill);
  assert.equal(saved.monthly_opex.network_krw, 0); assert.equal(saved.bill.network_krw, 100);
  assert.equal(saved.billing_hours, 744); assert.equal(saved.bill.billing_hours, 720);
  assert.equal('selected_price_krw' in saved, false);
  assert.equal('bill' in costSaveRequest(input), false);
  assert.equal(costSaveRequest(input, { strategy: 'custom', customPrice: '9800.25' }).selected_price_krw, 9800.25);
  for (const value of ['', '0', '-1', '3.001']) assert.throws(() => costSaveRequest(input, { strategy: 'custom', customPrice: value }));
});
test('로그인 외 모든 원가 요청에 Bearer를 넣고 목록·상세·삭제 경로를 분리한다', async () => {
  const calls = [];
  const api = createCostApi({ baseUrl: 'http://local/api/v1', getAccessToken: () => 'test-token', fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/cost/calculate')) return response(result);
    if (options.method === 'POST') return response({ result });
    return response(url.includes('page=') ? { items: [], has_next: false } : options.method === 'DELETE' ? null : { result });
  } });
  const input = costCalculateRequest(draft).input;
  await api.calculate(input); await api.save(costSaveRequest(input)); await api.list(1); await api.detail(12); await api.remove(12);
  assert.deepEqual(calls.map(call => [call.options.method, call.url.replace('http://local/api/v1', '')]), [['POST', '/cost/calculate'], ['POST', '/me/cost-calculations'], ['GET', '/me/cost-calculations?page=1&size=20'], ['GET', '/me/cost-calculations/12'], ['DELETE', '/me/cost-calculations/12']]);
  for (const call of calls) { assert.equal(call.options.headers.Authorization, 'Bearer test-token'); assert.equal(call.options.credentials, 'omit'); }
  assert.deepEqual(JSON.parse(calls[0].options.body), input);
});
test('토큰 없음·401·이전 세션의 늦은 401을 처리하며 POST를 자동 재시도하지 않는다', async () => {
  let count = 0, expired = 0, token = 'old';
  const api = createCostApi({ getAccessToken: () => token, onUnauthorized: () => expired++, fetchImpl: async () => { count++; return new Response('', { status: 401 }); } });
  token = null; await assert.rejects(api.calculate({}), err => err.status === 401); assert.equal(count, 0);
  token = 'old'; await assert.rejects(api.calculate({}), err => err.status === 401); assert.equal(count, 1); assert.equal(expired, 1);
  const stale = createCostApi({ getAccessToken: () => token, onUnauthorized: () => expired++, fetchImpl: async () => { token = 'new'; return new Response('', { status: 401 }); } });
  token = 'old'; await assert.rejects(stale.calculate({})); assert.equal(expired, 1);
});
test('로그인은 인증 헤더 없이 전송하고 잘못된 계산 응답·검증 오류·중단은 성공으로 표시하지 않는다', async () => {
  const api = createCostApi({ getAccessToken: () => 'token', fetchImpl: async (_url, options) => { assert.equal('Authorization' in options.headers, false); return response({ access_token: 'token' }); } });
  await api.login('qa@example.invalid', 'synthetic-password');
  assert.throws(() => validateCostResult({ ...result, cost_per_gpu_hour_krw: null }));
  const invalid = createCostApi({ getAccessToken: () => 'token', fetchImpl: async () => new Response(JSON.stringify({ success: false, error: { message: '입력 확인', details: [{ field: 'billing_hours', reason: '744 이하' }] } }), { status: 400 }) });
  await assert.rejects(invalid.calculate({}), err => err.status === 400 && err.details[0].field === 'billing_hours');
  const abort = new AbortController(); abort.abort();
  const aborted = createCostApi({ getAccessToken: () => 'token', fetchImpl: async (_url, options) => { options.signal.throwIfAborted(); } });
  await assert.rejects(aborted.calculate({}, abort.signal), err => err.name === 'AbortError');
});
test('퍼센트 소수 네 자리는 API 비율 소수 여섯 자리로 보내 부동소수점 꼬리를 없앤다', () => {
  const input = costCalculateRequest({ ...draft, availability: '98.1234', margin: '99.9999' }).input;
  assert.equal(JSON.stringify(input.availability_rate), '0.981234');
  assert.equal(JSON.stringify(input.target_margin_rate), '0.999999');
  assert.equal(costCalculateRequest({ ...draft, availability: '98.12345' }).valid, false);
});

test('PATCH는 해당 기록 경로에 변경 필드만 보내고 서버 전략·가격·warnings를 돌려준다', async()=>{
 const calls=[];
 const record={calculation_id:12,label:'기록',selected_strategy:'custom',selected_price_krw:15000,result:{...result,warnings:[{code:'CHECK',field:null,message:'확인'}]}};
 const api=createCostApi({getAccessToken:()=> 'token',fetchImpl:async(url,options)=>{calls.push({url,options});return response(record);}});
 const actual=await api.patch(12,{selected_strategy:'custom',selected_price_krw:15000});
 assert.equal(calls[0].url,'/api/v1/me/cost-calculations/12');assert.equal(calls[0].options.method,'PATCH');
 assert.deepEqual(JSON.parse(calls[0].options.body),{selected_strategy:'custom',selected_price_krw:15000});
 assert.equal(calls[0].options.headers.Authorization,'Bearer token');assert.deepEqual(actual,record);
 await assert.rejects(api.patch('../bad',{label:'x'}));assert.equal(calls.length,1);
});

test('계산·저장·기록 상세의 code/field/message 경고를 보존하고 이전 응답은 빈 목록으로 읽는다', async () => {
  const warnings = [
    { code: 'MONTHLY_OPEX_NOT_ENTERED', field: 'monthly_opex.labor_krw', message: '운영인건비를 확인해 주세요.' },
    { code: 'TARGET_MARGIN_CAPPED', field: 'target_margin_rate', message: '90%까지 반영했어요.' },
    { code: 'MARKET_DATA_UNAVAILABLE', field: null, message: '표본이 없어요.' },
    { code: 'RECOMMENDED_PRICE_BELOW_MARKET_MIN', field: null, message: '최저가보다 낮아요.' },
    { code: 'RECOMMENDED_PRICE_ABOVE_MARKET_MAX', field: null, message: '최고가보다 높아요.' },
    { code: 'FUTURE_CODE', field: null, message: '새 확인 사항' },
  ];
  const original = { ...result, warnings };
  const api = createCostApi({ getAccessToken: () => 'token', fetchImpl: async url => response(url.endsWith('/calculate') ? original : { result: original, bill: { warnings: ['엑셀 읽기 안내'] } }) });
  for (const actual of [await api.calculate({}), (await api.save({})).result, (await api.detail(1)).result]) {
    assert.deepEqual(actual.warnings, warnings); assert.equal(actual.recommended_price_krw, result.recommended_price_krw);
  }
  assert.deepEqual(validateCostResult(result).warnings, []);
  assert.deepEqual(validateCostResult({ ...result, warnings: [] }).warnings, []);
  assert.deepEqual((await api.detail(1)).bill.warnings, ['엑셀 읽기 안내']);
  for (const invalid of [null, {}, ['문장만'], [{ code: '', field: null, message: 'x' }], [{ code: 'X', field: 3, message: 'x' }], [{ code: 'X', field: null, message: null }]]) assert.throws(() => validateCostResult({ ...result, warnings: invalid }));
});

test('401 뒤 새 토큰을 받으면 같은 요청을 한 번만 다시 보내고, 또 401이면 로그인 만료로 끝낸다', async () => {
  let token = 'old', renewed = 0, expired = null; const seen = [];
  const renewAccessToken = async stale => { renewed++; assert.equal(stale, 'old'); token = 'new'; return 'new'; };
  const ok = createCostApi({ getAccessToken: () => token, renewAccessToken, fetchImpl: async (url, init) => { seen.push([init.headers.Authorization, init.body]);
    return init.headers.Authorization === 'Bearer new' ? response(result) : new Response('', { status: 401 }); } });
  assert.equal((await ok.calculate({ gpu_count: 1 })).recommended_price_krw, 2332.6);
  assert.deepEqual(seen, [['Bearer old', '{"gpu_count":1}'], ['Bearer new', '{"gpu_count":1}']]); assert.equal(renewed, 1);
  token = 'old'; seen.length = 0;
  const denied = createCostApi({ getAccessToken: () => token, onUnauthorized: value => { expired = value; }, renewAccessToken, fetchImpl: async init => { seen.push(init); return new Response('', { status: 401 }); } });
  await assert.rejects(denied.list(), err => err.status === 401); assert.equal(seen.length, 2); assert.equal(expired, 'new');
});
