// 2026-12-09 | GET /api/v1/news(BE #132) 응답 변환과 데모/API 모드·실패·취소 경계를 서버 없이 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createNewsApi, createNewsPageApi, NEWS_PAGE_LIMIT } from '../src/services/newsApi.js';
import { compareNewsByDate, filterNews, newsDateLabel, newsDateValue, newsModelCode, newsModelLabel, NEWS_MODELS, normalizeNewsPage } from '../src/services/newsArticles.js';
import { resolvePublicSettings } from '../src/services/publicSettings.js';
import { newsSelectionText } from '../src/utils/newsSelection.js';

// BE 명세(news-api-contract.md)의 기사 필드. 선택 자료는 null, 태그가 없으면 빈 배열.
const beArticle = (overrides = {}) => ({
  id: 217, title: 'B300 임대료 상승', publisher: 'Example News', country_code: 'US',
  url: 'https://example.com/b300', summary: null, image_url: null, image_credit: null,
  published_on: null, published_at: null, first_seen_at: '2026-12-08T15:30:00Z',
  models: [], keywords: ['gpu'], themes: ['rental-price'], ...overrides,
});
const ok = data => ({ ok: true, status: 200, json: async () => ({ success: true, data }) });

test('BE 기사를 화면 형식으로 바꾸고 null 요약·발행일·사진을 채우지 않는다', () => {
  const page = normalizeNewsPage({ articles: [beArticle()], next_before_id: null });
  assert.deepEqual(page, { nextBeforeId: null, articles: [{
    id: '217', title: 'B300 임대료 상승', url: 'https://example.com/b300', source: 'Example News',
    summary: null, date: null, seenDate: '2026-12-09', models: [], model: null, image: null, countryCode: 'US',
  }] });
});

test('발행일·요약·사진·모델 태그가 있으면 그대로 쓰고 모델 코드는 가격 화면 이름으로 표시한다', () => {
  const [article] = normalizeNewsPage({ articles: [beArticle({
    summary: ' 요약 ', published_on: '2026-12-07', image_url: 'https://example.com/a.jpg', image_credit: 'Example',
    models: ['nvidia-b300', 'nvidia-vera-rubin', 'nvidia-b200'], country_code: null,
  })], next_before_id: 168 }).articles;
  assert.equal(article.summary, '요약');
  assert.equal(article.date, '2026-12-07');
  assert.deepEqual(article.image, { src: 'https://example.com/a.jpg', alt: '', credit: 'Example' });
  assert.deepEqual(article.models, ['B300', 'VR200 NVL72', 'B200']);
  assert.equal(article.model, 'B300, VR200 NVL72, B200');
  assert.equal(article.countryCode, null);
  assert.equal(normalizeNewsPage({ articles: [], next_before_id: 168 }).nextBeforeId, 168);
  for (const [code, label] of [['nvidia-gb300', 'GB300 NVL72'], ['nvidia-gb200', 'GB200 NVL72'], ['nvidia-h100', 'H100'], ['nvidia-h200', 'H200'], ['nvidia-l40s', 'L40S']]) {
    assert.equal(newsModelLabel(code), label);
  }
});

test('필수 값이 잘못된 기사만 건너뛰고 http 사진·잘못된 발행일은 null로 둔다', () => {
  const { articles } = normalizeNewsPage({ next_before_id: null, articles: [
    beArticle({ id: 1 }), beArticle({ id: 1, title: '중복' }), beArticle({ id: 2, title: ' ' }), beArticle({ id: 3, url: 'javascript:alert(1)' }),
    beArticle({ id: 4, publisher: null }), beArticle({ id: '5' }), beArticle({ id: 6, first_seen_at: 'not-a-date' }), null,
    beArticle({ id: 7, url: 'http://example.com/plain', image_url: 'http://example.com/a.jpg', published_on: '2026-02-30', models: 'nvidia-b300' }),
  ] });
  assert.deepEqual(articles.map(article => article.id), ['1', '7']);
  assert.equal(articles[1].url, 'http://example.com/plain');
  assert.equal(articles[1].image, null);
  assert.equal(articles[1].date, null);
  assert.deepEqual(articles[1].models, []);
});

test('응답 틀이 명세와 다르면 빈 목록이 아니라 오류로 처리한다', () => {
  for (const data of [null, [], {}, { articles: null }, { articles: [], next_before_id: 0 }, { articles: [], next_before_id: '168' }]) {
    assert.throws(() => normalizeNewsPage(data), /뉴스 데이터 형식/);
  }
});

test('API 모드는 /news?limit=50만 요청하고 빈 목록을 정상 결과로 돌려준다', async () => {
  const calls = [];
  const api = createNewsApi({ mode: 'api', baseUrl: '/api/v1/', fetchImpl: async (url, options) => {
    calls.push([url, options.headers.Accept, options.cache]);
    return ok({ articles: [], next_before_id: null });
  } });
  assert.deepEqual(await api(), []);
  assert.deepEqual(calls, [[`/api/v1/news?limit=${NEWS_PAGE_LIMIT}`, 'application/json', 'no-store']]);
  assert.equal(NEWS_PAGE_LIMIT, 50);
});

