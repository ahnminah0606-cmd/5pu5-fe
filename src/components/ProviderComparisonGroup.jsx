// 회사별 상품 체크는 임시 비교용이고, 별은 기존 즐겨찾기 저장용이다.
import { configurationPrice, displayPrice } from '../utils/priceCurrency.js';
import { useId, useState } from 'react';
import ProviderLogo from './ProviderLogo.jsx';
import StockIndicator from './StockIndicator.jsx';
import ProviderProductSelector from './ProviderProductSelector.jsx';
import { offeringName } from '../utils/offeringName.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { favoriteOffering, favoriteOfferingKey, favoriteOfferingLabel } from '../utils/favoriteOfferings.js';
import { Checkbox } from './ui/checkbox.jsx';
const types = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved', custom: 'Custom' };
const money = value => Number.isFinite(value) ? `$${value.toFixed(2)}` : '견적 문의';

export default function ProviderComparisonGroup({ provider, model, billingType, hideUnknown, selectedKeys, onToggleGroup, onSelectGroup, historyProductKey, onSelectHistory, favoriteOfferings, detailSelection, detailPanelId, onShowDetails, onToggleProduct }) {
  const id = useId();
  const currency = provider.currency || 'USD';
  const money = value => displayPrice(value, currency);
  const [open, setOpen] = useState(false);
  const checked = (provider.configurations || []).map(row => row.price_check).find(check => ['verified','conflicting'].includes(check?.status) && /^https?:\/\//.test(check.source_url || ''));
  const rows = (provider.configurations || []).filter(row => (billingType === 'all' || row.billing_type === billingType) && (!hideUnknown || row.availability !== 'unknown'));
  const prices = rows.map(row => configurationPrice(row, currency)).filter(Number.isFinite);
  const starting = rows.filter(row => Number.isFinite(configurationPrice(row, currency))).sort((a,b) => configurationPrice(a,currency)-configurationPrice(b,currency))[0];
  const startingTerms = starting ? [...new Set(rows.filter(row => configurationPrice(row,currency) === configurationPrice(starting,currency)).map(row => row.billing_type === 'reserved' && row.contract_months ? `${contractTermLabel(row.contract_months)} 약정` : types[row.billing_type]))] : [];
  const selected = rows.filter(row => selectedKeys.has(favoriteOfferingKey({ model, id: row.id }))).length;
  return <li className="comparison-provider">
    <div className="comparison-provider-header" data-workspace-offerings={!open ? JSON.stringify(rows.map(row => favoriteOfferingKey({ model, id: row.id }))) : undefined}>
    {!onToggleProduct && <Checkbox className="comparison-company-check" aria-label={`${provider.name} 중앙값 가격 추이 비교`}
      checked={!historyProductKey && rows.length > 0 && selected === rows.length}
      indeterminate={!historyProductKey && selected > 0 && selected < rows.length}
      onCheckedChange={() => onToggleGroup(rows.map(row => favoriteOffering(model, provider, row)))} />}
    <button type="button" className="comparison-provider-toggle" aria-expanded={open} aria-controls={id} onClick={() => { setOpen(value => !value); onSelectGroup?.(rows.map(row => favoriteOffering(model, provider, row))); }}>
      <ProviderLogo id={provider.id} name={provider.name} logo={provider.logo} />
      <span className="comparison-provider-caption"><strong>{provider.name}</strong><small>{rows.length}개 상품</small></span>
      <span className="comparison-provider-starting"><strong className="comparison-provider-price">{prices.length ? `${money(Math.min(...prices))}~` : currency === 'KRW' ? '원화 없음' : '견적 문의'}</strong>
        {billingType === 'all' && startingTerms.length > 0 && <small title={startingTerms.join(' · ')}>{startingTerms.length === 1 ? startingTerms[0] : '복수 계약 최저가'}</small>}
      </span>
      <span className="comparison-provider-chevron" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d={open ? 'm3 7.5 3-3 3 3' : 'm3 4.5 3 3 3-3'} /></svg></span>
    </button>
    </div>
    <div id={id} hidden={!open}>{open && <>
      {onToggleProduct ? <ProviderProductSelector provider={provider} model={model} rows={rows} favoriteOfferings={favoriteOfferings} selectedKeys={selectedKeys} onToggleProduct={onToggleProduct} onShowDetails={onShowDetails} /> : <ul className="comparison-product-list" aria-label={`${provider.name} 상품 선택`}>
        {rows.map(row => {
          const offering = favoriteOffering(model, provider, row), label = favoriteOfferingLabel(offering);
          const saved = favoriteOfferings.isFavorite(offering);
          // 2026-12-08 | data-workspace-offering: 영역 선택 질문이 어떤 상품을 골랐는지 찾는 표시(AI view_context.selection).
          const historySelected = historyProductKey === favoriteOfferingKey(offering);
          return <li key={row.id} className="comparison-product" data-workspace-offering={favoriteOfferingKey(offering)} data-comparison-selected={historySelected || (onToggleProduct && selectedKeys.has(favoriteOfferingKey(offering))) ? 'true' : undefined}>
            <button type="button" className="provider-favorite-button" disabled={favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && (!saved || !favoriteOfferings.canRemoveOnError))} aria-pressed={saved} aria-label={`${label} 즐겨찾기 ${saved ? '해제' : '추가'}`} onClick={() => favoriteOfferings.toggleFavorite(offering)}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.08 6.3L12 17.37l-5.63 2.98 1.08-6.3L2.9 9.6l6.3-.9L12 3Z" /></svg>
            </button>
            {/* 가격표 행은 상품 자체의 추이를 선택한다. 상세 보기는 추이 카드에서 연다. */}
            <button type="button" className="comparison-product-detail" aria-label={`${label} ${onSelectHistory ? '가격 추이 보기' : '상세 정보'}`}
              aria-pressed={onSelectHistory ? historySelected : undefined}
              aria-expanded={onSelectHistory ? undefined : detailSelection?.configuration.id === row.id && detailSelection?.provider.id === provider.id}
              aria-controls={onSelectHistory ? 'offering-comparison-title' : detailPanelId} onClick={event => onSelectHistory ? onSelectHistory(provider, row) : onShowDetails(provider, row, event.currentTarget)}>
              <span className="comparison-product-info"><strong>{offeringName(row.name, model, row.gpu_count)}</strong><small>{row.gpu_count}장 · {row.memory_gb_per_gpu == null ? '메모리 미확인' : `${row.memory_gb_per_gpu}GB/장`}</small>
                </span>
              <span className="comparison-product-contract" title={row.billing_type === 'reserved' ? 'Reserved' : undefined}>{row.billing_type === 'reserved' && row.contract_months ? `${contractTermLabel(row.contract_months)} 약정` : types[row.billing_type]}</span>
              <span className="comparison-product-price">{money(configurationPrice(row, currency))}<StockIndicator value={row.availability} /></span>
            </button>
          </li>;
        })}
      </ul>}
      {(checked?.source_url || provider.sourceUrl) && <a className="comparison-provider-source" href={checked?.source_url || provider.sourceUrl} target="_blank" rel="noreferrer">{provider.name} {checked?.status === 'verified' ? '공식 가격 확인' : checked?.status === 'conflicting' ? '가격 차이 확인' : '가격 수집 출처'}</a>}
    </>}</div>
  </li>;
}
