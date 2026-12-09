// 2026-12-09 | 뉴스 키워드 알림 API(BE docs/news-alert-api-contract.md, backend #136·V18).
// 화면 없이 쓰는 함수만 둔다. 토큰은 호출할 때만 읽고 401이면 한 번 갱신해 다시 보낸다(quoteApi.js와 같은 방식).
export class NewsAlertApiError extends Error {
  constructor(message, { status = 0, code = '', details = [] } = {}) {
    super(message); this.name = 'NewsAlertApiError'; this.status = status; this.code = code; this.details = details;
  }
}

// BE NewsAlertRules와 같은 기준. 화면에서 저장 전에 미리 알려 주는 용도이고 최종 판단은 BE가 한다.
export const NEWS_ALERT_RULES = Object.freeze({ maxKeywords: 10, minLength: 2, maxLength: 30, notificationPageMax: 50 });

const text = value => typeof value === 'string' && value.trim().length > 0;
const isoTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const isoDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(day.getTime()) && day.toISOString().startsWith(value);
};
const count = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => Number.isSafeInteger(value) && value > 0;
const webUrl = value => {
  try { return text(value) && ['https:', 'http:'].includes(new URL(value).protocol) ? value.trim() : null; } catch { return null; }
};
const malformed = () => new NewsAlertApiError('알림 서버의 응답을 확인할 수 없어요. 다시 시도해 주세요.', { code: 'INVALID_RESPONSE' });
// 줄바꿈·제어 문자(BE도 거부).
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

// 저장 전 검사. 통과하면 앞뒤 공백을 지운 키워드 목록, 아니면 BE 9절과 같은 문구와 자리(field)를 돌려준다.
export function checkNewsAlertKeywords(keywords) {
  const fail = (field, message) => ({ keywords: null, error: { field, message } });
  if (!Array.isArray(keywords)) return fail('keywords', '필수 입력값입니다.');
  if (keywords.length > NEWS_ALERT_RULES.maxKeywords) return fail('keywords', `키워드는 ${NEWS_ALERT_RULES.maxKeywords}개까지 저장할 수 있습니다.`);
  const seen = new Set();
  const trimmed = [];
  for (const [index, value] of keywords.entries()) {
    const field = `keywords[${index}]`;
    if (typeof value !== 'string') return fail(field, '키워드를 입력해 주세요.');
    // BE처럼 앞뒤 공백(끝의 줄바꿈 포함)을 먼저 지우고, 가운데 남은 제어 문자만 거부한다.
    const keyword = value.trim();
    if (CONTROL.test(keyword)) return fail(field, '줄바꿈이나 제어 문자는 넣을 수 없습니다.');
    const length = [...keyword].length;
    if (length < NEWS_ALERT_RULES.minLength || length > NEWS_ALERT_RULES.maxLength) {
      return fail(field, `키워드는 ${NEWS_ALERT_RULES.minLength}자 이상 ${NEWS_ALERT_RULES.maxLength}자 이하로 입력해 주세요.`);
    }
    const key = keyword.toLowerCase();
    if (seen.has(key)) return fail(field, '같은 키워드가 이미 있습니다.');
    seen.add(key);
    trimmed.push(keyword);
  }
  return { keywords: trimmed, error: null };
}

export function normalizeNewsAlertSettings(data) {
  if (!data || typeof data.enabled !== 'boolean' || !Array.isArray(data.keywords) || !data.keywords.every(text)) throw malformed();
  return { enabled: data.enabled, keywords: [...data.keywords] };
}

export function normalizeUnreadCount(data) {
  if (!data || !count(data.unread_count)) throw malformed();
  return data.unread_count;
}

// 화면용 알림 한 건. 기사 필드 이름은 뉴스 목록(newsArticles.js)과 맞춘다: publisher→source, published_on→date.
export function normalizeNotification(row) {
  if (!row || !positive(row.id) || !text(row.type) || !isoTime(row.created_at) || typeof row.read !== 'boolean'
    || !Array.isArray(row.keywords) || !row.keywords.every(text)) return null;
  const article = row.article;
  const url = webUrl(article?.url);
  if (!article || !positive(article.id) || !text(article.title) || !text(article.publisher) || !url) return null;
  return {
    id: row.id, type: row.type, createdAt: row.created_at, read: row.read, keywords: [...row.keywords],
    article: { id: String(article.id), title: article.title.trim(), source: article.publisher.trim(), url,
      date: isoDate(article.published_on) ? article.published_on : null },
  };
}

// 형식이 틀린 알림 한 건은 건너뛰고(뉴스 목록과 같은 기준), 응답 틀이 틀리면 오류로 처리한다.
export function normalizeNotificationPage(data) {
  if (!data || !Array.isArray(data.notifications) || !count(data.unread_count)) throw malformed();
  const cursor = data.next_before_id ?? null;
  if (cursor !== null && !positive(cursor)) throw malformed();
  const ids = new Set();
  const notifications = data.notifications.map(normalizeNotification).filter(item => {
    if (!item || ids.has(item.id)) return false;
    ids.add(item.id);
    return true;
  });
  return { notifications, nextBeforeId: cursor, unreadCount: data.unread_count };
}

