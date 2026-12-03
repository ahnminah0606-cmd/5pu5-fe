import { configurationPrice, displayPrice } from '../utils/priceCurrency.js';
import { useState } from 'react';
import { favoriteOffering, favoriteOfferingKey } from '../utils/favoriteOfferings.js';
import { contractTermLabel } from '../utils/contractTerms.js';
import { offeringName } from '../utils/offeringName.js';

const types = { on_demand:'On-Demand', spot:'Spot', reserved:'Reserved', custom:'Custom' };
const memoryKey = row => String(row.memory_gb_per_gpu ?? 'unknown');
const gpuKey = row => String(row.gpu_count);
const contractKey = row => `${row.billing_type}:${row.contract_months ?? ''}`;
const contractLabel = row => `${types[row.billing_type] || '미확인'}${row.contract_months ? ` · ${contractTermLabel(row.contract_months)}` : ''}`;
const unique = (rows, key) => [...new Map(rows.map(row => [key(row), row])).values()];

// 각 단계의 선택지는 실제 조회된 상품에서만 만들고, 조건 변경 시 유효한 상품으로 맞춘다.
export default function ProviderProductSelector({ provider, model, rows, favoriteOfferings, selectedKeys, onToggleProduct, onShowDetails }) {
  const [choice, setChoice] = useState({});
  if (!rows.length) return <p className="provider-config-empty">선택한 조건에 맞는 상품이 없어요.</p>;
  const memories = unique(rows, memoryKey);
  const memory = memories.find(row => memoryKey(row) === choice.memory) || memories[0];
  const memoryRows = rows.filter(row => memoryKey(row) === memoryKey(memory));
  const gpus = unique(memoryRows, gpuKey);
  const gpu = gpus.find(row => gpuKey(row) === choice.gpu) || gpus[0];
  const gpuRows = memoryRows.filter(row => gpuKey(row) === gpuKey(gpu));
  const contracts = unique(gpuRows, contractKey);
  const contract = contracts.find(row => contractKey(row) === choice.contract) || contracts[0];
  const variants = gpuRows.filter(row => contractKey(row) === contractKey(contract));
  const row = variants.find(row => row.id === choice.id) || variants[0];
  const offering = favoriteOffering(model, provider, row);
  const saved = favoriteOfferings.isFavorite(offering);
  const selected = selectedKeys.has(favoriteOfferingKey(offering));
  const disabled = favoriteOfferings.blocked || (favoriteOfferings.status === 'error' && (!saved || !favoriteOfferings.canRemoveOnError));
  const stock = {in_stock:'재고 있음',out_of_stock:'품절',preorder:'예약 판매',waitlist:'대기',unknown:'재고 미확인'}[row.availability] || '재고 미확인';
  return <div className="provider-config-picker" role="group" aria-label={`${provider.name} 상품 조건 선택`}>
    <div className="provider-config-controls">
      <label>메모리 / GPU 1장<select aria-label={`${provider.name} 메모리`} value={memoryKey(memory)} onChange={event => setChoice({memory:event.target.value})}>{memories.map(item => <option key={memoryKey(item)} value={memoryKey(item)}>{item.memory_gb_per_gpu == null ? '미확인' : `${item.memory_gb_per_gpu}GB`}</option>)}</select></label>
      <label>GPU 수량<select aria-label={`${provider.name} GPU 수량`} value={gpuKey(gpu)} onChange={event => setChoice({memory:memoryKey(memory),gpu:event.target.value})}>{gpus.map(item => <option key={gpuKey(item)} value={gpuKey(item)}>{item.gpu_count}장</option>)}</select></label>
      <label>계약<select aria-label={`${provider.name} 계약`} value={contractKey(contract)} onChange={event => setChoice({memory:memoryKey(memory),gpu:gpuKey(gpu),contract:event.target.value})}>{contracts.map(item => <option key={contractKey(item)} value={contractKey(item)}>{contractLabel(item)}</option>)}</select></label>
      {variants.length > 1 && <label>상품<select aria-label={`${provider.name} 상품`} value={row.id} onChange={event => setChoice({memory:memoryKey(memory),gpu:gpuKey(gpu),contract:contractKey(contract),id:event.target.value})}>{variants.map((item,index) => <option key={item.id} value={item.id}>{offeringName(item.name,model,item.gpu_count)} · 구성 {index + 1}</option>)}</select></label>}
      <div className="provider-config-save"><div className="provider-config-price-action"><div className="provider-config-price"><strong>{displayPrice(configurationPrice(row), provider.currency || 'USD')}</strong><small>{provider.currency || 'USD'} / GPU 1장 / 1시간</small></div><button type="button" className="provider-config-compare" aria-pressed={selected} onClick={() => onToggleProduct(offering)}>{selected ? '비교에서 빼기' : '비교에 담기'}</button></div></div>
    </div>
    <div className="provider-config-summary"><span>{offeringName(row.name,model,row.gpu_count)} · {stock}</span><div><button type="button" onClick={event => onShowDetails(provider,row,event.currentTarget)}>상세 보기</button><button type="button" className="provider-config-favorite" disabled={disabled} aria-pressed={saved} aria-label={`${provider.name} ${offeringName(row.name,model,row.gpu_count)} ${saved ? '즐겨찾기 해제' : '즐겨찾기 추가'}`} title={saved ? '즐겨찾기 해제' : '즐겨찾기 추가'} onClick={() => favoriteOfferings.toggleFavorite(offering)}><svg width="19" height="19" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.55 4.45 1.08 6.3L12 17.37l-5.63 2.98 1.08-6.3L2.9 9.6l6.3-.9L12 3Z" /></svg></button></div></div>
  </div>;
}
