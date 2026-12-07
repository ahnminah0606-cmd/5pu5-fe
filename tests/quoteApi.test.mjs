// 2026-12-04 | 견적 API: 토큰, 경로, 오류 코드 전달을 서버 없이 확인한다.
// 2026-12-07 | BE PR #118의 API 5개(QUOTE-001~005) 기준으로 다시 썼다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuoteApi, QuoteApiError } from '../src/services/quoteApi.js';

const detail = { quote_id: 7, title: 'A사 견적', status: 'draft', next_statuses: ['sent'], lines: [], totals: { gpu_count: 0, monthly_krw: 0, total_krw: 0, cost_krw: 0, margin_rate: null } };
const reply = (data, { status = 200 } = {}) => new Response(JSON.stringify(status < 400 ? { success: true, data } : { success: false, error: data }), { status, headers: { 'Content-Type': 'application/json' } });
function recorder(handler) {
  const calls = [];
  const api = createQuoteApi({ baseUrl: 'http://local/api/v1/', getAccessToken: () => 'test-token', fetchImpl: async (url, options) => { calls.push({ url, ...options }); return handler(url, options); } });
  return { api, calls };
}

test('API 5개의 경로와 메서드, 본문을 계약대로 보내고 요청 키는 붙이지 않는다', async () => {
  const { api, calls } = recorder((url, options) => options.method === 'DELETE' ? reply(null)
    : url.includes('?') ? reply({ items: [], has_next: false }) : reply(detail, { status: options.method === 'POST' ? 201 : 200 }));
  assert.equal((await api.createQuote({ lines: [] })).quote_id, 7);
  await api.listQuotes({ page: 2, size: 50 });
  await api.getQuote(7);
  await api.updateQuote(7, { title: null, status: 'sent' });
  assert.equal(await api.deleteQuote(7), null);
  assert.deepEqual(calls.map(call => [call.method, new URL(call.url).pathname + new URL(call.url).search]), [
    ['POST', '/api/v1/me/quotes'], ['GET', '/api/v1/me/quotes?page=2&size=50'], ['GET', '/api/v1/me/quotes/7'], ['PATCH', '/api/v1/me/quotes/7'], ['DELETE', '/api/v1/me/quotes/7']]);
  assert.ok(calls.every(call => call.headers.Authorization === 'Bearer test-token' && !('Idempotency-Key' in call.headers)));
  assert.equal(calls[3].body, '{"title":null,"status":"sent"}');
  assert.equal(calls[3].headers['Content-Type'], 'application/json');
  assert.equal('Content-Type' in calls[1].headers, false);
});

test('오류 코드와 칸 오류를 그대로 넘기고 5xx는 일반 문구로 바꾼다', async () => {
  const { api } = recorder((url, options) => options.method === 'PATCH' ? reply({ code: 'INVALID_STATUS_TRANSITION', message: '바꿀 수 없는 상태입니다.', details: [{ field: 'valid_until', reason: '유효기간이 지났습니다.' }] }, { status: 409 })
    : options.method === 'POST' ? reply({ code: 'INVALID_INPUT', message: '입력값을 확인해 주세요.', details: [{ field: 'lines[0].months', reason: '1에서 120 사이여야 합니다.' }] }, { status: 400 })
      : reply({ code: 'INTERNAL', message: 'stack' }, { status: 500 }));
  await assert.rejects(api.updateQuote(1, { status: 'sent' }), error => error instanceof QuoteApiError && error.status === 409 && error.code === 'INVALID_STATUS_TRANSITION' && error.details[0].field === 'valid_until');
  await assert.rejects(api.createQuote({ lines: [{}] }), error => error.code === 'INVALID_INPUT' && error.details[0].field === 'lines[0].months');
  await assert.rejects(api.getQuote(1), error => error.status === 500 && !error.message.includes('stack'));
});

test('401이면 지금 토큰을 넘겨 로그아웃시키고, 토큰이 없으면 요청하지 않는다', async () => {
  let expired = null, called = 0;
  const api = createQuoteApi({ baseUrl: '/api/v1', getAccessToken: () => 'old', onUnauthorized: token => { expired = token; }, fetchImpl: async () => { called += 1; return new Response('{}', { status: 401 }); } });
  await assert.rejects(api.listQuotes(), error => error.status === 401);
  assert.equal(expired, 'old');
  const none = createQuoteApi({ getAccessToken: () => null, fetchImpl: async () => { called += 1; return reply({}); } });
  await assert.rejects(none.getQuote(1), error => error.code === 'UNAUTHORIZED');
  assert.equal(called, 1);
});

test('번호가 아닌 ID는 보내기 전에 막고, 응답 모양이 다르면 실패로 본다', async () => {
  const { api, calls } = recorder(url => url.includes('?') ? reply({ items: null }) : reply({ quote_id: 1, status: 'draft', lines: [], totals: {} }));
  await assert.rejects(api.getQuote('1;drop'), QuoteApiError);
  await assert.rejects(api.deleteQuote(0), QuoteApiError);
  assert.equal(calls.length, 0);
  await assert.rejects(api.getQuote(1), /견적 응답/);
  await assert.rejects(api.listQuotes(), /목록 응답/);
});

test('시간이 넘으면 목록부터 확인하라고 안내한다', async () => {
  const api = createQuoteApi({ getAccessToken: () => 't', timeoutMs: 5, fetchImpl: (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))) });
  await assert.rejects(api.createQuote({ lines: [] }), error => error.code === 'TIMEOUT' && error.message.includes('목록'));
});

test('401 뒤 새 토큰을 받으면 같은 본문으로 한 번만 다시 보내고, 또 401이면 로그아웃시킨다', async () => {
  let token = 'old', expired = null; const seen = [];
  const renewAccessToken = async () => { token = 'new'; return 'new'; };
  const api = createQuoteApi({ getAccessToken: () => token, renewAccessToken, fetchImpl: async (url, options) => { seen.push([options.headers.Authorization, options.body]);
    return options.headers.Authorization === 'Bearer new' ? reply(detail, { status: 201 }) : new Response('', { status: 401 }); } });
  assert.equal((await api.createQuote({ lines: [] })).quote_id, 7);
  assert.deepEqual(seen, [['Bearer old', '{"lines":[]}'], ['Bearer new', '{"lines":[]}']]);
  token = 'old'; let count = 0;
  const denied = createQuoteApi({ getAccessToken: () => token, onUnauthorized: value => { expired = value; }, renewAccessToken, fetchImpl: async () => { count++; return new Response('', { status: 401 }); } });
  await assert.rejects(denied.getQuote(1), error => error.code === 'UNAUTHORIZED'); assert.equal(count, 2); assert.equal(expired, 'new');
});
