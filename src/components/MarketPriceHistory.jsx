// # 2026-11-16 | 기존 시장 선 + 상품별 주간 관측 + 별도 현재 단가 점. 위치 고정
import { useState } from 'react';
import usePriceData from '../hooks/usePriceData.js';
import useFavoriteGraphColors from '../hooks/useFavoriteGraphColors.js';
import useFavoriteHistory from '../hooks/useFavoriteHistory.js';
import { favoriteGraphOffers, favoriteHistoryTargets, favoriteHistorySeries } from '../utils/favoriteGraph.js';
import { priceDataMode, priceFilterQuery } from '../services/priceApi.js';
import { historyCadence } from '../utils/historyCadence.js';
import PriceDataState from './PriceDataState.jsx';
import PriceHistoryPlot from './PriceHistoryPlot.jsx';
import { historySeries } from '../utils/historySeries.js';
import { selectedReservedTerm, contractTermLabel } from '../utils/contractTerms.js';

const kinds = [
  { key: 'ON_DEMAND', label: 'On-Demand', color: 'var(--history-on-demand)' },
  { key: 'SPOT', label: 'Spot', color: 'var(--history-spot)' },
  { key: 'RESERVATION', label: 'Reserved', color: 'var(--history-reserved)' },
];

export default function MarketPriceHistory({ model, filters, filterMetadataState, favoriteOfferings, compact = false }) {
  const [months, setMonths] = useState(3);
  const [term, setTerm] = useState(12);
  const terms = filters.contractOptions || [];
  const selectedTerm = selectedReservedTerm(terms, term, true);
  const [visible, setVisible] = useState({ ON_DEMAND: true, SPOT: true, RESERVATION: true });
  const [showFavorites, setShowFavorites] = useState(false);
  const [replay, setReplay] = useState(0);
  const allFavorites = favoriteOfferings?.favorites || [];
  const favorites = allFavorites.filter(item => item.model === model);
  const hues = useFavoriteGraphColors(allFavorites);
  const metadataReady = filterMetadataState.status === 'success';
  const cadence = historyCadence(priceDataMode);
  const query = { ...priceFilterQuery(model, filters), billing_type: 'all', contract_months: selectedTerm,
    period_months: months, interval: cadence.interval, tz: cadence.timeZone, statistic: 'median' };
  const priceState = usePriceData('history', query, { enabled: metadataReady });
  const state = metadataReady ? priceState : filterMetadataState;
  const history = state.data;
  const rows = (history?.rows || []).filter(row => row.billing_type !== 'RESERVATION' || selectedTerm === null || row.reservation_months === selectedTerm);
  const marketSeries = historySeries(kinds, rows).map(line => ({ ...line, label: `시장 · ${line.label}`, snapshotDate: history?.snapshotDate }));
  const providerState = usePriceData('providers', { ...priceFilterQuery(model, filters), billing_type: 'all', contract_months: selectedTerm, include_unknown_stock: true },
    { enabled: metadataReady && favorites.length > 0 });
  // 별을 끈 상태에서도 동일한 표본으로 축 계산. 현재가 조회와 상품 이력 조회는 독립적이다.
  const axisCurrentOffers = providerState.status === 'success'
    ? favoriteGraphOffers(providerState.data, favorites, model, hues, { term: selectedTerm }, filterMetadataState.data?.providers) : [];
  const historyTargets = favoriteHistoryTargets(favorites, model, hues, providerState.status === 'success' ? providerState.data : [], favoriteOfferings?.detailsState?.results);
  const favoriteHistoryState = useFavoriteHistory(historyTargets, query, metadataReady && favorites.length > 0);
  const axisFavoriteSeries = favoriteHistorySeries(historyTargets, favoriteHistoryState.results);
  const axisSeries = [...marketSeries, ...axisFavoriteSeries];
  const currentOffers = showFavorites ? axisCurrentOffers.filter(offer => visible[offer.key] !== false) : [];
  const offers = currentOffers;
  const favoriteSeries = showFavorites ? axisFavoriteSeries.filter(line => visible[line.key] !== false) : [];
  const series = [...marketSeries.filter(line => visible[line.key]), ...favoriteSeries];
  const overlayKey = JSON.stringify([favoriteSeries, currentOffers]);
  const snapshotDate = [history?.snapshotDate, ...axisFavoriteSeries.map(line => line.snapshotDate)].filter(Boolean).sort().at(-1);
  const axisLoading = metadataReady && favorites.length > 0 && (providerState.status === 'loading'
    || favoriteHistoryState.status === 'loading');
  const chartState = state.status === 'success' && axisLoading ? { ...state, status: 'loading' } : state;


  return <div className="market-history">
    <div className="market-history-controls">
      <div className="market-history-legend" role="group" aria-label="표시할 계약 유형">
        {kinds.map(kind => <button key={kind.key} type="button" aria-pressed={visible[kind.key]}
          onClick={() => setVisible(current => ({ ...current, [kind.key]: !current[kind.key] }))}>
          <i style={{ background: kind.color }} />{kind.label}
        </button>)}
      </div>
      <div className="market-history-settings">
        <button type="button" className="history-favorites-toggle" aria-label="즐겨찾기 가격 추이 표시" aria-pressed={showFavorites}
          title={showFavorites ? '즐겨찾기 가격 추이 숨기기' : '즐겨찾기 가격 추이 표시'} onClick={() => { setShowFavorites(!showFavorites); if (!showFavorites) setReplay(value => value + 1); }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill={showFavorites ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.08 6.3L12 17.37l-5.63 2.98 1.08-6.3L2.9 9.6l6.3-.9L12 3Z" /></svg>
        </button>
        {terms.length > 0 && <label className="history-term-field">약정 <span className="history-term-control"><select value={selectedTerm ?? 'all'}
          onChange={event => { setTerm(event.target.value === 'all' ? 'all' : Number(event.target.value)); setReplay(value => value + 1); }}>
          <option value="all">전체</option>{terms.map(month => <option key={month} value={month}>{contractTermLabel(month)}</option>)}</select><svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 4.5 3 3 3-3" /></svg></span></label>}
        <div role="group" aria-label="조회 기간">{[1, 3, 6, 12].map(month => <button type="button" key={month} aria-pressed={months === month}
          onClick={() => { setMonths(month); setReplay(value => value + 1); }}>{month === 12 ? '1년' : `${month}개월`}</button>)}</div>
      </div>
    </div>
    {/* # 2026-11-16 | 안내는 접근성 알림으로만 제공. 목록·문구로 그래프를 밀지 않음. 별을 켜면 replay로 선·점 애니메이션 다시 시작 */}
    <span className="history-favorites-status" role="status">{showFavorites
      ? !favorites.length ? '즐겨찾기한 상품이 없어요.' : favoriteHistoryState.status === 'loading' ? '즐겨찾기 가격 이력을 불러오는 중이에요.' : `${offers.length}개 상품의 현재 단가와 ${axisFavoriteSeries.length}개 상품의 ${cadence.label} 이력을 표시해요.${favoriteHistoryState.results.some(result => result.status === 'error') ? ' 일부 상품의 이력을 불러오지 못했어요.' : ''}`
      : ''}</span>
    <PriceDataState state={chartState}>
      <div className="market-history-unit">USD / GPU 1장 / 1시간 · {favoriteSeries.length ? `시장 ${cadence.label} 중앙값 · 상품 ${cadence.label} 단가` : `${cadence.label} 중앙값`} · {cadence.dateLabel}</div>
      <PriceHistoryPlot compact={compact} key={JSON.stringify([model, query, replay])} series={series} currentOffers={currentOffers} axisSeries={axisSeries} axisCurrentOffers={axisCurrentOffers} overlayKey={overlayKey}
        interval={cadence.interval} timeZone={cadence.timeZone} snapshotDate={snapshotDate} months={months} description={`${model} 시장 가격 추이`} />
    </PriceDataState>
  </div>;
}
