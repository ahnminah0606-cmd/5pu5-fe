// 2026-12-09 | GPU 뉴스 진입점. 데모/API 전환, 요청 취소·시간제한·응답 검증 담당(priceApi.js와 같은 방식)
import { readApiResponse } from './apiResponse.js';
import { getPublicSettings } from './publicSettings.js';
import { getRuntimeConfig } from './runtimeConfig.js';
import { normalizeNewsPage, parseNewsFeed } from './newsArticles.js';

// BE 한 번 조회 상한(1~50). 화면의 모델·검색 필터는 이 최신 목록 안에서 동작한다.
export const NEWS_PAGE_LIMIT = 50;

export function createNewsApi({ mode = 'demo', baseUrl = '', fetchImpl = globalThis.fetch, timeoutMs = 15000,
  demoUrl = '/news-articles.json', limit = NEWS_PAGE_LIMIT } = {}) {
  return async function getNewsFeed({ signal } = {}) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (mode === 'demo') {
      const response = await fetchImpl(demoUrl, { cache: 'no-cache', signal });
      if (!response.ok) throw new Error('뉴스 목록을 불러올 수 없어요.');
      return parseNewsFeed(await response.json());
    }
    if (mode !== 'api' || !baseUrl) throw new Error('뉴스 API 연결 설정을 확인해 주세요.');
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      const params = new URLSearchParams({ limit: String(limit) });
      const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/news?${params}`, {
        cache: 'no-store', signal: controller.signal, headers: { Accept: 'application/json' },
      });
      return normalizeNewsPage(await readApiResponse(response)).articles;
    } catch (error) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (timedOut) throw new Error('뉴스 응답이 늦어지고 있어요. 다시 시도해 주세요.');
      if (error instanceof SyntaxError) throw new Error('뉴스 데이터 형식을 확인할 수 없어요.');
      if (error instanceof TypeError) throw new Error('뉴스 서버에 연결할 수 없어요.');
      throw error;
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
  };
}

export async function getNewsFeed(options) {
  await getRuntimeConfig();
  const { newsDataMode, newsApiBaseUrl } = getPublicSettings();
  return createNewsApi({ mode: newsDataMode, baseUrl: newsApiBaseUrl })(options);
}
