// 2026-12-04 | 견적 API(BE docs/quote-api-contract.md). 토큰은 호출할 때만 읽는다.
// 2026-12-07 | BE PR #118 기준 API 5개(QUOTE-001~005)만 쓴다. 고객, 판, 이력, 미리 계산, Idempotency-Key는 BE에서 빠졌다.
export class QuoteApiError extends Error {
  constructor(message, { status = 0, code = '', details = [] } = {}) {
    super(message); this.name = 'QuoteApiError'; this.status = status; this.code = code; this.details = details;
  }
}

const positiveId = value => {
  if (!/^\d+$/.test(String(value)) || Number(value) <= 0) throw new QuoteApiError('견적 번호를 확인해 주세요.');
  return String(value);
};
const page = data => {
  if (!data || !Array.isArray(data.items) || typeof data.has_next !== 'boolean') throw new QuoteApiError('목록 응답을 확인할 수 없어요.');
  return data;
};
const quoteDetail = data => {
  if (!data || !Number.isSafeInteger(data.quote_id) || typeof data.status !== 'string' || !Array.isArray(data.next_statuses)
    || !Array.isArray(data.lines) || !data.totals || typeof data.totals !== 'object') throw new QuoteApiError('견적 응답을 확인할 수 없어요.');
  return data;
};

export function createQuoteApi({ baseUrl = '/api/v1', getAccessToken = () => null, onUnauthorized = () => {}, renewAccessToken = async () => null, fetchImpl = (...args) => fetch(...args), timeoutMs = 20000 } = {}) {
  const base = baseUrl.replace(/\/$/, '');
  async function request(path, { method = 'GET', body, signal } = {}) {
    let token = getAccessToken();
    if (!token) throw new QuoteApiError('로그인이 필요해요.', { status: 401, code: 'UNAUTHORIZED' });
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const send = () => fetchImpl(`${base}${path}`, {
        method, credentials: 'omit', cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      let response = await send();
      // 401이면 갱신 토큰으로 새 access 토큰을 받아 한 번만 다시 보낸다. 인증에서 거절된 요청이라 POST를 다시 보내도 두 번 저장되지 않는다.
      if (response.status === 401) { const fresh = await renewAccessToken(token); if (fresh && fresh !== token) { token = fresh; response = await send(); } }
      if (response.status === 401) {
        if (getAccessToken() === token) onUnauthorized(token);
        throw new QuoteApiError('로그인이 만료됐어요. 다시 로그인해 주세요.', { status: 401, code: 'UNAUTHORIZED' });
      }
      let payload;
      try { payload = await response.json(); } catch { throw new QuoteApiError('서버 응답을 확인할 수 없어요. 다시 시도해 주세요.', { status: response.status }); }
      if (!response.ok || payload?.success !== true) {
        const message = response.status >= 500 ? '서버에서 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' : payload?.error?.message || '요청을 처리하지 못했어요.';
        throw new QuoteApiError(message, { status: response.status, code: payload?.error?.code || '', details: Array.isArray(payload?.error?.details) ? payload.error.details : [] });
      }
      return payload.data;
    } catch (error) {
      if (error instanceof QuoteApiError || signal?.aborted) throw error;
      // 요청 키가 없어 시간 초과 뒤 다시 누르면 초안이 하나 더 생길 수 있다. 목록을 먼저 확인하도록 안내한다.
      throw new QuoteApiError(controller.signal.aborted ? '응답이 늦어 요청을 중단했어요. 목록에서 저장됐는지 확인한 뒤 다시 시도해 주세요.' : '서버에 연결하지 못했어요. 연결 상태를 확인해 주세요.', { code: controller.signal.aborted ? 'TIMEOUT' : 'NETWORK' });
    } finally { clearTimeout(timer); }
  }
  const quotePath = id => `/me/quotes/${positiveId(id)}`;
  const methods = {
    listQuotes: async ({ page: index = 0, size = 20 } = {}, signal) => page(await request(`/me/quotes?page=${index}&size=${size}`, { signal })),
    getQuote: async (id, signal) => quoteDetail(await request(quotePath(id), { signal })),
    createQuote: async (body, signal) => quoteDetail(await request('/me/quotes', { method: 'POST', body, signal })),
    // JSON Merge Patch: 보낸 칸만 바뀌고 null은 비운다. 상태도 같은 요청으로 바꾼다.
    updateQuote: async (id, body, signal) => quoteDetail(await request(quotePath(id), { method: 'PATCH', body, signal })),
    deleteQuote: (id, signal) => request(quotePath(id), { method: 'DELETE', signal }),
  };
  // 잘못된 번호 같은 입력 오류도 화면에서는 똑같이 거절된 Promise로 받게 한다.
  return Object.fromEntries(Object.entries(methods).map(([name, method]) => [name, async (...args) => method(...args)]));
}
