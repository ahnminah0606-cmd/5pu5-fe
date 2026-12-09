// 2026-12-07 | BE PR #120 갱신 토큰 기준. access 토큰은 메모리에만 두고 새로고침, 만료, 401 때 /auth/refresh로 다시 받는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthSession, AUTH_SESSION_KEY, AUTH_REFRESH_LOCK, AUTH_HINT_KEY } from '../src/services/authSession.js';
import { createAuthApi, signupError } from '../src/services/authApi.js';
const user = { user_id: 1, email: 'qa@example.invalid', display_name: '검증', role: 'user' };
const other = { ...user, user_id: 2, email: 'other@example.invalid' };
const issued = (access_token, who = user, expires_in = 900) => ({ access_token, token_type: 'Bearer', expires_in, user: who });
const unauthorized = () => Object.assign(new Error('로그인이 만료됐어요. 다시 로그인해 주세요.'), { status: 401 });
const storage = () => { const entries = new Map(); return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) }; };
const json = data => new Response(JSON.stringify({ success: true, data }), { headers: { 'Content-Type': 'application/json' } });
const tick = () => new Promise(done => setTimeout(done, 0));
// 예약된 타이머는 실행하지 않고 모아 두었다가 테스트에서 직접 부른다.
function setup(api, extra = {}) {
  const saved = storage(), hintSaved = storage(), timers = [], clock = { time: 1000000 };
  hintSaved.setItem(AUTH_HINT_KEY, '1');
  const session = createAuthSession({ api, storage: () => saved, hintStorage: () => hintSaved, now: () => clock.time, schedule: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    unschedule: () => {}, locks: () => null, openChannel: () => null, ...extra });
  return { session, saved, hintSaved, timers, clock };
}
// 같은 출처의 탭끼리만 메시지를 주고받는 가짜 BroadcastChannel.
function channelHub() {
  const open = [];
  return () => { const channel = { onmessage: null, postMessage: data => open.filter(item => item !== channel).forEach(item => item.onmessage?.({ data })), close: () => open.splice(open.indexOf(channel), 1) }; open.push(channel); return channel; };
}

test('새로고침하면 갱신 쿠키로 토큰을 다시 받고, 토큰은 어디에도 저장하지 않으며 예전 판의 저장 값을 지운다', async () => {
  let calls = 0;
  const { session, saved } = setup({ refresh: async () => { calls++; return issued('fresh'); } });
  saved.setItem(AUTH_SESSION_KEY, JSON.stringify({ access_token: 'legacy', expires_at: 2000000 }));
  await Promise.all([session.start(), session.start()]);
  assert.equal(calls, 1); assert.equal(session.getSnapshot().status, 'signed-in'); assert.deepEqual(session.getSnapshot().user, user);
  assert.equal(session.getAccessToken(), 'fresh'); assert.equal(saved.getItem(AUTH_SESSION_KEY), null); session.dispose();
});

test('쿠키가 없으면(401) 로그인 창 없이 로그아웃 상태, 연결 오류는 복원 실패로 두고 다시 확인할 수 있다', async () => {
  const none = setup({ refresh: async () => { throw unauthorized(); } }).session;
  await none.start();
  assert.deepEqual([none.getSnapshot().status, none.getSnapshot().needsLogin, none.getSnapshot().error, none.getSnapshot().rememberAvailable], ['signed-out', false, '', true]); none.dispose();
  let offline = true;
  const { session } = setup({ refresh: async () => { if (offline) throw new Error('로그인 서버에 연결하지 못했어요.'); return issued('fresh'); } });
  await session.start(); assert.equal(session.getSnapshot().status, 'restore-error'); assert.match(session.getSnapshot().error, /연결/);
  offline = false; await session.retry(); assert.equal(session.getSnapshot().status, 'signed-in'); session.dispose();
});

test('갱신 API가 없는 이전 BE(404)는 로그아웃 상태로 두고, 상태 유지를 보내지 않으며 로그아웃 404를 오류로 보지 않는다', async () => {
  const sent = [], notFound = () => Object.assign(new Error('없음'), { status: 404 });
  const { session } = setup({ refresh: async () => { throw notFound(); }, logout: async () => { throw notFound(); },
    login: async (email, password, rememberMe) => { sent.push(rememberMe); return issued('token'); } });
  await session.start();
  assert.deepEqual([session.getSnapshot().status, session.getSnapshot().rememberAvailable], ['signed-out', false]);
  assert.equal(await session.login(user.email, 'x', true), true); assert.deepEqual(sent, [false]);
  await session.logout(); assert.deepEqual([session.getSnapshot().status, session.getSnapshot().error], ['signed-out', '']); session.dispose();
});

