import FavoriteSyncNotice from './FavoriteSyncNotice.jsx';
// # 2026-11-10 | 사업자 가격순 목록과 10개씩 더보기 표시
import usePriceData from '../hooks/usePriceData.js';
import { priceDataMode, providerPriceQuery } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import { downloadProviderWorkbook } from '../services/exportProviders.js';
import { providerCounts } from '../utils/providerCounts.js';
import ProviderComparisonGroup from './ProviderComparisonGroup.jsx';
import OfferingComparisonHistory from './OfferingComparisonHistory.jsx';
import { OfferingDetails } from './ProviderDetails.jsx';
import { favoriteOffering, favoriteOfferingKey } from '../utils/favoriteOfferings.js';
import { comparisonCompanies, comparisonCompanyKey, toggleProviderComparison } from '../utils/providerComparison.js';
import { demoDistributionProviders, distributionLabel } from '../utils/priceDistribution.js';
import { Button } from './ui/button.jsx';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card.jsx';

const tabs = [['all', 'All'], ['on_demand', 'On-Demand'], ['spot', 'Spot'], ['reserved', 'Reserved'], ['custom', 'Custom']];
// # 2026-11-17 | 공개 배포에서는 내보내기를 중단. 기존 코드는 개발 환경에서 유지
const exportEnabled = import.meta.env?.DEV === true;

