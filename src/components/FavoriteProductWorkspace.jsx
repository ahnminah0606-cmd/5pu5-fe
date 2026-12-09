import { useWorkspaceSource } from '../hooks/useWorkspaceBridge.js';
import { fixedUsdGpuHour } from '../utils/workspaceContract.js';
import usePriceData from '../hooks/usePriceData.js';
import PriceDataState from './PriceDataState.jsx';
import ProviderLogo from './ProviderLogo.jsx';
import { offeringName } from '../utils/offeringName.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { listingLabel, lastCheckedLabel } from '../utils/favoriteListingStatus.js';

const money = value => Number.isFinite(value) ? `$${value.toFixed(2)}` : '—';
const types = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' };
const stocks = { in_stock: '재고 있음', out_of_stock: '품절', preorder: '예약 판매', waitlist: '대기', unknown: '미확인' };
export default function FavoriteProductWorkspace({ item, selected, onToggleComparison, onCompare, notice }) {
  const state = usePriceData('offering', { gpu_model: item.model, offering_id: item.id });
  const data = state.status === 'success' ? state.data : null;
  useWorkspaceSource('detail-price', { order: 15, read: base => base?.page !== 'comparison' ? null : ({
    offerings: [{ item, selected, fixedUsdGpuHour: fixedUsdGpuHour(data) }], busy: state.status === 'loading',
  }) });
  return <section data-agent-model={item.model} data-workspace-sector="offers" data-workspace-offering={JSON.stringify([item.model, item.id])} className="favorite-product-workspace" aria-labelledby="favorite-product-title">
    <p className="favorite-product-eyebrow">상품 상세</p>
    <div className="favorite-product-hero"><div className="favorite-product-logo"><ProviderLogo id={item.providerId} name={item.providerName}/></div><div>
      <p className="favorite-product-provider">{item.providerName}</p>
      <h1 id="favorite-product-title" tabIndex={-1}>{offeringName(item.name, item.model, item.gpu_count)}</h1>
      <PriceDataState state={state}>{data && <><div className="favorite-product-price"><strong>{data.normalized_price_usd_per_gpu_hour === null ? '견적 문의' : money(data.normalized_price_usd_per_gpu_hour)}</strong><span>USD / GPU 1장 / 1시간{data.listing_status === 'delisted' ? ' · 마지막 확인 단가' : ''}</span></div>
      <p className="favorite-product-terms">{types[data.billing_type] || '계약 미확인'}{data.contract_months ? ` · ${contractTermLabel(data.contract_months)}` : ''} <span>· {stocks[data.availability] || '재고 미확인'}</span></p></>}</PriceDataState>
      <div className="favorite-product-actions"><button type="button" aria-pressed={selected} onClick={() => onToggleComparison(item)}>{selected ? '비교에서 빼기' : '비교에 추가'}</button><button type="button" onClick={onCompare}>한눈에 비교하기</button></div>
      {notice && <p className="favorite-product-notice" role="status">{notice}</p>}
    </div></div>
    {data && <section className="favorite-product-specifications" aria-labelledby="favorite-product-specs-title"><h2 id="favorite-product-specs-title">상품 정보</h2><dl>{[
      ['GPU 모델', item.model], ['GPU 수량¹', `${item.gpu_count}장`], ['메모리 / GPU 1장', data.memory_gb_per_gpu == null ? '미확인' : `${data.memory_gb_per_gpu}GB`],
      ['CPU', data.vcpu == null ? '미확인' : `${data.vcpu} vCPU`], ['RAM', data.ram_gb == null ? '미확인' : `${data.ram_gb}GB`],
      ['상품 전체 / 1시간 (USD)', money(data.node_price_usd_per_hour)], ['목록 상태', listingLabel(data.listing_status)], ['마지막 확인', lastCheckedLabel(data.fetched_at)?.replace('마지막 확인 ', '') || '미확인'],
    ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p className="favorite-product-footnote">¹ GPU 수량은 선택한 상품의 구성 기준이에요. 목록에서 내려간 상품은 마지막으로 확인된 정보일 수 있어요.</p></section>}
  </section>;
}
