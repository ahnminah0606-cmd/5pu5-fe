// 체크한 상품마다 PRICE-002 조회. 없는 이력은 현재가로 연결하거나 생성하지 않는다.
import { useState } from 'react';
import useFavoriteHistory from '../hooks/useFavoriteHistory.js';
import useFavoriteGraphColors from '../hooks/useFavoriteGraphColors.js';
import { favoriteGraphOffers, favoriteHistoryTargets, favoriteHistorySeries } from '../utils/favoriteGraph.js';
import PriceHistoryPlot from './PriceHistoryPlot.jsx';

export default function OfferingComparisonHistory({ model, selections, providers, query, ready, onClear }) {
  const [months, setMonths] = useState(3), [retry, setRetry] = useState(0);
  const hues = useFavoriteGraphColors(selections);
  const targets = favoriteHistoryTargets(selections, model, hues, providers);
  // 재고 옵션만 PRICE-003 전용이다. 실제 가격·국가·약정 필터는 이력에도 유지한다.
  const { include_unknown_stock, ...filters } = query;
  const historyQuery = { ...filters, period_months: months, interval: 'weekly', statistic: 'median' };
  const history = useFavoriteHistory(targets, historyQuery, ready && selections.length > 0, retry);
  const series = favoriteHistorySeries(targets, history.results);
  const current = favoriteGraphOffers(providers, selections, model, hues, { term: query.contract_months });
  const snapshotDate = series.map(line => line.snapshotDate).filter(Boolean).sort().at(-1) || null;
  const pending = selections.length > 0 && (!ready || history.status === 'loading');
  const failures = history.results.filter(result => result.status === 'error').length;
  const noHistory = history.status === 'success' && selections.length > 0 && !series.length && !failures;
  return <section className="offering-comparison-chart" aria-labelledby="offering-comparison-title">
    <div className="comparison-panel-heading"><h3 id="offering-comparison-title">선택 상품 가격 추이</h3>
      <div className="comparison-periods" role="group" aria-label="상품 비교 조회 기간">{[1, 3, 6, 12].map(value => <button type="button" key={value} aria-pressed={months === value} onClick={() => setMonths(value)}>{value === 12 ? '1년' : `${value}개월`}</button>)}</div>
    </div>
    <div className="comparison-chart-caption"><span>{selections.length}개 선택 · USD / GPU 1장 / 1시간</span>{selections.length > 0 && <button type="button" onClick={onClear}>선택 해제</button>}</div>
    <div className="comparison-chart-status" role="status" aria-live="polite">{pending ? '선택한 상품의 가격 이력을 불러오는 중…' : !selections.length ? '왼쪽에서 비교할 상품을 체크해 주세요.'
      : failures ? <>{failures}개 상품의 이력을 불러오지 못했어요. <button type="button" onClick={() => setRetry(value => value + 1)}>다시 시도</button></>
        : noHistory ? current.length ? '가격 이력이 없어 현재 단가만 표시합니다.' : '선택한 상품의 공개 가격 이력이 없어요.' : '상품별 관측 이력 · 날짜 UTC 기준'}</div>
    <PriceHistoryPlot compact keepEmptyFrame key={JSON.stringify([model, historyQuery, selections.map(item => item.id)])} series={series} currentOffers={current} snapshotDate={snapshotDate} months={months}
      description={`${model} 선택 상품 가격 추이`} overlayKey={JSON.stringify([series, current])} />
  </section>;
}
