import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelTabPreferences } from '../src/services/modelTabPreferences.js';
import { createAuthApi } from '../src/services/authApi.js';
import { readModelTabs } from '../src/utils/modelTabs.js';

const browserTabs = ['H200', 'B300'];
const tick = () => new Promise(resolve => setImmediate(resolve));

test('기존 브라우저 탭은 최초 로그인에만 이관하고 저장된 빈 배열을 보존한다', async () => {
  for (const saved of [true, false]) {
    const calls = [];
    const store = createModelTabPreferences({ browserTabs, read: async () => ({ saved, gpu_models: [] }), write: async tabs => calls.push(tabs) });
    await store.load();
    assert.deepEqual(store.getSnapshot(), { tabs: saved ? [] : browserTabs, status: 'ready' });
    assert.deepEqual(calls, saved ? [] : [browserTabs]);
    store.dispose();
  }
  assert.deepEqual(readModelTabs('[]', browserTabs), []);
  assert.deepEqual(readModelTabs(null, browserTabs), ['B300']);
});

test('빠른 수정은 직렬로 처리하고 마지막 구성을 저장한다', async () => {
  const calls = [], finishes = [];
  const store = createModelTabPreferences({ browserTabs, read: async () => ({ saved: true, gpu_models: ['B300'] }),
    write: tabs => { calls.push(tabs); return new Promise(resolve => finishes.push(resolve)); } });
  await store.load();
  store.change(['B300', 'H100']);
  store.change(['H100', 'B300']);
  store.change([]);
  assert.deepEqual(calls, [['B300', 'H100']]);
  finishes.shift()(); await tick();
  assert.deepEqual(calls, [['B300', 'H100'], []]);
  finishes.shift()(); await tick();
  assert.deepEqual(store.getSnapshot(), { tabs: [], status: 'ready' });
});

test('GET 실패 시 서버를 덮어쓰지 않고 PUT 실패 후에는 최신 구성을 재시도한다', async () => {
  let offline = true;
  const writes = [];
  const store = createModelTabPreferences({ browserTabs, read: async () => {
    if (offline) throw Error(); return { saved: true, gpu_models: ['H100'] };
  }, write: async tabs => { if (offline) throw Error(); writes.push(tabs); } });
  await store.load(); store.change(['B300']);
  assert.equal(store.getSnapshot().status, 'load-error');
  offline = false; await store.retry();
  offline = true; store.change([]); await tick();
  assert.equal(store.getSnapshot().status, 'save-error');
  offline = false; await store.retry();
  assert.deepEqual(writes, [[]]);
});

test('로그아웃 뒤 이전 계정 GET이 끝나도 이관이나 상태 적용이 발생하지 않는다', async () => {
  let resolve;
  const store = createModelTabPreferences({ browserTabs, read: () => new Promise(done => { resolve = done; }), write: assert.fail });
  const loading = store.load(); store.dispose();
  resolve({ saved: false, gpu_models: [] }); await loading;
  assert.deepEqual(store.getSnapshot().tabs, browserTabs);
});

test('계정 Bearer 인증과 탭 전체 저장 본문, 서버 응답을 확인한다', async () => {
  const calls = [];
  const api = createAuthApi({ fetchImpl: async (url, options) => {
    calls.push([url, options.method, options.headers.Authorization, options.body]);
    return Response.json({success:true, data:{ saved:true, gpu_models:['H100','B300'] }});
  } });
  await api.getGpuTabs('test-token'); await api.saveGpuTabs(['H100','B300'], 'test-token');
  assert.deepEqual(calls, [['/api/v1/me/gpu-tabs','GET','Bearer test-token',undefined],
    ['/api/v1/me/gpu-tabs','PUT','Bearer test-token','{"gpu_models":["H100","B300"]}']]);
  await assert.rejects(api.saveGpuTabs([], 'test-token'));
});
