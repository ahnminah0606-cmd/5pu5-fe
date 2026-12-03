import usePriceData from '../hooks/usePriceData.js';
import { useChartCurrency } from './ChartCurrencyToggle.jsx';
import { displayPrice } from '../utils/priceCurrency.js';
import { priceDataMode } from '../services/priceApi.js';
import PriceDataState from './PriceDataState.jsx';
const statusLabels = { published:'가격 공개',quote_only:'견적 문의',not_published:'가격 미공개' };
export default function PricePublicationStatus({ model }) {
  const display = useChartCurrency();
  const state = usePriceData('publicationStatus', { gpu_model:model });
  return <details className="price-publication-status"><summary>가격 공개 현황{state.status === 'success' ? ` · ${state.data.published_provider_count}/${state.data.tracked_provider_count}곳` : ''}</summary>
    <PriceDataState state={state}>{state.data && <>
      <p className="price-improvement-note">{priceDataMode === 'demo' ? '예시 상품 목록 기준 · 공개 시점은 제공되지 않습니다.' : '모델 전체의 사업자별 공개 현황 · 선택한 계약 유형의 집계와 다를 수 있어요.'}</p>
      {state.data.providers.length ? <ul>{state.data.providers.map(row => <li key={row.id}>
        <span>{row.source_url ? <a href={row.source_url} target="_blank" rel="noreferrer">{row.name}</a> : row.name}<small>{row.first_published_at ? `처음 확인 ${row.first_published_at.slice(0,10)} · ${displayPrice(row.first_price,display.currency)}` : '최초 공개 시점 미제공'}</small></span>
        <span>{statusLabels[row.status]}</span>
      </li>)}</ul> : <p>추적 중인 사업자가 없어요.</p>}
    </>}</PriceDataState>
  </details>;
}
