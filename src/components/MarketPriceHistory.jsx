// # 2026-11-16 | 기존 시장 선 + 상품별 주간 관측 + 별도 현재 단가 점. 위치 고정
import { useEffect, useRef, useState } from 'react';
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
import { historySeries, marketHistorySeries, representativeReservedTerm } from '../utils/historySeries.js';
import { selectedReservedTerm, contractTermLabel } from '../utils/contractTerms.js';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';
import { Button } from './ui/button.jsx';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from './ui/select.jsx';
import PricePeriodPicker from './PricePeriodPicker.jsx';
import { countryHistoryEmptyReason, countryHistoryDivider, historyKindHasData } from '../utils/countryHistoryNotice.js';
import './market-history-clean.css';

const kinds = [
  { key: 'ON_DEMAND', label: 'On-Demand', color: 'var(--history-on-demand)' },
  { key: 'SPOT', label: 'Spot', color: 'var(--history-spot)' },
  { key: 'RESERVATION', label: 'Reserved', color: 'var(--history-reserved)' },
];

export default function MarketPriceHistory({ model, filters, filterMetadataState, favoriteOfferings, compact = false, onPeriodChange }) {
  const display = useChartCurrency();
  const sourceDialog = useRef(null);
  const [months, setMonths] = useState(1);
  const [term, setTerm] = useState('all');
  const terms = filters.contractOptions || [];
  const selectedTerm = selectedReservedTerm(terms, term, true);
  useEffect(() => { onPeriodChange?.({ months, contractMonths:selectedTerm }); },[months,selectedTerm,onPeriodChange]);
  // 2026-12-11 | 기본 그래프는 상단 중앙값과 동일하게 품절 상품을 포함한다.
  const [excludeOutOfStock, setExcludeOutOfStock] = useState(false);
  const [visible, setVisible] = useState({ ON_DEMAND: true, SPOT: true, RESERVATION: true });
  const showExternal = priceDataMode === 'api' && (!filters.region || filters.region === 'all');
  const externalState = useMarketHistory(model, { periodMonths: months, contractMonths: selectedTerm, enabled: priceDataMode === 'api' && showExternal });
  const external = externalState.status === 'success' ? externalState.data : null;
  const externalSeries = marketHistorySeries(kinds, external, selectedTerm);
  const [showFavorites, setShowFavorites] = useState(false);
  const [replay, setReplay] = useState(0);
  const allFavorites = favoriteOfferings?.favorites || [];
  const favorites = allFavorites.filter(item => item.model === model);
  const hues = useFavoriteGraphColors(allFavorites);
  const metadataReady = filterMetadataState.status === 'success';
  const cadence = historyCadence(priceDataMode);
  const query = { ...priceFilterQuery(model, filters), currency:display.currency, billing_type: 'all', contract_months: selectedTerm,
    period_months: months, interval: cadence.interval, tz: cadence.timeZone, statistic: 'median', ...(excludeOutOfStock ? { exclude_out_of_stock: true } : {}) };
  const priceState = usePriceData('history', query, { enabled: metadataReady });
  const state = metadataReady ? priceState : filterMetadataState;
  const history = state.data;
  const countrySelected = Boolean(filters.region && filters.region !== 'all');
  const needsEmptyReason = countrySelected && state.status === 'success' && !(history?.rows || []).length;
  const countryProviders = usePriceData('providers', { ...priceFilterQuery(model, filters), currency: display.currency, billing_type: 'all', contract_months: null, include_unknown_stock: true }, { enabled: metadataReady && needsEmptyReason });
  const emptyReason = needsEmptyReason ? countryHistoryEmptyReason({ providers: countryProviders.data, status: countryProviders.status, excludeOutOfStock, selectedTerm }) : '';
  const representativeTerm = selectedTerm ?? representativeReservedTerm(history?.rows || []);
  const rows = (history?.rows || []).filter(row => row.billing_type !== 'RESERVATION' || (representativeTerm !== null && row.reservation_months === representativeTerm));
  const displayedExternal = externalSeries.filter(line => line.key !== 'RESERVATION' || (representativeTerm !== null && line.id === `external:RESERVATION:${representativeTerm}`));
  // 2026-12-11 | 국가 선택 시 표시할 시장·외부 이력이 없는 계약 유형은 선택할 수 없다.
  const hasKindData = key => historyKindHasData(key, rows, displayedExternal);
  const marketSeries = historySeries(kinds, rows).map(line => ({ ...line, label: `시장 · ${line.label}`, snapshotDate: history?.snapshotDate }));
  const providerState = usePriceData('providers', { ...priceFilterQuery(model, filters), currency:display.currency, billing_type: 'all', contract_months: selectedTerm, include_unknown_stock: true },
    { enabled: metadataReady && favorites.length > 0 });
  // 별을 끈 상태에서도 동일한 표본으로 축 계산. 현재가 조회와 상품 이력 조회는 독립적이다.
  const axisCurrentOffers = providerState.status === 'success'
    ? favoriteGraphOffers(providerState.data, favorites, model, hues, { term: selectedTerm }, filterMetadataState.data?.providers) : [];
  const historyTargets = favoriteHistoryTargets(favorites, model, hues, providerState.status === 'success' ? providerState.data : [], favoriteOfferings?.detailsState?.results);
  const { exclude_out_of_stock: ignoredStockFilter, ...favoriteQuery } = query;
  const favoriteHistoryState = useFavoriteHistory(historyTargets, favoriteQuery, metadataReady && favorites.length > 0);
  const axisFavoriteSeries = favoriteHistorySeries(historyTargets, favoriteHistoryState.results);
  const boundary = history?.earliestDate || null;
  const firstDate = (history?.rows || []).map(row => row.date).filter(Boolean).sort()[0];
  const shortDate = date => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
  const currentMarketSeries = marketSeries.map(line => ({...line, solid:true}));
  const axisSeries = [...currentMarketSeries, ...displayedExternal, ...axisFavoriteSeries];
  const currentOffers = showFavorites ? axisCurrentOffers.filter(offer => visible[offer.key] !== false) : [];
  const offers = currentOffers;
  const favoriteSeries = showFavorites ? axisFavoriteSeries.filter(line => visible[line.key] !== false) : [];
  const series = [...displayedExternal.filter(line => visible[line.key]), ...currentMarketSeries.filter(line => visible[line.key]), ...favoriteSeries];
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
        {kinds.map(kind => <ToggleGroupItem key={kind.key} value={kind.key} disabled={!hasKindData(kind.key)} aria-disabled={!hasKindData(kind.key)} title={!hasKindData(kind.key) ? '현재 조건에 데이터 없음' : undefined}>
          <i style={{ background: kind.color }} />{kind.label}{kind.key === 'RESERVATION' && representativeTerm !== null ? ` · ${contractTermLabel(representativeTerm)}` : ''}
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
    <label className="market-history-stock-toggle"><input type="checkbox" checked={excludeOutOfStock} onChange={event => setExcludeOutOfStock(event.target.checked)} /> 재고 있는 상품만</label>
    <PriceDataState state={chartState}>
      <div className="market-history-unit market-history-sr-only">{display.currency} / GPU 1장 / 1시간 · {favoriteSeries.length ? `시장 ${cadence.label} 중앙값 · 상품 ${cadence.label} 단가` : `${cadence.label} 중앙값`} · {cadence.dateLabel}</div>
      <PriceHistoryPlot currency={display.currency} conversionFactor={display.factor} showExtrema={false} balancedInsets {...countryHistoryDivider(filters.region, boundary)} emptyMessage={emptyReason} compact={compact} fillContainer={compact} key={JSON.stringify([model, query, replay])} series={series} currentOffers={currentOffers} axisSeries={axisSeries} axisCurrentOffers={axisCurrentOffers} overlayKey={overlayKey}
        interval={cadence.interval} timeZone={cadence.timeZone} snapshotDate={snapshotDate} months={months} description={`${model} 시장 가격 추이`} />
    </PriceDataState>
    {countrySelected && boundary && <div className="market-history-attribution market-history-country-note">{shortDate(boundary)} 이전은 국가 구분이 없는 외부 주간 자료라 국가를 고르면 보이지 않아요.{firstDate && firstDate > boundary && <> 선택한 기간의 이 국가 추이는 {shortDate(firstDate)}부터 보여요.</>}</div>}
    {showExternal && external && <div className="market-history-attribution" aria-label="외부 주간 집계 출처">
      {external.source.license_url && <a href={external.source.license_url} target="_blank" rel="noopener noreferrer">{external.source.name} · {external.source.license}</a>}
      <button type="button" className="market-history-source-trigger" onClick={() => sourceDialog.current?.showModal()}>데이터 출처</button>
      <dialog ref={sourceDialog} className="market-history-source-dialog" aria-label="데이터 출처 안내">
        <header><h3>데이터 출처</h3><form method="dialog"><button type="submit" aria-label="데이터 출처 닫기">×</button></form></header>
        <div className="market-history-source-description">
          <p>점선 · {external.source.name} · {external.source.license}</p>
          <p>품절 상품을 뺀 주간 집계 표본이라 현재 가격(판매처별 최신 관측)과 값이 다를 수 있습니다.</p>
          <p>판매처·수량·가격 범위 필터는 외부 집계에 적용되지 않아요.</p>
          <nav aria-label="원본 데이터와 라이선스">
            {external.source.dataset_url && <a href={external.source.dataset_url} target="_blank" rel="noopener noreferrer">원본 데이터 보기</a>}
            {external.source.license_url && <a href={external.source.license_url} target="_blank" rel="noopener noreferrer">{external.source.license} 라이선스</a>}
          </nav>
        </div>
      </dialog>
    </div>}
  </div>;
}
