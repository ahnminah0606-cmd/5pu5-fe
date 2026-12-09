import { formatChartPrice } from '../utils/chartCurrency.js';
export default function CompanionSummary({ currency, state, snapshotDate, fxBasis }) {
  const name = currency === 'KRW' ? '원화' : '달러';
  const data = state.data;
  const available = state.status === 'success' && Number.isFinite(data?.median);
  const missing = state.status === 'unavailable' ? '가격 범위를 해제하면 표시돼요' : state.status === 'loading' ? '불러오는 중…'
    : state.status === 'error' ? '불러오지 못했어요' : `${name} 없음`;
  return <div className="price-overview-companion" data-available={available ? 'true' : 'false'} aria-label={`${name} 중앙값과 가격 범위`}
    title={currency === 'KRW' && available ? fxBasis : undefined} tabIndex={currency === 'KRW' && available && fxBasis ? 0 : undefined}>
    <span className="price-overview-companion-label">{name} 중앙값{data?.snapshot_date && snapshotDate !== data.snapshot_date ? ` · ${data.snapshot_date}` : ''}</span>
    <strong>{available ? formatChartPrice(data.median, currency) : missing}</strong>
    {available && <span className="price-overview-companion-range">가격 범위 {formatChartPrice(data.min, currency)} – {formatChartPrice(data.max, currency)}</span>}
    {state.status === 'error' && <button type="button" onClick={state.retry}>다시 시도</button>}
  </div>;
}