test('로그인은 상태 유지 값을 그대로 보내고, 모양이 다른 응답은 로그인으로 받지 않는다', async () => {
  const sent = [];
  const { session } = setup({ login: async (email, password, rememberMe) => { sent.push(rememberMe); return issued('token'); } });
  assert.equal(await session.login(user.email, 'not-persisted', true), true);
  session.logout(); await session.login(user.email, 'not-persisted'); assert.deepEqual(sent, [true, false]); session.dispose();
  for (const data of [{ ...issued('t'), expires_in: 28801 }, { ...issued('t'), token_type: 'bearer' }, { ...issued('t'), user: { ...user, role: 'admin' } }]) {
    const broken = setup({ login: async () => data }).session;
    assert.equal(await broken.login(user.email, 'x'), false); assert.equal(broken.getAccessToken(), null); assert.match(broken.getSnapshot().error, /응답/); broken.dispose();
  }
});

test('로그아웃은 화면을 바로 비우고, 서버 응답이 끝난 뒤에 다음 로그인을 보낸다', async () => {
  let finish, logins = 0;
  const { session } = setup({ login: async () => { logins++; return issued('token'); }, logout: () => new Promise(done => { finish = done; }) });
  await session.login(user.email, 'x'); assert.equal(logins, 1);
  const leaving = session.logout();
  assert.equal(session.getSnapshot().status, 'signed-out'); assert.equal(session.getAccessToken(), null);
  const again = session.login(user.email, 'x'); await tick(); assert.equal(logins, 1);
  finish(null); await leaving; assert.equal(await again, true); assert.equal(logins, 2); session.dispose();
  const failing = setup({ login: async () => issued('token'), logout: async () => { throw new Error('offline'); } }).session;
  await failing.login(user.email, 'x'); await failing.logout(); assert.match(failing.getSnapshot().error, /새로고침하면 다시 로그인/); failing.dispose();
});

test('복원 실패 화면의 다시 로그인은 서버 로그아웃 없이 이 탭만 비운다', async () => {
  let logouts = 0;
  const { session } = setup({ refresh: async () => { throw new Error('offline'); }, logout: async () => { logouts++; } });
  await session.start(); await session.logout();
  assert.equal(session.getSnapshot().status, 'signed-out'); assert.equal(logouts, 0); session.dispose();
});

test('여러 요청이 동시에 401을 받아도 재발급은 한 번, 늦게 온 옛 토큰에는 지금 토큰을 주고 화면은 다시 그리지 않는다', async () => {
  let release, calls = 0;
  const { session } = setup({ login: async () => issued('old'), refresh: () => { calls++; return new Promise(done => { release = done; }); } });
  await session.login(user.email, 'x'); const revision = session.getSnapshot().revision;
  const both = Promise.all([session.renew('old'), session.renew('old')]); await tick();
  release(issued('new')); assert.deepEqual(await both, ['new', 'new']); assert.equal(calls, 1);
  assert.equal(await session.renew('old'), 'new'); assert.equal(calls, 1);
  assert.equal(session.getSnapshot().revision, revision); assert.equal(session.getSnapshot().status, 'signed-in'); session.dispose();
});

test('재발급이 401이면 로그인 창을 띄우고, 늦게 온 옛 401은 새 로그인을 지우지 않는다', async () => {
  let next = 'old';
  const { session } = setup({ login: async () => issued(next), refresh: async () => { throw unauthorized(); } });
  await session.login(user.email, 'x');
  assert.equal(await session.renew('old'), null); assert.equal(session.getSnapshot().needsLogin, true); assert.equal(session.getAccessToken(), null);
  next = 'new'; await session.login(user.email, 'x');
  session.invalidate('old'); assert.equal(session.getAccessToken(), 'new');
  session.invalidate('new'); assert.equal(session.getSnapshot().needsLogin, true); session.dispose();
});

test('만료 1분 전에 미리 재발급하고, 짧은 토큰은 수명의 절반에, 다른 계정이 오면 화면을 새로 그린다', async () => {
  const replies = [issued('second'), issued('third', other)];
  const { session, timers } = setup({ login: async () => issued('first'), refresh: async () => replies.shift() });
  await session.login(user.email, 'x'); assert.equal(timers.at(-1).ms, 840000);
  const revision = session.getSnapshot().revision;
  await timers.at(-1).fn(); assert.equal(session.getAccessToken(), 'second'); assert.equal(session.getSnapshot().revision, revision);
  await timers.at(-1).fn(); assert.equal(session.getAccessToken(), 'third'); assert.equal(session.getSnapshot().user.user_id, 2);
  assert.equal(session.getSnapshot().revision, revision + 1); session.dispose();
  const short = setup({ login: async () => issued('short', user, 60) });
  await short.session.login(user.email, 'x'); assert.equal(short.timers.at(-1).ms, 30000); short.session.dispose();
});

