import ProviderLogo from './ProviderLogo.jsx';
import { favoriteOfferingLabel } from '../utils/favoriteOfferings.js';
import { offeringName } from '../utils/offeringName.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { lastCheckedLabel } from '../utils/favoriteListingStatus.js';

// 즐겨찾기와 상품 고르기가 같은 요약·선택·상세 양식을 사용한다.
export default function FavoriteProductCard({ item, data, loading, selected, onToggle, favorite, favoriteDisabled, onFavorite, onOpen, comparisonHelpId, detailControls, detailExpanded, logo, picker = false }) {
  const label = favoriteOfferingLabel(item);
  const contract = { on_demand:'On-Demand', spot:'Spot', reserved:'Reserved', custom:'Custom' }[(data || item).billing_type] || '미확인';
  const months = (data || item).contract_months;
  const memory = (data || item).memory_gb_per_gpu;
  const stock = data ? ({ in_stock:'재고 있음', out_of_stock:'품절', preorder:'예약 판매', waitlist:'대기', unknown:'미확인' }[data.availability] || '미확인') : loading ? '확인 중' : '확인 불가';
  return <div className="favorite-selectable-product favorite-product-card" data-agent-model={item.model} data-workspace-sector="offers" data-workspace-offering={JSON.stringify([item.model, item.id])} data-comparison-selected={selected ? 'true' : 'false'}>
    {onToggle && <button type="button" className="favorite-product-select" aria-label={`${label} 비교 선택`} aria-pressed={selected} aria-describedby={comparisonHelpId} onClick={onToggle} />}
    <div className="favorite-side-product-heading"><ProviderLogo id={item.providerId} name={item.providerName} logo={logo}/>
      <div>{picker && <button type="button" className="picker-product-name" aria-label={`${label} 상품 상세 바로가기`} aria-controls={detailControls} onClick={onOpen}>{item.providerName}</button>}{!picker && <strong>{item.providerName}{selected && <svg className="favorite-product-check" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 10 4 4 8-8" /></svg>}</strong>}<span>{offeringName(item.name,item.model,item.gpu_count)}</span></div>
      <button type="button" className="provider-favorite-button" disabled={favoriteDisabled} aria-pressed={favorite} aria-label={`${label} 즐겨찾기 ${favorite ? '해제' : '추가'}`} onClick={onFavorite}>★</button>
    </div>
    <div className="favorite-side-product-facts"><span><b>메모리</b> {memory == null ? '미확인' : `${memory}GB/장`}</span><span><b>계약</b> {contract}{months ? ` · ${contractTermLabel(months)}` : ''}</span></div>
    <div className="favorite-side-product-tags"><b>재고</b><span data-stock={data?.availability || 'unknown'}>{stock}</span></div>
    {(data?.listing_status ?? item.listing_status) === 'delisted' && <p className="favorite-side-delisted">목록에서 내려감{(data?.fetched_at ?? item.fetched_at) ? ` · ${lastCheckedLabel(data?.fetched_at ?? item.fetched_at)}` : ''}</p>}
    <div className="favorite-side-product-footer"><span>{Number.isFinite(data?.normalized_price_usd_per_gpu_hour) ? `$${data.normalized_price_usd_per_gpu_hour.toFixed(2)}` : data ? '견적 문의' : loading ? '확인 중…' : '가격 확인 불가'}</span></div>
    {!picker && <button type="button" className="favorite-product-shortcut" aria-label={`${label} 상품 상세 바로가기`} aria-controls={detailControls} aria-expanded={detailExpanded} onClick={onOpen}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>}
  </div>;
}
