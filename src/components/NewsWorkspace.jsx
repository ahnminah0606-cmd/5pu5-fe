import { useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { useNewsFeed } from '../hooks/useNewsFeed.jsx';
import { filterNews } from '../services/newsArticles.js';
import './news.css';

export default function NewsWorkspace() {
  const [model, setModel] = useState('all'), [query, setQuery] = useState('');
  const { articles: newsArticles, markRead, failed } = useNewsFeed();
  if (newsArticles === null) return <section className="news-workspace"><h1>GPU 뉴스</h1><p role="status">{failed ? '뉴스를 불러오지 못했어요.' : '뉴스를 불러오는 중이에요.'}</p></section>;
  const models = [...new Set(newsArticles.map(article => article.model))];
  const articles = filterNews(newsArticles, { model, query });
  return <section className="news-workspace" aria-labelledby="news-workspace-title">
    <header className="news-workspace-heading"><div><p>GPU · CLOUD</p><h1 id="news-workspace-title">GPU 뉴스</h1><span>GPU와 클라우드 공급에 관한 공식 소식</span></div><span className="news-curated-label">선별 기사</span></header>
    <div className="news-workspace-controls"><div className="news-model-filters" role="group" aria-label="뉴스 모델 필터">
      {[['all', '전체'], ...models.map(value => [value, value])].map(([value, label]) => <button key={value} type="button" aria-pressed={model === value} onClick={() => setModel(value)}>{label}</button>)}</div>
      <label className="news-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="뉴스 검색" placeholder="제목·매체 검색" value={query} onChange={event => setQuery(event.target.value)} /></label></div>
    <p className="news-result-count" role="status">기사 {articles.length}개</p>
    <div className="news-article-list">{articles.map(article => <article key={article.id} className="news-article">
      <div className="news-article-meta"><span className="news-model-badge">{article.model}</span><span>{article.source}</span><time dateTime={article.date}>{article.date.replaceAll('-', '.')}</time></div>
      <h2><a onClick={() => markRead(article.id)} href={article.url} target="_blank" rel="noopener noreferrer">{article.title}<ExternalLink size={17} aria-hidden="true" /></a></h2><p>{article.summary}</p>
    </article>)}</div>
    {!articles.length && <div className="news-empty"><p>조건에 맞는 기사가 없어요.</p><button type="button" onClick={() => { setQuery(''); setModel('all'); }}>전체 뉴스 보기</button></div>}
    <p className="news-source-note">공식 원문을 확인한 선별 기사입니다. 자동 수집은 아직 연결되지 않았으며, 날짜는 원문의 발행일입니다.</p>
  </section>;
}
