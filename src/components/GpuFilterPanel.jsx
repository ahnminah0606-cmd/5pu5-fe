// # 2026-11-11 | PRICE-005 모델별 선택지·범위 사용. 적용 전에는 부모 조회 조건 유지
import { useId, useState } from 'react';
import FilterSelect from './FilterSelect.jsx';
import SearchableFilterSelect from './SearchableFilterSelect.jsx';
import RangeFilter from './RangeFilter.jsx';
import usePriceData from '../hooks/usePriceData.js';
import { filtersFromMetadata } from '../utils/filterMetadata.js';
import { providerPriceQuery } from '../services/priceApi.js';
import { providerCounts } from '../utils/providerCounts.js';
import { regionLabel } from '../utils/regionLabel.js';
const labels = { on_demand: 'On-Demand', spot: 'Spot', reserved: 'Reserved' };

export default function GpuFilterPanel({ model, appliedFilters, onApply }) {
  const state = usePriceData('filters', { gpu_model: model });
  const [draft, setDraft] = useState(null);
  const [showAdditional, setShowAdditional] = useState(false);
  const additionalId = useId();
  const metadata = state.data;
  const values = metadata ? filtersFromMetadata(metadata, draft || appliedFilters || {}) : null;
  const disabled = state.status !== 'success' || metadata?.empty;
  const change = (key, value) => setDraft({ ...values, [key]: value });
  const placeholder = state.status === 'loading' ? '불러오는 중…' : metadata?.empty ? '데이터 준비 중' : '조회 불가';
  const terms = metadata?.billing_types.find(item => item.code === values?.billingType)?.contract_months || [];
  const termPlaceholder = disabled ? placeholder : values?.billingType !== 'reserved'
    ? 'Reserved 전용' : terms.length ? '전체' : '약정기간 정보 없음';
  const additionalCount = Number(Boolean(values?.region && values.region !== 'all'));
  // # 2026-11-13 | 적용 전 초안 조건으로 개수만 미리 조회. 실제 목록은 적용 시에만 변경
  const preview = usePriceData('providers', providerPriceQuery(model, { ...values, memory: null, contractOptions: terms }, values?.billingType || 'all'), { enabled: !disabled, delayMs: 350 });
  const previewCount = providerCounts(preview.data || []).configurations;
  function range(label, unit, key, rangeKey, step = 1) {
    const selectable = key !== 'memory' || model === 'H100';
    const bounds = selectable ? metadata?.ranges[rangeKey] : null;
    return <RangeFilter label={label} unit={unit} min={bounds?.min} max={bounds?.max} step={step}
      disabled={disabled} emptyMessage={disabled ? placeholder : key === 'memory' && !bounds ? '별도 메모리 선택 없음' : '선택할 범위 없음'}
      value={values?.[key]} onChange={value => change(key, value)} />;
  }
  return <form className="gpu-filter-form" onSubmit={event => { event.preventDefault(); if (!disabled) onApply(model, { ...values, memory: null }); }}>
    <div className="gpu-filter-heading"><h2>{model}</h2>
      <div className="gpu-filter-heading-actions">
        <button type="button" className="gpu-filter-more" aria-expanded={showAdditional} aria-controls={additionalId}
          onClick={() => setShowAdditional(value => !value)}>
          추가 조건{additionalCount > 0 ? ` · ${additionalCount}개 선택` : ''}<span aria-hidden="true">{showAdditional ? '▴' : '▾'}</span>
        </button>
        <button type="button" className="filter-reset" disabled={disabled} onClick={() => setDraft(filtersFromMetadata(metadata))}>초기화</button>
      </div>
    </div>
    <div className="gpu-filter-selects">
      <FilterSelect label="계약" value={disabled ? '' : values?.billingType || ''} disabled={disabled}
        options={disabled ? [['', placeholder]] : [['all', '전체'], ...metadata.billing_types.map(item => [item.code, labels[item.code]])]}
        onChange={value => setDraft({ ...values, billingType: value, contractMonths: 'all' })} />
      {/* # 2026-11-17 | 계약 바로 옆에 약정을 고정해 관련 조건을 함께 표시 */}
      <FilterSelect label="약정기간" value={values?.contractMonths || 'all'} disabled={disabled || values?.billingType !== 'reserved' || !terms.length}
        options={['all', ...terms.map(String)].map(value => [value, value === 'all' ? termPlaceholder : `${value}개월`])}
        onChange={value => change('contractMonths', value)} />
      <SearchableFilterSelect className="filter-select-provider" label="사업자" value={values?.provider || 'all'} disabled={disabled || !metadata?.providers.length}
        options={disabled ? [['all', placeholder]] : [['all', '전체 사업자'], ...metadata.providers.map(item => [item.id, item.name])]}
        onChange={value => change('provider', value)} />
    </div>
    <div className="gpu-filter-ranges">
      {range('GPU 수량', '장 / 상품', 'gpuCount', 'gpu_count')}
      {range('가격 범위', `${values?.currency || 'USD'} / GPU 1장 / 1시간`, 'price', 'price', values?.currency === 'KRW' ? 1 : 0.01)}
    </div>
    {/* # 2026-11-17 | 기본 비교 조건에 집중하고 국가는 추가 조건으로 제공 */}
    <div id={additionalId} className="gpu-filter-additional" hidden={!showAdditional}>
      <SearchableFilterSelect searchPlaceholder="국가명 검색" label="사업자 국가" description="사업자 본사 기준" value={values?.region || 'all'} disabled={disabled}
        options={disabled ? [['all', placeholder]] : [['all', '전체 국가'], ['KR', '국내 (한국)'], ['overseas', '국외 (한국 제외)'], ...metadata.regions.filter(item => item.code !== 'KR').map(item => [item.code, regionLabel(item.code, item.label)]), ...(values?.region && !['all', 'KR', 'overseas'].includes(values.region) && !metadata.regions.some(item => item.code === values.region) ? [[values.region, regionLabel(values.region)]] : [])]}
        onChange={value => change('region', value)} />
    </div>
    <div className="gpu-filter-actions"><span className="filter-result-count" role={state.status === 'error' ? 'alert' : 'status'} aria-live="polite">{state.status === 'error' ? <>필터 조회 실패 <button type="button" onClick={state.retry}>다시 시도</button></> : disabled ? placeholder : preview.status === 'success' ? <>검색 결과 <strong>{previewCount}개</strong></> : preview.status === 'error' ? <>개수 조회 실패 <button type="button" onClick={preview.retry}>다시 시도</button></> : '검색 결과 확인 중…'}</span><button className="filter-apply" type="submit" disabled={disabled}>적용</button></div>
  </form>;
}
