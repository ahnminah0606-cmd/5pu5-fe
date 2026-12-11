import { useId, useState } from 'react';
import { ChevronLeft, Search, ChartNoAxesCombined, Newspaper, Layers, Star, Calculator } from 'lucide-react';
import usePriceData from '../hooks/usePriceData.js';
import { useNewsFeed } from '../hooks/useNewsFeed.jsx';
import useNewsPages from '../hooks/useNewsPages.js';
import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import { formatChartPrice } from '../utils/chartCurrency.js';
import { configurationPrice } from '../utils/priceCurrency.js';
import { compareNewsByDate, filterNews, newsDateLabel, newsDateValue } from '../services/newsArticles.js';
import PriceDataState from './PriceDataState.jsx';
import './product-search-results.css';
import SearchAiBriefing from './SearchAiBriefing.jsx';
import { resolveSearchInput } from '../utils/searchQuery.js';
import { regionLabel } from '../utils/regionLabel.js';

function NewsHighlights({ text }) {
  // Emphasize reported events and quantities, rather than repeated GPU names.
  const facts = /(new stock arrived|QTY\s*[\d,]+|smuggle\s+\d[^.!?;|:]{0,100}|(?:server\s+)?smuggling\s+(?:routes?\s+)?(?:through|via|to)\s+[^.!?;|:]{1,80}|(?:price cuts?|price increases?|region expansion|general availability)|(?:신규\s*입고|공급\s*확대|가격\s*(?:인하|인상)|출시|정식\s*제공|밀수)[^.!?;|:]{0,35})/gi;
  return String(text ?? '').split(facts).map((part, index) => index % 2
    ? <mark className="product-search-highlight" key={index}>{part}</mark> : part);
}

