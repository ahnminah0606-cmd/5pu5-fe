import test from 'node:test';
import assert from 'node:assert/strict';
import { checkNewsAlertKeywords, createNewsAlertApi, normalizeNotificationPage } from '../src/services/newsAlertApi.js';

const ok = data => ({ ok: true, status: 200, json: async () => ({ success: true, data, error: null }) });
const fail = (status, error) => ({ ok: false, status, json: async () => ({ success: false, data: null, error }) });
function setup(responses, options = {}) {
  const calls = [];
  const queue = [...responses];
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method, auth: init.headers.Authorization, type: init.headers['Content-Type'], body: init.body && JSON.parse(init.body), credentials: init.credentials });
    const next = queue.shift();
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next(init) : next;
  };
  return { calls, api: createNewsAlertApi({ baseUrl: '/api/v1/', getAccessToken: () => 'token-a', fetchImpl, ...options }) };
}
const row = (id, patch = {}) => ({ id, type: 'news_keyword', created_at: '2026-12-09T09:10:00+09:00', read: false, keywords: ['B300'],
  article: { id: id + 100, title: ` 기사 ${id} `, publisher: 'Example', url: `https://news.example.com/${id}`, published_on: '2026-12-08' }, ...patch });

test('설정 불러오기·저장은 /me/news-alerts에 토큰을 붙이고 두 필드만 보낸다', async () => {
  const { api, calls } = setup([ok({ enabled: true, keywords: [] }), ok({ enabled: false, keywords: ['B300', '엔비디아'] })]);
  assert.deepEqual(await api.getSettings(), { enabled: true, keywords: [] });
  assert.deepEqual(await api.saveSettings({ enabled: false, keywords: [' B300 ', '엔비디아\n'], extra: 1 }), { enabled: false, keywords: ['B300', '엔비디아'] });
  assert.deepEqual(calls.map(({ url, method, auth, credentials }) => [url, method, auth, credentials]), [
    ['/api/v1/me/news-alerts', 'GET', 'Bearer token-a', 'omit'], ['/api/v1/me/news-alerts', 'PUT', 'Bearer token-a', 'omit']]);
  assert.equal(calls[1].type, 'application/json');
  assert.deepEqual(calls[1].body, { enabled: false, keywords: ['B300', '엔비디아'] });
});

test('키워드 검사는 BE 9절과 같은 순서·문구로 첫 번째 오류만 알리고 서버를 부르지 않는다', async () => {
  assert.deepEqual(checkNewsAlertKeywords(Array.from({ length: 11 }, (_, i) => `k${i}`)).error, { field: 'keywords', message: '키워드는 10개까지 저장할 수 있습니다.' });
  assert.deepEqual(checkNewsAlertKeywords(['B300', ' a ']).error, { field: 'keywords[1]', message: '키워드는 2자 이상 30자 이하로 입력해 주세요.' });
  assert.deepEqual(checkNewsAlertKeywords(['B300', 'b300']).error, { field: 'keywords[1]', message: '같은 키워드가 이미 있습니다.' });
  assert.deepEqual(checkNewsAlertKeywords(['B3\n00']).error, { field: 'keywords[0]', message: '줄바꿈이나 제어 문자는 넣을 수 없습니다.' });
  assert.deepEqual(checkNewsAlertKeywords([null]).error, { field: 'keywords[0]', message: '키워드를 입력해 주세요.' });
  assert.equal(checkNewsAlertKeywords(['가'.repeat(30), '😀😀']).error, null, '글자 수는 코드 포인트로 센다');
  assert.deepEqual(checkNewsAlertKeywords([]), { keywords: [], error: null });
  const { api, calls } = setup([]);
  await assert.rejects(api.saveSettings({ enabled: true, keywords: ['x'] }), { code: 'INVALID_INPUT', details: [{ field: 'keywords[0]', reason: '키워드는 2자 이상 30자 이하로 입력해 주세요.' }] });
  await assert.rejects(api.saveSettings({ keywords: [] }), { code: 'INVALID_INPUT', details: [{ field: 'enabled', reason: '필수 입력값입니다.' }] });
  assert.equal(calls.length, 0);
});

