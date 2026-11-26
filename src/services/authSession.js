import { createAuthApi, validAuthUser, signupError } from './authApi.js';
export const AUTH_SESSION_KEY = '5pus-auth-session-v1';
const env = import.meta.env || {};
export const authEnabled = env.VITE_AUTH_ENABLED === 'true' || env.VITE_COST_API_ENABLED === 'true'
  || (env.VITE_AGENT_MODE || (env.VITE_AGENT_ENDPOINT ? 'api' : 'demo')) === 'api';
export function createAuthSession({ api, storage = () => typeof window === 'undefined' ? null : window.sessionStorage,
  now = () => Date.now(), schedule = setTimeout, unschedule = clearTimeout } = {}) {
  let token = null, expiresAt = 0, attempt = 0, timer = 0, active = null, started = false;
  let state = { status: 'signed-out', user: null, error: '', notice: '', needsLogin: false, signupAvailable: true, revision: 0 };
  const subscribers = new Set();
  const emit = patch => { state = { ...state, ...patch }; subscribers.forEach(fn => fn()); };
  const erase = () => { try { storage()?.removeItem(AUTH_SESSION_KEY); } catch { /* 저장 제한 */ } };
  function signOut(error = '', needsLogin = false) {
    attempt++; active?.abort(); active = null; unschedule(timer); timer = 0; token = null; expiresAt = 0; erase();
    emit({ status: 'signed-out', user: null, error, notice: '', needsLogin, revision: state.revision + 1 });
  }
  function invalidate(expectedToken) {
    if (expectedToken && expectedToken !== token) return;
    signOut('로그인이 만료됐어요. 다시 로그인해 주세요.', true);
  }
  function getAccessToken() {
    if (token && expiresAt <= now()) invalidate(token);
    return token;
  }
  function expireLater() {
    unschedule(timer); const expected = token;
    timer = schedule(() => { if (token === expected) invalidate(expected); }, Math.max(0, expiresAt - now()));
  }
  async function start() {
    if (started) return; started = true;
    let saved;
    try { saved = JSON.parse(storage()?.getItem(AUTH_SESSION_KEY) || 'null'); } catch { erase(); return; }
    if (!saved) return;
    if (typeof saved.access_token !== 'string' || !saved.access_token || !Number.isFinite(saved.expires_at) || saved.expires_at <= now() || saved.expires_at > now() + 28800000) { signOut('로그인이 만료됐어요. 다시 로그인해 주세요.', true); return; }
    token = saved.access_token; expiresAt = saved.expires_at;
    const request = ++attempt, controller = new AbortController(); active = controller;
    emit({ status: 'checking', error: '', user: null }); expireLater();
    try {
      const user = await api.me(token, controller.signal);
      if (request !== attempt || controller.signal.aborted) return;
      if (!validAuthUser(user)) throw new Error('로그인 정보를 확인할 수 없어요.');
      emit({ status: 'signed-in', user, error: '', needsLogin: false, revision: state.revision + 1 });
    } catch (error) {
      if (request === attempt && !controller.signal.aborted) {
        if (error.status === 401) signOut(error.message, true);
        else emit({ status: 'restore-error', user: null, error: error.message });
      }
    }
    finally { if (request === attempt) active = null; }
  }
  async function login(email, password) {
    if (state.status === 'loading') return false;
    active?.abort(); const controller = new AbortController(); active = controller;
    const request = ++attempt;
    emit({ status: 'loading', error: '', notice: '' });
    try {
      const data = await api.login(email, password, controller.signal);
      if (request !== attempt || controller.signal.aborted) return false;
      if (typeof data?.access_token !== 'string' || !data.access_token || data.token_type !== 'Bearer' || !Number.isFinite(data.expires_in) || data.expires_in <= 0 || data.expires_in > 28800 || !validAuthUser(data.user)) throw new Error('로그인 응답을 확인할 수 없어요.');
      token = data.access_token; expiresAt = now() + data.expires_in * 1000;
      try { storage()?.setItem(AUTH_SESSION_KEY, JSON.stringify({ access_token: token, expires_at: expiresAt })); } catch { /* 제한된 브라우저에서는 현재 화면의 세션만 사용 */ }
      expireLater();
      emit({ status: 'signed-in', user: data.user, error: '', notice: '', needsLogin: false, revision: state.revision + 1 });
      return true;
    } catch (error) {
      if (request === attempt && !controller.signal.aborted) signOut(error.message, state.needsLogin);
      return false;
    } finally { if (request === attempt) active = null; }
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
    logout: () => signOut(), invalidate, getAccessToken,
    requireLogin: () => { if (state.status !== 'signed-in' || !getAccessToken()) emit({ needsLogin: true }); },
    dismissLogin: () => emit({ needsLogin: false }),
    retry: () => { started = false; return start(); },
    dispose: () => { active?.abort(); unschedule(timer); subscribers.clear(); },
  };
}
export const authSession = createAuthSession({ api: createAuthApi({ baseUrl: env.VITE_AUTH_API_BASE_URL || '/api/v1' }) });
