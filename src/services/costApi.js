// 2026-11-26 | 5PU5/backend dev 6284d62의 Auth/Cost DTO 계약. 토큰은 호출 시점에만 읽는다.
export class CostApiError extends Error {
  constructor(message, status = 0, details = [], code = '') { super(message); this.name = 'CostApiError'; this.status = status; this.details = details; this.code = code; }
}
const resultError = () => new CostApiError('계산 서버의 응답을 확인할 수 없어요. 다시 시도해 주세요.');
export function validateCostResult(data) {
  if (!data || !['monthly_opex_krw', 'monthly_depreciation_krw', 'monthly_total_cost_krw', 'paid_gpu_hours', 'cost_per_gpu_hour_krw', 'recommended_price_krw', 'recommended_price_usd', 'applied_target_margin_rate'].every(key => typeof data[key] === 'number' && Number.isFinite(data[key]) && data[key] >= 0)
    || !Array.isArray(data.strategies) || data.strategies.some(item => !['aggressive', 'balanced', 'premium'].includes(item.strategy) || !Number.isFinite(item.price_krw) || item.price_krw < 0)) throw resultError();
  const warnings = data.warnings === undefined ? [] : data.warnings;
  if (!Array.isArray(warnings) || warnings.some(item => !item || typeof item.code !== 'string' || !item.code.trim()
    || !(item.field === null || typeof item.field === 'string') || typeof item.message !== 'string' || !item.message.trim())) throw resultError();
  return { ...data, warnings };
}
export function createCostApi({ baseUrl = '/api/v1', getAccessToken = () => null, onUnauthorized = () => {}, renewAccessToken = async () => null, fetchImpl = fetch } = {}) {
  const base = baseUrl.replace(/\/$/, '');
  async function request(path, { method = 'GET', body, signal, auth = true } = {}) {
    let token = auth ? getAccessToken() : null;
    if (auth && !token) throw new CostApiError('로그인이 필요해요.', 401);
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
    try {
      const send = () => fetchImpl(`${base}${path}`, { method, signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
        credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}) });
      let response = await send();
      // 401이면 갱신 토큰으로 새 access 토큰을 받아 한 번만 다시 보낸다. 인증에서 거절된 요청이라 POST를 다시 보내도 두 번 저장되지 않는다.
      if (response.status === 401 && auth) { const fresh = await renewAccessToken(token); if (fresh && fresh !== token) { token = fresh; response = await send(); } }
      if (response.status === 401) {
        if (auth && getAccessToken() === token) onUnauthorized(token);
        throw new CostApiError(auth ? '로그인이 만료됐어요. 다시 로그인해 주세요.' : '이메일과 비밀번호를 확인해 주세요.', 401);
      }
      let payload;
      try { payload = await response.json(); } catch { throw resultError(); }
      if (!response.ok || payload?.success !== true) {
        const message = response.status >= 500 ? '서버에서 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' : payload?.error?.message || '요청을 처리하지 못했어요.';
        // 2026-12-04 | 견적이 쓰는 기록 삭제(409 RESOURCE_IN_USE)처럼 화면 분기가 필요한 경우를 위해 code를 함께 넘긴다.
        throw new CostApiError(message, response.status, payload?.error?.details || [], payload?.error?.code || '');
      }
      return payload.data;
    } catch (error) {
      if (error instanceof CostApiError || signal?.aborted) throw error;
      throw new CostApiError(controller.signal.aborted ? '응답이 늦어 요청을 중단했어요. 다시 시도해 주세요.' : '서버에 연결하지 못했어요. 연결 상태를 확인해 주세요.');
    } finally { clearTimeout(timer); }
  }
  const recordPath = id => {
    if (!/^\d+$/.test(String(id)) || Number(id) <= 0) throw new CostApiError('기록 번호를 확인해 주세요.');
    return `/me/cost-calculations/${id}`;
  };
  return {
    login: (email, password, signal) => request('/auth/login', { method: 'POST', body: { email, password }, auth: false, signal }),
    calculate: async (input, signal) => validateCostResult(await request('/cost/calculate', { method: 'POST', body: input, signal })),
    save: async (input, signal) => { const record = await request('/me/cost-calculations', { method: 'POST', body: input, signal }); return { ...record, result: validateCostResult(record?.result) }; },
    patch: async (id, changes, signal) => { const record = await request(recordPath(id), { method: 'PATCH', body: changes, signal }); return { ...record, result: validateCostResult(record?.result) }; },
    list: (page = 0, signal, size = 20) => request(`/me/cost-calculations?page=${page}&size=${size}`, { signal }),
    detail: async (id, signal) => { const record = await request(recordPath(id), { signal }); return { ...record, result: validateCostResult(record?.result) }; },
    remove: (id, signal) => request(recordPath(id), { method: 'DELETE', signal }),
  };
}
