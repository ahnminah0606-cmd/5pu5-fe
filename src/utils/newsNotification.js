const clean = value => typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : '';
const korean = value => /[가-힣]/u.test(value);

// 알림 생성 시각 기준 경과 시간. 기사 발행일이나 수집일을 알림 시각으로 대신 쓰지 않는다.
export function notificationAge(createdAt, now = Date.now()) {
  if (typeof createdAt !== 'string' || !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(createdAt)) return null;
  const timestamp = Date.parse(createdAt), current = Number(now);
  if (!Number.isFinite(timestamp) || !Number.isFinite(current)) return null;
  const elapsed = current - timestamp;
  if (elapsed < 0) return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' }).format(timestamp);
  if (elapsed < 60_000) return '방금 전';
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)}분 전`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)}시간 전`;
  return `${Math.floor(elapsed / 86_400_000)}일 전`;
}

// 같은 기사 ID의 검증된 한국어 요약/제목만 사용한다. FE에서 영문 제목을 번역하거나 내용을 추정하지 않는다.
export function newsNotification(item, articles = [], now = Date.now()) {
  const keywords = [...new Set((item.keywords || []).map(clean).filter(Boolean))];
  const article = articles.find(row => row.id === item.article.id);
  const description = [article?.summary, item.article.title, article?.title].map(clean).find(value => value && korean(value));
  const headingKeywords = keywords.slice(0, 2).join(', ') + (keywords.length > 2 ? ` 외 ${keywords.length - 2}개` : '');
  return {
    heading: `${headingKeywords || 'GPU'} 관련 새 소식`,
    description: description || '관심 키워드가 포함된 새 기사예요.',
    keywordLabel: keywords.length ? `관심 키워드 ${keywords.join(', ')}` : null,
    source: item.article.source,
    age: notificationAge(item.createdAt, now),
    originalTitle: item.article.title,
  };
}
