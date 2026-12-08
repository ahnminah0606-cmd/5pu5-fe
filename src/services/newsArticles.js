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