test('API 실패는 예시 기사로 대체하지 않고 원인별 오류를 낸다', async () => {
  const urls = [];
  const failing = response => createNewsApi({ mode: 'api', baseUrl: '/api/v1', fetchImpl: async url => { urls.push(url); return response(); } });
  await assert.rejects(failing(() => ({ ok: false, status: 400, json: async () => ({ success: false, error: { code: 'INVALID_PARAMETER', message: '요청 값을 확인해 주세요.' } }) }))(),
    error => error.status === 400 && error.code === 'INVALID_PARAMETER' && error.message === '요청 값을 확인해 주세요.');
  await assert.rejects(failing(() => ({ ok: false, status: 502, json: async () => { throw new SyntaxError('html'); } }))(), /HTTP 502/);
  await assert.rejects(failing(() => { throw new TypeError('Failed to fetch'); })(), /뉴스 서버에 연결할 수 없어요/);
  await assert.rejects(failing(() => ok({ articles: 'x' }))(), /뉴스 데이터 형식/);
  assert.ok(urls.every(url => url.startsWith('/api/v1/news?')));
  await assert.rejects(createNewsApi({ mode: 'api', baseUrl: '' })(), /뉴스 API 연결 설정/);
  await assert.rejects(createNewsApi({ mode: 'other', baseUrl: '/api/v1' })(), /뉴스 API 연결 설정/);
});

