import test from 'node:test';
import assert from 'node:assert/strict';
import { createNewsAlertStore } from '../src/services/newsAlertStore.js';
import { NewsAlertApiError } from '../src/services/newsAlertApi.js';

const note = (id, read = false) => ({ id, type: 'news_keyword', createdAt: '2026-12-09T09:10:00+09:00', read, keywords: ['B300'],
  article: { id: String(id + 100), title: `기사 ${id}`, source: 'Example', url: `https://news.example.com/${id}`, date: null } });
function setup({ signedIn = true, enabled = true, overrides = {}, visible = true } = {}) {
  const listeners = new Set(), calls = [], ticks = [];
  let session = { status: signedIn ? 'signed-in' : 'signed-out', user: signedIn ? { user_id: 1 } : null, revision: 0 };
  const auth = { getSnapshot: () => session, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); } };
  const change = patch => { session = { ...session, ...patch, revision: session.revision + 1 }; listeners.forEach(fn => fn()); };
  let settings = { enabled: true, keywords: ['B300'] }, unread = 2;
  const api = {
    getUnreadCount: async () => { calls.push('unread'); return unread; },
    getSettings: async () => { calls.push('settings'); return settings; },
    saveSettings: async body => { calls.push(['save', body]); settings = body; unread = 5; return body; },
    listNotifications: async ({ beforeId }) => { calls.push(['list', beforeId]); return beforeId ? { notifications: [note(2), note(1)], nextBeforeId: null, unreadCount: 2 } : { notifications: [note(3, true), note(2)], nextBeforeId: 2, unreadCount: 2 }; },
    markRead: async id => { calls.push(['read', id]); return 1; },
    markAllRead: async () => { calls.push('read-all'); return 0; },
    ...overrides,
  };
  const store = createNewsAlertStore({ api, auth, enabled, visible: () => visible,
    every: (fn, ms) => { ticks.push({ fn, ms, active: true }); return ticks.length; }, cancel: id => { if (ticks[id - 1]) ticks[id - 1].active = false; } });
  return { store, calls, change, ticks, state: () => store.getSnapshot() };
}
const settle = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};

test('모두 읽음 전에 시작한 배지 조회는 늦게 도착해도 0건을 되돌리지 않는다', async () => {
  const old = deferred();
  const { store, state } = setup({ overrides: { getUnreadCount: () => old.promise } });
  const stop = store.start();
  assert.equal(await store.markAllRead(), true);
  old.resolve(3); await settle();
  assert.equal(state().unreadCount, 0);
  assert.equal(state().unreadStatus, 'ready');
  stop();
});

test('배지 조회끼리 순서가 뒤집히면 나중에 시작한 조회 결과를 유지한다', async () => {
  const old = deferred(); let calls = 0;
  const { store, state } = setup({ overrides: { getUnreadCount: () => ++calls === 1 ? old.promise : Promise.resolve(4) } });
  const stop = store.start();
  await store.refreshUnread(); old.resolve(2); await settle();
  assert.equal(state().unreadCount, 4);
  stop();
});

test('여러 읽음 요청은 순서대로 보내고, 대기 중 배지 조회는 보내지 않는다', async () => {
  const first = deferred(), sent = [];
  const { store, state, calls } = setup({ overrides: { markRead: id => { sent.push(id); return id === 2 ? first.promise : Promise.resolve(0); } } });
  const stop = store.start(); await settle();
  const a = store.markRead(2), b = store.markRead(1); await settle();
  assert.deepEqual(sent, [2]);
  const unreadCalls = calls.filter(call => call === 'unread').length;
  assert.equal(await store.refreshUnread(), null);
  assert.equal(calls.filter(call => call === 'unread').length, unreadCalls);
  first.resolve(1); await Promise.all([a, b]);
  assert.deepEqual(sent, [2, 1]);
  assert.equal(state().unreadCount, 0); assert.deepEqual(state().markingIds, []);
  stop();
});

test('더보기 조회 중 읽음이 바뀌면 같은 쪽을 다시 읽고 기존 목록과 읽음 상태를 유지한다', async () => {
  const old = deferred(), pages = []; let moreCalls = 0, read = false;
  const { store, state } = setup({ overrides: {
    markAllRead: async () => { read = true; return 0; },
    listNotifications: async ({ beforeId }) => {
      pages.push(beforeId);
      if (beforeId === 2 && ++moreCalls === 1) return old.promise;
      return beforeId === null ? { notifications: [note(3), note(2)], nextBeforeId: 2, unreadCount: 3 }
        : { notifications: [note(1, read)], nextBeforeId: null, unreadCount: read ? 0 : 3 };
    },
  } });
  const stop = store.start(); await settle(); await store.loadNotifications();
  const more = store.loadMoreNotifications(); await settle();
  await store.markAllRead();
  old.resolve({ notifications: [note(1)], nextBeforeId: null, unreadCount: 3 });
  await more;
  assert.deepEqual(pages, [null, 2, 2]);
  assert.deepEqual(state().notifications.map(item => item.id), [3, 2, 1]);
  assert.ok(state().notifications.every(item => item.read));
  assert.equal(state().unreadCount, 0); assert.equal(state().loadingMore, false);
  stop();
});

test('계정 전환은 대기하던 읽음 요청을 새 계정으로 보내지 않는다', async () => {
  const old = deferred(), sent = [];
  const { store, state, change } = setup({ overrides: { markRead: id => { sent.push(id); return old.promise; } } });
  const stop = store.start(); await settle();
  const first = store.markRead(2), queued = store.markRead(1); await settle();
  change({ user: { user_id: 2 } }); await settle();
  old.resolve(0); await Promise.all([first, queued]);
  assert.deepEqual(sent, [2]); assert.equal(state().unreadCount, 2);
  assert.deepEqual(state().markingIds, []);
  stop();
});

