import PricePublicationStatus from './PricePublicationStatus.jsx';
import CompanionSummary from './CompanionSummary.jsx';
import { companionSummaryQuery } from '../utils/companionSummary.js';
import { priceFxBasis } from '../utils/priceFxBasis.js';
import { priceChange } from '../utils/summaryPresentation.js';
import './price-improvements.css';
// # 2026-11-13 | PRICE-001 서버 집계 원본을 유지하고 화면에서만 두 자리로 표시
import { useEffect, useRef, useState } from 'react';
import usePriceData from '../hooks/usePriceData.js';
import { priceDataMode, priceFilterQuery } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
import { selectedReservedTerm, contractTermLabel } from '../utils/contractTerms.js';
import PriceDistribution from './PriceDistribution.jsx';
import ChartCurrencyToggle, { useChartCurrency } from './ChartCurrencyToggle.jsx';
import { formatChartPrice } from '../utils/chartCurrency.js';
import './price-summary-overview.css';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card.jsx';

const billingTypes = [
  ['on_demand', 'On-Demand'], ['spot', 'Spot'], ['reserved', 'Reserved'],
];

export default function PriceSummary({ model, filters, billingType, contractMonths, onBillingTypeChange, filterMetadataState, onSelectPriceRange, historyPanel, selectedPriceRange }) {
  const display = useChartCurrency();
  const terms = filters.contractOptions || [];
  const selectedMonths = selectedReservedTerm(terms, contractMonths, true);
  const query = {
    ...priceFilterQuery(model, filters), currency:display.currency, billing_type: billingType,
    contract_months: billingType === 'reserved' ? selectedMonths : null,
  };
  const priceState = usePriceData('summary', query, { enabled: filterMetadataState.status === 'success' });
  const companionQuery = companionSummaryQuery(query);
  const companionCurrency = display.currency === 'USD' ? 'KRW' : 'USD';
  const companionState = usePriceData('summary', companionQuery || { currency: companionCurrency },
    { enabled: filterMetadataState.status === 'success' && Boolean(companionQuery) });
  const state = filterMetadataState.status === 'success' ? priceState : filterMetadataState;
  const summary = state.data;
  const isPreview = priceDataMode === 'demo';
  const krwSummary = (display.currency === 'KRW' ? state : companionQuery ? companionState : null);
  const hasKrw = krwSummary?.status === 'success' && Number.isFinite(krwSummary.data?.median);
  const fxHistory = usePriceData('fxHistory', { days: 90, tz: query.tz || 'UTC' }, { enabled: !isPreview && hasKrw });
  const fxBasis = hasKrw ? priceFxBasis(krwSummary.data?.snapshot_date, isPreview ? { status: 'unavailable' } : fxHistory) : null;
  // 분포는 요약과 동일한 조건으로 조회. 통계에는 품절도 포함한다.
  const providerState = usePriceData('providers', { ...query, include_unknown_stock: true },
    { enabled: state.status === 'success' && !summary?.empty });
  const billingLabel = billingTypes.find(([key]) => key === billingType)?.[1];
  const values = [
    { label: '최저가', value: summary?.min },
    { label: '중앙값', value: summary?.median },
    { label: '최고가', value: summary?.max },
  ];

  return <>
    <div className="price-overview-banner">
    {/* # 2026-11-20 | 모델·계약·중앙값을 한 묶음으로, 최소·최대는 가격 범위로 표시 */}
    <header className="price-overview-heading">
      <div className={`price-overview-title${model.includes('NVL72') ? ' is-long-model' : ''}`}>
        <h1 id="price-history-title">{model}<span> · {billingLabel}</span></h1>
      </div>
    <ToggleGroup className="price-overview-tabs" aria-label="가격 현황 계약 유형" value={[billingType]} variant="outline" spacing={0}
      onValueChange={values => { const key = values[0]; if (key) onBillingTypeChange(key, key === 'reserved' ? selectedMonths ?? 'all' : null); }}>
      {billingTypes.map(([key, label]) => <ToggleGroupItem key={key} value={key}>{label}</ToggleGroupItem>)}
    </ToggleGroup>
    </header>
    {/* # 2026-11-09 | Reserved 선택 시에만 약정기간 버튼 표시 */}
    <div className={`price-reserved-terms price-overview-terms${billingType !== 'reserved' || !terms.length ? ' is-hidden' : ''}`} role="group" aria-label="약정기간" aria-hidden={billingType !== 'reserved' || !terms.length}>
      {terms.map(months => <button key={months} type="button" aria-pressed={selectedMonths === months} onClick={() => onBillingTypeChange('reserved', months)}>{contractTermLabel(months)}</button>)}
    </div>
    <PriceDataState state={state}>
    {/* # 2026-11-11 | 조건별 새 데이터에만 애니메이션을 다시 시작. 계산에는 최종 원본 가격 사용 */}
    <div className="price-overview-values">
    {display.currency === 'KRW' && !display.storedKrwAvailable
      ? <p className="stored-krw-notice" role="status">원화 미제공<span>현재 가격 응답에 수집 원화가 제공되지 않았어요. 현재 환율로 대신 계산하지 않습니다.</span></p>
      : <div className="price-overview-dual-values"><AnimatedPriceValues key={JSON.stringify([query, values])} values={values} currency={display.currency} factor={display.factor} fxBasis={fxBasis} />
        <CompanionSummary currency={companionCurrency} state={companionQuery ? companionState : { status:'unavailable' }} snapshotDate={summary?.snapshot_date} fxBasis={fxBasis} />
        {companionState.status === 'success' && companionQuery && Number.isFinite(companionState.data?.median) && summary?.sample_count != null && companionState.data.sample_count != null
          && summary.sample_count !== companionState.data.sample_count && <span className="price-overview-currency-samples">통화별 유효 표본이 달라요 · {display.currency} {summary.sample_count}개 / {companionCurrency} {companionState.data.sample_count}개</span>}
      </div>}
    <div className="price-overview-footer">
      <ChartCurrencyToggle {...display} label="가격 표시 통화" /><span className="price-summary-unit">{display.currency} / GPU 1장 / 1시간</span>
    </div>
    {summary?.empty && <p className="price-overview-empty" role="status">{display.currency === 'KRW' ? '원화 없음 · 수집 당시 저장된 원화 가격이 없어요.' : `선택한 조건으로 집계할 ${billingLabel} 가격이 없어요. 다른 계약 유형이나 필터를 선택해 주세요.`}</p>}
    </div>
    {state.status === 'success' && (summary?.snapshot_date || !isPreview || summary?.sample_count != null || summary?.provider_count != null || summary?.previous) && <div className="price-summary-metadata" aria-label="가격 집계 기준">
      {(summary?.snapshot_date || !isPreview) && <span>{summary?.snapshot_date ? `기준일 ${summary.snapshot_date}` : '기준일 미제공'}</span>}
      {summary?.sample_count != null && <span>표본 {summary.sample_count.toLocaleString()}개</span>}
      {summary?.provider_count != null && <span>사업자 {summary.provider_count}곳</span>}
      {summary?.previous && <span title={`직전 수집일 ${summary.previous.snapshot_date} 대비`}>{(() => {
        const change = priceChange(summary.median, summary.previous.median_price);
        return change ? `직전 수집 대비 ${change.amount > 0 ? '+' : change.amount < 0 ? '−' : ''}${formatChartPrice(Math.abs(change.amount),display.currency)}${change.percent == null ? '' : ` (${change.percent > 0 ? '+' : ''}${change.percent.toFixed(1)}%)`}` : '직전 수집 대비 미제공';
      })()}</span>}
    </div>}
    </PriceDataState>
    {model.startsWith('VR200') && <PricePublicationStatus model={model} />}
    </div>
    {/* # 2026-11-20 | 분포·추이를 같은 행에 배치. 요약 조회 실패와 추이 상태는 독립적으로 표시 */}
    <div className={`price-chart-grid${historyPanel ? '' : ' is-single'}`}>
      <PriceDistribution key={JSON.stringify(query)} query={query} demo={isPreview} onSelect={onSelectPriceRange} selectedRange={selectedPriceRange}
        state={state.status !== 'success' ? state : summary?.empty ? { status: 'success', data: [] } : providerState} />
      {historyPanel && <Card as="section" id="price-comparison" className="price-history-card" aria-labelledby="price-comparison-title">
        <CardHeader><CardTitle as="h2" id="price-comparison-title">가격 추이</CardTitle></CardHeader>
        <CardContent>{historyPanel}</CardContent>
      </Card>}
    </div>
  </>;
}

