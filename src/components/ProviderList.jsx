import './seller-sidepanel.css';
import './provider-search.css';
import ProviderListFilter from './ProviderListFilter.jsx';
import { configurationPrice, displayPrice } from '../utils/priceCurrency.js';
import StockIndicator from './StockIndicator.jsx';
import { configurationMatchesQuery, sortProviders, listFilterCount, unknownStockCount, isUnknownStock } from '../utils/providerListControls.js';
import FavoriteSyncNotice from './FavoriteSyncNotice.jsx';
// # 2026-11-10 | 사업자 가격순 목록과 10개씩 더보기 표시
import usePriceData from '../hooks/usePriceData.js';
import { priceDataMode, providerPriceQuery, getPriceData } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import { downloadMarketReport } from '../services/exportMarketReport.js';
import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import { historyCadence } from '../utils/historyCadence.js';
import { providerCounts } from '../utils/providerCounts.js';
import ProviderComparisonGroup from './ProviderComparisonGroup.jsx';
import OfferingComparisonHistory from './OfferingComparisonHistory.jsx';
import { OfferingDetails } from './ProviderDetails.jsx';
import { favoriteOffering, favoriteOfferingKey } from '../utils/favoriteOfferings.js';
import { useWorkspaceSource } from '../hooks/useWorkspaceBridge.js';
import { fixedUsdGpuHour } from '../utils/workspaceContract.js';
import { comparisonCompanies, comparisonCompanyKey, toggleProviderComparison } from '../utils/providerComparison.js';
import { demoDistributionProviders, distributionLabel } from '../utils/priceDistribution.js';
import { Button } from './ui/button.jsx';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card.jsx';

const tabs = [['all', 'All'], ['on_demand', 'On-Demand'], ['spot', 'Spot'], ['reserved', 'Reserved'], ['custom', 'Custom']];

