import { GPU_MODELS } from '../utils/gpuModels.js';
// v0.4 인증: 로그인·가입은 공개, /me만 토큰 필요. 오류 본문에 비밀번호를 포함하지 않는다.
// 2026-12-07 | 로그인, 재발급, 로그아웃만 갱신 토큰 쿠키(Path=/api/v1/auth)를 주고받는다. 다른 요청은 쿠키를 보내지 않는다.
export class AuthApiError extends Error {
  constructor(message, status = 0, details = [], code = '') { super(message); this.name = 'AuthApiError'; this.status = status; this.details = details; this.code = code; }
}
export function validAuthUser(user) {
  return !!user && Number.isSafeInteger(user.user_id) && user.user_id > 0 && typeof user.email === 'string'
    && typeof user.display_name === 'string' && ['user', 'demo'].includes(user.role);
}
export function signupError({ email, password, displayName }) {
  if (!email?.trim() || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return '이메일을 확인해 주세요.';
  if (typeof password !== 'string' || Array.from(password).length < 8 || new TextEncoder().encode(password).length > 72) return '비밀번호는 8자 이상, UTF-8 기준 72바이트 이하로 입력해 주세요.';
  if (!displayName?.trim() || displayName.trim().length > 30) return '이름은 1~30자로 입력해 주세요.';
  return '';
}
export function createAuthApi({ baseUrl = '/api/v1', fetchImpl = fetch } = {}) {
  async function request(path, { body, token, signal, method, credentials = 'omit' } = {}) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}${path}`, {
        method: method || (body ? 'POST' : 'GET'), credentials, cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (response.status === 404 && path === '/auth/signup') throw new AuthApiError('지금은 가입을 받지 않아요. 기존 계정으로 로그인해 주세요.', 404, [], 'SIGNUP_UNAVAILABLE');
      if (response.status === 401) throw new AuthApiError(path === '/auth/login' ? '이메일과 비밀번호를 확인해 주세요.' : '로그인이 만료됐어요. 다시 로그인해 주세요.', 401);
      if (response.status === 429) throw new AuthApiError('로그인 시도가 많아요. 잠시 후 다시 시도해 주세요.', 429);
      if (response.status === 409) throw new AuthApiError('이미 가입된 이메일이에요. 로그인해 주세요.', 409);
      let payload;
      try { payload = await response.json(); } catch { throw new AuthApiError('로그인 서버의 응답을 확인할 수 없어요.', response.status); }
      if (!response.ok || payload?.success !== true) throw new AuthApiError(response.status >= 500 ? '서버에서 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' : payload?.error?.message || '요청을 처리하지 못했어요.', response.status, payload?.error?.details || []);
      return payload.data;
    } catch (error) {
      if (error instanceof AuthApiError || signal?.aborted) throw error;
      throw new AuthApiError(controller.signal.aborted ? '응답이 늦어 요청을 중단했어요.' : '로그인 서버에 연결하지 못했어요.');
    } finally { clearTimeout(timer); }
  }
  return {
    getGpuTabs: async (token, signal) => validateGpuTabs(await request('/me/gpu-tabs', { token, signal })),
    saveGpuTabs: async (tabs, token, signal) => validateGpuTabs(await request('/me/gpu-tabs', { method: 'PUT', token, body: { gpu_models: tabs }, signal }), tabs),
    // 갱신 토큰 전 BE는 모르는 칸을 400으로 거절하므로 상태 유지를 켤 때만 remember_me를 보낸다. 갱신 토큰 BE는 빠지면 false로 읽는다.
    login: (email, password, rememberMe, signal) => request('/auth/login', { body: { email: email.trim(), password, ...(rememberMe === true ? { remember_me: true } : {}) }, credentials: 'include', signal }),
    refresh: signal => request('/auth/refresh', { method: 'POST', credentials: 'include', signal }),
    logout: signal => request('/auth/logout', { method: 'POST', credentials: 'include', signal }),
    signup: (email, password, displayName, signal) => request('/auth/signup', { body: { email: email.trim(), password, display_name: displayName.trim() }, signal }),
    me: (token, signal) => request('/me', { token, signal }),
  };
}

function validateGpuTabs(data, expected) {
  const tabs = data?.gpu_models;
  if (typeof data?.saved !== 'boolean' || !Array.isArray(tabs) || (!data.saved && tabs.length)
    || !tabs.every(model => GPU_MODELS.includes(model)) || new Set(tabs).size !== tabs.length
    || (expected && (!data.saved || JSON.stringify(tabs) !== JSON.stringify(expected)))) {
    throw new AuthApiError('저장된 GPU 탭 구성을 확인할 수 없어요.');
  }
  return data;
}
