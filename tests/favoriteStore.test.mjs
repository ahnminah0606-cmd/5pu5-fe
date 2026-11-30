import test from 'node:test';
import assert from 'node:assert/strict';
import { createFavoriteStore } from '../src/services/favoriteStore.js';
import { favoriteOfferingsStorageKey as key } from '../src/utils/favoriteOfferings.js';
const item = id => ({ id, model: 'B300', providerId: 'provider', providerName: 'Provider', name: null, gpu_count: 1, memory_gb_per_gpu: 288, billing_type: 'on_demand', contract_months: null });
function setup({ local = [], server = [], enabled = true, signedIn = false, overrides = {}, blockedStorage = false } = {}) {
  const values = new Map([[key, JSON.stringify(local)]]), listeners = new Set();
  let session = { status: signedIn ? 'signed-in' : 'signed-out', user: signedIn ? { user_id: 1 } : null, revision: 0 };
  const auth = { getSnapshot: () => session, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); } };
  const change = patch => { session = { ...session, ...patch, revision: session.revision + 1 }; listeners.forEach(fn => fn()); };
  const calls = []; let rows = [...server];
  const api = {
    list: async signal => { calls.push(['GET']); return [...rows]; },
    add: async id => { calls.push(['PUT', id]); const saved = item(id); rows = [saved, ...rows.filter(x => x.id !== id)]; return saved; },
    remove: async id => { calls.push(['DELETE', id]); rows = rows.filter(x => x.id !== id); }, ...overrides,
  };
  const store = createFavoriteStore({ api, auth, enabled, storage: () => ({ getItem: name => values.get(name), setItem: (name, value) => { if (blockedStorage) throw Error('blocked'); values.set(name, value); } }) });
  return { store, calls, change, local: () => JSON.parse(values.get(key)), session: () => session };
}
async function waitFor(predicate) { for (let i = 0; i < 100; i++) { if (predicate()) return; await new Promise(resolve => setImmediate(resolve)); } assert.fail('state did not settle'); }
const settled = store => waitFor(() => !store.getSnapshot().busy);
test('비로그인·데모는 기존 브라우저 저장을 쓰고 서버를 부르지 않는다', async () => {
  for (const signedIn of [false, true]) {
    const { store, calls, local } = setup({ local: [item('a')], enabled: !signedIn, signedIn }); store.start();
    await store.toggleFavorite(item('b')); assert.equal(store.getSnapshot().storageMode, 'browser'); assert.equal(local().length, 2); assert.deepEqual(calls, []); store.stop();
  }
});
test('첫 로그인 이전은 성공·404를 정리하고 마지막 GET을 기준으로 쓰며 재로그인 때 재추가하지 않는다', async () => {
  const puts = [];
  const testCase = setup({ local: [item('a'), item('missing')], server: [item('existing')], overrides: {
    add: async id => { puts.push(id); if (id === 'missing') throw Object.assign(Error('missing'), { status: 404, code: 'RESOURCE_NOT_FOUND' }); return item(id); },
  } });
  const { store, change, local } = testCase; store.start();
  change({ status: 'signed-in', user: { user_id: 1 } }); await settled(store);
  assert.deepEqual(puts, ['a', 'missing']); assert.deepEqual(local(), []);
  assert.deepEqual(store.getSnapshot().favorites.map(x => x.id), ['existing']);
  assert.match(store.getSnapshot().notice, /1개를 계정/); assert.match(store.getSnapshot().notice, /1개는 건너/);
  await store.toggleFavorite(item('existing')); assert.deepEqual(store.getSnapshot().favorites, []);
  change({ status: 'signed-out', user: null }); assert.deepEqual(store.getSnapshot().favorites, []);
  change({ status: 'signed-in', user: { user_id: 1 } }); await settled(store); assert.deepEqual(puts, ['a', 'missing']); store.stop();
});
test('100개 제한은 남은 목록을 보관하고 서버 항목 해제로 자리를 만든 뒤 재시도한다', async () => {
  let limited = true, adds = 0;
  const { store, local } = setup({ signedIn: true, local: [item('first'), item('next')], server: [item('existing')], overrides: {
    add: async id => { adds++; if (id === 'next' && limited) throw Object.assign(Error('limit'), { status: 400, code: 'INVALID_INPUT', details: [{ field: 'offering_id' }] }); return item(id); },
    remove: async () => { limited = false; },
  } }); store.start(); await settled(store);
  assert.deepEqual(local().map(x => x.id), ['next']); assert.match(store.getSnapshot().error, /100개/);
  await store.toggleFavorite(item('existing')); await store.refresh();
  assert.deepEqual(local(), []); assert.equal(adds, 3); assert.equal(store.getSnapshot().status, 'ready'); store.stop();
});
test('목록 실패는 브라우저 목록으로 대체하지 않고 재시도 때 성공한다', async () => {
  let fails = true;
  const { store, local } = setup({ signedIn: true, local: [item('local')], overrides: { list: async () => { if (fails) throw Error('offline'); return []; } } });
  store.start(); await settled(store); assert.equal(store.getSnapshot().status, 'error'); assert.deepEqual(store.getSnapshot().favorites, []); assert.equal(local().length, 1);
  fails = false; await store.refresh(); assert.equal(store.getSnapshot().status, 'ready'); store.stop();
});
test('이전 도중 401로 로그아웃하면 서버 목록을 지우고 미이전 항목은 보관한다', async () => {
  let change;
  const result = setup({ signedIn: true, local: [item('a')], server: [item('private')], overrides: { add: async () => { change({ status: 'signed-out', user: null }); throw Object.assign(Error('401'), { status: 401 }); } } });
  change = result.change; result.store.start(); await waitFor(() => result.store.getSnapshot().storageMode === 'browser');
  assert.deepEqual(result.store.getSnapshot().favorites.map(x => x.id), ['a']); assert.equal(result.local().length, 1); result.store.stop();
});
test('계정 전환/로그아웃 뒤 늦은 조회 응답을 적용하지 않는다', async () => {
  let resolve;
  const { store, change } = setup({ signedIn: true, overrides: { list: () => new Promise(done => { resolve = done; }) } });
  store.start(); change({ status: 'signed-out', user: null }); resolve([item('private')]); await new Promise(done => setImmediate(done));
  assert.deepEqual(store.getSnapshot().favorites, []); assert.equal(store.getSnapshot().storageMode, 'browser'); store.stop();
});
test('서버 추가·삭제는 응답 성공 뒤 반영하고 연속 클릭과 늦은 계정 응답을 차단한다', async () => {
  let finish; const calls = [];
  const { store, change } = setup({ signedIn: true, overrides: { add: id => { calls.push(id); return new Promise(done => { finish = done; }); } } });
  store.start(); await settled(store);
  const pending = store.toggleFavorite(item('a')); await store.toggleFavorite(item('a'));
  assert.deepEqual(calls, ['a']); assert.deepEqual(store.getSnapshot().favorites, []);
  change({ status: 'signed-out', user: null }); finish(item('a')); await pending;
  assert.deepEqual(store.getSnapshot().favorites, []); store.stop();
});
test('브라우저 정리를 못 하면 이전을 시작하지 않고 원본을 보존한다', async () => {
  const { store, calls, local } = setup({ signedIn: true, local: [item('a')], blockedStorage: true });
  store.start(); await settled(store); assert.equal(store.getSnapshot().status, 'error'); assert.match(store.getSnapshot().error, /브라우저 목록/);
  assert.equal(calls.some(x => x[0] === 'PUT'), false); assert.equal(local().length, 1); store.stop();
});

test('배포 전 경로 없음이나 HTML 404는 상품 없음으로 오인해 브라우저 목록을 지우지 않는다', async () => {
  const { store, local } = setup({ signedIn: true, local: [item('a')], overrides: { add: async () => { throw Object.assign(Error('응답 확인 불가'), { status: 404 }); } } });
  store.start(); await settled(store);
  assert.equal(store.getSnapshot().status, 'error'); assert.equal(local().length, 1); assert.equal(store.getSnapshot().notice, ''); store.stop();
});
