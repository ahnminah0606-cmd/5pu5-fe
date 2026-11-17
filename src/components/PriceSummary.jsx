// # 2026-11-13 | PRICE-001 서버 집계 원본을 유지하고 화면에서만 두 자리로 표시
import { useEffect, useRef, useState } from 'react';
import CostCalculator from './CostCalculator.jsx';
import usePriceData from '../hooks/usePriceData.js';
import { priceDataMode, priceFilterQuery } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
import { selectedReservedTerm, contractTermLabel } from '../utils/contractTerms.js';
import { summaryProviderRankings, priceChange } from '../utils/summaryPresentation.js';
import { demoSummaryPresentation } from '../services/summaryPreview.js';
import SummaryProviderTicker from './SummaryProviderTicker.jsx';
import SummaryPriceChange from './SummaryPriceChange.jsx';

const billingTypes = [
  ['on_demand', 'On-Demand'], ['spot', 'Spot'], ['reserved', 'Reserved'],
];

export default function PriceSummary({ model, filters, billingType, contractMonths, onBillingTypeChange, filterMetadataState }) {
  const terms = filters.contractOptions || [];
  const selectedMonths = selectedReservedTerm(terms, contractMonths, true);
  const query = {
    ...priceFilterQuery(model, filters), billing_type: billingType,
    contract_months: billingType === 'reserved' ? selectedMonths : null,
  };
  const priceState = usePriceData('summary', query, { enabled: filterMetadataState.status === 'success' });
  const state = filterMetadataState.status === 'success' ? priceState : filterMetadataState;
  const summary = state.data;
  const isPreview = priceDataMode === 'demo';
  // 요약과 동일한 조건. 통계에는 품절도 포함되므로 재고 숨김은 순위에 전달하지 않는다.
  const providerState = usePriceData('providers', { ...query, include_unknown_stock: true },
    { enabled: !isPreview && state.status === 'success' && !summary?.empty });
  const preview = isPreview ? demoSummaryPresentation(query) : null;
  const entries = summary?.empty ? [] : isPreview ? preview.entries
    : providerState.status === 'success' ? summaryProviderRankings(providerState.data, query) : [];
  // PRICE-001은 전일 값을 제공하지 않는다. API에서 주간/상품 변경 이력을 전일 통계로 대체하지 않음.
  const changes = { min: priceChange(summary?.min, preview?.previous?.min), max: priceChange(summary?.max, preview?.previous?.max) };
  const values = [
    { label: '최저가', value: summary?.min },
    { label: '중앙값', value: summary?.median },
    { label: '최고가', value: summary?.max },
  ];

  return <>
    <div className="price-billing-tabs" role="group" aria-label="가격 현황 계약 유형">
      {billingTypes.map(([key, label]) => <button key={key} type="button" aria-pressed={billingType === key} onClick={() => onBillingTypeChange(key, key === 'reserved' ? selectedMonths ?? 'all' : null)}>{label}</button>)}
    </div>
    {/* # 2026-11-09 | Reserved 선택 시에만 약정기간 버튼 표시 */}
    <div className={`price-reserved-terms${billingType !== 'reserved' || !terms.length ? ' is-hidden' : ''}`} role="group" aria-label="약정기간" aria-hidden={billingType !== 'reserved' || !terms.length}>
      {terms.map(months => <button key={months} type="button" aria-pressed={selectedMonths === months} onClick={() => onBillingTypeChange('reserved', months)}>{contractTermLabel(months)}</button>)}
    </div>
    {/* # 2026-11-11 | PRICE-001: 정상 빈 응답도 기존 세 칸과 계산기를 유지하고 가격을 —로 표시 */}
    <PriceDataState state={state}>
    {/* # 2026-11-11 | 조건별 새 데이터에만 애니메이션을 다시 시작. 계산에는 최종 원본 가격 사용 */}
    <div className="price-summary-values">
    <AnimatedPriceValues key={JSON.stringify([query, values])} values={values} changes={changes}>
      {entries.length > 0 ? <SummaryProviderTicker key={JSON.stringify([query, entries])} entries={entries} />
        : <span className="summary-provider-message">{summary?.empty ? '' : !isPreview && providerState.status === 'loading' ? '순위 확인 중…'
          : !isPreview && providerState.status === 'error' ? <button type="button" onClick={providerState.retry}>순위 다시 확인</button> : '순위 데이터 없음'}</span>}
    </AnimatedPriceValues>
    <div className="price-summary-footer"><span>{!summary?.empty && (isPreview
      ? changes.min || changes.max ? '전일 대비 · 예시 데이터' : '예시 데이터 · 전일 비교 자료 없음'
      : '전일 비교 자료 없음')}</span><span className="price-summary-unit">USD / GPU 1장 / 1시간</span></div>
    {summary?.empty && <p className="price-summary-empty-note" role="status">선택한 조건으로 집계할 {billingTypes.find(([key]) => key === billingType)?.[1]} 가격이 없어요. 다른 계약 유형이나 필터를 선택해 주세요.</p>}
    </div>
    <CostCalculator minimumPrice={summary?.min} />
    </PriceDataState>
  </>;
}

// # 2026-11-11 | 처음 화면에 보일 때 세 가격을 동시에 목표 금액의 95%부터 0.5초 동안 천천히 도달. 반복 스크롤은 재실행하지 않음
export function AnimatedPriceValues({ values, changes, children }) {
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

  return <dl ref={element} className="price-summary">
    {values.map(({ label, value }, index) => <div key={label} className="price-summary-item">
      <dt>{label}</dt>
      <dd>
        <span className="price-summary-value" aria-label={Number.isFinite(value) ? value.toFixed(2) : '가격 없음'}>
          {Number.isFinite(value) ? (value * progress).toFixed(2) : '—'}
        </span>
        <div className="summary-change-slot">{index === 1 ? null : <SummaryPriceChange change={index === 0 ? changes?.min : changes?.max} />}</div>
        <div className="summary-provider-slot">{index === 0 ? children : null}</div>
      </dd>
    </div>)}
  </dl>;
}
