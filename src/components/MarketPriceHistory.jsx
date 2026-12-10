// # 2026-11-16 | 기존 시장 선 + 상품별 주간 관측 + 별도 현재 단가 점. 위치 고정
import { useEffect, useState } from 'react';
import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import useMarketHistory from '../hooks/useMarketHistory.js';
import usePriceData from '../hooks/usePriceData.js';
import useFavoriteGraphColors from '../hooks/useFavoriteGraphColors.js';
import useFavoriteHistory from '../hooks/useFavoriteHistory.js';
import { favoriteGraphOffers, favoriteHistoryTargets, favoriteHistorySeries } from '../utils/favoriteGraph.js';
import { priceDataMode, priceFilterQuery } from '../services/priceApi.js';
import { historyCadence } from '../utils/historyCadence.js';
import PriceDataState from './PriceDataState.jsx';
import PriceHistoryPlot from './PriceHistoryPlot.jsx';
import { historySeries, marketHistorySeries } from '../utils/historySeries.js';
import { selectedReservedTerm, contractTermLabel } from '../utils/contractTerms.js';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';
import { Button } from './ui/button.jsx';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from './ui/select.jsx';
import PricePeriodPicker from './PricePeriodPicker.jsx';
import './market-history-clean.css';

const kinds = [
  { key: 'ON_DEMAND', label: 'On-Demand', color: 'var(--history-on-demand)' },
  { key: 'SPOT', label: 'Spot', color: 'var(--history-spot)' },
  { key: 'RESERVATION', label: 'Reserved', color: 'var(--history-reserved)' },
];

