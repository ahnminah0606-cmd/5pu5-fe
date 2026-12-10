// 화면이 쓰는 기사 형식: id·title·url·source는 문자열, summary·date·image·model은 없으면 null.
// models는 관련 GPU 표시 이름 목록, seenDate는 처음 수집한 한국 날짜(발행일이 없을 때 대신 표시·정렬).

// 2026-12-09 | BE 뉴스 모델 태그는 PRICE-006 gpu_model_id와 같은 코드다(운영 /prices/models로 확인).
export const NEWS_MODEL_LABELS = Object.freeze({
  'nvidia-b300': 'B300',
  'nvidia-gb300': 'GB300 NVL72',
  'nvidia-vera-rubin': 'VR200 NVL72',
  'nvidia-gb200': 'GB200 NVL72',
  'nvidia-h100': 'H100',
  'nvidia-h200': 'H200',
  'nvidia-a100': 'A100',
  'nvidia-b200': 'B200',
});

// 뉴스의 모델 목록은 첫 페이지 기사에 의존하지 않는다. 가격 비교 밖의 A100·B200도 포함한다.
export const NEWS_MODELS = Object.freeze(Object.values(NEWS_MODEL_LABELS));
export function newsModelCode(model = 'all') {
  if (model === 'all') return null;
  const known = Object.entries(NEWS_MODEL_LABELS).find(([, label]) => label.toLowerCase() === model.toLowerCase());
  if (known) return known[0];
  if (/^nvidia-[a-z0-9-]+$/i.test(model)) return model.toLowerCase();
  // newsModelLabel이 표시한 추가 NVIDIA 태그를 원래 조회 코드로 되돌린다.
  if (/^[a-z0-9-]+$/i.test(model)) return `nvidia-${model.toLowerCase()}`;
  throw new Error('뉴스 모델을 확인해 주세요.');
}

const text = value => typeof value === 'string' && value.trim().length > 0;
const isoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
const webUrl = (value, protocols = ['https:', 'http:']) => {
  try { return text(value) && protocols.includes(new URL(value).protocol) ? value.trim() : null; } catch { return null; }
};
const koreanDate = value => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(value);
const invalid = () => { throw new Error('뉴스 데이터 형식을 확인할 수 없어요.'); };

// 6개 비교 모델은 가격 화면과 같은 이름, 그 밖의 태그(nvidia-b200 등)는 코드에서 접두어만 뗀다.
export function newsModelLabel(code) {
  if (!text(code)) return null;
  return NEWS_MODEL_LABELS[code] ?? code.replace(/^nvidia-/, '').toUpperCase();
}

function modelFields(labels) {
  const models = [...new Set(labels.filter(text))];
  return { models, model: models.length ? models.join(', ') : null };
}

export function filterNews(articles, { model = 'all', query = '' } = {}) {
  const term = query.trim().toLowerCase();
  return articles.filter(article => (model === 'all' || article.models.includes(model))
    && `${article.title} ${article.source} ${article.models.join(' ')} ${article.summary ?? ''}`.toLowerCase().includes(term));
}

// 데모 모드 전용: public/news-articles.json(직접 고른 예시 기사)을 화면 형식으로 읽는다.
export function parseNewsFeed(items) {
  const fields = ['id', 'title', 'url', 'source', 'summary', 'date', 'model'];
  if (!Array.isArray(items) || items.some(item => !fields.every(key => typeof item?.[key] === 'string' && item[key].trim())
    || !URL.canParse(item.url) || new URL(item.url).protocol !== 'https:')) throw new Error('뉴스 목록을 확인할 수 없어요.');
  const ids = new Set();
  return items.filter(item => {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
    return true;
  }).map(item => ({ ...item, ...modelFields([item.model]), seenDate: item.date, image: item.image ?? null }));
}

// 2026-12-09 | GET /api/v1/news 응답(data)을 화면 형식으로 바꾼다. 필수 값이 빠진 기사는 그 기사만 건너뛴다.
// 요약·사진·발행일이 null이면 null로 두고 다른 값(수집일·목업 기사)으로 채우지 않는다.
export function normalizeNewsPage(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.articles)) return invalid();
  const cursor = data.next_before_id ?? null;
  if (cursor !== null && !(Number.isSafeInteger(cursor) && cursor > 0)) return invalid();
  const ids = new Set();
  const articles = data.articles.flatMap(row => {
    if (!row || typeof row !== 'object' || !Number.isSafeInteger(row.id) || row.id <= 0 || ids.has(row.id)) return [];
    const url = webUrl(row.url);
    const seenAt = typeof row.first_seen_at === 'string' ? new Date(row.first_seen_at) : null;
    if (!text(row.title) || !text(row.publisher) || !url || !seenAt || !Number.isFinite(seenAt.getTime())) return [];
    ids.add(row.id);
    const imageUrl = webUrl(row.image_url, ['https:']);
    return [{
      id: String(row.id),
      title: row.title.trim(),
      url,
      source: row.publisher.trim(),
      summary: text(row.summary) ? row.summary.trim() : null,
      date: isoDate(row.published_on) ? row.published_on : null,
      seenDate: koreanDate(seenAt),
      ...modelFields((Array.isArray(row.models) ? row.models : []).map(newsModelLabel)),
      image: imageUrl ? { src: imageUrl, alt: '', credit: text(row.image_credit) ? row.image_credit.trim() : null } : null,
      countryCode: text(row.country_code) ? row.country_code : null,
    }];
  });
  return { articles, nextBeforeId: cursor };
}

// 발행일이 있으면 발행일, 없으면 수집일을 '수집'이라고 밝혀 표시한다.
export const newsDateValue = article => article.date ?? article.seenDate ?? null;
export function newsDateLabel(article) {
  if (article.date) return article.date.replaceAll('-', '.');
  return article.seenDate ? `${article.seenDate.replaceAll('-', '.')} 수집` : '';
}
// 최신 날짜 먼저. 날짜가 같으면 원래(서버 최근 적재) 순서를 유지한다.
export const compareNewsByDate = (first, second) => (newsDateValue(second) ?? '').localeCompare(newsDateValue(first) ?? '');

// Only recent original publication dates are eligible for the lead article.
export function isRecentNewsDate(date, now = new Date()) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const published = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(published) || new Date(published).toISOString().slice(0, 10) !== date) return false;
  const ageInDays = (Date.parse(`${koreanDate(now)}T00:00:00Z`) - published) / 86400000;
  return ageInDays >= 0 && ageInDays < 30;
}
