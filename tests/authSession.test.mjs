import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthSession, AUTH_SESSION_KEY } from '../src/services/authSession.js';
import { createAuthApi, signupError } from '../src/services/authApi.js';
const user = { user_id: 1, email: 'qa@example.invalid', display_name: '검증', role: 'user' };
const storage = () => { const entries = new Map(); return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) }; };
const settings = { schedule: () => 0, unschedule: () => {}, now: () => 1000000 };
const loginResponse = { access_token: 'synthetic-token', token_type: 'Bearer', expires_in: 28800, user };
const json = data => new Response(JSON.stringify({ success: true, data }), { headers: { 'Content-Type': 'application/json' } });
test('로그인은 sessionStorage에 토큰·만료시각만 저장하고 새로고침 뒤 /me로 복원한다', async () => {
  const saved = storage(); let meCalls = 0;
  const api = { login: async () => loginResponse, me: async token => { meCalls++; assert.equal(token, 'synthetic-token'); return user; } };
  const first = createAuthSession({ api, storage: () => saved, ...settings });
  assert.equal(await first.login(user.email, 'not-persisted'), true);
  const data = JSON.parse(saved.getItem(AUTH_SESSION_KEY));
  assert.deepEqual(Object.keys(data).sort(), ['access_token', 'expires_at']);
  assert.equal(data.expires_at, 29800000);
  first.dispose();
  const restored = createAuthSession({ api, storage: () => saved, ...settings });
  await Promise.all([restored.start(), restored.start()]);
  assert.equal(meCalls, 1); assert.equal(restored.getSnapshot().status, 'signed-in');
  assert.deepEqual(restored.getSnapshot().user, user);
  restored.logout(); assert.equal(saved.getItem(AUTH_SESSION_KEY), null); assert.equal(restored.getAccessToken(), null); restored.dispose();
});
test('8시간 만료·401은 토큰을 지우고 로그인 화면을 요구하며 늦은 옛 401은 새 세션을 지우지 않는다', async () => {
  let time = 1000000, nextToken = 'old'; const saved = storage();
  const session = createAuthSession({ api: { login: async () => ({ ...loginResponse, access_token: nextToken }) }, storage: () => saved, ...settings, now: () => time });
  await session.login(user.email, 'not-persisted'); nextToken = 'new';
  session.logout(); await session.login(user.email, 'not-persisted');
  session.invalidate('old'); assert.equal(session.getAccessToken(), 'new');
  session.invalidate('new'); assert.equal(session.getSnapshot().needsLogin, true); assert.equal(saved.getItem(AUTH_SESSION_KEY), null);
  await session.login(user.email, 'not-persisted'); time += 28800001;
  assert.equal(session.getAccessToken(), null); assert.equal(session.getSnapshot().needsLogin, true); session.dispose();
});
test('/me의 401과 네트워크 오류를 구분하고, 유효한 토큰의 확인 요청은 재시도할 수 있다', async () => {
  const saved = storage(); saved.setItem(AUTH_SESSION_KEY, JSON.stringify({ access_token: 'saved', expires_at: 2000000 }));
  let offline = true;
  const session = createAuthSession({ api: { me: async () => { if (offline) throw new Error('offline'); return user; } }, storage: () => saved, ...settings });
  await session.start(); assert.equal(session.getSnapshot().status, 'restore-error'); assert.ok(saved.getItem(AUTH_SESSION_KEY));
  offline = false; await session.retry(); assert.equal(session.getSnapshot().status, 'signed-in'); session.dispose();
  const rejected = createAuthSession({ api: { me: async () => { throw Object.assign(new Error('unauthorized'), { status: 401 }); } }, storage: () => saved, ...settings });
  await rejected.start(); assert.equal(rejected.getSnapshot().needsLogin, true); assert.equal(saved.getItem(AUTH_SESSION_KEY), null); rejected.dispose();
});
test('복원 도중 로그아웃하면 늦게 온 /me 응답을 적용하지 않는다', async () => {
  const saved = storage(); saved.setItem(AUTH_SESSION_KEY, JSON.stringify({ access_token: 'saved', expires_at: 2000000 }));
  let resolve; const session = createAuthSession({ api: { me: () => new Promise(done => { resolve = done; }) }, storage: () => saved, ...settings });
  const pending = session.start(); session.logout(); resolve(user); await pending;
  assert.equal(session.getSnapshot().status, 'signed-out'); assert.equal(session.getAccessToken(), null); session.dispose();
});
test('회원가입은 토큰을 만들지 않고, UTF-8 72바이트·이름·이메일 길이를 검사한다', async () => {
  const valid = { email: user.email, password: '가'.repeat(24), displayName: '검증' };
  assert.equal(signupError(valid), ''); assert.match(signupError({ ...valid, password: '가'.repeat(25) }), /72바이트/);
  assert.ok(signupError({ ...valid, displayName: ' '.repeat(3) }));
  const saved = storage(); let called = 0;
  const session = createAuthSession({ api: { signup: async () => { called++; return user; } }, storage: () => saved, ...settings });
  assert.equal(await session.signup(user.email, 'long-enough', '검증'), true); assert.equal(called, 1);
  assert.equal(session.getSnapshot().status, 'signed-out'); assert.equal(session.getAccessToken(), null); assert.equal(saved.getItem(AUTH_SESSION_KEY), null); session.dispose();
});
test('인증 API는 가입·로그인·내 정보의 헤더를 구분하고 401/409/429를 본문 없이 처리한다', async () => {
  const calls = []; const api = createAuthApi({ baseUrl: 'http://local/api/v1', fetchImpl: async (url, init) => { calls.push({ url, init }); return json(url.endsWith('/auth/login') ? loginResponse : user); } });
  await api.signup(user.email, 'not-persisted', '검증'); await api.login(user.email, 'not-persisted'); await api.me('synthetic-token');
  assert.equal(calls[0].init.headers.Authorization, undefined); assert.equal(calls[1].init.headers.Authorization, undefined);
  assert.equal(calls[2].init.headers.Authorization, 'Bearer synthetic-token'); assert.ok(calls[2].url.endsWith('/me'));
  for (const status of [401, 409, 429]) {
    const rejected = createAuthApi({ fetchImpl: async () => new Response('<html>error</html>', { status }) });
    await assert.rejects(rejected.login(user.email, 'not-persisted'), err => err.status === status);
  }
});