test('요청 취소와 시간 초과를 구분한다', async () => {
  const hanging = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  const controller = new AbortController();
  const pending = createNewsApi({ mode: 'api', baseUrl: '/api/v1', fetchImpl: hanging })({ signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, error => error.name === 'AbortError');
  await assert.rejects(createNewsApi({ mode: 'api', baseUrl: '/api/v1', fetchImpl: hanging })({ signal: AbortSignal.abort() }), error => error.name === 'AbortError');
  await assert.rejects(createNewsApi({ mode: 'api', baseUrl: '/api/v1', fetchImpl: hanging, timeoutMs: 5 })(), /뉴스 응답이 늦어지고 있어요/);
});

test('데모 모드는 예시 기사 파일만 읽고 같은 화면 형식으로 바꾼다', async () => {
  const sample = JSON.parse(await readFile(new URL('../public/news-articles.json', import.meta.url), 'utf8'));
  const urls = [];
  const articles = await createNewsApi({ mode: 'demo', fetchImpl: async url => { urls.push(url); return { ok: true, json: async () => sample }; } })();
  assert.deepEqual(urls, ['/news-articles.json']);
  assert.equal(articles.length, sample.length);
  for (const article of articles) {
    assert.deepEqual(article.models, [article.model]);
    assert.equal(article.seenDate, article.date);
  }
  await assert.rejects(createNewsApi({ mode: 'demo', fetchImpl: async () => ({ ok: false }) })(), /뉴스 목록을 불러올 수 없어요/);
});

test('모델 필터는 여러 모델 태그 중 하나만 맞아도 찾고 빈 요약을 검색어로 쓰지 않는다', () => {
  const { articles } = normalizeNewsPage({ next_before_id: null, articles: [
    beArticle({ id: 1, models: ['nvidia-b300', 'nvidia-h100'] }), beArticle({ id: 2, title: 'AI 수요', models: [] }),
  ] });
  assert.deepEqual(filterNews(articles, { model: 'H100' }).map(article => article.id), ['1']);
  assert.deepEqual(filterNews(articles, { model: 'B300' }).map(article => article.id), ['1']);
  assert.deepEqual(filterNews(articles, { model: 'all' }).map(article => article.id), ['1', '2']);
  assert.deepEqual(filterNews(articles, { query: 'null' }), []);
  assert.deepEqual(filterNews(articles, { query: 'example news' }).map(article => article.id), ['1', '2']);
});

test('발행일이 없으면 수집일을 밝혀 표시하고 날짜가 같으면 서버 순서를 유지한다', () => {
  const { articles } = normalizeNewsPage({ next_before_id: null, articles: [
    beArticle({ id: 30, first_seen_at: '2026-12-09T01:00:00Z' }),
    beArticle({ id: 29, published_on: '2026-12-09' }),
    beArticle({ id: 28, published_on: '2026-11-20', first_seen_at: '2026-12-09T02:00:00Z' }),
    beArticle({ id: 27, first_seen_at: '2026-12-09T00:00:00Z' }),
  ] });
  assert.equal(newsDateLabel(articles[0]), '2026.12.09 수집');
  assert.equal(newsDateValue(articles[0]), '2026-12-09');
  assert.equal(newsDateLabel(articles[1]), '2026.12.09');
  assert.deepEqual([...articles].sort(compareNewsByDate).map(article => article.id), ['30', '29', '27', '28']);
  const text = newsSelectionText([articles[0]]);
  assert.match(text, /수집일: 2026-12-09 \(발행일 미확인\)/);
  assert.doesNotMatch(text, /발행일: /);
  assert.doesNotMatch(newsSelectionText([articles[1]]), /수집일/);
});

test('뉴스 모드는 따로 정하지 않으면 가격 모드와 가격 API 서버를 따른다', () => {
  assert.equal(resolvePublicSettings().newsDataMode, 'demo');
  const deployed = resolvePublicSettings({ priceDataMode: 'api', priceApiBaseUrl: '/api/v1/prices' });
  assert.equal(deployed.newsDataMode, 'api');
  assert.equal(deployed.newsApiBaseUrl, '/api/v1');
  const local = resolvePublicSettings({}, { VITE_PRICE_DATA_MODE: 'api', VITE_PRICE_API_BASE_URL: '/price-api/api/v1/prices' });
  assert.equal(local.newsApiBaseUrl, '/price-api/api/v1');
  const separate = resolvePublicSettings({ priceDataMode: 'api', newsDataMode: 'demo', newsApiBaseUrl: '/news-root' }, { VITE_NEWS_DATA_MODE: 'api' });
  assert.equal(separate.newsDataMode, 'demo');
  assert.equal(separate.newsApiBaseUrl, '/news-root');
  assert.equal(resolvePublicSettings({}, { VITE_NEWS_DATA_MODE: 'api' }).newsApiBaseUrl, '/api/v1');
  assert.equal(resolvePublicSettings({ priceApiBaseUrl: 'https://api.example.com/v1/custom' }).newsApiBaseUrl, '/api/v1');
  assert.throws(() => resolvePublicSettings({ newsDataMode: 'live' }), /배포 설정 newsDataMode/);
});

test('모델별 페이지 조회는 같은 모델과 before_id를 보내고 서버 커서를 보존한다', async () => {
  const urls = [];
  const api = createNewsPageApi({ mode: 'api', baseUrl: '/api/v1', fetchImpl: async url => {
    urls.push(new URL(url, 'https://example.com'));
    return ok({ articles: [beArticle({ models: ['nvidia-a100'] })], next_before_id: urls.length === 1 ? 168 : null });
  } });
  const first = await api({ model: 'A100' });
  assert.equal(first.nextBeforeId, 168); assert.deepEqual(first.articles[0].models, ['A100']);
  const second = await api({ model: 'A100', beforeId: first.nextBeforeId });
  assert.equal(second.nextBeforeId, null);
  assert.equal(urls[0].searchParams.get('model'), 'nvidia-a100');
  assert.equal(urls[0].searchParams.has('before_id'), false);
  assert.equal(urls[1].searchParams.get('model'), 'nvidia-a100');
  assert.equal(urls[1].searchParams.get('before_id'), '168');
  await api(); assert.equal(urls[2].searchParams.has('model'), false); assert.equal(urls[2].searchParams.has('before_id'), false);
});

test('뉴스 모델 목록은 기사 유무와 무관하게 A100·B200과 가격 비교 모델을 포함한다', () => {
  for (const [label, code] of [['A100', 'nvidia-a100'], ['B200', 'nvidia-b200'], ['GB300 NVL72', 'nvidia-gb300'], ['VR200 NVL72', 'nvidia-vera-rubin']]) {
    assert.ok(NEWS_MODELS.includes(label)); assert.equal(newsModelCode(label), code);
  }
  assert.equal(newsModelCode('all'), null);
  assert.equal(newsModelCode('nvidia-a100'), 'nvidia-a100');
  assert.equal(newsModelCode(newsModelLabel('nvidia-l40s')), 'nvidia-l40s');
  assert.throws(() => newsModelCode('not a model'), /뉴스 모델/);
});

test('잘못된 커서는 요청 전에 거부하고 전진하지 않는 다음 페이지는 오류로 처리한다', async () => {
  let calls = 0;
  const api = createNewsPageApi({ mode: 'api', baseUrl: '/api/v1', fetchImpl: async () => {
    calls++; return ok({ articles: [], next_before_id: 168 });
  } });
  for (const beforeId of [0, -1, '168', Infinity]) await assert.rejects(api({ beforeId }), /뉴스 페이지/);
  assert.equal(calls, 0);
  await assert.rejects(api({ beforeId: 168 }), /다음 뉴스 페이지/);
  await assert.rejects(api({ beforeId: 167 }), /다음 뉴스 페이지/);
});

test('데모의 모델 선택은 예시 기사만 필터하고 서버 커서를 만들지 않는다', async () => {
  const sample = JSON.parse(await readFile(new URL('../public/news-articles.json', import.meta.url), 'utf8'));
  const urls = [];
  const page = await createNewsPageApi({ mode: 'demo', fetchImpl: async url => { urls.push(url); return { ok: true, json: async () => sample }; } })({ model: 'B300' });
  assert.ok(page.articles.length > 0); assert.ok(page.articles.every(article => article.models.includes('B300')));
  assert.equal(page.nextBeforeId, null); assert.deepEqual(urls, ['/news-articles.json']);
});
