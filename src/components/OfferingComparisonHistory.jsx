// 실제 모드는 PRICE-002 원본, 데모 모드만 명시적으로 요청한 시연 시계열을 사용한다.
import { useState } from 'react';
import useFavoriteHistory from '../hooks/useFavoriteHistory.js';
import useFavoriteGraphColors from '../hooks/useFavoriteGraphColors.js';
import { favoriteGraphOffers, favoriteHistoryTargets, favoriteHistorySeries } from '../utils/favoriteGraph.js';
import PriceHistoryPlot from './PriceHistoryPlot.jsx';
import { priceDataMode } from '../services/priceApi.js';
import { demoComparisonHistories } from '../utils/demoComparisonHistory.js';
import { historyCadence } from '../utils/historyCadence.js';

export default function OfferingComparisonHistory({ model, selections, providers, query, ready, onClear }) {
  const [months, setMonths] = useState(3), [retry, setRetry] = useState(0);
  const hues = useFavoriteGraphColors(selections);
  const targets = favoriteHistoryTargets(selections, model, hues, providers);
  // 재고 옵션만 PRICE-003 전용이다. 실제 가격·국가·약정 필터는 이력에도 유지한다.
  const { include_unknown_stock, ...filters } = query;
  const cadence = historyCadence(priceDataMode);
  const historyQuery = { ...filters, period_months: months, interval: cadence.interval, tz: cadence.timeZone, statistic: 'median' };
  const preview = priceDataMode === 'demo';
  const fetched = useFavoriteHistory(targets, historyQuery, !preview && ready && selections.length > 0, retry);
  const current = favoriteGraphOffers(providers, selections, model, hues, { term: query.contract_months });
  const history = preview ? { status: ready ? 'success' : 'loading', results: demoComparisonHistories(targets, current, months) } : fetched;
  const series = favoriteHistorySeries(targets, history.results);
  const snapshotDate = series.map(line => line.snapshotDate).filter(Boolean).sort().at(-1) || null;
  const pending = selections.length > 0 && (!ready || history.status === 'loading');
  const failures = history.results.filter(result => result.status === 'error').length;
  const noHistory = history.status === 'success' && selections.length > 0 && !series.length && !failures;
  return <section className="offering-comparison-chart" aria-labelledby="offering-comparison-title">
    <div className="comparison-panel-heading"><h3 id="offering-comparison-title">선택 상품 가격 추이</h3>
      <div className="comparison-periods" role="group" aria-label="상품 비교 조회 기간">{[1, 3, 6, 12].map(value => <button type="button" key={value} aria-pressed={months === value} onClick={() => setMonths(value)}>{value === 12 ? '1년' : `${value}개월`}</button>)}</div>
    </div>
    <div className="comparison-chart-caption"><span>USD / GPU 1장 / 1시간</span>{selections.length > 0 && <button type="button" onClick={onClear}>선택 해제</button>}</div>
    <div className="comparison-chart-status" role="status" aria-live="polite">{pending ? '선택한 상품의 가격 이력을 불러오는 중…' : !selections.length ? ''
      : failures ? <>{failures}개 상품의 이력을 불러오지 못했어요. <button type="button" onClick={() => setRetry(value => value + 1)}>다시 시도</button></>
        : noHistory ? current.length ? '가격 이력이 없어 현재 단가만 표시합니다.' : '선택한 상품의 공개 가격 이력이 없어요.' : preview ? '' : `상품별 ${cadence.label} 관측 이력 · ${cadence.dateLabel}`}</div>
    <PriceHistoryPlot compact keepEmptyFrame key={JSON.stringify([model, historyQuery, selections.map(item => item.id)])} series={series} currentOffers={current} snapshotDate={snapshotDate} months={months}
      interval={cadence.interval} timeZone={cadence.timeZone} description={`${model} 선택 상품 가격 추이`} overlayKey={JSON.stringify([series, current])} />
  </section>;
}