test('가입 404는 JSON 여부와 무관하게 가입 중단을 알리고 /me 404와 구분한다', async () => {
  const api = createAuthApi({ fetchImpl: async () => new Response('<html>not found</html>', { status: 404 }) });
  await assert.rejects(api.signup(user.email, 'long-enough', '검증'), error => error.status === 404 && error.code === 'SIGNUP_UNAVAILABLE');
  await assert.rejects(api.me('token'), error => error.status === 404 && error.code !== 'SIGNUP_UNAVAILABLE');
});
test('가입 중단은 현재 세션의 가입 재요청만 막고 로그인·로그아웃은 유지한다', async () => {
  let signupCalls = 0;
  const api = { signup: async () => { signupCalls++; throw Object.assign(new Error('가입 중단'), { status: 404, code: 'SIGNUP_UNAVAILABLE' }); }, login: async () => loginResponse };
  const saved = storage(); const session = createAuthSession({ api, storage: () => saved, ...settings });
  assert.equal(await session.signup(user.email, 'long-enough', '검증'), false);
  assert.equal(session.getSnapshot().signupAvailable, false);
  assert.equal(await session.signup(user.email, 'long-enough', '검증'), false); assert.equal(signupCalls, 1);
  assert.equal(await session.login(user.email, 'long-enough'), true);
  assert.equal(session.getSnapshot().status, 'signed-in'); session.logout();
  assert.equal(session.getSnapshot().signupAvailable, false); assert.equal(session.getAccessToken(), null); session.dispose();
  const nextPage = createAuthSession({ api, storage: () => saved, ...settings });
  assert.equal(nextPage.getSnapshot().signupAvailable, true); nextPage.dispose();
});