// # 2026-11-20 | 대표 중앙값은 목표 금액의 95%부터 0.5초 동안 도달. 가격 범위는 원본으로 표시
export function AnimatedPriceValues({ values, currency = 'USD', factor = 1, fxBasis }) {
  const element = useRef(null);
  const [progress, setProgress] = useState(0.95);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame, observer, started = false, startTime;
    const finish = () => { cancelAnimationFrame(frame); setProgress(1); observer?.disconnect(); };
    const tick = time => {
      startTime ??= time;
      const elapsed = Math.min((time - startTime) / 500, 1);
      setProgress(0.95 + elapsed * 0.05);
      if (elapsed < 1) frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (started) return;
      started = true;
      observer?.disconnect();
      frame = requestAnimationFrame(tick);
    };
    const onPreferenceChange = event => { if (event.matches) finish(); };
    preference.addEventListener('change', onPreferenceChange);
    if (preference.matches) finish();
    else if (!('IntersectionObserver' in window)) start();
    else {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) start();
      }, { threshold: 0.2 });
      observer.observe(element.current);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      preference.removeEventListener('change', onPreferenceChange);
    };
  }, []);

  const [minimum, median, maximum] = values;
  const format = value => formatChartPrice(Number.isFinite(value) ? value * factor : value, currency);
  return <div ref={element} className="price-overview-prices" title={currency === 'KRW' ? fxBasis : undefined} tabIndex={currency === 'KRW' && fxBasis ? 0 : undefined}>
    <strong className="price-overview-median" aria-label={`중앙값 ${format(median.value)}`}>
      {/* # 2026-11-24 | 숫자 기준선을 유지하면서 대표 가격의 의미를 작게 표시 */}
      <span className="price-overview-median-label" aria-hidden="true">중앙값</span>
      {Number.isFinite(median.value) ? format(median.value * progress) : '—'}
    </strong>
    <div className="price-overview-range"><span>가격 범위</span><strong>{format(minimum.value)} – {format(maximum.value)}</strong></div>
  </div>;
}
