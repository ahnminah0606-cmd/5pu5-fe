// 선택한 기사 카드의 공개 메타데이터만 전달한다. 원문 본문을 읽었다고 간주하지 않는다.
export function newsSelectionText(articles, limit = 2800) {
  const blocks = [];
  const seen = new Set();
  for (const article of articles) {
    if (!article || typeof article.title !== 'string' || !article.title.trim()) continue;
    const key = article.id || article.url || article.title;
    if (seen.has(key)) continue;
    seen.add(key);
    const lines = [article.title,
      article.model && `관련 GPU: ${article.model}`,
      article.source && `출처: ${article.source}`,
      article.date && `발행일: ${article.date}`,
      !article.date && article.seenDate && `수집일: ${article.seenDate} (발행일 미확인)`,
      article.url && /^https?:\/\//.test(article.url) && `원문 링크: ${article.url}`,
      article.summary && `기사 요약: ${article.summary}`].filter(Boolean);
    const block = lines.join('\n');
    if ([...blocks, block].join('\n\n').length > limit) {
      blocks.push('[선택한 기사가 많거나 내용이 길어 일부만 담았습니다. 영역을 줄여 질문해 주세요.]');
      break;
    }
    blocks.push(block);
  }
  return blocks.join('\n\n');
}