export default function ProviderList({ model, filters, filterMetadataState, favoriteOfferings, distributionSelection, onClearDistribution, onOfferingView, comparisonPicker = false, comparisonItems = [], onToggleProduct, onCompareProducts, onProductOpen, comparisonNotice }) {
  // # 2026-11-13 | 필터 적용 때 계약 탭 동기화. 이후 목록 탭은 독립적으로 선택 가능
  const selectionKey = JSON.stringify([model, filters.filterRevision, filters.comparisonBillingType]);
  const [tabSelection, setTabSelection] = useState(null);
  const selectedTab = tabSelection?.key === selectionKey ? tabSelection.tab : filters.comparisonBillingType || 'all';
  const setSelectedTab = tab => setTabSelection({ key: selectionKey, tab });
  const [stockSelection, setStockSelection] = useState({ key: '', hidden: false });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  // 임시 비교 상태는 모델별로 유지하며 localStorage 즐겨찾기에는 쓰지 않는다.
  const [selections, setSelections] = useState([]);
  const selectedCompanies = comparisonCompanies(selections.filter(item => item.model === model));
  const companyKeys = new Set(selectedCompanies.map(comparisonCompanyKey));
  const conditionKey = JSON.stringify([model, filters, selectedTab]);
  // # 2026-11-24 | C안: 상세는 내부 스크롤 목록 밖, 두 비교 열 아래의 전체 폭에 표시한다.
  const detailPanelId = useId();
  const [detailSelection, setDetailSelection] = useState(null);
  const detailTrigger = useRef(null);
  const detailConditionKey = JSON.stringify([conditionKey, stockSelection]);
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
  const allPriceState = usePriceData('providers', providerPriceQuery(model, filters, selectedTab, false), { enabled: metadataReady });
  const hasStockData = allPriceState.status === 'success'
    && (allPriceState.data || []).some(provider => knownStatuses.includes(provider.status));
  const hideUnknown = hasStockData && stockSelection.key === conditionKey && stockSelection.hidden;
  const query = providerPriceQuery(model, filters, selectedTab, hideUnknown);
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
      && (!hideUnknown || row.availability !== 'unknown')
      && (row.billing_type !== 'reserved' || query.contract_months == null || row.contract_months === query.contract_months));
    if (!configurations.length) return [];
    const prices = {};
    for (const row of configurations) {
      const price = row.normalized_price_usd_per_gpu_hour;
      if (Number.isFinite(price)) prices[row.billing_type] = Math.min(prices[row.billing_type] ?? Infinity, price);
      else if (!(row.billing_type in prices)) prices[row.billing_type] = null;
    }
    return [{ ...provider, configurations, prices }];
  });
  // 회사 선택은 유지하고, 탭·필터를 바꾸면 그 조건의 최신 상품 구성으로 비교한다.
  const selected = providers.flatMap(provider => companyKeys.has(comparisonCompanyKey({ model, providerId: provider.id, providerName: provider.name }))
    ? provider.configurations.map(row => favoriteOffering(model, provider, row)) : []);
  const selectedKeys = new Set(selected.map(favoriteOfferingKey));
  const offerFor = provider => {
    if (selectedTab !== 'all') return { type: selectedTab, price: provider.prices[selectedTab] };
    const offers = Object.entries(provider.prices).filter(([, price]) => Number.isFinite(price)).sort((a, b) => a[1] - b[1]);
    const quote = Object.entries(provider.prices).find(([, price]) => price === null);
    return offers.length ? { type: offers[0][0], price: offers[0][1] }
      : quote ? { type: quote[0], price: null } : { type: null, price: undefined };
  };
  // 서버가 상품 단위로 필터링한 뒤 반환한 대표 가격으로 정렬한다.
  const ordered = [...providers].sort((a, b) => {
    const first = offerFor(a).price;
    const second = offerFor(b).price;
    return (Number.isFinite(first) ? first : Infinity) - (Number.isFinite(second) ? second : Infinity)
      || a.name.localeCompare(b.name);
  });
  const counts = providerCounts(ordered);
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
    try { await downloadProviderWorkbook({ model, tab: selectedTab, hideUnknown, rows, query, favoritesOnly: false }); }
    catch { setExportError('다운로드하지 못했어요. 다시 시도해 주세요.'); }
    finally { setExporting(false); }
  }
  const productKeys = new Set(comparisonItems.map(favoriteOfferingKey));
  return <div className={`provider-ranking${comparisonPicker ? ' is-product-picker' : ''}${activeDetail ? ' has-detail' : ''}`}>
    {/* # 2026-11-13 | 제목·엑셀 버튼을 같은 행에 배치해 음수 여백 없이 수직 중앙 정렬 */}
    <div className="provider-section-heading"><h2 id={comparisonPicker ? `${detailPanelId}-picker-title` : 'comparison-guide-title'}>{comparisonPicker ? '비교 상품 고르기' : '가격 비교'}</h2>
    <div className="provider-export-toolbar">
      {comparisonPicker ? <button type="button" className="product-picker-submit" onClick={onCompareProducts}>선택 상품 비교 {comparisonItems.length}/3</button> : <Button variant="outline" onClick={exportExcel} disabled={!exportEnabled || exporting || state.status !== 'success' || !ordered.length}>{exporting ? '다운로드 준비 중…' : '엑셀 다운로드'}</Button>}</div></div>
    {comparisonPicker && <p className="product-picker-description">사업자를 펼쳐 비교할 상품을 최대 3개 골라 주세요. 같은 사업자의 다른 상품도 함께 담을 수 있어요.</p>}
    {comparisonPicker && comparisonNotice && <p className="favorite-product-notice" role="status">{comparisonNotice}</p>}
    {/* # 2026-11-13 | 계약 탭별 전체 응답 집계. 조회 중에는 이전 개수 표시하지 않음 */}
    <p className="provider-result-count" role="status" aria-live="polite">{state.status === 'success' ? `사업자 ${counts.providers}곳 · 조회된 상품 구성 ${counts.configurations}개` : state.status === 'loading' ? '조회 결과 확인 중…' : '조회 결과를 확인하지 못했어요'}</p>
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
      {hasStockData && <Button variant="ghost" className="provider-stock-toggle" aria-pressed={hideUnknown}
        onClick={() => setStockSelection({ key: conditionKey, hidden: !hideUnknown })}>재고 미확인 숨기기</Button>}
    </div>
    <div className="offering-comparison-grid">
      <Card as="section" className="comparison-selection-panel" aria-label="사업자별 상품">
        <CardHeader className="sr-only"><CardTitle>사업자별 상품</CardTitle></CardHeader>
        <CardContent className="comparison-selection-scroll" tabIndex={0} role="region" aria-label="사업자 상품 목록">
          <PriceDataState state={state} empty={!ordered.length}>
            <ul className="comparison-provider-list">
              {ordered.map(provider => <ProviderComparisonGroup key={`${model}:${provider.id || provider.name}`} provider={provider} model={model} billingType={selectedTab} hideUnknown={hideUnknown}
                selectedKeys={comparisonPicker ? productKeys : selectedKeys} onToggleProduct={comparisonPicker ? onToggleProduct : undefined} detailSelection={activeDetail} detailPanelId={activeDetail ? detailPanelId : undefined} onShowDetails={showDetails}
                onToggleGroup={offerings => setSelections(current => toggleProviderComparison(current, offerings))} favoriteOfferings={favoriteOfferings} />)}
            </ul>
          </PriceDataState>
        </CardContent>
      </Card>
      {!comparisonPicker && <OfferingComparisonHistory model={model} selections={selected} selectionCount={selectedCompanies.length} providers={state.status === 'success' ? providers : []} query={query} ready={metadataReady && state.status === 'success'}
        onClear={() => setSelections(current => current.filter(item => item.model !== model))} />}
    </div>
    {activeDetail && <OfferingDetails key={`${model}:${activeDetail.configuration.id}`} model={model} configuration={activeDetail.configuration}
      provider={activeDetail.provider} wide panelId={detailPanelId} onClose={closeDetails} />}
  </div>;
}