test('알림 목록은 쿼리를 만들고, 틀린 알림 한 건은 건너뛰며, 틀린 응답 틀은 오류로 본다', async () => {
  const { api, calls } = setup([ok({ notifications: [row(3), row(3), row(2, { article: { ...row(2).article, url: 'javascript:alert(1)' } }), row(1, { article: { ...row(1).article, published_on: null } })], next_before_id: 1, unread_count: 4 })]);
  const page = await api.listNotifications({ limit: 50, beforeId: 9 });
  assert.equal(calls[0].url, '/api/v1/me/notifications?limit=50&before_id=9');
  assert.deepEqual(page.notifications.map(item => item.id), [3, 1]);
  assert.deepEqual(page.notifications[0].article, { id: '103', title: '기사 3', source: 'Example', url: 'https://news.example.com/3', date: '2026-12-08' });
  assert.equal(page.notifications[1].article.date, null);
  assert.equal(page.nextBeforeId, 1); assert.equal(page.unreadCount, 4);
  assert.throws(() => normalizeNotificationPage({ notifications: [], unread_count: -1 }), { code: 'INVALID_RESPONSE' });
  assert.throws(() => normalizeNotificationPage({ notifications: [], unread_count: 0, next_before_id: 0 }), { code: 'INVALID_RESPONSE' });
  assert.equal(normalizeNotificationPage({ notifications: [row(5, { article: { ...row(5).article, published_on: '2026-02-30' } })], unread_count: 0 }).notifications[0].article.date, null);
  await assert.rejects(api.listNotifications({ limit: 51 }), { code: 'INVALID_INPUT' });
  await assert.rejects(api.listNotifications({ beforeId: 0 }), { code: 'INVALID_INPUT' });
  assert.equal(calls.length, 1);
});

test('안 읽은 수와 읽음 처리는 남은 수를 숫자로 돌려준다', async () => {
  const { api, calls } = setup([ok({ unread_count: 3 }), ok({ unread_count: 2 }), ok({ unread_count: 0 }), ok({ unread_count: '1' })]);
  assert.equal(await api.getUnreadCount(), 3);
  assert.equal(await api.markRead(31), 2);
  assert.equal(await api.markAllRead(), 0);
  await assert.rejects(api.getUnreadCount(), { code: 'INVALID_RESPONSE' });
  await assert.rejects(api.markRead('31/../x'), { code: 'INVALID_INPUT' });
  assert.deepEqual(calls.slice(0, 3).map(({ url, method }) => [url, method]), [['/api/v1/me/notifications/unread-count', 'GET'],
    ['/api/v1/me/notifications/31/read', 'POST'], ['/api/v1/me/notifications/read-all', 'POST']]);
});

test('401이면 한 번만 갱신해 다시 보내고, 그래도 401이면 로그인을 무효로 한다', async () => {
  let token = 'old';
  const invalid = [];
  const renewed = setup([fail(401, {}), ok({ unread_count: 1 })], { getAccessToken: () => token, renewAccessToken: async () => { token = 'new'; return 'new'; } });
  assert.equal(await renewed.api.getUnreadCount(), 1);
  assert.deepEqual(renewed.calls.map(call => call.auth), ['Bearer old', 'Bearer new']);
  token = 'stale';
  const expired = setup([fail(401, {})], { getAccessToken: () => token, onUnauthorized: value => invalid.push(value) });
  await assert.rejects(expired.api.getSettings(), { status: 401, code: 'UNAUTHORIZED' });
  assert.deepEqual(invalid, ['stale']);
  const anonymous = setup([], { getAccessToken: () => null });
  await assert.rejects(anonymous.api.getUnreadCount(), { status: 401, message: '로그인이 필요해요.' });
  assert.equal(anonymous.calls.length, 0);
});

test('BE 오류·서버 오류·연결 오류·취소·시간 초과를 구분한다', async () => {
  const details = [{ field: 'keywords[0]', reason: '같은 키워드가 이미 있습니다.' }];
  const { api } = setup([fail(400, { code: 'INVALID_INPUT', message: '입력값이 올바르지 않습니다.', details }), fail(404, { code: 'RESOURCE_NOT_FOUND', message: '없음' }),
    fail(500, { code: 'INTERNAL_ERROR', message: 'stack' }), new TypeError('fetch failed'), { ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } }]);
  await assert.rejects(api.saveSettings({ enabled: true, keywords: ['B300'] }), { status: 400, code: 'INVALID_INPUT', details });
  await assert.rejects(api.markRead(7), { status: 404, code: 'RESOURCE_NOT_FOUND' });
  await assert.rejects(api.getSettings(), { status: 500, message: '알림 서버에서 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' });
  await assert.rejects(api.getSettings(), { code: 'NETWORK' });
  await assert.rejects(api.getSettings(), { code: 'INVALID_RESPONSE' });
  const hang = init => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));
  const slow = setup([hang, hang], { timeoutMs: 5 });
  await assert.rejects(slow.api.getUnreadCount(), { code: 'TIMEOUT' });
  const controller = new AbortController();
  const pending = slow.api.getUnreadCount(controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});