export function createNewsAlertApi({ baseUrl = '/api/v1', getAccessToken = () => null, onUnauthorized = () => {},
  renewAccessToken = async () => null, fetchImpl = (...args) => fetch(...args), timeoutMs = 20000 } = {}) {
  const base = baseUrl.replace(/\/$/, '');
  async function request(path, { method = 'GET', body, signal } = {}) {
    let token = getAccessToken();
    if (!token) throw new NewsAlertApiError('로그인이 필요해요.', { status: 401, code: 'UNAUTHORIZED' });
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const send = () => fetchImpl(`${base}${path}`, {
        method, credentials: 'omit', cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      let response = await send();
      // 401이면 갱신 토큰으로 새 access 토큰을 받아 한 번만 다시 보낸다. PUT·읽음 처리는 같은 값을 다시 보내도 결과가 같다.
      if (response.status === 401) { const fresh = await renewAccessToken(token); if (fresh && fresh !== token) { token = fresh; response = await send(); } }
      if (response.status === 401) {
        if (getAccessToken() === token) onUnauthorized(token);
        throw new NewsAlertApiError('로그인이 만료됐어요. 다시 로그인해 주세요.', { status: 401, code: 'UNAUTHORIZED' });
      }
      let payload;
      try { payload = await response.json(); } catch { throw new NewsAlertApiError('알림 서버의 응답을 확인할 수 없어요. 다시 시도해 주세요.', { status: response.status, code: 'INVALID_RESPONSE' }); }
      if (!response.ok || payload?.success !== true) {
        const message = response.status >= 500 ? '알림 서버에서 처리하지 못했어요. 잠시 후 다시 시도해 주세요.' : payload?.error?.message || '알림 요청을 처리하지 못했어요.';
        throw new NewsAlertApiError(message, { status: response.status, code: payload?.error?.code || '', details: Array.isArray(payload?.error?.details) ? payload.error.details : [] });
      }
      if (!Object.hasOwn(payload, 'data')) throw malformed();
      return payload.data;
    } catch (error) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (error instanceof NewsAlertApiError) throw error;
      throw new NewsAlertApiError(controller.signal.aborted ? '알림 서버 응답이 늦어 요청을 중단했어요. 다시 시도해 주세요.' : '알림 서버에 연결하지 못했어요. 연결 상태를 확인해 주세요.',
        { code: controller.signal.aborted ? 'TIMEOUT' : 'NETWORK' });
    } finally { clearTimeout(timer); }
  }
  const notificationId = id => {
    if (!/^\d+$/.test(String(id)) || !positive(Number(id))) throw new NewsAlertApiError('알림 번호를 확인해 주세요.', { code: 'INVALID_INPUT' });
    return String(Number(id));
  };
  const methods = {
    // 2절. 저장한 적이 없으면 { enabled: true, keywords: [] }.
    getSettings: async signal => normalizeNewsAlertSettings(await request('/me/news-alerts', { signal })),
    // 3절. 설정 전체를 바꾼다. 명세 밖 필드는 BE가 400으로 거부하므로 두 필드만 보낸다.
    saveSettings: async ({ enabled, keywords } = {}, signal) => {
      if (typeof enabled !== 'boolean') throw new NewsAlertApiError('필수 입력값입니다.', { status: 0, code: 'INVALID_INPUT', details: [{ field: 'enabled', reason: '필수 입력값입니다.' }] });
      const checked = checkNewsAlertKeywords(keywords);
      if (checked.error) throw new NewsAlertApiError(checked.error.message, { status: 0, code: 'INVALID_INPUT', details: [{ field: checked.error.field, reason: checked.error.message }] });
      return normalizeNewsAlertSettings(await request('/me/news-alerts', { method: 'PUT', body: { enabled, keywords: checked.keywords }, signal }));
    },
    // 5절. 종 배지 숫자.
    getUnreadCount: async signal => normalizeUnreadCount(await request('/me/notifications/unread-count', { signal })),
    // 6절. 최근 알림부터. beforeId는 직전 응답의 nextBeforeId.
    listNotifications: async ({ limit = 20, beforeId = null } = {}, signal) => {
      if (!Number.isInteger(limit) || limit < 1 || limit > NEWS_ALERT_RULES.notificationPageMax) throw new NewsAlertApiError('알림 개수를 확인해 주세요.', { code: 'INVALID_INPUT' });
      if (beforeId !== null && !positive(beforeId)) throw new NewsAlertApiError('다음 쪽 위치를 확인해 주세요.', { code: 'INVALID_INPUT' });
      const params = new URLSearchParams({ limit: String(limit) });
      if (beforeId !== null) params.set('before_id', String(beforeId));
      return normalizeNotificationPage(await request(`/me/notifications?${params}`, { signal }));
    },
    // 7절. 이미 읽었어도 성공. 남은 안 읽은 수를 돌려준다.
    markRead: async (id, signal) => normalizeUnreadCount(await request(`/me/notifications/${notificationId(id)}/read`, { method: 'POST', signal })),
    markAllRead: async signal => normalizeUnreadCount(await request('/me/notifications/read-all', { method: 'POST', signal })),
  };
  // 잘못된 입력도 화면에서는 똑같이 거절된 Promise로 받게 한다.
  return Object.fromEntries(Object.entries(methods).map(([name, method]) => [name, async (...args) => method(...args)]));
}
