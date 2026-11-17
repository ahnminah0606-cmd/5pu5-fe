// # 2026-11-10 | 사업자 가격순 목록과 10개씩 더보기 표시
import usePriceData from '../hooks/usePriceData.js';
import { providerPriceQuery } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
import { useState } from 'react';
import { downloadProviderWorkbook } from '../services/exportProviders.js';
import { providerCounts } from '../utils/providerCounts.js';
import ProviderDetails from './ProviderDetails.jsx';
import StockIndicator from './StockIndicator.jsx';
import ProviderLogo from './ProviderLogo.jsx';
import RemovedFavoriteOfferings from './RemovedFavoriteOfferings.jsx';
import { removedFavorites } from '../utils/favoriteListingStatus.js';
import { favoriteProviderListings } from '../utils/favoriteProviders.js';

const tabs = [['all', 'All'], ['on_demand', 'On-Demand'], ['spot', 'Spot'], ['reserved', 'Reserved'], ['custom', 'Custom']];
// # 2026-11-17 | 공개 배포에서는 내보내기를 중단. 기존 코드는 개발 환경에서 유지
const exportEnabled = import.meta.env?.DEV === true;

export default function ProviderList({ model, filters, filterMetadataState, favoriteOfferings }) {
  // # 2026-11-13 | 필터 적용 때 계약 탭 동기화. 이후 목록 탭은 독립적으로 선택 가능
  const selectionKey = JSON.stringify([model, filters.filterRevision, filters.comparisonBillingType]);
  const [tabSelection, setTabSelection] = useState(null);
  const selectedTab = tabSelection?.key === selectionKey ? tabSelection.tab : filters.comparisonBillingType || 'all';
  const setSelectedTab = tab => setTabSelection({ key: selectionKey, tab });
  const [stockSelection, setStockSelection] = useState({ key: '', hidden: false });
  const [exporting, setExporting] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [exportError, setExportError] = useState('');
  // # 2026-11-10 | 모델·필터·탭이 바뀌면 처음 10개부터 표시
  const [pagination, setPagination] = useState({ key: '', count: 10 });
  const conditionKey = JSON.stringify([model, filters, selectedTab]);
  const knownStatuses = ['In stock', 'Out of stock', 'Pre-order', 'Waitlist'];
  // 전체 응답은 재고 선택지의 표시 여부만 판단한다. 숨김 결과가 비어도 토글을 유지한다.
  const metadataReady = filterMetadataState.status === 'success';
  const allPriceState = usePriceData('providers', providerPriceQuery(model, filters, selectedTab, false), { enabled: metadataReady });
  const hasStockData = allPriceState.status === 'success'
    && (allPriceState.data || []).some(provider => knownStatuses.includes(provider.status));
  const hideUnknown = hasStockData && stockSelection.key === conditionKey && stockSelection.hidden;
  const query = providerPriceQuery(model, filters, selectedTab, hideUnknown);
  // 재고 미확인 상품 제외 후 회사 시작가·구성 개수는 PRICE-003의 동일 응답을 사용한다.
  const knownPriceState = usePriceData('providers', query, { enabled: metadataReady && hideUnknown });
  const priceState = hideUnknown ? knownPriceState : allPriceState;
  const state = metadataReady ? priceState : filterMetadataState;
  const providers = state.data || [];
  const listKey = JSON.stringify([conditionKey, hideUnknown, favoritesOnly]);
  const visibleCount = pagination.key === listKey ? pagination.count : 10;
  // # 2026-11-09 | All은 회사별 공개된 계약 유형 중 가장 낮은 시작 가격으로 정렬
  const offerFor = provider => {
    if (selectedTab !== 'all') return { type: selectedTab, price: provider.prices[selectedTab] };
    const offers = Object.entries(provider.prices).filter(([, price]) => Number.isFinite(price)).sort((a, b) => a[1] - b[1]);
    const quote = Object.entries(provider.prices).find(([, price]) => price === null);
    return offers.length ? { type: offers[0][0], price: offers[0][1] }
      : quote ? { type: quote[0], price: null } : { type: null, price: undefined };
  };
  // 서버가 상품 단위로 필터링한 뒤 반환한 대표 가격으로 정렬한다.
  const displayedProviders = favoritesOnly
    ? favoriteProviderListings(providers, favoriteOfferings.favorites, model, { billingType: selectedTab, hideUnknown }) : providers;
  const ordered = [...displayedProviders].sort((a, b) => {
    const first = offerFor(a).price;
    const second = offerFor(b).price;
    return (Number.isFinite(first) ? first : Infinity) - (Number.isFinite(second) ? second : Infinity)
      || a.name.localeCompare(b.name);
  });
  const counts = providerCounts(ordered);
  const removedCount = removedFavorites(favoriteOfferings.favorites, model, favoriteOfferings.detailsState?.results || []).length;
  let rank = 0;
  let previous;
  const status = { 'In stock': '재고 있음', 'Out of stock': '품절', 'Pre-order': '예약 판매', 'Not reported': '재고 미확인', 'Waitlist': '대기' };
  async function exportExcel() {
    if (!exportEnabled || exporting || state.status !== 'success' || !ordered.length) return;
    setExporting(true);
    setExportError('');
    let exportRank = 0;
    let lastPrice;
    const rows = ordered.map((provider, index) => {
      const { price, type } = offerFor(provider);
      if (Number.isFinite(price) && price !== lastPrice) exportRank = index + 1;
      lastPrice = price;
      return { rank: Number.isFinite(price) ? exportRank : null, company: provider.name,
        billing: tabs.find(([key]) => key === type)?.[1] || '', price: Number.isFinite(price) ? price : null,
        priceStatus: Number.isFinite(price) ? '공개 시작 가격' : price === null ? '견적 문의' : '해당 요금 없음',
        stock: status[provider.status] || '재고 미확인', source: provider.sourceUrl, checkedAt: provider.checkedAt || '' };
    });
    try { await downloadProviderWorkbook({ model, tab: selectedTab, hideUnknown, rows, query, favoritesOnly }); }
    catch { setExportError('다운로드하지 못했어요. 다시 시도해 주세요.'); }
    finally { setExporting(false); }
  }
  return <div className="provider-ranking">
    {/* # 2026-11-13 | 제목·엑셀 버튼을 같은 행에 배치해 음수 여백 없이 수직 중앙 정렬 */}
    <div className="provider-section-heading"><h2 id="comparison-guide-title">가격 비교</h2>
    <div className="provider-export-toolbar">
      <button type="button" className="provider-favorites-open" aria-label="즐겨찾기 상품만 보기" aria-pressed={favoritesOnly}
        title={favoritesOnly ? '전체 상품 보기' : '즐겨찾기 상품만 보기'} onClick={() => setFavoritesOnly(value => !value)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill={favoritesOnly ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.08 6.3L12 17.37l-5.63 2.98 1.08-6.3L2.9 9.6l6.3-.9L12 3Z" /></svg>
      </button>
      <button type="button" onClick={exportExcel} disabled={!exportEnabled || exporting || state.status !== 'success' || !ordered.length}>{exporting ? '다운로드 준비 중…' : '엑셀 다운로드'}</button></div></div>
    {/* # 2026-11-13 | 계약 탭별 전체 응답 집계. 조회 중에는 이전 개수 표시하지 않음 */}
    <p className="provider-result-count" role="status" aria-live="polite">{state.status === 'success' ? `사업자 ${counts.providers}곳 · 조회된 상품 구성 ${counts.configurations}개` : state.status === 'loading' ? '조회 결과 확인 중…' : '조회 결과를 확인하지 못했어요'}</p>
    {exportError && <p role="alert">{exportError}</p>}
    {favoriteOfferings.saveError && <p className="provider-favorite-notice" role="status">브라우저 저장을 사용할 수 없어 즐겨찾기가 현재 화면에서만 유지돼요.</p>}
    <div className="provider-ranking-tabs" role="group" aria-label="사업자 계약 유형">
      {tabs.map(([key, label]) => <button key={key} type="button" aria-pressed={selectedTab === key} onClick={() => setSelectedTab(key)}>{label}</button>)}
      {hasStockData && <button className="provider-stock-toggle" type="button" aria-pressed={hideUnknown}
        onClick={() => setStockSelection({ key: conditionKey, hidden: !hideUnknown })}>재고 미확인 숨기기</button>}
    </div>
    <div className="provider-ranking-heading"><span>{selectedTab === 'all' ? '계약 유형별 시작 가격' : tabs.find(([key]) => key === selectedTab)[1]}</span><span>USD / GPU 1장 / 1시간</span></div>
    <PriceDataState state={state} empty={!favoritesOnly && !ordered.length}>
    {favoritesOnly && !ordered.length ? removedCount ? null : <div className="price-data-state"><p>현재 조건에 맞는 즐겨찾기 상품이 없어요.</p><button type="button" onClick={() => setFavoritesOnly(false)}>전체 상품 보기</button></div> : <>
    <ol className="provider-ranking-list" aria-label="사업자 시작 가격 낮은 순">
    {ordered.slice(0, visibleCount).map((provider, index) => {
      const { price, type } = offerFor(provider);
      const priced = Number.isFinite(price);
      if (priced && price !== previous) rank = index + 1;
      previous = price;
      return <li key={provider.id || provider.name}>
      <ProviderDetails key={`${listKey}:${provider.id}`} model={model} configurations={provider.configurations} billingType={selectedTab} hideUnknown={hideUnknown} defaultOpen={favoritesOnly} provider={provider} favoriteOfferings={favoriteOfferings} header={
      <div className="provider-card-main">
      <span className="provider-rank">{priced ? rank : '—'}</span>
      <ProviderLogo id={provider.id} name={provider.name} logo={provider.logo} />
      <div className="provider-ranking-name">
        <div className="provider-name-heading"><span>{provider.name}</span></div>
        <small>{selectedTab === 'all' && type ? tabs.find(([key]) => key === type)?.[1] : ''}<StockIndicator value={{ 'In stock': 'in_stock', 'Out of stock': 'out_of_stock', 'Pre-order': 'preorder', Waitlist: 'waitlist' }[provider.status]} /></small>
      </div>
      <div className="provider-card-price"><strong className={!priced ? 'provider-quote-label' : undefined}>{priced ? `$${price.toFixed(2)}` : price === null ? '견적 문의' : '해당 요금 없음'}</strong>{priced && <small>부터 · USD / GPU 1장 / 1시간</small>}</div>
      {provider.sourceUrl && <a href={provider.sourceUrl} target="_blank" rel="noreferrer" aria-label={`${provider.name} 가격 수집 출처`}>출처 ↗</a>}
      </div>
      } />
    </li>; })}
    </ol>
    {visibleCount < ordered.length && <div className="provider-show-more">
      <button type="button" onClick={() => setPagination({ key: listKey, count: visibleCount + 10 })}>Show more</button>
    </div>}
    </>}
    </PriceDataState>
    {favoritesOnly && <RemovedFavoriteOfferings model={model} favoriteOfferings={favoriteOfferings} onRefresh={() => { priceState.retry(); favoriteOfferings.detailsState?.retry(); }} />}
  </div>;
}
