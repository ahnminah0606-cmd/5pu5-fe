import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import { displayPrice } from '../utils/priceCurrency.js';
// # 2026-11-13 | PRICE-007은 펼쳤을 때만 조회. 주간 그래프에서 개별 상품 변동을 추정하지 않음
import { useState } from 'react';
import usePriceData from '../hooks/usePriceData.js';
import { priceFilterQuery } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
import { offeringName } from '../utils/offeringName.js';
import { contractTermLabel } from '../utils/contractTerms.js';
const billingLabels = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved' };
const signed = (value, digits) => `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
export default function PriceChanges({ model, filters, months, contractMonths, filterMetadataState }) {
  const display = useChartCurrency();
  const [open, setOpen] = useState(false);
  const query = { ...priceFilterQuery(model, filters), billing_type: 'all', contract_months: contractMonths,
    period_months: months, min_change_pct: 0, limit: 50 };
  const priceState = usePriceData('changes', query, { enabled: open && filterMetadataState.status === 'success' });
  const state = filterMetadataState.status === 'success' ? priceState : filterMetadataState;
  const rows = state.data?.changes || [];
  const noAmount = display.currency === 'KRW' ? '원화 없음' : '달러 없음';
  return <details className="price-changes" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>가격 변경 이력</summary>
    {open && <div className="price-changes-content">
      <p className="price-changes-note">선택한 조회 기간 · 최신 최대 50건 · {display.currency} / GPU 1장 / 1시간 · 시각 UTC</p>
      <p className="price-changes-note">변동률은 사업자의 원래 통화 기준입니다.</p>
      <PriceDataState state={state}>
        {rows.length ? <div className="provider-details-scroll"><table>
          <thead><tr><th>변경 시각 (UTC)</th><th>사업자</th><th>상품</th><th>계약</th><th>이전 가격</th><th>변경 가격</th><th>변동액</th><th>변동률</th></tr></thead>
          <tbody>{rows.map(row => <tr key={`${row.offering_id}:${row.changed_at}`}>
            <td>{new Date(row.changed_at).toISOString().slice(0, 16).replace('T', ' ')}</td>
            <td>{row.provider.name}</td><td>{offeringName(row.offering_name, model)}</td>
            <td>{billingLabels[row.billing_type]}{row.contract_months == null ? '' : ` · ${contractTermLabel(row.contract_months)}`}</td>
            {/* 2026-12-07 | 요청 통화 칸이 빈 관측은 달러 보기에서도 null이다. 견적 문의와 구분해 "달러 없음"으로 적는다. */}
            <td>{row.previous_price == null ? noAmount : displayPrice(row.previous_price,display.currency)}</td><td>{row.current_price == null ? noAmount : displayPrice(row.current_price,display.currency)}</td>
            <td>{row.change_amount == null ? noAmount : `${row.change_amount > 0 ? '+' : row.change_amount < 0 ? '−' : ''}${displayPrice(Math.abs(row.change_amount),display.currency)}`}</td><td>{row.change_pct === null ? '—' : `${signed(row.change_pct, 1)}%`}</td>
          </tr>)}</tbody>
        </table></div> : <p className="price-changes-note">조건에 맞는 가격 변경 이력이 없어요.</p>}
      </PriceDataState>
    </div>}
  </details>;
}