export default function ProviderList({ sellerDock, model, filters, filterMetadataState, favoriteOfferings, distributionSelection, onClearDistribution, onOfferingView, comparisonPicker = false, comparisonItems = [], onToggleProduct, onCompareProducts, onProductOpen, comparisonNotice }) {
  const display = useChartCurrency();
  const listScope = JSON.stringify([model, { ...filters,currency:undefined,price:undefined,ranges:undefined }]);
  const [listSelection, setListSelection] = useState(null);
  const listFilters = listSelection?.scope === listScope ? { ...filters, ...listSelection.filters,currency:display.currency,ranges:filters.ranges,price:listSelection.filters.currency === display.currency ? listSelection.filters.price : filters.price } : filters;
  const [sortOrder, setSortOrder] = useState('price-asc');
  // 계약 선택과 가격 분포 선택만 목록 탭을 맞춘다. 다른 필터는 사용자가 고른 탭을 유지한다.
  const synchronizedBillingType = filters.comparisonBillingType || 'all';
  const selectionKey = JSON.stringify([model, synchronizedBillingType, filters.billingSelectionRevision || 0]);
  const [tabSelection, setTabSelection] = useState(null);
  const selectedTab = tabSelection?.key === selectionKey ? tabSelection.tab : synchronizedBillingType;
  const setSelectedTab = tab => {
    setTabSelection({ key: selectionKey, tab });
    if (!['all', 'reserved'].includes(tab)) setListSelection(current => current?.scope === listScope
      ? { ...current, filters: { ...current.filters, contractMonths: 'all' } } : current);
  };
  const [stockSelection, setStockSelection] = useState({ key: '', hidden: false });
  const [providerSearch, setProviderSearch] = useState('');
  const normalizeName = value => value.normalize('NFKC').replace(/\s+/gu, '').toLocaleLowerCase('en-US');
  const searchTerm = normalizeName(providerSearch);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  // 임시 비교 상태는 모델별로 유지하며 localStorage 즐겨찾기에는 쓰지 않는다.
  const [selections, setSelections] = useState([]);
  const [historyProduct, setHistoryProduct] = useState(null);
  const selectedCompanies = comparisonCompanies(selections.filter(item => item.model === model));
  const companyKeys = new Set(selectedCompanies.map(comparisonCompanyKey));
  const conditionKey = JSON.stringify([model, listFilters, selectedTab]);
  const activeHistoryProduct = historyProduct?.conditionKey === conditionKey ? historyProduct : null;
  // # 2026-11-24 | C안: 상세는 내부 스크롤 목록 밖, 두 비교 열 아래의 전체 폭에 표시한다.
  const detailPanelId = useId();
  const [detailSelection, setDetailSelection] = useState(null);
  const detailTrigger = useRef(null);
  const detailConditionKey = JSON.stringify([conditionKey, stockSelection, searchTerm]);
  const activeDetail = detailSelection?.conditionKey === detailConditionKey ? detailSelection : null;
  const activeDetailId = activeDetail?.configuration.id;
  useEffect(() => {
    if (!activeDetailId) return;
    const panel = document.getElementById(detailPanelId);
    panel?.focus({ preventScroll: true });
  }, [activeDetailId, detailPanelId]);
  function closeDetails() {
    setDetailSelection(null);
    if (detailTrigger.current?.isConnected) detailTrigger.current.focus({ preventScroll: true });
  }
  function showDetails(provider, configuration, trigger) {
    if (comparisonPicker && onProductOpen) { onProductOpen(favoriteOffering(model, provider, configuration)); return; }
    if (activeDetail?.configuration.id === configuration.id && activeDetail?.provider.id === provider.id) {
      closeDetails();
      return;
    }
    onOfferingView?.(favoriteOffering(model, provider, configuration));
    detailTrigger.current = trigger;
    setDetailSelection({ conditionKey: detailConditionKey, provider, configuration });
  }
  const knownStatuses = ['In stock', 'Out of stock', 'Pre-order', 'Waitlist'];
  // 전체 응답은 재고 선택지의 표시 여부만 판단한다. 숨김 결과가 비어도 토글을 유지한다.
  const metadataReady = filterMetadataState.status === 'success';
  const allPriceState = usePriceData('providers', providerPriceQuery(model, listFilters, selectedTab, false), { enabled: metadataReady });
  const hasStockData = allPriceState.status === 'success'
    && (allPriceState.data || []).some(provider => knownStatuses.includes(provider.status));
  const unhiddenProviders = priceDataMode === 'demo'
    ? demoDistributionProviders(allPriceState.data || [], distributionSelection ? { ...distributionSelection, billingType: selectedTab } : null)
    : allPriceState.data || [];
  const unknownCount = allPriceState.status === 'success' ? unknownStockCount(
    unhiddenProviders.filter(provider => normalizeName(provider.name).includes(searchTerm)),
    providerPriceQuery(model, listFilters, selectedTab, false), selectedTab) : null;
  const showStockToggle = hasStockData || unknownCount > 0;
  const hideUnknown = showStockToggle && stockSelection.key === conditionKey && stockSelection.hidden;
  const query = { ...providerPriceQuery(model, listFilters, selectedTab, hideUnknown), currency:display.currency };
  // 재고 미확인 상품 제외 후 회사 시작가·구성 개수는 PRICE-003의 동일 응답을 사용한다.
  const knownPriceState = usePriceData('providers', query, { enabled: metadataReady && hideUnknown });
  const priceState = hideUnknown ? knownPriceState : allPriceState;
  const state = metadataReady ? priceState : filterMetadataState;
  const responseProviders = priceDataMode === 'demo'
    ? demoDistributionProviders(state.data || [], distributionSelection ? { ...distributionSelection, billingType: selectedTab } : null)
    : state.data || [];
  // 렌더링·개수·가격순 정렬은 같은 상품 구성을 기준으로 한다. 문의 가격도 보존한다.
  const providers = responseProviders.flatMap(provider => {
    const configurations = (provider.configurations || []).filter(row => (selectedTab === 'all' || row.billing_type === selectedTab)
      && (!hideUnknown || !isUnknownStock(row))
      && configurationMatchesQuery(row, query)
      && (row.billing_type !== 'reserved' || query.contract_months == null || row.contract_months === query.contract_months));
    if (!configurations.length) return [];
    const prices = {};
    for (const row of configurations) {
      const price = configurationPrice(row, display.currency);
      if (Number.isFinite(price)) prices[row.billing_type] = Math.min(prices[row.billing_type] ?? Infinity, price);
      else if (!(row.billing_type in prices)) prices[row.billing_type] = null;
    }
    return [{ ...provider, configurations, prices }];
  });
  // 회사 선택은 유지하고, 탭·필터를 바꾸면 그 조건의 최신 상품 구성으로 비교한다.
  const selected = providers.flatMap(provider => companyKeys.has(comparisonCompanyKey({ model, providerId: provider.id, providerName: provider.name }))
    ? provider.configurations.map(row => favoriteOffering(model, provider, row)) : []);
  const selectedKeys = new Set((activeHistoryProduct ? [activeHistoryProduct.item] : selected).map(favoriteOfferingKey));
  const offerFor = provider => {
    if (selectedTab !== 'all') return { type: selectedTab, price: provider.prices[selectedTab] };
    const offers = Object.entries(provider.prices).filter(([, price]) => Number.isFinite(price)).sort((a, b) => a[1] - b[1]);
    const quote = Object.entries(provider.prices).find(([, price]) => price === null);
    return offers.length ? { type: offers[0][0], price: offers[0][1] }
      : quote ? { type: quote[0], price: null } : { type: null, price: undefined };
  };
  // 서버가 상품 단위로 필터링한 뒤 반환한 대표 가격으로 정렬한다.
  const ordered = sortProviders(providers, sortOrder, provider => offerFor(provider).price);
  const visibleProviders = ordered.filter(provider => normalizeName(provider.name).includes(searchTerm));
  const counts = providerCounts(ordered);
  // 2026-12-08 | AI 화면 상태(offers 구역): 지금 보이는 상품 구성을 표시 순서대로. 50개 제한과 offerings_truncated는 계약 함수가 정한다.
  // 이 목록이 열린 화면에서만 보낸다. 가격 대시보드 목록은 열린 계약 탭(list_billing_type)과 focus_offering(상품 상세 열기)도 맡는다.
  const isPicked = key => comparisonPicker ? comparisonItems.some(value => favoriteOfferingKey(value) === key) : selectedKeys.has(key);
  const workspaceEntry = (provider, configuration) => {
    const item = favoriteOffering(model, provider, configuration);
    return { item, selected: isPicked(favoriteOfferingKey(item)), favorite: favoriteOfferings?.isFavorite?.(item) ?? false,
      fixedUsdGpuHour: fixedUsdGpuHour(configuration), region: configuration.region ?? null };
  };
  useWorkspaceSource(comparisonPicker ? 'offers:picker' : 'offers:prices', { order: 10,
    read: base => {
      if (base?.page !== (comparisonPicker ? 'picker' : 'prices')) return null;
      const tab = comparisonPicker ? {} : { listBillingType: selectedTab };
      if (state.status !== 'success') return { ...tab, offerings: [], busy: state.status === 'loading' };
      return { ...tab, offerings: visibleProviders.flatMap(provider => provider.configurations.map(row => workspaceEntry(provider, row))) };
    },
    handlers: comparisonPicker ? {} : {
      // 요청 당시 상품을 지금 가격표에서 찾아 상세를 연다. 검색어 때문에 숨었으면 검색을 지운다. 조건이 달라 없으면 실패.
      async focus_offering(action, { refs }) {
        const item = refs[action.indices[0]];
        if (!item || item.model !== model) throw new Error(`${item?.model || '해당'} 상품은 지금 가격표의 GPU와 달라요.`);
        if (state.status !== 'success') throw new Error('가격표를 아직 불러오지 못했어요.');
        const provider = ordered.find(entry => entry.configurations.some(row => row.id === item.id));
        const configuration = provider?.configurations.find(row => row.id === item.id);
        if (!configuration) throw new Error('현재 가격표 조건에서 이 상품을 찾지 못했어요. 필터를 확인해 주세요.');
        const visible = visibleProviders.includes(provider);
        if (!visible) setProviderSearch('');
        onOfferingView?.(favoriteOffering(model, provider, configuration));
        detailTrigger.current = null;
        setDetailSelection({ conditionKey: JSON.stringify([conditionKey, stockSelection, visible ? searchTerm : '']), provider, configuration });
        requestAnimationFrame(() => document.getElementById(detailPanelId)?.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
      },
    } });
  const status = { 'In stock': '재고 있음', 'Out of stock': '품절', 'Pre-order': '예약 판매', 'Not reported': '재고 미확인', 'Waitlist': '대기' };
  async function exportExcel() {
    if (exporting || display.currency !== 'USD' || state.status !== 'success' || !ordered.length) return;
    setExporting(true);
    setExportError('');
    try {
      const cadence = historyCadence(priceDataMode);
      const reportQuery = distributionSelection ? { ...query,
        price_min: Math.max(query.price_min ?? -Infinity, distributionSelection.range[0]),
        price_max: Math.min(query.price_max ?? Infinity, distributionSelection.range[1]),
      } : query;
      const types = selectedTab === 'all' ? ['on_demand', 'spot', 'reserved'] : [selectedTab];
      const requests = types.flatMap(type => type === 'reserved' && query.contract_months == null && filters.contractOptions?.length
        ? filters.contractOptions.map(months => ({ type, months }))
        : [{ type, months: type === 'reserved' ? query.contract_months : null }]);
      const groups = await Promise.all(requests.map(async ({ type, months }) => {
        // 재고 숨김은 목록 전용이다. 요약·추이는 이 조건을 지원하지 않는다.
        const { include_unknown_stock: ignoredStock, ...aggregateQuery } = reportQuery;
        const groupQuery = { ...aggregateQuery, billing_type: type, contract_months: months };
        const [summary, history] = type === 'custom' ? [{ min: null, median: null, max: null }, { rows: [] }] : await Promise.all([
          getPriceData('summary', groupQuery),
          getPriceData('history', { ...groupQuery, period_months: 3, interval: cadence.interval, tz: cadence.timeZone, statistic: 'median' }),
        ]);
        return { type, months, summary, history, providers: ordered };
      }));
      await downloadMarketReport({ model, groups, mode: priceDataMode, query: reportQuery, hideUnknown,
        currency: 'USD', factor: 1, periodMonths: 3, cadence, currentProviders: ordered });
    }
    catch { setExportError('다운로드하지 못했어요. 다시 시도해 주세요.'); }
    finally { setExporting(false); }
  }
  const productKeys = new Set(comparisonItems.map(favoriteOfferingKey));
  const selectionPanel = <Card as="section" className={`comparison-selection-panel${sellerDock ? ' seller-side-panel' : ''}`} aria-label="사업자별 상품">
        {sellerDock && <div className="seller-panel-search">        <div className="provider-search-field">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
          <input type="search" aria-label="판매처 검색" placeholder="판매처 검색" value={providerSearch} onChange={event => setProviderSearch(event.target.value)} />
          {providerSearch && <button type="button" aria-label="판매처 검색 지우기" onClick={() => setProviderSearch('')}>×</button>}
        </div></div>}
        {sellerDock && selectedCompanies.length > 0 && <div className="seller-panel-selected"><p>선택한 판매처 · {selectedCompanies.length}</p>{selectedCompanies.map(company => <button type="button" key={comparisonCompanyKey(company)} onClick={() => { setHistoryProduct(null); setSelections(current => current.filter(item => comparisonCompanyKey(item) !== comparisonCompanyKey(company))); }}><span>{company.providerName || company.provider || company.name}</span><span aria-hidden="true">×</span><span className="sr-only">선택 해제</span></button>)}</div>}
        {sellerDock && <div className="seller-panel-list-heading"><p className="seller-panel-count">전체 판매처 · {visibleProviders.length}곳</p><button type="button" className="seller-panel-clear" disabled={!selectedCompanies.length && !activeHistoryProduct} onClick={() => { setHistoryProduct(null); setSelections(current => current.filter(item => item.model !== model)); }}>선택 해제</button></div>}
        <CardHeader className="sr-only"><CardTitle>판매처별 상품</CardTitle></CardHeader>
        <CardContent className="comparison-selection-scroll" tabIndex={0} role="region" aria-label="사업자 상품 목록">
          <PriceDataState state={state} empty={!ordered.length}>
            {searchTerm && !visibleProviders.length ? <div className="provider-search-empty" role="status"><strong>검색한 판매처가 없어요</strong><p>다른 이름으로 검색하거나 계약 조건을 확인해 주세요.</p><button type="button" onClick={() => setProviderSearch('')}>검색 지우기</button></div> : <ul className="comparison-provider-list">
              {visibleProviders.map(provider => <ProviderComparisonGroup key={`${model}:${provider.id || provider.name}`} provider={provider} model={model} billingType={selectedTab} hideUnknown={hideUnknown}
                selectedKeys={comparisonPicker ? productKeys : selectedKeys} onToggleProduct={comparisonPicker ? onToggleProduct : undefined} detailSelection={activeDetail} detailPanelId={activeDetail ? detailPanelId : undefined} onShowDetails={showDetails}
                historyProductKey={activeHistoryProduct ? favoriteOfferingKey(activeHistoryProduct.item) : null}
                onSelectHistory={comparisonPicker ? undefined : (provider, configuration) => {
                  const item = favoriteOffering(model, provider, configuration);
                  setHistoryProduct({ conditionKey, provider, configuration, item });
                }}
                onSelectGroup={comparisonPicker ? undefined : offerings => {
                  setHistoryProduct(null);
                  if (offerings.length) setSelections(current => current.some(item => comparisonCompanyKey(item) === comparisonCompanyKey(offerings[0])) ? current : [...current, ...offerings]);
                }}
                onToggleGroup={offerings => {
                  setHistoryProduct(null);
                  setSelections(current => activeHistoryProduct && offerings.length && current.some(item => comparisonCompanyKey(item) === comparisonCompanyKey(offerings[0]))
                    ? current : toggleProviderComparison(current, offerings));
                }} favoriteOfferings={favoriteOfferings} />)}
            </ul>}
          </PriceDataState>
        </CardContent>

      </Card>;
  return <div className={`provider-ranking${sellerDock ? ' has-seller-sidepanel' : ''}${comparisonPicker ? ' is-product-picker' : ''}${activeDetail ? ' has-detail' : ''}`}>
    {/* # 2026-11-13 | 제목·엑셀 버튼을 같은 행에 배치해 음수 여백 없이 수직 중앙 정렬 */}
    <div className="provider-section-heading"><h2 id={comparisonPicker ? `${detailPanelId}-picker-title` : 'comparison-guide-title'}>{comparisonPicker ? '비교 상품 고르기' : '가격 비교'}</h2>
    <div className="provider-export-toolbar">
      {comparisonPicker ? <button type="button" className="product-picker-submit" onClick={onCompareProducts}>선택 상품 비교 {comparisonItems.length}/3</button> : <button type="button" className="provider-excel-download" onClick={exportExcel} disabled={exporting || state.status !== 'success' || !ordered.length || display.currency !== 'USD'} title={display.currency === 'USD' ? '현재 조건의 달러 가격 데이터 · 추이 최근 3개월' : '엑셀은 달러 보기에서 다운로드할 수 있어요'}>{exporting ? '다운로드 준비 중…' : '엑셀 다운로드'}</button>}</div></div>
    {comparisonPicker && <p className="product-picker-description">사업자를 펼쳐 조건을 고른 뒤 비교에 담아 주세요. 상품은 최대 3개까지 비교할 수 있어요.</p>}
    {comparisonPicker && comparisonNotice && <p className="favorite-product-notice" role="status">{comparisonNotice}</p>}
    {/* # 2026-11-13 | 계약 탭별 전체 응답 집계. 조회 중에는 이전 개수 표시하지 않음 */}
    <p className="provider-result-count" role="status" aria-live="polite">{state.status === 'success' ? `판매처 ${counts.providers}곳 · 상품 ${counts.configurations}개` : state.status === 'loading' ? '조회 결과 확인 중…' : '조회 결과를 확인하지 못했어요'}</p>
    {distributionSelection && <div className="provider-distribution-filter">
      <span>선택 가격 {distributionLabel({ lower: distributionSelection.range[0], upper: distributionSelection.range[1] })}</span>
      <button type="button" onClick={onClearDistribution}>가격 범위 해제</button>
    </div>}
    {exportError && <p role="alert">{exportError}</p>}
    <FavoriteSyncNotice state={favoriteOfferings} />
    <div className="provider-ranking-controls">
    <ToggleGroup className="provider-ranking-tabs" aria-label="사업자 계약 유형" value={[selectedTab]} spacing={1}
      onValueChange={values => { if (values[0]) setSelectedTab(values[0]); }}>
      {tabs.map(([key, label]) => <ToggleGroupItem key={key} value={key}>{label}</ToggleGroupItem>)}
    </ToggleGroup>
      <div className="provider-search-actions">
        {!sellerDock && <>
        <div className="provider-search-field">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
          <input type="search" aria-label="판매처 검색" placeholder="판매처 검색" value={providerSearch} onChange={event => setProviderSearch(event.target.value)} />
          {providerSearch && <button type="button" aria-label="판매처 검색 지우기" onClick={() => setProviderSearch('')}>×</button>}
        </div>
        </>}

      {showStockToggle && <Button variant="ghost" className="provider-stock-toggle" aria-pressed={hideUnknown}
        onClick={() => setStockSelection({ key: conditionKey, hidden: !hideUnknown })}>{hideUnknown ? '재고 미확인 숨김' : '재고 미확인 숨기기'}{unknownCount != null ? ` (${unknownCount}건)` : ''}</Button>}
      </div>
    </div>
    {searchTerm && state.status === 'success' && <p className="provider-search-count" role="status" aria-live="polite">검색 결과 {visibleProviders.length}곳</p>}
    <div className="provider-list-tools">
      <div className="provider-list-tool-buttons">
        <ProviderListFilter key={listScope} model={model} filters={listFilters} metadata={filterMetadataState.data} billingType={selectedTab}
          disabled={!metadataReady} onApply={values => {
            if (values.contractMonths && values.contractMonths !== 'all') setSelectedTab('reserved');
            setListSelection({ scope: listScope, filters: values });
          }} />
        <div className="provider-sort-control">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M7 4v16m-3-3 3 3 3-3M14 6h6m-6 6h4m-4 6h2"/></svg>
          <select aria-label="사업자 정렬" value={sortOrder} onChange={event => setSortOrder(event.target.value)}>
            <option value="price-asc">가격 낮은순</option><option value="price-desc">가격 높은순</option><option value="name">사업자명순</option>
          </select>
        </div>
        {listSelection?.scope === listScope && listFilterCount(listFilters, filterMetadataState.data?.ranges) > 0 && <button type="button" className="provider-list-filter-clear" onClick={() => setListSelection(null)}>필터 해제</button>}
      </div>
      <div className="provider-stock-legend" aria-label="재고 상태 안내">
          <span><StockIndicator value="in_stock" />재고 있음</span>
          <span><StockIndicator value="preorder" />예약 판매·대기</span>
          <span><StockIndicator value="out_of_stock" />품절</span>
          <span><StockIndicator value="unknown" />미확인</span>
        </div>
    </div>
    <div className="offering-comparison-grid">
      {sellerDock ? <aside aria-label="판매처 선택 패널" className="seller-panel-host">{selectionPanel}</aside> : selectionPanel}

      {!comparisonPicker && <OfferingComparisonHistory model={model} selections={selected} selectedProviders={selectedCompanies} selectionCount={selectedCompanies.length} product={activeHistoryProduct?.item}
        providers={state.status === 'success' ? providers : []} query={query} ready={metadataReady && state.status === 'success'}
        onClear={() => { setHistoryProduct(null); setSelections(current => current.filter(item => item.model !== model)); }} />}
    </div>
    {activeDetail && <OfferingDetails key={`${model}:${activeDetail.configuration.id}`} model={model} configuration={activeDetail.configuration}
      provider={activeDetail.provider} wide panelId={detailPanelId} onClose={closeDetails} />}
  </div>;
}