export default function ProductSearchResults({ model, query = '', models, favorites, region = 'all', onSearch, onAsk, onBack, onDashboard, onProviders, onProvider, onNews, onCost, onProduct }) {
  const [value, setValue] = useState(query || model || '');
  const question = query || `${model}의 현재 GPU 시장가격과 계약 유형별 차이, 비교할 때 확인할 점을 알려 주세요.`;
  const suggestions = useId();
  const display = useChartCurrency();
  const summary = usePriceData('summary', { gpu_model: model, region, billing_type: 'on_demand', tz: 'Asia/Seoul' }, { enabled:Boolean(model) });
  const providers = usePriceData('providers', { gpu_model: model, region, billing_type: 'all', include_unknown_stock: true }, { enabled:Boolean(model) });
  const regionName = region === 'all' ? '전체 국가' : region === 'KR' ? '국내' : region === 'overseas' ? '국외' : regionLabel(region);
  const { markRead } = useNewsFeed();
  const { articles, status: newsStatus } = useNewsPages(model || 'all');
  const failed = newsStatus === 'error';
  const news = filterNews(articles ?? [], { model }).sort(compareNewsByDate);
  const saved = favorites.filter(item => item.model === model);
  const price = value => formatChartPrice(value, display.currency);
  function submit(event) {
    event.preventDefault();
    const intent = resolveSearchInput(value, models);
    if (!intent) return;
    if (intent.question) onAsk(intent.question);
    else onSearch(intent.model);
  }
  return <section className="product-search-results" aria-labelledby="product-search-title">
    <header className="product-results-header">
      <button type="button" className="product-results-back" aria-label="검색 화면으로 돌아가기" title="뒤로 가기" onClick={onBack}><ChevronLeft size={27} aria-hidden="true" /></button>
      <form role="search" className="product-results-search" onSubmit={submit}>
        <Search size={20} aria-hidden="true" />
        <input aria-label="검색 결과에서 제품명 또는 질문 검색" value={value} onChange={event => setValue(event.target.value)} list={suggestions} autoComplete="off" />
        <datalist id={suggestions}>{models.map(name => <option key={name} value={name} />)}</datalist>
        <button type="submit" aria-label="다시 검색" disabled={!value.trim()}><Search size={21} aria-hidden="true" /></button>
      </form>
    </header>
    <h1 id="product-search-title">{query || model}<span>검색 결과</span></h1>
    <nav className="product-results-sections" aria-label="제품 정보 바로가기">
      {(model ? [['ai', 'AI 브리핑'], ['market', '가격 대시보드'], ['providers', '상품·사업자'], ['news', '관련 기사'], ['saved', '즐겨찾기']] : [['ai','AI 브리핑'],['market','가격 대시보드'],['news','GPU 뉴스']]).map(([id, label]) =>
        <button key={id} type="button" onClick={() => document.getElementById(`product-result-${id}`)?.scrollIntoView({ block: 'start', behavior: 'instant' })}>{label}</button>)}
    </nav>
    <div className="product-results-layout">
      <div className="product-results-main">
        <SearchAiBriefing question={question} model={model} />
        {model ? <>
        <section id="product-result-market" className="product-result-section" aria-labelledby="product-result-market-title">
          <p className="product-result-breadcrumb"><ChartNoAxesCombined size={17} aria-hidden="true" />5PUS · 가격 대시보드</p>
          <h2 id="product-result-market-title"><button type="button" onClick={onDashboard}>{model} 시장 가격과 추이</button></h2>
          <p className="product-result-description">현재 가격 범위와 중앙값, 가격 분포와 변화를 한눈에 살펴보세요.</p>
          <PriceDataState state={summary}>
            <dl className="product-result-prices">{[['최저가', 'min'], ['중앙값', 'median'], ['최고가', 'max']].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{key === 'median' ? <mark className="product-search-highlight">{price(summary.data?.[key])}</mark> : price(summary.data?.[key])}</dd></div>)}</dl>
            <p className="product-result-basis">On-Demand · {regionName} · {display.currency} / GPU 1장 / 1시간{summary.data?.snapshot_date ? ` · 기준일 ${summary.data.snapshot_date}` : ''}</p>
          </PriceDataState>
          <button type="button" className="product-result-link" onClick={onDashboard}>가격 분포·추이 보기</button>
        </section>
        <section id="product-result-providers" className="product-result-section" aria-labelledby="product-result-providers-title">
          <p className="product-result-breadcrumb"><Layers size={17} aria-hidden="true" />5PUS · 상품 비교</p>
          <h2 id="product-result-providers-title"><button type="button" onClick={onProviders}>{model} 상품과 사업자 비교</button></h2>
          <PriceDataState state={providers}>
            {providers.data?.length ? <>
              <p className="product-result-description">사업자 {providers.data.length}곳 · 상품 구성 {providers.data.reduce((count, provider) => count + (provider.configurations?.length ?? 0), 0)}개 · 전체 계약</p>
              <div className="product-result-providers">{providers.data.slice(0, 5).map(provider => {
                const prices = (provider.configurations ?? []).map(row => configurationPrice(row, display.currency)).filter(Number.isFinite);
                return <button type="button" key={provider.id} onClick={() => onProvider(provider.id)}>
                  <span>{provider.name}<small>{provider.configurations?.length ?? 0}개 상품 구성</small></span>
                  <strong>{prices.length ? `${price(Math.min(...prices))}~` : display.currency === 'KRW' ? '원화 없음' : '견적 문의'}</strong>
                </button>;
              })}</div>
            </> : <p className="product-result-description">현재 조회할 수 있는 상품이 없어요.</p>}
          </PriceDataState>
          <button type="button" className="product-result-link" onClick={onProviders}>전체 상품 비교하기</button>
        </section>
        <section id="product-result-news" className="product-result-section" aria-labelledby="product-result-news-title">
          <p className="product-result-breadcrumb"><Newspaper size={17} aria-hidden="true" />5PUS · GPU 뉴스</p>
          <h2 id="product-result-news-title">{model} 관련 기사</h2>
          {articles === null ? <p role="status" className="product-result-description">{failed ? '관련 기사를 불러오지 못했어요.' : '관련 기사를 찾고 있어요.'}</p>
            : news.length ? <div className="product-result-news-list">{news.slice(0, 3).map(article => <article key={article.id}>
              {article.image?.src && <img src={article.image.src} alt={article.image.alt || ''} loading="lazy" onError={event => { event.currentTarget.hidden = true; }} />}
              <div><p>{article.source}<time dateTime={newsDateValue(article)}>{newsDateLabel(article)}</time></p>
                <h3><a href={article.url} target="_blank" rel="noopener noreferrer" onClick={() => markRead(article.id)}><NewsHighlights text={article.title} /></a></h3>{article.summary && <span>{article.summary}</span>}</div>
            </article>)}</div> : <p className="product-result-description">등록된 {model} 관련 기사가 아직 없어요.</p>}
          <button type="button" className="product-result-link" onClick={onNews}>관련 뉴스 페이지 보기</button>
        </section>
        <section id="product-result-saved" className="product-result-section" aria-labelledby="product-result-saved-title">
          <p className="product-result-breadcrumb"><Star size={17} aria-hidden="true" />내 즐겨찾기</p>
          <h2 id="product-result-saved-title">저장한 {model} 상품</h2>
          {saved.length ? <div className="product-result-saved">{saved.map(item => <button key={item.id} type="button" onClick={() => onProduct(item)}>{item.providerName}<span>{item.name || model} · {item.gpu_count} GPU</span></button>)}</div> : <p className="product-result-description">저장한 {model} 상품이 없어요. 상품 옆 별을 누르면 여기에 모아 볼 수 있어요.</p>}
        </section>
        </> : <div className="product-results-general" id="product-result-market">
          <h2>GPU 시장 가격과 상품 비교</h2><p>가격 분포와 계약 조건을 확인하고, 필요한 GPU를 비교해 보세요.</p><button type="button" onClick={onDashboard}>가격 대시보드 보기</button>
          <h2 id="product-result-news">GPU 뉴스</h2><p>GPU와 클라우드 공급에 관한 소식을 살펴보세요.</p><button type="button" onClick={onNews}>GPU 뉴스 보기</button>
        </div>}
      </div>
      <aside className="product-results-aside" aria-label="검색한 제품">
        <span className="product-result-model-badge">GPU</span><h2>{model || '5PUS'}</h2><p>{model === 'B300' ? 'AI 학습·추론을 위한 NVIDIA Blackwell Ultra GPU' : model ? <>{model}의 가격과 관련 정보를<br />한곳에서 확인하세요.</> : <>GPU 가격과 관련 소식을<br />함께 살펴보세요.</>}</p>
        <button type="button" onClick={onDashboard}><ChartNoAxesCombined size={18} aria-hidden="true" />가격 대시보드</button>
        <button type="button" onClick={onProviders}><Layers size={18} aria-hidden="true" />상품 비교</button>
        <button type="button" onClick={onNews}><Newspaper size={18} aria-hidden="true" />관련 기사</button>
        <button type="button" onClick={onCost}><Calculator size={18} aria-hidden="true" />원가계산</button>
      </aside>
    </div>
  </section>;
}
