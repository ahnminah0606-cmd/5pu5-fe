// # 2026-11-05 | 모델별 조건 초안 편집. 적용 버튼을 누를 때만 부모에게 전달
import { useState } from 'react';
import FilterSelect from './FilterSelect.jsx';
import RangeFilter from './RangeFilter.jsx';
import usePriceData from '../hooks/usePriceData.js';
import { createDefaultFilters } from '../utils/filterDefaults.js';
export default function GpuFilterPanel({ model, appliedFilters, onApply }) {
  const [draft,setDraft] = useState(()=>appliedFilters || createDefaultFilters());
  // # 2026-11-10 | 선택 모델의 모든 사업자를 같은 가격 API에서 조회. 다른 필터로 선택지가 줄지 않도록 전체 조건 사용
  const providerState = usePriceData('providers', { gpu_model: model, provider: 'all', region: 'all', billing_type: 'all', include_unknown_stock: true });
  const providerOptions = [['all', '전체 사업자'], ...(providerState.data || [])
    .map(provider => [provider.id || provider.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), provider.name])
    .sort((a, b) => a[1].localeCompare(b[1]))];
  const providerValue = providerState.status === 'success' && !providerOptions.some(([key]) => key === draft.provider) ? 'all' : draft.provider;
  const change=(key,value)=>setDraft(current=>({...current,[key]:value}));
  return <form className="gpu-filter-form" onSubmit={e=>{e.preventDefault();onApply(model,{...draft,provider:providerValue});}}>
    {/* # 2026-11-05 | 기본 조건은 같은 모양의 선택창 한 줄로 단순화 */}
    <div className="gpu-filter-heading"><h2>{model}</h2><button type="button" className="filter-reset" onClick={()=>setDraft(createDefaultFilters())}>초기화</button></div>
    <div className="gpu-filter-selects">
      <FilterSelect label="계약" value={draft.billingType} options={[['on_demand','On-Demand'],['spot','Spot'],['reserved','Reserved']]} onChange={value=>setDraft(current=>({...current,billingType:value,contractMonths:'all'}))}/>
      <FilterSelect label="리전" value={draft.region} options={[['all','전체 리전'],['us-east','US East'],['us-west','US West'],['eu','EU']]} onChange={value=>change('region',value)}/>
      <FilterSelect label="사업자" value={providerState.status === 'success' ? providerValue : 'all'} options={providerState.status === 'loading' ? [['all', '불러오는 중…']] : providerOptions} disabled={providerState.status !== 'success'} onChange={value=>change('provider',value)}/>
      {draft.billingType==='reserved'&&<FilterSelect label="약정기간" value={draft.contractMonths} options={[['all','전체 약정기간'],['12','12개월'],['36','36개월']]} onChange={value=>change('contractMonths',value)}/>}
    </div>
    {providerState.status === 'error' && <p className="filter-provider-error" role="alert">사업자 목록을 불러오지 못했어요. <button type="button" onClick={providerState.retry}>다시 시도</button></p>}
    <div className="gpu-filter-ranges">
      {/* # 2026-11-05 | 단일 용량 모델은 메모리 필터 생략. H100 시안은 80~94GB, API 연결 후 실제 용량 기준으로 판단 */}
      {model === 'H100' && <RangeFilter label="GPU 메모리" unit="GB / GPU" min={80} max={94}
        value={[Math.max(80, Math.min(94, draft.memory[0])), Math.max(80, Math.min(94, draft.memory[1]))]}
        onChange={v=>change('memory',v)}/>}
      <RangeFilter label="GPU 수량" unit="장 / 인스턴스" min={1} max={72} value={draft.gpuCount} onChange={v=>change('gpuCount',v)}/>
      <RangeFilter label="가격 범위" unit="USD / GPU-hour" min={0} max={50} step={0.1} value={draft.price} onChange={v=>change('price',v)}/>
    </div>
    <div className="gpu-filter-actions"><button className="filter-apply" type="submit" disabled={providerState.status !== 'success'}>적용</button></div>
  </form>;
}
