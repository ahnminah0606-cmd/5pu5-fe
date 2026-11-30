// 회사별 상품 체크는 임시 비교용이고, 별은 기존 즐겨찾기 저장용이다.
import { useId, useState } from 'react';
import ProviderLogo from './ProviderLogo.jsx';
import StockIndicator from './StockIndicator.jsx';
import FavoriteProductCard from './FavoriteProductCard.jsx';
import { offeringName } from '../utils/offeringName.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { favoriteOffering, favoriteOfferingKey, favoriteOfferingLabel } from '../utils/favoriteOfferings.js';
import { Checkbox } from './ui/checkbox.jsx';
const types = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' };
const money = value => Number.isFinite(value) ? `$${value.toFixed(2)}` : '견적 문의';

export default function ProviderComparisonGroup({ provider, model, billingType, hideUnknown, selectedKeys, onToggleGroup, favoriteOfferings, detailSelection, detailPanelId, onShowDetails, onToggleProduct }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const rows = (provider.configurations || []).filter(row => (billingType === 'all' || row.billing_type === billingType) && (!hideUnknown || row.availability !== 'unknown'));
  const prices = rows.map(row => row.normalized_price_usd_per_gpu_hour).filter(Number.isFinite);
  const selected = rows.filter(row => selectedKeys.has(favoriteOfferingKey({ model, id: row.id }))).length;
  return <li className="comparison-provider">
    <div className="comparison-provider-header">
    {!onToggleProduct && <Checkbox className="comparison-company-check" aria-label={`${provider.name} 중앙값 가격 추이 비교`}
      checked={rows.length > 0 && selected === rows.length}
      indeterminate={selected > 0 && selected < rows.length}
      onCheckedChange={() => onToggleGroup(rows.map(row => favoriteOffering(model, provider, row)))} />}
    <button type="button" className="comparison-provider-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
      <ProviderLogo id={provider.id} name={provider.name} logo={provider.logo} />
      <span className="comparison-provider-caption"><strong>{provider.name}</strong><small>{rows.length}개 상품</small></span>
      <strong className="comparison-provider-price">{prices.length ? `${money(Math.min(...prices))}~` : '견적 문의'}</strong>
      <span aria-hidden="true">{open ? '⌃' : '⌄'}</span>
    </button>
    </div>
    <div id={id} hidden={!open}>{open && <>
      <ul className="comparison-product-list" aria-label={`${provider.name} 상품 선택`}>
        {rows.map(row => {
          const offering = favoriteOffering(model, provider, row), label = favoriteOfferingLabel(offering);
          const saved = favoriteOfferings.isFavorite(offering);
          if (onToggleProduct) return <li key={row.id} className="picker-product-item"><FavoriteProductCard picker item={offering} data={row} selected={selectedKeys.has(favoriteOfferingKey(offering))}
            onToggle={() => onToggleProduct(offering)} favorite={saved} favoriteDisabled={favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && (!saved || !favoriteOfferings.canRemoveOnError))}
            onFavorite={() => favoriteOfferings.toggleFavorite(offering)} detailControls="workspace-comparison" logo={provider.logo}
            onOpen={() => onShowDetails(provider,row,null)} /></li>;
          return <li key={row.id} className="comparison-product" data-comparison-selected={onToggleProduct && selectedKeys.has(favoriteOfferingKey(offering)) ? 'true' : undefined}>
            <button type="button" className="provider-favorite-button" disabled={favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && (!saved || !favoriteOfferings.canRemoveOnError))} aria-pressed={saved} aria-label={`${label} 즐겨찾기 ${saved ? '해제' : '추가'}`} onClick={() => favoriteOfferings.toggleFavorite(offering)}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.08 6.3L12 17.37l-5.63 2.98 1.08-6.3L2.9 9.6l6.3-.9L12 3Z" /></svg>
            </button>
            {/* # 2026-11-25 | 행 자체를 상세 버튼으로 사용. 별은 형제 버튼이므로 상세 열기와 독립적이다. */}
            <button type="button" className="comparison-product-detail" aria-label={`${label} 상세 정보`}
              aria-expanded={detailSelection?.configuration.id === row.id && detailSelection?.provider.id === provider.id}
              aria-controls={detailPanelId} onClick={event => onShowDetails(provider, row, event.currentTarget)}>
              <span className="comparison-product-info"><strong>{offeringName(row.name, model, row.gpu_count)}</strong><small>{row.gpu_count}장 · {row.memory_gb_per_gpu == null ? '메모리 미확인' : `${row.memory_gb_per_gpu}GB/장`}</small>
                <small>{types[row.billing_type]}{row.contract_months ? ` · ${contractTermLabel(row.contract_months)}` : ''}</small></span>
              <span className="comparison-product-price">{money(row.normalized_price_usd_per_gpu_hour)}<StockIndicator value={row.availability} /></span>
            </button>
          </li>;
        })}
      </ul>
      {provider.sourceUrl && <a className="comparison-provider-source" href={provider.sourceUrl} target="_blank" rel="noreferrer">{provider.name} 가격 수집 출처 ↗</a>}
    </>}</div>
  </li>;
}