test('데모·인증 꺼짐·로그인 전에는 BE를 부르지 않고 안 읽은 수를 null로 둔다', async () => {
  for (const [options, access] of [[{ enabled: false }, 'off'], [{ signedIn: false }, 'signed-out']]) {
    const { store, calls, state } = setup(options);
    const stop = store.start(); await settle();
    assert.equal(state().access, access); assert.equal(state().unreadCount, null); assert.deepEqual(calls, []);
    assert.equal(await store.addKeyword('B300'), false); assert.equal(await store.loadNotifications(), false);
    stop();
  }
});

test('로그인하면 안 읽은 수와 설정을 읽고, 계정이 바뀌면 늦게 온 결과를 버린다', async () => {
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  const { store, change, state } = setup({ overrides: { getSettings: () => slow } });
  const stop = store.start(); await settle();
  assert.equal(state().access, 'ready'); assert.equal(state().unreadCount, 2); assert.equal(state().settingsStatus, 'loading');
  change({ status: 'signed-out', user: null });
  release({ enabled: true, keywords: ['다른 계정'] }); await settle();
  assert.equal(state().access, 'signed-out'); assert.equal(state().settings, null); assert.equal(state().unreadCount, null);
  stop();
});

test('키워드 추가·삭제·끄기는 설정 전체를 저장하고 저장 뒤 배지를 다시 읽는다', async () => {
  const { store, calls, state } = setup();
  const stop = store.start(); await settle();
  assert.equal(await store.addKeyword(' 엔비디아 '), true); await settle();
  assert.deepEqual(calls.filter(call => call[0] === 'save').map(call => call[1]), [{ enabled: true, keywords: ['B300', '엔비디아'] }]);
  assert.deepEqual(state().settings.keywords, ['B300', '엔비디아']); assert.equal(state().unreadCount, 5);
  assert.equal(await store.addKeyword('b300'), false, '대소문자만 다른 중복은 보내지 않는다');
  assert.deepEqual(state().fieldError, { field: 'keywords[2]', message: '같은 키워드가 이미 있습니다.' });
  assert.equal(await store.removeKeyword('B300'), true); assert.equal(await store.setEnabled(false), true);
  assert.deepEqual(state().settings, { enabled: false, keywords: ['엔비디아'] }); assert.equal(state().fieldError, null);
  stop();
});

test('저장 중에는 다음 저장을 받지 않고, BE 입력 오류는 칸 오류로 보여 준다', async () => {
  let release;
  const { store, state } = setup({ overrides: { saveSettings: () => new Promise((_, reject) => { release = reject; }) } });
  const stop = store.start(); await settle();
  const first = store.addKeyword('엔비디아');
  assert.equal(state().saving, true); assert.equal(await store.setEnabled(false), false);
  release(new NewsAlertApiError('입력값이 올바르지 않습니다.', { status: 400, code: 'INVALID_INPUT', details: [{ field: 'keywords[1]', reason: '같은 키워드가 이미 있습니다.' }] }));
  assert.equal(await first, false);
  assert.equal(state().saving, false); assert.equal(state().saveError, '입력값이 올바르지 않습니다.');
  assert.deepEqual(state().fieldError, { field: 'keywords[1]', message: '같은 키워드가 이미 있습니다.' });
  assert.deepEqual(state().settings, { enabled: true, keywords: ['B300'] }, '실패하면 저장된 설정을 그대로 둔다');
  stop();
});

test('알림 목록은 다음 쪽을 이어 붙이고, 읽음 처리는 표시와 배지를 함께 맞춘다', async () => {
  const { store, calls, state } = setup({ overrides: { markRead: async id => { calls.push(['read', id]); if (id === 3) throw new NewsAlertApiError('없음', { status: 404, code: 'RESOURCE_NOT_FOUND' }); return 1; } } });
  const stop = store.start(); await settle();
  assert.equal(await store.loadNotifications(), true);
  assert.equal(await store.loadMoreNotifications(), true);
  assert.deepEqual(state().notifications.map(item => item.id), [3, 2, 1]); assert.equal(state().nextBeforeId, null);
  assert.equal(await store.loadMoreNotifications(), false, '마지막 쪽 뒤에는 부르지 않는다');
  assert.equal(await store.markRead(2), true);
  assert.equal(state().notifications.find(item => item.id === 2).read, true); assert.equal(state().unreadCount, 1);
  assert.equal(await store.markRead(3), false); await settle();
  assert.deepEqual(state().notifications.map(item => item.id), [2, 1], '404 알림은 목록에서 빼고 배지를 다시 읽는다');
  assert.equal(state().actionError, '');
  assert.equal(await store.markAllRead(), true);
  assert.equal(state().unreadCount, 0); assert.ok(state().notifications.every(item => item.read));
  stop();
});

test('5분마다 화면이 보일 때만 배지를 다시 읽고, 마지막 사용자가 끝나면 멈춘다', async () => {
  const { store, calls, ticks } = setup();
  const stopA = store.start(), stopB = store.start(); await settle();
  assert.equal(ticks.length, 1); assert.equal(ticks[0].ms, 5 * 60 * 1000);
  const before = calls.filter(call => call === 'unread').length;
  ticks[0].fn(); await settle();
  assert.equal(calls.filter(call => call === 'unread').length, before + 1);
  stopA(); assert.equal(ticks[0].active, true);
  stopB(); stopB(); assert.equal(ticks[0].active, false);
  const hidden = setup({ visible: false });
  const stop = hidden.store.start(); await settle();
  const count = hidden.calls.length; hidden.ticks[0].fn(); await settle();
  assert.equal(hidden.calls.length, count); stop();
});