export default function MarketPriceHistory({ model, filters, filterMetadataState, favoriteOfferings, compact = false, onPeriodChange }) {
  const display = useChartCurrency();
  const [months, setMonths] = useState(1);
  const [term, setTerm] = useState(12);
  const terms = filters.contractOptions || [];
  const selectedTerm = selectedReservedTerm(terms, term, true);
  useEffect(() => { onPeriodChange?.({ months, contractMonths:selectedTerm }); },[months,selectedTerm,onPeriodChange]);
  const [visible, setVisible] = useState({ ON_DEMAND: true, SPOT: true, RESERVATION: true });
  const [showExternal, setShowExternal] = useState(false);
  const externalState = useMarketHistory(model, { periodMonths: months, contractMonths: selectedTerm, enabled: priceDataMode === 'api' && display.currency === 'USD' && showExternal });
  const external = display.currency === 'USD' && externalState.status === 'success' ? externalState.data : null;
  const externalSeries = marketHistorySeries(kinds, external, selectedTerm);
  const [showFavorites, setShowFavorites] = useState(false);
  const [replay, setReplay] = useState(0);
  const allFavorites = favoriteOfferings?.favorites || [];
  const favorites = allFavorites.filter(item => item.model === model);
  const hues = useFavoriteGraphColors(allFavorites);
  const metadataReady = filterMetadataState.status === 'success';
  const cadence = historyCadence(priceDataMode);
  const query = { ...priceFilterQuery(model, filters), currency:display.currency, billing_type: 'all', contract_months: selectedTerm,
    period_months: months, interval: cadence.interval, tz: cadence.timeZone, statistic: 'median' };
  const priceState = usePriceData('history', query, { enabled: metadataReady });
  const state = metadataReady ? priceState : filterMetadataState;
  const history = state.data;
  const rows = (history?.rows || []).filter(row => row.billing_type !== 'RESERVATION' || selectedTerm === null || row.reservation_months === selectedTerm);
  const marketSeries = historySeries(kinds, rows).map(line => ({ ...line, label: `시장 · ${line.label}`, snapshotDate: history?.snapshotDate }));
  const providerState = usePriceData('providers', { ...priceFilterQuery(model, filters), currency:display.currency, billing_type: 'all', contract_months: selectedTerm, include_unknown_stock: true },
    { enabled: metadataReady && favorites.length > 0 });
  // 별을 끈 상태에서도 동일한 표본으로 축 계산. 현재가 조회와 상품 이력 조회는 독립적이다.
  const axisCurrentOffers = providerState.status === 'success'
    ? favoriteGraphOffers(providerState.data, favorites, model, hues, { term: selectedTerm }, filterMetadataState.data?.providers) : [];
  const historyTargets = favoriteHistoryTargets(favorites, model, hues, providerState.status === 'success' ? providerState.data : [], favoriteOfferings?.detailsState?.results);
  const favoriteHistoryState = useFavoriteHistory(historyTargets, query, metadataReady && favorites.length > 0);
  const axisFavoriteSeries = favoriteHistorySeries(historyTargets, favoriteHistoryState.results);
  const axisSeries = [...marketSeries, ...(showExternal ? externalSeries : []), ...axisFavoriteSeries];
  const currentOffers = showFavorites ? axisCurrentOffers.filter(offer => visible[offer.key] !== false) : [];
  const offers = currentOffers;
  const favoriteSeries = showFavorites ? axisFavoriteSeries.filter(line => visible[line.key] !== false) : [];
  const series = [...(showExternal ? externalSeries.filter(line => visible[line.key]) : []), ...marketSeries.filter(line => visible[line.key]), ...favoriteSeries].map(line => ({ ...line, solidFrom: '2026-11-24' }));
  const overlayKey = JSON.stringify([favoriteSeries, currentOffers]);
  const snapshotDate = [history?.snapshotDate, ...axisFavoriteSeries.map(line => line.snapshotDate)].filter(Boolean).sort().at(-1);
  const axisLoading = metadataReady && favorites.length > 0 && (providerState.status === 'loading'
    || favoriteHistoryState.status === 'loading');
  const chartState = state.status === 'success' && axisLoading ? { ...state, status: 'loading' } : state;


  return <div className="market-history" data-workspace-sector="trend">
    <div className="market-history-controls">
      <ToggleGroup className="market-history-legend" aria-label="표시할 계약 유형" multiple spacing={2}
        value={kinds.filter(kind => visible[kind.key]).map(kind => kind.key)}
        onValueChange={values => setVisible(Object.fromEntries(kinds.map(kind => [kind.key, values.includes(kind.key)])))}>
        {kinds.map(kind => <ToggleGroupItem key={kind.key} value={kind.key}>
          <i style={{ background: kind.color }} />{kind.label}
        </ToggleGroupItem>)}
      </ToggleGroup>
      <div className="market-history-settings">
        <Button variant="ghost" size="icon" className="history-favorites-toggle" aria-label="즐겨찾기 가격 추이 표시" aria-pressed={showFavorites}
          title={showFavorites ? '즐겨찾기 가격 추이 숨기기' : '즐겨찾기 가격 추이 표시'} onClick={() => { setShowFavorites(!showFavorites); if (!showFavorites) setReplay(value => value + 1); }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill={showFavorites ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.08 6.3L12 17.37l-5.63 2.98 1.08-6.3L2.9 9.6l6.3-.9L12 3Z" /></svg>
        </Button>
        {terms.length > 0 && <div className="history-term-field"><span>약정</span>
          <Select value={String(selectedTerm ?? 'all')} items={[{ label: '전체', value: 'all' }, ...terms.map(month => ({ label: contractTermLabel(month), value: String(month) }))]}
            onValueChange={value => { if (value == null) return; setTerm(value === 'all' ? 'all' : Number(value)); setReplay(value => value + 1); }}>
            <SelectTrigger aria-label="가격 추이 약정기간"><SelectValue /></SelectTrigger>
            <SelectContent alignItemWithTrigger={false}><SelectGroup>
              <SelectItem value="all">전체</SelectItem>{terms.map(month => <SelectItem key={month} value={String(month)}>{contractTermLabel(month)}</SelectItem>)}
            </SelectGroup></SelectContent>
          </Select>
        </div>}
        <PricePeriodPicker value={months} label="조회 기간" onChange={month => { setMonths(month); setReplay(value => value + 1); }} />
      </div>
    </div>
    {/* # 2026-11-16 | 안내는 접근성 알림으로만 제공. 목록·문구로 그래프를 밀지 않음. 별을 켜면 replay로 선·점 애니메이션 다시 시작 */}
    <span className="history-favorites-status" role="status">{showFavorites
      ? !favorites.length ? '즐겨찾기한 상품이 없어요.' : favoriteHistoryState.status === 'loading' ? '즐겨찾기 가격 이력을 불러오는 중이에요.' : `${offers.length}개 상품의 현재 단가와 ${axisFavoriteSeries.length}개 상품의 ${cadence.label} 이력을 표시해요.${favoriteHistoryState.results.some(result => result.status === 'error') ? ' 일부 상품의 이력을 불러오지 못했어요.' : ''}`
      : ''}</span>
    {priceDataMode === 'api' && <div className="market-history-external">
      <label title="외부 주간 집계를 함께 보기"><input aria-describedby="market-external-description" type="checkbox" checked={showExternal} disabled={display.currency !== 'USD'} onChange={event => setShowExternal(event.target.checked)} />GetDeploying 주간 집계</label>
      {display.currency === 'USD' && showExternal && <>
        {externalState.status === 'loading' && <span role="status">과거 시세를 불러오는 중…</span>}
        {externalState.status === 'error' && <span role="alert">과거 시세를 불러오지 못했어요. <button type="button" onClick={externalState.retry}>다시 시도</button></span>}
        {external && !externalSeries.length && <span role="status">선택한 기간·약정에 외부 관측값이 없어요.</span>}
      </>}
      <span id="market-external-description" className="market-history-sr-only">외부 주간 집계는 달러로 제공하며 현재 수집 가격과 표본이 다릅니다. 국가·사업자·수량·가격 범위 필터는 적용되지 않습니다.</span>
    </div>}
    <PriceDataState state={chartState}>
      <div className="market-history-unit market-history-sr-only">{display.currency} / GPU 1장 / 1시간 · {favoriteSeries.length ? `시장 ${cadence.label} 중앙값 · 상품 ${cadence.label} 단가` : `${cadence.label} 중앙값`} · {cadence.dateLabel}</div>
      <PriceHistoryPlot currency={display.currency} conversionFactor={display.factor} showExtrema={false} balancedInsets lineStyleBoundary="2026-11-24" compact={compact} fillContainer={compact} key={JSON.stringify([model, query, replay])} series={series} currentOffers={currentOffers} axisSeries={axisSeries} axisCurrentOffers={axisCurrentOffers} overlayKey={overlayKey}
        interval={cadence.interval} timeZone={cadence.timeZone} snapshotDate={snapshotDate} months={months} description={`${model} 시장 가격 추이`} />
    </PriceDataState>
    {showExternal && external && display.currency === 'USD' && <div className="market-history-attribution" aria-label="외부 주간 집계 출처">
      {external.source.license_url && <a href={external.source.license_url} target="_blank" rel="noopener noreferrer">{external.source.name} · {external.source.license}</a>}
      {external.source.dataset_url && <a href={external.source.dataset_url} target="_blank" rel="noopener noreferrer">데이터 출처</a>}
    </div>}
  </div>;
}
