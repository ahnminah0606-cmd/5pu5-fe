export function filterNews(articles, { model = 'all', query = '' } = {}) {
  const term = query.trim().toLowerCase();
  return articles.filter(article => (model === 'all' || article.model === model)
    && `${article.title} ${article.source} ${article.model} ${article.summary}`.toLowerCase().includes(term));
}

export function parseNewsFeed(items) {
  const fields = ['id', 'title', 'url', 'source', 'summary', 'date', 'model'];
  if (!Array.isArray(items) || items.some(item => !fields.every(key => typeof item?.[key] === 'string' && item[key].trim())
    || !URL.canParse(item.url) || new URL(item.url).protocol !== 'https:')) throw new Error('뉴스 목록을 확인할 수 없어요.');
  const ids = new Set();
  return items.filter(item => {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
    return true;
  });
}

// Only recent original publication dates are eligible for the lead article.
export function isRecentNewsDate(date, now = new Date()) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const published = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(published) || new Date(published).toISOString().slice(0, 10) !== date) return false;
  const koreanDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  const ageInDays = (Date.parse(`${koreanDate}T00:00:00Z`) - published) / 86400000;
  return ageInDays >= 0 && ageInDays < 30;
}
