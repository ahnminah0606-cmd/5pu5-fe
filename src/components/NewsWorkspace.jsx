import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useNewsFeed } from '../hooks/useNewsFeed.jsx';
import useNewsPages from '../hooks/useNewsPages.js';
import { compareNewsByDate, filterNews, isRecentNewsDate, newsDateLabel, newsDateValue, NEWS_MODELS } from '../services/newsArticles.js';
import './news.css';

function ArticleMeta({ article }) {
  return <div className="news-article-meta">
    {article.model && <strong>{article.model}</strong>}<span>{article.source}</span>
    <time dateTime={newsDateValue(article)}>{newsDateLabel(article)}</time>
  </div>;
}

function Article({ article, lead, compact = false, markRead, onImageError }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const image = article.image;
  const showImage = lead && !compact && typeof image?.src === 'string' && image.src && failedSrc !== image.src;
  const Heading = lead || compact ? 'h2' : 'h3';
  return <article className={compact ? 'news-product-row' : lead ? 'news-magazine-lead' : 'news-magazine-story'} data-photo={Boolean(showImage)} data-agent-news={JSON.stringify({ id: article.id, title: article.title, model: article.model, source: article.source, date: article.date, seenDate: article.seenDate, url: article.url, summary: article.summary })}>
    <div>
      {lead && <p className="news-section-label">주요 기사</p>}
      {!lead && <ArticleMeta article={article} />}
      <Heading><a draggable={false} href={article.url} target="_blank" rel="noopener noreferrer" onClick={() => markRead(article.id)}>{article.title}</a></Heading>
      {lead && <>{article.summary && <p className="news-lead-summary">{article.summary}</p>}<ArticleMeta article={article} /></>}
    </div>
    {showImage && <figure>
      <img src={image.src} alt={image.alt || ''} loading={lead ? 'eager' : 'lazy'} onError={() => { setFailedSrc(image.src); onImageError?.(image.src); }} />
      {image.credit && <figcaption>사진 제공 · {image.credit}</figcaption>}
    </figure>}
  </article>;
}

export default function NewsWorkspace({ initialModel = 'all' }) {
  const [model, setModel] = useState(initialModel);
  const [query, setQuery] = useState('');
  const [failedImages, setFailedImages] = useState(() => new Set());
  const { markRead } = useNewsFeed();
  const { articles, status, nextBeforeId, moreStatus, loadMore, retry } = useNewsPages(model);
  const [models, setModels] = useState(() => [...new Set([...NEWS_MODELS, ...(initialModel === 'all' ? [] : [initialModel])])]);
  useEffect(() => {
    if (articles) setModels(previous => [...new Set([...previous, ...articles.flatMap(article => article.models)])]);
  }, [articles]);
  const matches = filterNews(articles ?? [], { model, query }).sort(compareNewsByDate);
  const lead = model === 'all' ? matches.find(article => isRecentNewsDate(article.date)
    && typeof article.image?.src === 'string'
    && article.image.src.trim() && !failedImages.has(article.image.src)) : null;
  function rejectLeadImage(src) {
    setFailedImages(previous => new Set([...previous, src]));
  }
  const others = matches.filter(article => article !== lead);
  return <section className="news-workspace news-magazine" aria-labelledby="news-workspace-title">
    <header className="news-magazine-heading">
      <h1 id="news-workspace-title">GPU 뉴스</h1>
      <label className="news-search"><Search size={17} aria-hidden="true" />
        <input type="search" aria-label="뉴스 검색" placeholder="제목·매체 검색" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
    </header>
    <div className="news-model-filters" role="group" aria-label="뉴스 모델 필터">
      {['all', ...models].map(name => <button key={name} type="button" aria-pressed={model === name} onClick={() => setModel(name)}>{name === 'all' ? '전체' : name}</button>)}
    </div>
    {articles === null ? status === 'error' ? <div className="news-page-error" role="alert"><p>뉴스를 불러오지 못했어요.</p><button type="button" onClick={retry}>다시 시도</button></div>
      : <p role="status">뉴스를 불러오는 중이에요.</p>
      : matches.length ? model !== 'all' ? <div className="news-product-list" aria-label={`${model} 관련 기사`}>
        {matches.map(article => <Article key={article.id} article={article} compact markRead={markRead} />)}
      </div> : <>
        {lead && <Article key={lead.id} article={lead} lead markRead={markRead} onImageError={rejectLeadImage} />}
        {others.length > 0 && <section className="news-magazine-latest" aria-labelledby="news-latest-label">
          <h2 id="news-latest-label" className="news-section-label">{lead ? '다른 소식' : '최신 소식'}</h2>
          <div className="news-magazine-grid">{others.map(article => <Article key={article.id} article={article} markRead={markRead} />)}</div>
        </section>}
      </> : <div className="news-empty"><p role="status">{query.trim() ? '검색 결과가 없어요.' : model === 'all' ? '등록된 기사가 아직 없어요.' : model + '에 등록된 기사가 아직 없어요.'}</p>
        {(query || model !== 'all') && <button type="button" onClick={() => { setQuery(''); setModel('all'); }}>전체 뉴스 보기</button>}
      </div>}
    {articles !== null && <div className="news-pagination">
      <p role="status" aria-live="polite">기사 {articles.length}개{moreStatus === 'loading' ? ' · 추가 기사를 불러오는 중이에요.' : ''}</p>
      {moreStatus === 'error' && <p role="alert">추가 기사를 불러오지 못했어요. 다시 시도해 주세요.</p>}
      {nextBeforeId !== null && <button type="button" disabled={moreStatus === 'loading'} onClick={loadMore}>{moreStatus === 'loading' ? '불러오는 중…' : moreStatus === 'error' ? '다시 불러오기' : '더 보기'}</button>}
    </div>}
  </section>;
}
