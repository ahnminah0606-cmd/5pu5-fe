import { useEffect, useId, useRef, useState } from 'react';
import RangeFilter from './RangeFilter.jsx';
import { listFilterCount } from '../utils/providerListControls.js';
import './provider-list-controls.css';

export default function ProviderListFilter({ model, filters, metadata, billingType, onApply, disabled }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const dialog = useRef(null);
  const titleId = useId();
  const count = listFilterCount({ ...filters, memory: null }, metadata?.ranges);
  const ranges = metadata?.ranges;
  const terms = metadata?.billing_types.find(item => item.code === 'reserved')?.contract_months || [];
  const supportsTerms = ['all', 'reserved'].includes(billingType) && terms.length > 0;
  useEffect(() => {
    const element = dialog.current;
    if (open) element.showModal();
    else if (element.open) element.close();
  }, [open]);
  const reset = () => setDraft({ ...filters, contractMonths: 'all', memory: null, ...Object.fromEntries(
    [['gpuCount', 'gpu_count'], ['price', 'price']].map(([key, name]) => [key, ranges?.[name] ? [ranges[name].min, ranges[name].max] : null])) });
  const range = (label, unit, key, name, step = 1) => {
    const integerPrice = key === 'price' && filters.currency === 'KRW';
    const bounds = ranges?.[name];
    const value = draft[key];
    return <RangeFilter label={label} unit={unit} min={integerPrice && bounds ? Math.floor(bounds.min) : bounds?.min} max={integerPrice && bounds ? Math.ceil(bounds.max) : bounds?.max}
    value={integerPrice && value ? [Math.floor(value[0]), Math.ceil(value[1])] : value} step={step} onChange={value => setDraft(current => ({ ...current, [key]: value }))}
    emptyMessage={key === 'price' ? '표시할 원화 가격 범위가 없어요' : '이 모델은 별도 메모리 선택이 없어요'} />;
  };
  return <>
    <button className={`provider-control-button${count ? ' is-active' : ''}`} type="button" disabled={disabled} aria-haspopup="dialog"
      onClick={() => { setDraft({ ...filters, memory: null }); setOpen(true); }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--theme-surface)"/><circle cx="15" cy="17" r="2" fill="var(--theme-surface)"/></svg>
      필터{count > 0 && <span className="provider-filter-badge">{count}</span>}
    </button>
    <dialog ref={dialog} className="provider-filter-dialog" aria-labelledby={titleId} onCancel={() => setOpen(false)} onClose={() => setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) { const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) setOpen(false); } }}>
      <form onSubmit={event => { event.preventDefault(); onApply({ ...draft, memory: null, contractMonths: supportsTerms ? draft.contractMonths : 'all' }); setOpen(false); }}>
        <header><div><p>{model}</p><h3 id={titleId}>상품 조건</h3></div><button type="button" className="provider-filter-close" aria-label="필터 닫기" onClick={() => setOpen(false)}>×</button></header>
        <div className="provider-filter-fields">
          {range('GPU 수량', '장 / 상품', 'gpuCount', 'gpu_count')}
          {range('가격 범위', `${filters.currency || 'USD'} / GPU 1장 / 1시간`, 'price', 'price', filters.currency === 'KRW' ? 1 : 0.01)}
          <label className="provider-filter-term">약정 기간
            <span><select aria-label="필터 약정 기간" value={supportsTerms ? draft.contractMonths || 'all' : 'all'} disabled={!supportsTerms}
              onChange={event => setDraft(current => ({ ...current, contractMonths: event.target.value }))}>
              <option value="all">{supportsTerms ? '전체 기간' : 'All 또는 Reserved에서 선택'}</option>
              {supportsTerms && terms.map(months => <option key={months} value={String(months)}>{months % 12 === 0 ? `${months / 12}년 약정` : `${months}개월 약정`}</option>)}
            </select></span>
          </label>
        </div>
        <footer><button type="button" className="provider-filter-reset" onClick={reset}>초기화</button><button type="submit" className="provider-filter-apply">적용하기</button></footer>
      </form>
    </dialog>
  </>;
}
