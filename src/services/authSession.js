import { createAuthApi, validAuthUser, signupError } from './authApi.js';
// 2026-12-07 | 예전 판이 sessionStorage에 두던 access 토큰 자리. 이제는 읽지 않고 남은 값만 지운다.
export const AUTH_SESSION_KEY = '5pus-auth-session-v1';
export const AUTH_HINT_KEY = '5pus-auth-hint';
export const AUTH_REFRESH_LOCK = '5pus-auth-refresh';
export const AUTH_CHANNEL = '5pus-auth';
import { getPublicSettings } from './publicSettings.js';
const settings = getPublicSettings();
export const authEnabled = settings.authEnabled;
const EXPIRED = '로그인이 만료됐어요. 다시 로그인해 주세요.';
function sessionData(data) {
  if (typeof data?.access_token !== 'string' || !data.access_token || data.token_type !== 'Bearer' || !Number.isFinite(data.expires_in) || data.expires_in <= 0 || data.expires_in > 28800 || !validAuthUser(data.user)) throw new Error('로그인 응답을 확인할 수 없어요.');
  return data;
}
// 2026-12-07 | BE PR #120 갱신 토큰. access 토큰은 메모리에만 두고, 새로고침이나 만료 때는 HttpOnly 쿠키로 /auth/refresh를 불러 다시 받는다.
export function createAuthSession({ api, storage = () => typeof window === 'undefined' ? null : window.sessionStorage,
  hintStorage = () => typeof window === 'undefined' ? null : window.localStorage,
  now = () => Date.now(), schedule = setTimeout, unschedule = clearTimeout,
  locks = () => globalThis.navigator?.locks, openChannel = () => typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(AUTH_CHANNEL) } = {}) {
  let token = null, expiresAt = 0, attempt = 0, timer = 0, active = null, started = false, refreshing = null, leaving = null, channel;
  let state = { status: 'signed-out', user: null, error: '', notice: '', needsLogin: false, signupAvailable: true, rememberAvailable: true, revision: 0 };
  const subscribers = new Set();
  const emit = patch => { state = { ...state, ...patch }; subscribers.forEach(fn => fn()); };
  const erase = () => { try { storage()?.removeItem(AUTH_SESSION_KEY); } catch { /* 저장 제한 */ } };
  const hasHint = () => { try { return hintStorage()?.getItem(AUTH_HINT_KEY) === '1'; } catch { return false; } };
  const hint = present => { try { if (present) hintStorage()?.setItem(AUTH_HINT_KEY, '1'); else hintStorage()?.removeItem(AUTH_HINT_KEY); } catch { /* 저장 제한 */ } };
  const post = message => { try { channel?.postMessage(message); } catch { /* 닫힌 채널 */ } };
  // 같은 쿠키를 쓰는 탭끼리 갱신 요청이 겹치면 회전된 옛 토큰을 보내게 되므로 브라우저 잠금으로 차례대로 보낸다.
  const exclusive = send => { const lock = locks(); return lock?.request ? lock.request(AUTH_REFRESH_LOCK, send) : send(); };
  function signOut(error = '', needsLogin = false) {
    attempt++; active?.abort(); active = null; unschedule(timer); timer = 0; token = null; expiresAt = 0; erase();
    emit({ status: 'signed-out', user: null, error, notice: '', needsLogin, revision: state.revision + 1 });
  }
  function invalidate(expectedToken) {
    if (expectedToken && expectedToken !== token) return;
    signOut(EXPIRED, true);
  }
  // 같은 계정의 토큰만 바뀌면 revision을 올리지 않는다. 올리면 원가 기록, 채팅, 즐겨찾기가 처음부터 다시 그려진다.
  function adopt(data) {
    const same = state.status === 'signed-in' && state.user?.user_id === data.user.user_id;
    hint(true); token = data.access_token; expiresAt = now() + data.expires_in * 1000; refreshLater();
    if (!same) emit({ status: 'signed-in', user: data.user, error: '', notice: '', needsLogin: false, revision: state.revision + 1 });
    else if (JSON.stringify(state.user) !== JSON.stringify(data.user)) emit({ user: data.user });
  }
  // 한 탭 안에서는 요청 하나만 보낸다. 도중에 로그인이나 로그아웃이 있었으면 결과를 버린다.
  function refreshSession() {
    if (refreshing) return refreshing;
    const request = attempt;
    refreshing = (async () => {
      try {
        const data = sessionData(await exclusive(() => api.refresh()));
        if (request !== attempt) return { stale: true };
        adopt(data); return { token };
      } catch (error) { return request !== attempt ? { stale: true } : { error }; }
    })().finally(() => { refreshing = null; });
    return refreshing;
  }
  // 만료 1분 전(짧은 토큰은 수명의 절반)에 미리 새로 받는다. 연결 오류면 만료 전까지 30초마다 다시 시도한다.
  function refreshLater(delay) {
    unschedule(timer); const expected = token, lifetime = expiresAt - now();
    timer = schedule(async () => {
      if (token !== expected) return;
      const result = await refreshSession();
      if (result.stale || result.token) return;
      if (result.error.status === 401) { hint(false); signOut(EXPIRED, true); }
      else if (token === expected && now() + 30000 < expiresAt) refreshLater(30000);
    }, delay ?? Math.max(0, lifetime - Math.min(60000, lifetime / 2)));
  }
  // API가 401을 받으면 부른다. 새 토큰을 돌려주면 그 요청을 한 번만 다시 보내고, null이면 로그인 만료로 끝낸다.
  async function renew(stale) {
    if (token && token !== stale) return token;
    if (!token && !refreshing) return null;
    const result = await refreshSession();
    if (result.token) return result.token;
    if (result.stale) return token;
    if (result.error.status === 401) { hint(false); signOut(EXPIRED, true); }
    return null;
  }
  function listen() {
    if (channel !== undefined) return;
    try { channel = openChannel() || null; } catch { channel = null; }
    if (!channel) return;
    channel.onmessage = ({ data }) => {
      // 다른 탭의 로그아웃은 서버에서 이미 쿠키를 지웠으므로 이 탭은 메모리만 비운다.
      if (data?.type === 'logout') { hint(false); if (['signed-in', 'checking', 'restore-error'].includes(state.status)) signOut(); }
      // 다른 탭의 로그인은 같은 쿠키를 쓰므로 재발급으로 그대로 이어받는다.
      else if (data?.type === 'login' && state.status !== 'loading' && !(state.status === 'signed-in' && state.user?.user_id === data.user_id)) refreshSession();
    };
  }
  async function start() {
    if (started) return; started = true;
    erase(); listen();
    if (!hasHint()) { emit({ status: 'signed-out', user: null, error: '' }); return; }
    emit({ status: 'checking', error: '', user: null });
    const result = await refreshSession();
    if (result.stale || result.token) return;
    // 쿠키가 없거나 만료된 경우(401)는 처음 방문과 같다. 갱신 API가 없는 이전 BE(404)도 로그아웃 상태로 두고, 상태 유지 체크는 숨긴다.
    if (result.error.status === 401) hint(false);
    if ([401, 404].includes(result.error.status)) emit({ status: 'signed-out', user: null, error: '', ...(result.error.status === 404 ? { rememberAvailable: false } : {}) });
    else emit({ status: 'restore-error', user: null, error: result.error.message });
  }
  async function login(email, password, rememberMe = false) {
    if (state.status === 'loading') return false;
    listen();
    active?.abort(); const controller = new AbortController(); active = controller;
    const request = ++attempt;
    emit({ status: 'loading', error: '', notice: '' });
    try {
      // 직전 로그아웃 응답이 새 쿠키를 지우지 않도록 그 요청이 끝난 뒤 로그인한다.
      await leaving;
      const data = sessionData(await api.login(email, password, rememberMe === true && state.rememberAvailable, controller.signal));
      if (request !== attempt || controller.signal.aborted) return false;
      adopt(data); post({ type: 'login', user_id: data.user.user_id });
      return true;
    } catch (error) {
      if (request === attempt && !controller.signal.aborted) signOut(error.message, state.needsLogin);
      return false;
    } finally { if (request === attempt) active = null; }
  }
  // 화면은 바로 로그아웃 상태로 바꾸고, 서버에 갱신 토큰 폐기를 알린다. 실패하면 새로고침 때 다시 로그인될 수 있어 알린다.
  // 로그인 전이나 복원 실패 화면의 "다시 로그인"은 이 탭 메모리만 비운다. 다른 탭과 서버 쿠키는 건드리지 않는다.
  // 갱신 API가 없는 이전 BE(404)는 지울 서버 로그인이 없으므로 실패로 보지 않는다.
  function logout() {
    if (state.status !== 'signed-in') { signOut(); return Promise.resolve(); }
    hint(false); signOut(); post({ type: 'logout' });
    const request = attempt;
    const pending = leaving = Promise.resolve().then(() => exclusive(() => api.logout?.())).then(() => true, error => error?.status === 404)
      .then(ok => { if (!ok && request === attempt) emit({ error: '서버에 로그아웃을 알리지 못했어요. 새로고침하면 다시 로그인될 수 있으니 연결을 확인해 주세요.' }); })
      .finally(() => { if (leaving === pending) leaving = null; });
    return pending;
  }
  async function signup(email, password, displayName) {
    if (!state.signupAvailable) return false;
    if (state.status === 'loading') return false;
    const invalid = signupError({ email, password, displayName });
    if (invalid) { emit({ error: invalid, notice: '' }); return false; }
    active?.abort(); const controller = new AbortController(); active = controller;
    const request = ++attempt; emit({ status: 'loading', error: '', notice: '' });
    try {
      const user = await api.signup(email, password, displayName, controller.signal);
      if (request !== attempt || controller.signal.aborted) return false;
      if (!validAuthUser(user)) throw new Error('가입 응답을 확인할 수 없어요.');
      // 가입 응답에는 토큰이 없다. 자동 로그인으로 바꾸지 않는다.
      emit({ status: 'signed-out', user: null, error: '', notice: '가입했어요. 이메일과 비밀번호로 로그인해 주세요.' });
      return true;
    } catch (error) {
      if (request === attempt && !controller.signal.aborted) emit({ status: 'signed-out', error: error.code === 'SIGNUP_UNAVAILABLE' ? '' : error.message,
        ...(error.code === 'SIGNUP_UNAVAILABLE' ? { signupAvailable: false } : {}) });
      return false;
    }
    finally { if (request === attempt) active = null; }
  }
  return { getSnapshot: () => state, subscribe: fn => { subscribers.add(fn); return () => subscribers.delete(fn); }, start, login, signup,
    logout, invalidate, renew, getAccessToken: () => token,
    requireLogin: () => { if (state.status !== 'signed-in' || !token) emit({ needsLogin: true }); },
    dismissLogin: () => emit({ needsLogin: false }),
    retry: () => { started = false; return start(); },
    dispose: () => { attempt++; active?.abort(); unschedule(timer); subscribers.clear(); try { channel?.close(); } catch { /* 이미 닫힘 */ } channel = null; },
  };
}
export const authSession = createAuthSession({ api: createAuthApi({ baseUrl: settings.authApiBaseUrl }) });
