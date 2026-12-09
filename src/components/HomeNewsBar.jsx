import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useNewsFeed } from '../hooks/useNewsFeed.jsx';
import { newsDateLabel, newsDateValue } from '../services/newsArticles.js';
import './news.css';

export default function HomeNewsBar({ onOpen }) {
  const { articles: newsArticles, markRead } = useNewsFeed();
  const [position, setIndex] = useState(0);
  if (!newsArticles?.length) return null;
  const index = position % newsArticles.length;
  const article = newsArticles[index];
  return <section className="home-news-bar" aria-label="GPU 뉴스 한눈에 보기">
    <span className="home-news-label">NEWS</span>
    {article.model && <span className="news-model-badge">{article.model}</span>}
    <div className="home-news-article"><a className="home-news-headline" onClick={() => markRead(article.id)} href={article.url} target="_blank" rel="noopener noreferrer">{article.title}</a>{article.summary && <p>{article.summary}</p>}</div>
    <span className="home-news-source">{article.source} · <time dateTime={newsDateValue(article)}>{newsDateLabel(article)}</time></span>
    <button type="button" className="home-news-all" onClick={onOpen}>전체 뉴스</button>
    <span className="home-news-pages" aria-label={`기사 ${newsArticles.length}개 중 ${index + 1}번째`}>{index + 1} / {newsArticles.length}</span>
    <div className="home-news-controls"><button type="button" aria-label="이전 뉴스" onClick={() => setIndex(value => (value + newsArticles.length - 1) % newsArticles.length)}><ChevronLeft size={16} aria-hidden="true" /></button>
      <button type="button" aria-label="다음 뉴스" onClick={() => setIndex(value => (value + 1) % newsArticles.length)}><ChevronRight size={16} aria-hidden="true" /></button></div>
  </section>;
}
