import useFavoriteDetails from '../hooks/useFavoriteDetails.js';
import ProviderLogo from './ProviderLogo.jsx';
import { favoriteOfferingKey } from '../utils/favoriteOfferings.js';
import { offeringName } from '../utils/offeringName.js';
import { contractTermLabel } from '../utils/contractTerms.js';

export default function RecentOfferings({ items, selected, onToggle, onOpen, storageError }) {
  const state = useFavoriteDetails(items, null);
  if (!items.length) return null;
  return <section className="recent-offerings" aria-labelledby="recent-offerings-title">
    <h2 id="recent-offerings-title">최근 본 상품</h2>
    <p className="recent-offerings-note">이 브라우저에서 최근 상세를 확인한 상품이에요.</p>
    <ul>{items.map(item => {
      const key = favoriteOfferingKey(item);
      const result = state.results.find(value => value.model === item.model && value.offeringId === item.id);
      const data = result?.status === 'success' ? result.data : null;
      const price = data ? data.normalized_price_usd_per_gpu_hour === null ? '견적 문의' : Number.isFinite(data.normalized_price_usd_per_gpu_hour) ? `$${data.normalized_price_usd_per_gpu_hour.toFixed(2)}` : '가격 확인 불가' : result?.status === 'error' || state.status === 'error' ? '가격 확인 불가' : '확인 중…';
      const chosen = selected.some(value => favoriteOfferingKey(value) === key);
      const contract = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' }[item.billing_type];
      return <li key={key}>
        <ProviderLogo id={item.providerId} name={item.providerName} />
        <strong>{item.providerName}</strong>
        <p>{offeringName(item.name, item.model, item.gpu_count)}</p>
        <p className="recent-offering-contract">{contract}{item.contract_months ? ` · ${contractTermLabel(item.contract_months)}` : ''}</p>
        <div className="recent-offering-price"><b>{price}</b><small>USD / GPU 1장 / 1시간{data?.listing_status === 'delisted' ? ' · 마지막 확인 단가' : ''}</small></div>
        <div className="recent-offering-actions"><button type="button" aria-pressed={chosen} aria-label={`${item.providerName} ${offeringName(item.name, item.model, item.gpu_count)} ${chosen ? '비교에서 빼기' : '비교에 담기'}`} onClick={() => onToggle(item)}>{chosen ? '비교에서 빼기' : '비교에 담기'}</button><button type="button" aria-label={`${item.providerName} ${offeringName(item.name, item.model, item.gpu_count)} 상세 보기`} onClick={() => onOpen(item)}>상세 보기</button></div>
      </li>;
    })}</ul>
    {state.results.some(item => item.status === 'error') && <p className="recent-offerings-note" role="status">일부 가격을 확인하지 못했어요. <button type="button" onClick={state.retry}>다시 확인</button></p>}
    {storageError && <p className="recent-offerings-note" role="status">최근 본 상품을 저장하지 못했어요. 지금 화면에서만 표시돼요.</p>}
  </section>;
}