test('미리 재발급이 연결 오류면 30초 뒤 다시 시도하고, 401이면 로그인 창을 띄운다', async () => {
  let failure = new Error('offline');
  const { session, timers } = setup({ login: async () => issued('first'), refresh: async () => { throw failure; } });
  await session.login(user.email, 'x');
  await timers.at(-1).fn(); assert.equal(timers.at(-1).ms, 30000); assert.equal(session.getAccessToken(), 'first');
  failure = unauthorized(); await timers.at(-1).fn();
  assert.equal(session.getSnapshot().status, 'signed-out'); assert.equal(session.getSnapshot().needsLogin, true); session.dispose();
});

test('재발급 도중 로그아웃하면 늦게 온 응답을 적용하지 않는다', async () => {
  let release;
  const { session } = setup({ refresh: () => new Promise(done => { release = done; }) });
  const pending = session.start(); session.logout(); release(issued('late')); await pending;
  assert.equal(session.getSnapshot().status, 'signed-out'); assert.equal(session.getAccessToken(), null); session.dispose();
});

test('다른 탭의 로그인은 재발급으로 이어받고, 로그아웃은 서버에 다시 묻지 않고 따라간다', async () => {
  const hub = channelHub(), logouts = { a: 0, b: 0 };
  let cookie = false, bRefresh = 0;
  const a = setup({ refresh: async () => { throw unauthorized(); }, login: async () => { cookie = true; return issued('a1'); }, logout: async () => { logouts.a++; cookie = false; } }, { openChannel: hub }).session;
  const b = setup({ refresh: async () => { bRefresh++; if (!cookie) throw unauthorized(); return issued(`b${bRefresh}`); }, logout: async () => { logouts.b++; } }, { openChannel: hub }).session;
  await Promise.all([a.start(), b.start()]); assert.equal(b.getSnapshot().status, 'signed-out');
  await a.login(user.email, 'x'); await tick();
  assert.equal(b.getSnapshot().status, 'signed-in'); assert.equal(b.getAccessToken(), 'b2');
  await a.login(user.email, 'x'); await tick(); assert.equal(bRefresh, 2);
  await a.logout();
  assert.equal(b.getSnapshot().status, 'signed-out'); assert.equal(b.getSnapshot().needsLogin, false); assert.deepEqual(logouts, { a: 1, b: 0 });
  a.dispose(); b.dispose();
});

test('재발급과 로그아웃은 navigator.locks로 탭끼리 차례대로 보낸다', async () => {
  const names = [];
  const { session } = setup({ refresh: async () => issued('fresh'), logout: async () => null }, { locks: () => ({ request: async (name, send) => { names.push(name); return send(); } }) });
  await session.start(); await session.logout();
  assert.deepEqual(names, [AUTH_REFRESH_LOCK, AUTH_REFRESH_LOCK]); session.dispose();
});

test('회원가입은 토큰을 만들지 않고, UTF-8 72바이트·이름·이메일 길이를 검사한다', async () => {
  const valid = { email: user.email, password: '가'.repeat(24), displayName: '검증' };
  assert.equal(signupError(valid), ''); assert.match(signupError({ ...valid, password: '가'.repeat(25) }), /72바이트/);
  assert.ok(signupError({ ...valid, displayName: ' '.repeat(3) }));
  let called = 0;
  const { session } = setup({ signup: async () => { called++; return user; } });
  assert.equal(await session.signup(user.email, 'long-enough', '검증'), true); assert.equal(called, 1);
  assert.equal(session.getSnapshot().status, 'signed-out'); assert.equal(session.getAccessToken(), null); session.dispose();
});

test('인증 API는 로그인, 재발급, 로그아웃만 쿠키를 주고받고 가입과 내 정보는 쿠키를 보내지 않는다', async () => {
  const calls = []; const api = createAuthApi({ baseUrl: 'http://local/api/v1', fetchImpl: async (url, init) => { calls.push({ url, init }); return json(url.endsWith('/auth/logout') ? null : url.includes('/auth/') && !url.endsWith('/signup') ? issued('t') : user); } });
  await api.signup(user.email, 'not-persisted', '검증'); await api.login(` ${user.email} `, 'not-persisted', true); await api.me('synthetic-token');
  assert.equal((await api.refresh()).access_token, 't'); assert.equal(await api.logout(), null);
  assert.deepEqual(calls.map(call => [new URL(call.url).pathname, call.init.method, call.init.credentials]), [
    ['/api/v1/auth/signup', 'POST', 'omit'], ['/api/v1/auth/login', 'POST', 'include'], ['/api/v1/me', 'GET', 'omit'],
    ['/api/v1/auth/refresh', 'POST', 'include'], ['/api/v1/auth/logout', 'POST', 'include']]);
  assert.deepEqual(JSON.parse(calls[1].init.body), { email: user.email, password: 'not-persisted', remember_me: true });
  // 상태 유지를 끄면 remember_me 칸을 빼서 갱신 토큰 전 BE도 받을 수 있게 한다.
  const plain = []; await createAuthApi({ fetchImpl: async (url, init) => { plain.push(JSON.parse(init.body)); return json(issued('t')); } }).login(user.email, 'not-persisted', false);
  assert.deepEqual(plain, [{ email: user.email, password: 'not-persisted' }]);
  assert.equal(calls[2].init.headers.Authorization, 'Bearer synthetic-token');
  for (const index of [0, 1, 3, 4]) assert.equal(calls[index].init.headers.Authorization, undefined);
  for (const index of [3, 4]) assert.equal('body' in calls[index].init, false);
  for (const status of [401, 409, 429]) {
    const rejected = createAuthApi({ fetchImpl: async () => new Response('<html>error</html>', { status }) });
    await assert.rejects(rejected.login(user.email, 'not-persisted'), err => err.status === status);
  }
  const missing = createAuthApi({ fetchImpl: async () => new Response('', { status: 401 }) });
  await assert.rejects(missing.refresh(), err => err.status === 401);
});

