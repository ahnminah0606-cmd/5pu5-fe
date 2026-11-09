// # 2026-11-06 | 가격 표본을 정렬해 최저가·중앙값·최고가를 3열로 표시
import CostCalculator from './CostCalculator.jsx';
import usePriceData from '../hooks/usePriceData.js';
import { priceFilterQuery } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';

const billingTypes = [
  ['on_demand', 'On-Demand'], ['spot', 'Spot'], ['reserved', 'Reserved'],
];

export default function PriceSummary({ model, filters, billingType, contractMonths, onBillingTypeChange }) {
  const selectedMonths = Number(contractMonths) === 36 ? 36 : 12;
  const state = usePriceData('summary', {
    ...priceFilterQuery(model, filters), billing_type: billingType,
    contract_months: billingType === 'reserved' ? selectedMonths : null,
  });
  const summary = state.data;
  const values = [
    { label: '최저가', value: summary?.min },
    { label: '중앙값', value: summary?.median },
    { label: '최고가', value: summary?.max },
  ];

  return <>
    <div className="price-billing-tabs" role="group" aria-label="가격 현황 계약 유형">
      {billingTypes.map(([key, label]) => <button key={key} type="button" aria-pressed={billingType === key} onClick={() => onBillingTypeChange(key, key === 'reserved' ? selectedMonths : null)}>{label}</button>)}
    </div>
    {/* # 2026-11-09 | Reserved 선택 시에만 약정기간 버튼 표시 */}
    <div className={`price-reserved-terms${billingType !== 'reserved' ? ' is-hidden' : ''}`} role="group" aria-label="약정기간" aria-hidden={billingType !== 'reserved'}>
      {[12, 36].map(months => <button key={months} type="button" aria-pressed={selectedMonths === months} onClick={() => onBillingTypeChange('reserved', months)}>{months / 12}년</button>)}
    </div>
    <PriceDataState state={state} empty={summary?.empty}>
    <dl className="price-summary">
    {values.map(({ label, value }) => <div key={label} className="price-summary-item">
      <dt>{label}</dt>
      <dd>
        <span className="price-summary-value">{Number.isFinite(value) ? value.toFixed(2) : '—'}</span>
        <span className="price-summary-unit">USD / GPU 1장 / 1시간</span>
      </dd>
    </div>)}
  </dl>
    <CostCalculator minimumPrice={summary?.min} />
    </PriceDataState>
  </>;
}
