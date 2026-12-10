// 2026-12-09 | GPU 뉴스 진입점. 데모/API 전환, 요청 취소·시간제한·응답 검증 담당(priceApi.js와 같은 방식)
import { readApiResponse } from './apiResponse.js';
import { getPublicSettings } from './publicSettings.js';
import { getRuntimeConfig } from './runtimeConfig.js';
import { filterNews, newsModelCode, newsModelLabel, normalizeNewsPage, parseNewsFeed } from './newsArticles.js';

// BE 한 번 조회 상한(1~50). 뉴스 화면은 모델별로 조회하고 서버 커서로 다음 페이지를 읽는다.
export const NEWS_PAGE_LIMIT = 50;

export function createNewsPageApi({ mode = 'demo', baseUrl = '', fetchImpl = globalThis.fetch, timeoutMs = 15000,
  demoUrl = '/news-articles.json', limit = NEWS_PAGE_LIMIT } = {}) {
  return async function getNewsPage({ signal, model = 'all', beforeId = null } = {}) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const code = newsModelCode(model);
    if (beforeId !== null && !(Number.isSafeInteger(beforeId) && beforeId > 0)) throw new Error('뉴스 페이지를 확인해 주세요.');
    if (mode === 'demo') {
      const response = await fetchImpl(demoUrl, { cache: 'no-cache', signal });
      if (!response.ok) throw new Error('뉴스 목록을 불러올 수 없어요.');
      return { articles: filterNews(parseNewsFeed(await response.json()), { model: code ? newsModelLabel(code) : 'all' }), nextBeforeId: null };
    }
    if (mode !== 'api' || !baseUrl) throw new Error('뉴스 API 연결 설정을 확인해 주세요.');
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      const params = new URLSearchParams({ limit: String(limit) });
      if (code) params.set('model', code);
      if (beforeId !== null) params.set('before_id', String(beforeId));
      const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/news?${params}`, {
        cache: 'no-store', signal: controller.signal, headers: { Accept: 'application/json' },
      });
      const page = normalizeNewsPage(await readApiResponse(response));
      if (beforeId !== null && page.nextBeforeId !== null && page.nextBeforeId >= beforeId) throw new Error('다음 뉴스 페이지를 확인할 수 없어요. 다시 시도해 주세요.');
      return page;
    } catch (error) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (timedOut) throw new Error('뉴스 응답이 늦어지고 있어요. 다시 시도해 주세요.');
      if (error instanceof SyntaxError) throw new Error('뉴스 데이터 형식을 확인할 수 없어요.');
      if (error instanceof TypeError) throw new Error('뉴스 서버에 연결할 수 없어요.');
      throw error;
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
  };
}

// 홈 뉴스·알림은 기존 최신 목록 계약을 유지한다. 페이지 조회 상태와 섞지 않는다.
export function createNewsApi(options) {
  const loadPage = createNewsPageApi(options);
  return async options => (await loadPage(options)).articles;
}

export async function getNewsPage(options) {
  await getRuntimeConfig();
  const { newsDataMode, newsApiBaseUrl } = getPublicSettings();
  return createNewsPageApi({ mode: newsDataMode, baseUrl: newsApiBaseUrl })(options);
}

export async function getNewsFeed(options) {
  return (await getNewsPage(options)).articles;
}
