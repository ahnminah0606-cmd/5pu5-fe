import test from 'node:test';
import assert from 'node:assert/strict';
import { createFavoriteApi, normalizeServerFavorite, favoriteModel } from '../src/services/favoriteApi.js';
const row = { offering_id: 'offer/1', gpu_model: 'B300', provider_id: 'provider', provider_name: 'Provider', name: null, gpu_count: null, memory_gb_per_gpu: null, billing_type: 'on_demand', contract_months: null, listing_status: 'delisted', fetched_at: null, created_at: '2026-11-27T01:00:00.123456Z' };
const json = data => Response.json({ success: true, data });
test('즐겨찾기 GET/PUT/DELETE는 Bearer·정확한 경로만 보내고 본문·쿼리는 보내지 않는다', async () => {
  const calls = [];
  const api = createFavoriteApi({ baseUrl: '/api/v1/', getAccessToken: () => 'test-token', fetchImpl: async (url, options) => {
    calls.push({ url, options }); return json(options.method === 'PUT' ? row : options.method === 'DELETE' ? null : [row]);
  } });
  assert.equal((await api.list())[0].id, 'offer/1'); await api.add('offer/1'); await api.remove('offer/1');
  assert.deepEqual(calls.map(x => [x.url, x.options.method]), [['/api/v1/me/favorites', 'GET'], ['/api/v1/me/favorites/offer%2F1', 'PUT'], ['/api/v1/me/favorites/offer%2F1', 'DELETE']]);
  for (const { options } of calls) { assert.equal(options.headers.Authorization, 'Bearer test-token'); assert.equal('body' in options, false); assert.equal(options.credentials, 'omit'); }
});
test('빈 목록·null 사양·내려간 상품·모델 식별자를 유지하고 잘못된 성공 응답은 거부한다', async () => {
  assert.equal(normalizeServerFavorite(row).gpu_count, null);
  assert.equal(normalizeServerFavorite(row).listing_status, 'delisted');
  assert.equal(favoriteModel('nvidia-gb300-nvl72'), 'GB300 NVL72'); assert.equal(favoriteModel('future-model'), 'future-model');
  for (const broken of [{ ...row, offering_id: null }, { ...row, gpu_count: 0 }, { ...row, gpu_model: '' }, { ...row, listing_status: 'unknown' }]) assert.throws(() => normalizeServerFavorite(broken));
  const api = data => createFavoriteApi({ getAccessToken: () => 'token', fetchImpl: async () => json(data) });
  assert.deepEqual(await api([]).list(), []);
  for (const data of [null, {}, [row, row]]) await assert.rejects(api(data).list());
});
test('없음/만료 401과 이전 토큰의 늦은 401을 구분하고 오류 필드를 유지한다', async () => {
  let token = null, count = 0, expired = 0;
  const api = createFavoriteApi({ getAccessToken: () => token, onUnauthorized: () => expired++, fetchImpl: async () => { count++; return new Response('<html>401</html>', { status: 401 }); } });
  await assert.rejects(api.list(), e => e.status === 401); assert.equal(count, 0); assert.equal(expired, 1);
  token = 'old'; await assert.rejects(api.list(), e => e.status === 401); assert.equal(expired, 2);
  const stale = createFavoriteApi({ getAccessToken: () => token, onUnauthorized: () => expired++, fetchImpl: async () => { token = 'new'; return new Response('', { status: 401 }); } });
  token = 'old'; await assert.rejects(stale.list()); assert.equal(expired, 2);
  const limited = createFavoriteApi({ getAccessToken: () => 'token', fetchImpl: async () => Response.json({ success: false, error: { code: 'INVALID_INPUT', message: '100개', details: [{ field: 'offering_id', reason: 'limit' }] } }, { status: 400 }) });
  await assert.rejects(limited.add('id'), e => e.status === 400 && e.code === 'INVALID_INPUT' && e.details[0].field === 'offering_id');
});

test('401 뒤 새 토큰을 받으면 한 번만 다시 보내고, 재발급이 실패하면 지금 토큰으로 로그아웃시킨다', async () => {
  let token = 'old', expired = null; const seen = [];
  const api = createFavoriteApi({ getAccessToken: () => token, renewAccessToken: async () => { token = 'new'; return 'new'; }, fetchImpl: async (url, options) => {
    seen.push(options.headers.Authorization); return options.headers.Authorization === 'Bearer new' ? json([row]) : new Response('', { status: 401 }); } });
  assert.equal((await api.list()).length, 1); assert.deepEqual(seen, ['Bearer old', 'Bearer new']);
  token = 'old'; let count = 0;
  const failed = createFavoriteApi({ getAccessToken: () => token, onUnauthorized: value => { expired = value; }, renewAccessToken: async () => null, fetchImpl: async () => { count++; return new Response('', { status: 401 }); } });
  await assert.rejects(failed.list(), e => e.status === 401); assert.equal(count, 1); assert.equal(expired, 'old');
});