test('가입 404는 JSON 여부와 무관하게 가입 중단을 알리고 /me 404와 구분한다', async () => {
  const api = createAuthApi({ fetchImpl: async () => new Response('<html>not found</html>', { status: 404 }) });
  await assert.rejects(api.signup(user.email, 'long-enough', '검증'), error => error.status === 404 && error.code === 'SIGNUP_UNAVAILABLE');
  await assert.rejects(api.me('token'), error => error.status === 404 && error.code !== 'SIGNUP_UNAVAILABLE');
});

test('가입 중단은 현재 세션의 가입 재요청만 막고 로그인·로그아웃은 유지한다', async () => {
  let signupCalls = 0;
  const api = { signup: async () => { signupCalls++; throw Object.assign(new Error('가입 중단'), { status: 404, code: 'SIGNUP_UNAVAILABLE' }); }, login: async () => issued('token') };
  const { session } = setup(api);
  assert.equal(await session.signup(user.email, 'long-enough', '검증'), false);
  assert.equal(session.getSnapshot().signupAvailable, false);
  assert.equal(await session.signup(user.email, 'long-enough', '검증'), false); assert.equal(signupCalls, 1);
  assert.equal(await session.login(user.email, 'long-enough'), true);
  assert.equal(session.getSnapshot().status, 'signed-in'); session.logout();
  assert.equal(session.getSnapshot().signupAvailable, false); assert.equal(session.getAccessToken(), null); session.dispose();
  const nextPage = setup(api).session;
  assert.equal(nextPage.getSnapshot().signupAvailable, true); nextPage.dispose();
});


test('로그인 흔적이 없는 첫 방문은 갱신 요청 없이 로그아웃 상태다', async () => {
  let calls = 0;
  const { session, hintSaved } = setup({ refresh: async () => { calls++; return issued('fresh'); } });
  hintSaved.removeItem(AUTH_HINT_KEY);
  await session.start(); await session.retry();
  assert.equal(calls, 0); assert.equal(session.getSnapshot().status, 'signed-out'); session.dispose();
});
test('성공한 로그인은 표시만 저장하고 갱신 401·실제 로그아웃만 표시를 지운다', async () => {
  const { session, hintSaved, saved } = setup({ login: async () => issued('secret'), refresh: async () => { throw unauthorized(); }, logout: async () => null });
  hintSaved.removeItem(AUTH_HINT_KEY); await session.login(user.email, 'password');
  assert.equal(hintSaved.getItem(AUTH_HINT_KEY), '1'); assert.equal(saved.getItem(AUTH_SESSION_KEY), null);
  session.invalidate('secret'); assert.equal(hintSaved.getItem(AUTH_HINT_KEY), '1', '메모리만 비우는 invalidate는 쿠키 흔적을 보존');
  await session.retry(); assert.equal(hintSaved.getItem(AUTH_HINT_KEY), null);
  await session.login(user.email, 'password'); await session.logout(); assert.equal(hintSaved.getItem(AUTH_HINT_KEY), null); session.dispose();
});
test('흔적이 없어도 다른 탭의 로그인 알림은 재발급해 이어받는다', async () => {
  const hub = channelHub(); let calls = 0;
  const a = setup({ login: async () => issued('a') }, { openChannel: hub });
  const b = setup({ refresh: async () => { calls++; return issued('b'); } }, { openChannel: hub });
  b.hintSaved.removeItem(AUTH_HINT_KEY); await b.session.start();
  await a.session.login(user.email, 'password'); await tick();
  assert.equal(calls, 1); assert.equal(b.session.getSnapshot().status, 'signed-in'); assert.equal(b.hintSaved.getItem(AUTH_HINT_KEY), '1');
  a.session.dispose(); b.session.dispose();
});
